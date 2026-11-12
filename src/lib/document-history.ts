import { createHash } from "node:crypto";
import type { Document, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export class DocumentWriteError extends Error {
  constructor(message: string, public status: number, public code: string, public currentUpdatedAt?: string) { super(message); }
}
export type DocumentBody = Record<string, unknown>;
type Tx = Prisma.TransactionClient;
export async function lockDocument(tx: Tx, key: string) {
  // A transaction-scoped lock serializes version numbering without deleting history.
  await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1))", key);
}
export async function withDocumentLock<T>(id: string, work: (tx: Tx) => Promise<T>) {
  return prisma.$transaction(async tx => { await lockDocument(tx, id); return work(tx); }, { maxWait: 10000, timeout: 15000 });
}
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const plain = (html: string) => html.replace(/<head[\s\S]*?<\/head>|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
export function assertDocumentBaseline(document: Document, expected: unknown) {
  if (expected === undefined || expected === null) return; // Legacy callers remain explicit, unguarded writes.
  if (typeof expected !== "string" || !Number.isFinite(new Date(expected).getTime())) throw new DocumentWriteError("无效的文档基线", 400, "INVALID_BASELINE");
  if (new Date(expected).getTime() !== document.updatedAt.getTime()) throw new DocumentWriteError("文档已被其他会话修改；本地输入已保留，请先核对服务器版本。", 409, "DOCUMENT_CONFLICT", document.updatedAt.toISOString());
}
export async function appendDocumentVersion(tx: Tx, document: Document, actor: string, reason: string) {
  const last = await tx.documentVersion.findFirst({ where: { documentId: document.id }, orderBy: { version: "desc" } });
  return tx.documentVersion.create({ data: { documentId: document.id, version: (last?.version ?? 0) + 1, changedBy: actor, snapshot: json(document), reason } });
}
export async function syncDocumentIndex(tx: Tx, document: Document) {
  const data = { title: document.title, text: document.contentText, summary: document.summary, tags: document.tags };
  await tx.searchIndex.upsert({ where: { documentId: document.id }, update: data, create: { documentId: document.id, ...data } });
}
async function owned(tx: Tx, id: string, workspaceId: string) {
  const document = await tx.document.findFirst({ where: { id, workspaceId } });
  if (!document) throw new DocumentWriteError("文档不存在", 404, "DOCUMENT_NOT_FOUND");
  return document;
}
function patchFrom(body: DocumentBody, before: Document): Prisma.DocumentUncheckedUpdateInput {
  const html = String(body.contentHtml ?? body.html ?? before.contentHtml);
  const htmlChanged = html !== before.contentHtml;
  const data: Prisma.DocumentUncheckedUpdateInput = {
    title: body.title === undefined ? before.title : String(body.title), icon: body.icon === undefined ? before.icon : body.icon === null ? null : String(body.icon),
    coverImage: body.coverImage === undefined ? before.coverImage : body.coverImage === null ? null : String(body.coverImage),
    parentId: body.parentId === undefined ? before.parentId : body.parentId === null ? null : String(body.parentId),
    sortIndex: typeof body.sortIndex === "number" && Number.isFinite(body.sortIndex) ? body.sortIndex : before.sortIndex,
    type: (body.type ?? before.type) as Document["type"], status: (body.status ?? before.status) as Document["status"],
    contentHtml: html, contentText: body.contentText === undefined ? htmlChanged ? plain(html) : before.contentText : String(body.contentText),
    contentJson: body.contentJson === undefined ? htmlChanged ? { type: "doc", content: [{ type: "html", html }] } : json(before.contentJson) : json(body.contentJson),
    summary: body.summary === undefined ? htmlChanged ? plain(html).slice(0, 160) : before.summary : body.summary === null ? null : String(body.summary),
    tags: Array.isArray(body.tags) ? body.tags.map(String) : before.tags,
    isFavorite: typeof body.isFavorite === "boolean" ? body.isFavorite : before.isFavorite,
    isPublished: typeof body.isPublished === "boolean" ? body.isPublished : before.isPublished,
    isArchived: typeof body.isArchived === "boolean" ? body.isArchived : before.isArchived,
    agentReadable: typeof body.agentReadable === "boolean" ? body.agentReadable : before.agentReadable,
    agentWritable: typeof body.agentWritable === "boolean" ? body.agentWritable : before.agentWritable,
  };
  return data;
}
export async function writeDocumentInTransaction(tx: Tx, id: string, workspaceId: string, actor: string, body: DocumentBody) {
  await lockDocument(tx, id);
  const before = await owned(tx, id, workspaceId); assertDocumentBaseline(before, body.expectedUpdatedAt);
  const data = patchFrom(body, before);
  if (Object.entries(data).every(([key, value]) => JSON.stringify(before[key as keyof Document]) === JSON.stringify(value))) return { document: before, changed: false };
  data.updatedAt = new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1));
  const document = await tx.document.update({ where: { id }, data });
  await appendDocumentVersion(tx, document, actor, typeof body.reason === "string" ? body.reason : "update");
  await syncDocumentIndex(tx, document);
  return { document, changed: true };
}
export function updateDocument(id: string, workspaceId: string, actor: string, body: DocumentBody) {
  return prisma.$transaction(tx => writeDocumentInTransaction(tx, id, workspaceId, actor, body), { maxWait: 10000, timeout: 15000 });
}
export function snapshotDocument(id: string, workspaceId: string, actor: string, body: DocumentBody) {
  return withDocumentLock(id, async tx => { const document = await owned(tx, id, workspaceId); assertDocumentBaseline(document, body.expectedUpdatedAt); return appendDocumentVersion(tx, document, actor, typeof body.reason === "string" ? body.reason : "manual-snapshot"); });
}
export function restoreDocument(id: string, workspaceId: string, actor: string, version: number, body: DocumentBody) {
  return withDocumentLock(id, async tx => {
    const before = await owned(tx, id, workspaceId); assertDocumentBaseline(before, body.expectedUpdatedAt);
    const versionRow = await tx.documentVersion.findUnique({ where: { documentId_version: { documentId: id, version } } });
    if (!versionRow) throw new DocumentWriteError("历史版本不存在", 404, "VERSION_NOT_FOUND");
    const snapshot = versionRow.snapshot as Record<string, unknown>; const html = String(snapshot.contentHtml ?? "<p></p>");
    const document = await tx.document.update({ where: { id }, data: {
      title: String(snapshot.title ?? "无标题"), icon: typeof snapshot.icon === "string" ? snapshot.icon : "📄",
      coverImage: snapshot.coverImage === null || typeof snapshot.coverImage === "string" ? snapshot.coverImage : before.coverImage,
      contentHtml: html, contentText: String(snapshot.contentText ?? plain(html)), contentJson: json(snapshot.contentJson ?? { type: "doc", content: [{ type: "html", html }] }),
      summary: typeof snapshot.summary === "string" ? snapshot.summary : plain(html).slice(0, 160), tags: Array.isArray(snapshot.tags) ? snapshot.tags.map(String) : [],
      updatedAt: new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1)),
    } });
    await appendDocumentVersion(tx, document, actor, `restore-version-${version}`); await syncDocumentIndex(tx, document); return document;
  });
}
export function createDocument(workspaceId: string, actor: string, body: DocumentBody, requestKey?: string | null) {
  const key = requestKey?.trim(); if (key && key.length > 200) throw new DocumentWriteError("幂等标识过长", 400, "INVALID_REQUEST_KEY");
  const id = key ? "doc_req_" + createHash("sha256").update(`${workspaceId}:${actor}:document-create:${key}`).digest("hex") : undefined;
  return withDocumentLock(id ?? `document-create:${workspaceId}`, async tx => {
    if (id) {
      const existing = await tx.document.findUnique({ where: { id } });
      if (existing) {
        const first = await tx.documentVersion.findFirst({ where: { documentId: id }, orderBy: { version: "asc" } });
        const creationUpdatedAt = (first?.snapshot as Record<string, unknown> | undefined)?.updatedAt;
        return { document: existing, replayed: true, modifiedSinceCreate: creationUpdatedAt !== existing.updatedAt.toISOString(), creationUpdatedAt: typeof creationUpdatedAt === "string" ? creationUpdatedAt : null };
      }
    }
    const document = await createDocumentInTransaction(tx, workspaceId, actor, body, id);
    return { document, replayed: false, modifiedSinceCreate: false, creationUpdatedAt: document.updatedAt.toISOString() };
  });
}

