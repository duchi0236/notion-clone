"use client";
import { useDocumentSearch } from "./useDocumentSearch";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Doc, Memory } from "./types";
import { api, apiResult, htmlToText, summarize, today, uid } from "./api";
import { seedMemories } from "./seeds";
import { navigationKey, readNavigation } from "./document-navigation";
import { documentEtag } from "@/lib/document-loading";

type SaveState = "idle" | "saving" | "saved" | "error";
type WorkspaceContext = { id: string; name: string; role: string };
type DocumentList = { documents: ApiDoc[]; workspace?: WorkspaceContext; workspaces?: WorkspaceContext[]; userId?: string; environment?: string | null };

type ApiDoc = {
  id: string;
  workspaceId?: string;
  title?: string;
  icon?: string | null;
  parentId?: string | null;
  sortIndex?: number;
  coverImage?: string | null;
  contentHtml?: string;
  contentText?: string;
  summary?: string | null;
  tags?: string[];
  isFavorite?: boolean;
  isPublished?: boolean;
  isArchived?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type ApiMemory = {
  id: string;
  content: string;
  status: string;
  confidence: number;
  tags?: string[];
};

type CreateDocInput = {
  parentId?: string | null;
  title?: string;
  icon?: string;
  html?: string;
  coverImage?: string | null;
  tags?: string[];
};

function normalizeTitle(title?: string) {
  if (!title || title === "Untitled") return "无标题";
  return title;
}

function normalizeStarterHtml(html: string) {
  const value = html.trim();
  if (value === "<h1>Untitled</h1><p>开始写作...</p>") return "<p></p>";
  if (value === "<h1>Untitled</h1><p></p>") return "<p></p>";
  return html;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripDuplicateTitleHeading(html: string, title: string) {
  const normalizedTitle = normalizeTitle(title).trim();
  if (!normalizedTitle) return html;
  const pattern = new RegExp(`^\\s*<h1[^>]*>\\s*${escapeRegExp(normalizedTitle)}\\s*<\\/h1>\\s*`, "i");
  const next = html.replace(pattern, "").trim();
  return next || "<p></p>";
}

function fromApiDoc(doc: ApiDoc): Doc {
  const title = normalizeTitle(doc.title);
  const html = stripDuplicateTitleHeading(normalizeStarterHtml(doc.contentHtml ?? "<p></p>"), title);
  const contentLoaded = typeof doc.contentHtml === "string";
  const text = contentLoaded ? htmlToText(html) : doc.contentText ?? "";
  return {
    id: doc.id,
    workspaceId: doc.workspaceId,
    title,
    icon: doc.icon ?? "📄",
    parentId: doc.parentId ?? null,
    sortIndex: doc.sortIndex ?? 0,
    coverImage: doc.coverImage ?? null,
    html,
    text,
    summary: doc.summary ?? summarize(text),
    tags: doc.tags ?? [],
    isFavorite: doc.isFavorite ?? false,
    isPublished: doc.isPublished ?? false,
    isArchived: doc.isArchived ?? false,
    createdAt: doc.createdAt ?? today(),
    updatedAt: doc.updatedAt ?? today(),
    serverUpdatedAt: doc.updatedAt,
    isLocalDraft: false,
    contentLoaded,
  };
}

function fromApiMemory(memory: ApiMemory): Memory {
  return {
    id: memory.id,
    content: memory.content,
    status: String(memory.status).toLowerCase() as Memory["status"],
    confidence: memory.confidence,
    tags: memory.tags ?? [],
  };
}

function descendantIds(docs: Doc[], rootId: string) {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const doc of docs) {
      if (doc.parentId && ids.has(doc.parentId) && !ids.has(doc.id)) {
        ids.add(doc.id);
        changed = true;
      }
    }
  }
  return ids;
}

export function useWorkspaceState() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [memories, setMemories] = useState<Memory[]>(seedMemories);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [query, setQuery] = useState("");
  // 自动保存状态（用于头部指示器）与"刚新建的文档"标记（用于自动聚焦标题）
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [lastCreatedKey, setLastCreatedKey] = useState<string | null>(null);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const saveRevisions = useRef<Record<string, number>>({});
  const saveChains = useRef<Partial<Record<string, Promise<void>>>>({});
  const pendingCreates = useRef<Partial<Record<string, Promise<void>>>>({});
  const serverBaselines = useRef<Record<string, string>>({});
  const dirtyDocuments = useRef(new Set<string>());
  const docsRef = useRef(docs); docsRef.current = docs;
  const mounted = useRef(true);
  const [workspace, setWorkspace] = useState<WorkspaceContext | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceContext[]>([]);
  const [userId, setUserId] = useState("");
  const [environment, setEnvironment] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error" | "forbidden">("loading");
  const [loadError, setLoadError] = useState("");
  const [workspaceNotice, setWorkspaceNotice] = useState("");
  const workspaceRef = useRef<string | undefined>(undefined);
  const requestedWorkspace = useRef<string | undefined>(undefined);
  const requestSequence = useRef(0);
  const [documentLoadErrors, setDocumentLoadErrors] = useState<Record<string, string>>({});
  const [bodyRetry, setBodyRetry] = useState(0);
  const canWrite = workspace?.role !== "GUEST";
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; Object.values(saveTimers.current).forEach(clearTimeout); }; }, []);


  const activeDocs = useMemo(() => docs.filter((item) => !item.isArchived), [docs]);
  const archivedDocs = useMemo(() => docs.filter((item) => item.isArchived), [docs]);
  const favoriteDocs = useMemo(() => activeDocs.filter((item) => item.isFavorite), [activeDocs]);
  const selectedDoc = activeDocs.find((item) => item.id === selectedDocId) ?? activeDocs[0];
  const selectedDocumentRef = useRef(""); selectedDocumentRef.current = selectedDoc?.id ?? "";
  const saveState: SaveState = selectedDoc ? saveStates[selectedDoc.id] ?? "idle" : "idle";
  const saveError = selectedDoc ? saveErrors[selectedDoc.id] ?? "" : "";
  const documentSearch = useDocumentSearch(activeDocs, query, workspace?.id);
  const filteredDocs = documentSearch.documents;

  function hasUnsavedWork() {
    return dirtyDocuments.current.size > 0 || Object.keys(pendingCreates.current).length > 0 || Object.keys(saveChains.current).length > 0;
  }

  async function loadDocuments(target?: string, switching = false) {
    if (switching && hasUnsavedWork()) { setWorkspaceNotice("当前工作区有尚未保存的输入，请先保存或重试成功后再切换。"); return false; }
    const sequence = ++requestSequence.current;
    requestedWorkspace.current = target;
    setLoadState("loading"); setLoadError(""); setWorkspaceNotice("");
    const result = await apiResult<DocumentList>(`/api/documents?archived=all&view=index${target ? `&workspaceId=${encodeURIComponent(target)}` : ""}`);
    if (!mounted.current || sequence !== requestSequence.current) return false;
    if (!result.ok || !Array.isArray(result.data?.documents)) {
      setLoadState(!result.ok && (result.status === 401 || result.status === 403) ? "forbidden" : "error");
      setLoadError(result.ok ? "文档列表响应不完整，无法确认目录。" : result.error); return false;
    }
    const value = result.data, mapped = value.documents.map(fromApiDoc);
    if (target && value.workspace?.id !== target) { setLoadState("error"); setLoadError("返回的工作区不匹配，目录未切换。"); return false; }
    if (value.workspace && mapped.some(doc => doc.workspaceId && doc.workspaceId !== value.workspace!.id)) { setLoadState("error"); setLoadError("目录包含不匹配的工作区，已停止显示。"); return false; }
    if (switching) { docsRef.current = []; serverBaselines.current = {}; setSaveStates({}); setSaveErrors({}); setQuery(""); }
    workspaceRef.current = value.workspace?.id;
    setWorkspace(value.workspace ?? null); setWorkspaces(value.workspaces ?? []); setUserId(value.userId ?? ""); setEnvironment(value.environment ?? null);
    mergeRemoteDocuments(mapped);
    let preferred = "";
    if (typeof window !== "undefined" && value.workspace && value.userId) {
      const query = new URLSearchParams(window.location.search);
      try { preferred = (!switching ? query.get("doc") : null) || readNavigation(window.localStorage, navigationKey(value.userId, value.workspace.id)).selected; } catch { preferred = !switching ? query.get("doc") || "" : ""; }
    }
    setSelectedDocId(current => mapped.some(doc => doc.id === preferred && !doc.isArchived) ? preferred : !switching && mapped.some(doc => doc.id === current && !doc.isArchived) ? current : mapped.find(doc => !doc.isArchived)?.id || "");
    setLoadState("ready"); return true;
  }

  useEffect(() => {
    const target = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("workspace") || undefined : undefined;
    void loadDocuments(target);
    // Memory loading must not delay or invalidate the document directory.
    void api<{ memories: ApiMemory[] }>("/api/memory").then(value => { if (mounted.current && value?.memories) setMemories(value.memories.map(fromApiMemory)); });
  }, []);

  // Load only the selected body. Keep a same-revision in-memory body for fast
  // switches, but revalidate access/revision on each selection. Late responses
  // may neither replace a different workspace nor clobber local edits.
  useEffect(() => {
    if (loadState !== "ready" || !selectedDoc || selectedDoc.isLocalDraft) return;
    const id = selectedDoc.id, scope = workspaceRef.current, sequence = requestSequence.current;
    if (dirtyDocuments.current.has(id)) return;
    const abort = new AbortController();
    let cancelled = false;
    const current = docsRef.current.find(doc => doc.id === id);
    async function loadBody() {
      try {
        const response = await fetch(`/api/documents/${encodeURIComponent(id)}?view=editor`, {
          cache: "no-store", signal: abort.signal,
          headers: current?.contentLoaded !== false && current?.serverUpdatedAt ? { "If-None-Match": documentEtag(id, current.serverUpdatedAt) } : {},
        });
        if (cancelled || !mounted.current || scope !== workspaceRef.current || sequence !== requestSequence.current || dirtyDocuments.current.has(id)) return;
        if (response.status === 304 && current?.contentLoaded !== false) {
          setDocumentLoadErrors(errors => ({ ...errors, [id]: "" })); return;
        }
        const data = await response.json().catch(() => null);
        if (cancelled || !mounted.current || scope !== workspaceRef.current || sequence !== requestSequence.current || dirtyDocuments.current.has(id)) return;
        if (!response.ok) {
          if ([401, 403, 404].includes(response.status)) {
            // Revoked access must hide a formerly cached body.
            setDocs(items => items.map(doc => doc.id === id ? { ...doc, html: "<p></p>", contentLoaded: false } : doc));
          }
          throw new Error(data?.error || `正文加载失败（${response.status}）`);
        }
        const value = data?.document as ApiDoc | undefined;
        if (!value || value.id !== id || typeof value.contentHtml !== "string" || (scope && value.workspaceId !== scope)) throw new Error("正文响应身份或工作区不匹配，已停止显示。");
        if (cancelled || !mounted.current || scope !== workspaceRef.current || sequence !== requestSequence.current || dirtyDocuments.current.has(id)) return;
        const mapped = fromApiDoc(value);
        if (mapped.serverUpdatedAt) serverBaselines.current[id] = mapped.serverUpdatedAt;
        docsRef.current = docsRef.current.map(doc => doc.id === id ? mapped : doc);
        setDocs(items => items.map(doc => doc.id === id ? mapped : doc));
        setDocumentLoadErrors(errors => ({ ...errors, [id]: "" }));
      } catch (error) {
        if (!cancelled && mounted.current) setDocumentLoadErrors(errors => ({ ...errors, [id]: error instanceof Error ? error.message : "正文加载失败，请重试。" }));
      }
    }
    void loadBody();
    return () => { cancelled = true; abort.abort(); };
  }, [selectedDoc?.id, selectedDoc?.serverUpdatedAt, workspace?.id, loadState, bodyRetry]);

  function markSave(id: string, state: SaveState, error = "") {
    if (state === "saving" || state === "error") dirtyDocuments.current.add(id);
    else dirtyDocuments.current.delete(id);
    if (!mounted.current) return;
    setSaveStates(items => ({ ...items, [id]: state }));
    setSaveErrors(items => ({ ...items, [id]: error }));
  }

  function persistDoc(next: Doc) {
    if (next.contentLoaded === false) return;
    const revision = (saveRevisions.current[next.id] ?? 0) + 1;
    saveRevisions.current[next.id] = revision;
    clearTimeout(saveTimers.current[next.id]);
    if (next.isLocalDraft) {
      markSave(next.id, pendingCreates.current[next.id] ? "saving" : "error", pendingCreates.current[next.id] ? "" : "新文档尚未创建成功，输入已保留，请重试创建。");
      return;
    }
    markSave(next.id, "saving");
    saveTimers.current[next.id] = setTimeout(() => {
      const previous = saveChains.current[next.id] ?? Promise.resolve();
      const task = previous.catch(() => {}).then(async () => {
        if (!mounted.current || saveRevisions.current[next.id] !== revision) return;
        const payload = {
          title: next.title, icon: next.icon, coverImage: next.coverImage, parentId: next.parentId, contentHtml: next.html,
          contentText: next.text, summary: next.summary, tags: next.tags, reason: "autosave",
          expectedUpdatedAt: serverBaselines.current[next.id] ?? next.serverUpdatedAt,
        };
        const result = await apiResult<{ document: ApiDoc }>(`/api/documents/${next.id}`, { method: "PUT", body: JSON.stringify(payload) });
        const document = result.ok ? result.data?.document : null;
        const valid = document?.id === next.id && typeof document.updatedAt === "string";
        if (valid && document?.updatedAt) {
          serverBaselines.current[next.id] = document.updatedAt;
          if (mounted.current) setDocs(items => items.map(item => item.id === next.id ? { ...item, serverUpdatedAt: document.updatedAt, updatedAt: saveRevisions.current[next.id] === revision ? document.updatedAt! : item.updatedAt } : item));
        }
        if (saveRevisions.current[next.id] !== revision) return;
        if (valid) markSave(next.id, "saved");
        else markSave(next.id, "error", result.ok ? "保存响应不完整，未确认保存；输入已保留。" : result.error);
      }).catch(() => { if (saveRevisions.current[next.id] === revision) markSave(next.id, "error", "保存失败，输入已保留，请重试。"); });
      saveChains.current[next.id] = task;
      void task.finally(() => { if (saveChains.current[next.id] === task) delete saveChains.current[next.id]; });
    }, 650);
  }

  function updateDoc(patch: Partial<Doc>) {
    if (!selectedDoc || selectedDoc.contentLoaded === false || !canWrite || loadState !== "ready") return;
    const current = docsRef.current.find(item => item.id === selectedDoc.id) ?? selectedDoc;
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
    docsRef.current = docsRef.current.map(item => item.id === next.id ? next : item);
    setDocs(items => items.map(item => item.id === next.id ? next : item));
    persistDoc(next);
  }

  async function saveNewDraft(draft: Doc): Promise<void> {
    if (pendingCreates.current[draft.id]) return pendingCreates.current[draft.id];
    markSave(draft.id, "saving");
    const task = (async () => {
      const result = await apiResult<{ document: ApiDoc; replayed?: boolean; modifiedSinceCreate?: boolean; creationUpdatedAt?: string | null }>("/api/documents", {
        method: "POST", headers: { "Idempotency-Key": draft.clientKey ?? draft.id },
        body: JSON.stringify({ workspaceId: workspaceRef.current, title: draft.title, icon: draft.icon, coverImage: draft.coverImage, parentId: draft.parentId, tags: draft.tags, contentHtml: draft.html, contentText: draft.text, summary: draft.summary }),
      });
      if (!mounted.current) return;
      if (!result.ok || !result.data?.document?.id || !result.data.document.updatedAt) {
        markSave(draft.id, "error", result.ok ? "创建响应不完整，输入已保留，请重试。" : result.error); return;
      }
      const mapped = fromApiDoc(result.data.document);
      const local = docsRef.current.find(item => item.id === draft.id) ?? draft;
      const merged: Doc = { ...mapped, clientKey: local.clientKey ?? local.id, isLocalDraft: false, title: local.title, icon: local.icon, coverImage: local.coverImage, parentId: local.parentId, sortIndex: local.sortIndex, html: local.html, text: local.text, summary: local.summary, tags: local.tags, isFavorite: local.isFavorite };
      dirtyDocuments.current.delete(draft.id);
      serverBaselines.current[mapped.id] = mapped.serverUpdatedAt!;
      clearTimeout(saveTimers.current[draft.id]);
      docsRef.current = docsRef.current.map(item => item.id === draft.id ? merged : item);
      setDocs(items => items.map(item => item.id === draft.id ? merged : item));
      setSelectedDocId(current => current === draft.id ? mapped.id : current);
      const dirty = merged.html !== result.data.document.contentHtml || merged.title !== mapped.title || merged.icon !== mapped.icon || merged.coverImage !== mapped.coverImage || JSON.stringify(merged.tags) !== JSON.stringify(mapped.tags);
      if (result.data.replayed && result.data.modifiedSinceCreate && dirty) {
        // An uncertain create may have been edited in another session before retry.
        // Preserve both sides instead of silently rebasing and overwriting it.
        serverBaselines.current[mapped.id] = result.data.creationUpdatedAt ?? "1970-01-01T00:00:00.000Z";
        markSave(mapped.id, "error", "服务器已存在该文档并有后续修改；本地输入已保留，请先核对服务器版本。");
      } else if (dirty) persistDoc(merged);
      else markSave(mapped.id, "saved");
    })().finally(() => { delete pendingCreates.current[draft.id]; });
    pendingCreates.current[draft.id] = task;
    return task;
  }

  function retrySave() {
    if (!selectedDoc || selectedDoc.contentLoaded === false) return;
    if (selectedDoc.isLocalDraft) void saveNewDraft(selectedDoc);
    else persistDoc(selectedDoc);
  }

  async function createDoc(input: CreateDocInput = {}) {
    if (!canWrite || loadState !== "ready") return;
    const title = normalizeTitle(input.title); const html = input.html ?? "<p></p>"; const text = htmlToText(html);
    const draftId = uid("doc");
    const draft: Doc = {
      id: draftId, clientKey: draftId, isLocalDraft: true, title, icon: input.icon ?? "📄", parentId: input.parentId ?? null,
      sortIndex: docsRef.current.filter(item => (item.parentId ?? null) === (input.parentId ?? null)).length,
      coverImage: input.coverImage ?? null, html, text, summary: summarize(text), tags: input.tags ?? [], isFavorite: false, isPublished: false, isArchived: false,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    docsRef.current = [draft, ...docsRef.current]; setDocs(items => [draft, ...items]);
    setSelectedDocId(draft.id); setLastCreatedKey(draftId);
    await saveNewDraft(draft);
  }

  // 归档目标文档（含子树）。不传 id 时归档当前选中文档。
  // 返回被归档的 id 列表，供「撤销」恢复。
  function deleteDoc(targetId?: string): string[] {
    if (!canWrite || loadState !== "ready") return [];
    const root = targetId ? docs.find((item) => item.id === targetId) : selectedDoc;
    if (!root) return [];
    const ids = descendantIds(docs, root.id);
    void Promise.all(Array.from(ids).map((id) => api(`/api/documents/${id}`, { method: "DELETE" })));
    setDocs((items) => items.map((item) => ids.has(item.id) ? { ...item, isArchived: true, updatedAt: today() } : item));
    if (ids.has(selectedDocId)) {
      const remaining = activeDocs.filter((item) => !ids.has(item.id));
      setSelectedDocId(remaining[0]?.id ?? "");
    }
    return Array.from(ids);
  }

  async function restoreDoc(id: string) {
    if (!canWrite || loadState !== "ready") return false;
    const scope = workspaceRef.current;
    const result = await apiResult<{document: ApiDoc}>(`/api/documents/${id}`, {
      method: "PUT",
      body: JSON.stringify({ isArchived: false, status: "ACTIVE", changedBy: "user", reason: "restore-from-trash" }),
    });
    if (!mounted.current || workspaceRef.current !== scope) return false;
    if (!result.ok || result.data?.document?.id !== id) {
      setWorkspaceNotice(result.ok ? "恢复响应不完整，请重试。" : result.error);
      return false;
    }
    // Select only after the write commits; otherwise the body revalidation
    // can read the still-archived revision and hide the restored page again.
    const restored = fromApiDoc(result.data.document);
    if (restored.serverUpdatedAt) serverBaselines.current[id] = restored.serverUpdatedAt;
    docsRef.current = docsRef.current.map(item => item.id === id ? restored : item);
    setDocs(items => items.map(item => item.id === id ? restored : item));
    setSelectedDocId(id);
    return true;
  }

  // 彻底删除（不可恢复）。仅对回收站里的文档使用。
  function purgeDoc(id: string) {
    if (!canWrite || loadState !== "ready") return;
    setDocs((items) => items.filter((item) => item.id !== id));
    void api(`/api/documents/${id}?permanent=true`, { method: "DELETE" });
  }

  function emptyTrash() {
    if (!canWrite || loadState !== "ready") return;
    const ids = docs.filter((item) => item.isArchived).map((item) => item.id);
    setDocs((items) => items.filter((item) => !item.isArchived));
    void Promise.all(ids.map((id) => api(`/api/documents/${id}?permanent=true`, { method: "DELETE" })));
  }

  function toggleFavorite(id: string) {
    if (!canWrite || loadState !== "ready") return;
    const doc = docs.find((item) => item.id === id);
    if (!doc) return;
    const next = { ...doc, isFavorite: !doc.isFavorite, updatedAt: today() };
    setDocs((items) => items.map((item) => item.id === id ? next : item));
    void api(`/api/documents/${id}`, {
      method: "PUT",
      body: JSON.stringify({ isFavorite: next.isFavorite, changedBy: "user", reason: "toggle-favorite" }),
    });
  }

  function moveDoc(id: string, parentId: string | null) {
    if (!canWrite || loadState !== "ready") return;
    if (id === parentId) return;
    const descendants = descendantIds(docs, id);
    if (parentId && descendants.has(parentId)) return;
    const sortIndex = docs.filter((doc) => (doc.parentId ?? null) === parentId && doc.id !== id && !doc.isArchived).length;
    setDocs((items) => items.map((item) => item.id === id ? { ...item, parentId, sortIndex, updatedAt: today() } : item));
    void api(`/api/pages/${id}/move`, {
      method: "POST",
      body: JSON.stringify({ parentId, sortIndex }),
    });
  }

  async function duplicateDoc(id: string) {
    let source = docs.find((item) => item.id === id);
    if (!source) return;
    if (source.contentLoaded === false) {
      const scope = workspaceRef.current, sequence = requestSequence.current;
      const result = await api<{ document: ApiDoc }>(`/api/documents/${encodeURIComponent(id)}?view=editor`);
      if (scope !== workspaceRef.current || sequence !== requestSequence.current || result?.document?.id !== id || result.document.workspaceId !== scope || typeof result.document.contentHtml !== "string") return;
      source = fromApiDoc(result.document);
    }
    await createDoc({
      parentId: source.parentId,
      title: `${source.title} 副本`,
      icon: source.icon,
      coverImage: source.coverImage,
      html: source.html,
      tags: source.tags,
    });
  }

  async function reloadSelectedDoc() {
    if (!selectedDoc) return;
    const id = selectedDoc.id, scope = workspaceRef.current, sequence = requestSequence.current;
    const res = await api<{ document: ApiDoc }>(`/api/documents/${id}?view=editor`);
    if (!mounted.current || scope !== workspaceRef.current || sequence !== requestSequence.current || selectedDocumentRef.current !== id) return;
    if (dirtyDocuments.current.has(id)) { markSave(id, "error", "当前有未保存输入，已保留；请先核对还原后的服务器版本。"); return; }
    if (res?.document?.id !== id || (scope && res.document.workspaceId !== scope) || typeof res.document.contentHtml !== "string") return;
    const mapped = fromApiDoc(res.document);
    if (mapped.serverUpdatedAt) serverBaselines.current[mapped.id] = mapped.serverUpdatedAt;
    markSave(mapped.id, "idle");
    setDocs((items) => items.map((item) => (item.id === mapped.id ? mapped : item)));
    setSelectedDocId(mapped.id);
  }

  function mergeRemoteDocuments(remote: Doc[]) {
    // A background list refresh must not discard unsaved text or silently adopt
    // a new conflict baseline. Explicit history restoration uses reloadSelectedDoc.
    const current = docsRef.current;
    const protectedDocs = new Map(current.filter(doc => doc.isLocalDraft || dirtyDocuments.current.has(doc.id)).map(doc => [doc.id, doc]));
    const remoteIds = new Set(remote.map(doc => doc.id));
    const cached = new Map(current.map(doc => [doc.id, doc]));
    const merged = remote.map(doc => {
      if (protectedDocs.has(doc.id)) return protectedDocs.get(doc.id)!;
      const previous = cached.get(doc.id);
      return doc.contentLoaded === false && previous && previous.contentLoaded !== false && previous.serverUpdatedAt === doc.serverUpdatedAt
        ? { ...doc, html: previous.html, contentLoaded: true } : doc;
    });
    merged.push(...Array.from(protectedDocs.values()).filter(doc => !remoteIds.has(doc.id)));
    remote.forEach(doc => { if (!protectedDocs.has(doc.id) && doc.serverUpdatedAt) serverBaselines.current[doc.id] = doc.serverUpdatedAt; });
    docsRef.current = merged;
    setDocs(merged);
  }

  // Re-fetch the full document list (e.g. after the agent creates a doc) without
  // changing the current selection.
  async function reloadDocs() {
    const scope = workspaceRef.current, sequence = requestSequence.current;
    const res = await apiResult<DocumentList>(`/api/documents?archived=all&view=index${scope ? `&workspaceId=${encodeURIComponent(scope)}` : ""}`);
    if (!mounted.current || scope !== workspaceRef.current || sequence !== requestSequence.current) return;
    if (res.ok && Array.isArray(res.data?.documents)) {
      if ((scope && res.data.workspace?.id !== scope) || res.data.documents.some(doc => scope && doc.workspaceId && doc.workspaceId !== scope)) {
        setLoadState("error"); setLoadError("目录响应工作区不匹配，已停止刷新，现有输入保留。"); return;
      }
      const mapped = res.data.documents.map(fromApiDoc);
      mergeRemoteDocuments(mapped);
      setLoadError(""); setLoadState("ready");
    } else { setLoadState(!res.ok && (res.status === 401 || res.status === 403) ? "forbidden" : "error"); setLoadError(res.ok ? "目录响应不完整。" : res.error); }
  }

  function reviewMemory(id: string, status: Memory["status"]) {
    setMemories((items) => items.map((item) => (item.id === id ? { ...item, status } : item)));
    void api(`/api/memory/${id}`, { method: "PUT", body: JSON.stringify({ status: status.toUpperCase() }) });
  }

  return {
    workspace, workspaces, userId, environment, loadState, loadError, workspaceNotice, canWrite,
    documentLoadError: selectedDoc ? documentLoadErrors[selectedDoc.id] ?? "" : "",
    retryDocumentLoad: () => setBodyRetry(value => value + 1),
    navigationStorageKey: workspace && userId ? navigationKey(userId, workspace.id) : "",
    switchWorkspace: (id: string) => loadDocuments(id, true),
    retryLoad: () => loadDocuments(requestedWorkspace.current, requestedWorkspace.current !== workspaceRef.current),
    docs,
    activeDocs,
    archivedDocs,
    favoriteDocs,
    memories,
    selectedDoc,
    selectedDocId,
    setSelectedDocId,
    filteredDocs,
    searchPending: documentSearch.pending,
    searchError: documentSearch.error,
    searchHasMore: documentSearch.hasMore,
    query,
    setQuery,
    updateDoc,
    createDoc,
    deleteDoc,
    restoreDoc,
    toggleFavorite,
    moveDoc,
    duplicateDoc,
    reloadSelectedDoc,
    reloadDocs,
    reviewMemory,
    saveState,
    saveError,
    retrySave,
    lastCreatedKey,
    clearLastCreated: () => setLastCreatedKey(null),
    purgeDoc,
    emptyTrash,
  };
}