export async function createDocumentInTransaction(tx: Tx, workspaceId: string, actor: string, body: DocumentBody, id?: string) {
  const html = String(body.contentHtml ?? body.html ?? "<p></p>"); const text = body.contentText === undefined ? plain(html) : String(body.contentText);
  const document = await tx.document.create({ data: { id, workspaceId, createdById: actor, title: String(body.title ?? "无标题"), icon: String(body.icon ?? "📄"),
    coverImage: typeof body.coverImage === "string" ? body.coverImage : null,
    parentId: body.parentId == null ? null : String(body.parentId), sortIndex: typeof body.sortIndex === "number" ? body.sortIndex : await tx.document.count({ where: { workspaceId, parentId: body.parentId == null ? null : String(body.parentId), isArchived: false } }),
    type: (body.type ?? "DOC") as Document["type"], tags: Array.isArray(body.tags) ? body.tags.map(String) : [], contentHtml: html, contentText: text,
    contentJson: json(body.contentJson ?? { type: "doc", content: [{ type: "html", html }] }), summary: body.summary == null ? text.slice(0, 160) : String(body.summary),
    agentReadable: typeof body.agentReadable === "boolean" ? body.agentReadable : true, agentWritable: typeof body.agentWritable === "boolean" ? body.agentWritable : false,
  } });
  await appendDocumentVersion(tx, document, actor, "create");
  await syncDocumentIndex(tx, document);
  return document;
}
