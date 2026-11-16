"use client";
import { Card } from "@astryxdesign/core/Card";
import { SegmentedControl,SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Switch as AstryxSwitch } from "@astryxdesign/core/Switch";


import { UIButton,UIInput,UISelect } from '@/components/clawnote/ui/controls';
import { PublicDocumentRenderer } from "@/components/document-mode/PublicDocumentRenderer";
import { confirm } from "@/components/ui/confirm";
import { cn,formatDateTime } from "@/lib/utils";
import { Dialog } from "@astryxdesign/core/Dialog";
import {
ArrowLeft,
BookOpen,
Bot,
CalendarDays,
Check,
ChevronDown,
ChevronRight,
Clock3,
Database,
Droplets,
ExternalLink,
FilePlus2,
FileText,
FolderTree,
Grid3x3,
Home,
KeyRound,
Link2,
LocateFixed,
Moon,
Network,
PanelLeftClose,
PanelLeftOpen,
Plus,
RotateCcw,
Search,
Settings,
Share2,
ShieldCheck,
Star,
Sun,
Trash2,
Upload,
X
} from "lucide-react";
import Link from "next/link";
import { useEffect,useMemo,useRef,useState,type ReactNode } from "react";
import { AgentChat } from "../agent/AgentChat";
import { AgentSkillPanel } from "../agent/AgentSkillPanel";
import { AiConfigPanel } from "../agent/AiConfigPanel";
import BitableApp from "../bitable/BitableApp";
import CalendarApp from "../calendar/CalendarApp";
import { ProductionApp } from "../production/ProductionApp";
import { docDisplayTitle } from "./api";
import { ancestorIds,buildDocTree,directoryRevealOffset,readNavigation } from "./document-navigation";
import { DocumentPanel } from "./DocumentPanel";
import { PageIcon } from "./PageIcon";
import type { AgentMutation,Doc,Memory,PageNode,View } from "./types";
import { useDocumentSearch } from "./useDocumentSearch";
import { useTheme } from "./useTheme";
import { useWorkspaceState } from "./useWorkspaceState";
import { WorkspaceHome,WorkspaceTrash } from "./WorkspaceHome";

type SidebarTab = "tree" | "recent" | "favorites" | "trash";
type AiTab = "chat" | "skills" | "config" | "overview" | "memory" | "activity";

const AI_TABS: { key: AiTab; label: string; desc: string }[] = [
  { key: "chat", label: "对话", desc: "和工作区助手对话" },
  { key: "skills", label: "能力与权限", desc: "选择助手可使用的能力与范围" },
  { key: "config", label: "模型与媒体", desc: "模型供应商与生成能力" },
  { key: "overview", label: "接入概览", desc: "Agent API 与可审计写入" },
  { key: "memory", label: "Memory 审核", desc: "外部写入的长期记忆" },
  { key: "activity", label: "活动日志", desc: "版本 / 评论 / Agent 运行" },
];

type ActivityItem = {
  id: string;
  type: "version" | "comment" | "agent";
  title: string;
  desc: string;
  createdAt: string;
};

export default function ClawNotePro() {
  const [view, setView] = useState<View>("home");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("tree");
  const [aiTab, setAiTab] = useState<AiTab>("chat");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  // Desktop defaults to the labelled navigation panel. Icon-only navigation is
  // an explicit compact mode, not the first-run experience.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarLevel, setSidebarLevel] = useState<"root" | View>("root");
  const [moduleNavigationTarget, setModuleNavigationTarget] = useState<HTMLDivElement | null>(null);
  const [desktopNavigation, setDesktopNavigation] = useState(() => window.innerWidth >= 1000);
  const folderViews: View[] = ["docs", "bitable", "ai"];
  const moduleNavigationOpen = folderViews.includes(view) && sidebarLevel === view && !sidebarCollapsed;
  const documentNavigationOpen = view === "docs" && moduleNavigationOpen;
  const moduleLabel = view === "bitable" ? "多维表格" : view === "ai" ? "AI 助手" : "文档";
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1000px)");
    const update = () => setDesktopNavigation(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => { setSidebarLevel(["docs", "bitable", "ai"].includes(view) ? view : "root"); }, [view]);

  function openDocumentNavigation(target: View = "docs") {
    setView(target);
    setSidebarLevel(target);
    setSidebarCollapsed(false);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".cn-sidebar-back")?.focus());
  }

  function backToMainNavigation() {
    setSidebarLevel("root");
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.cn-primary-nav button[aria-label="${moduleLabel}"]`)?.focus());
  }

  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string, undo?: () => void) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }

  // 删除 = 移入回收站 + 可撤销 Toast
  function deleteDocWithUndo(id?: string) {
    const ids = store.deleteDoc(id);
    if (!ids.length) return;
    showToast(`已将 ${ids.length > 1 ? `${ids.length} 篇文档` : "文档"}移入回收站`, () => {
      ids.forEach((docId) => store.restoreDoc(docId));
      setToast(null);
    });
  }
  const [revealVersion, setRevealVersion] = useState(0);
  const lastRevealedSelection = useRef("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [recentDocIds, setRecentDocIds] = useState<string[]>([]);
  const [navigationReadyKey, setNavigationReadyKey] = useState("");
  const { dark, toggle: toggleTheme, glass, toggleGlass } = useTheme();
  const store = useWorkspaceState();
  const galleryWorkspace = useRef(store.workspace?.id);
  galleryWorkspace.current = store.workspace?.id;
  const activeDocs = store.activeDocs ?? store.docs.filter((doc) => !doc.isArchived);
  const docTree = useMemo(() => buildDocTree(activeDocs), [activeDocs]);
  const showSidebar = !sidebarCollapsed;

  const selectedAncestors = ancestorIds(activeDocs, store.selectedDocId);
  const selectedPathKey = Array.from(selectedAncestors).join("|");
  const selectedPathVisible = Array.from(selectedAncestors).every(id => expandedIds.has(id));
  function revealSelectedDocument() {
    store.setQuery(""); setSidebarTab("tree");
    setExpandedIds(current => new Set([...current, ...ancestorIds(activeDocs, store.selectedDocId)]));
    setRevealVersion(value => value + 1);
  }

  useEffect(() => { if (mobileTreeOpen) revealSelectedDocument(); }, [mobileTreeOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function createRootDoc() {
    setView("docs");
    void store.createDoc();
  }

  function openAiWorkspace() {
    setView("ai");
    setSidebarCollapsed(false);
  }

  function createChildDoc(parentId: string) {
    setView("docs");
    setExpandedIds((current) => new Set(current).add(parentId));
    void store.createDoc({ parentId });
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("doc") || params.get("view") === "assets") setView("docs");
    else if (["home", "docs", "bitable", "production", "calendar", "ai", "settings"].includes(params.get("view") || "")) setView(params.get("view") as View);
  }, []);

  useEffect(() => {
    if (!store.navigationStorageKey) return;
    let saved: ReturnType<typeof readNavigation>;
    try { saved = readNavigation(window.localStorage, store.navigationStorageKey); } catch { saved = { expanded: [], recent: [], selected: "", collapsed: false }; }
    // Restore other branches as saved, but always reveal the open document on entry.
    setExpandedIds(new Set([...saved.expanded, ...ancestorIds(activeDocs, store.selectedDocId)]));
    lastRevealedSelection.current = store.navigationStorageKey + ":" + store.selectedDocId + ":" + selectedPathKey;
    setRevealVersion(value => value + 1);
    setRecentDocIds(saved.recent); setSidebarCollapsed(saved.collapsed);
    setNavigationReadyKey(store.navigationStorageKey);
  }, [store.navigationStorageKey]);

  useEffect(() => {
    if (!store.navigationStorageKey || navigationReadyKey !== store.navigationStorageKey || store.loadState !== "ready") return;
    const key = store.navigationStorageKey + ":" + store.selectedDocId + ":" + selectedPathKey;
    if (lastRevealedSelection.current === key) return;
    lastRevealedSelection.current = key;
    setExpandedIds(current => new Set([...current, ...ancestorIds(activeDocs, store.selectedDocId)]));
    setRevealVersion(value => value + 1);
  }, [store.navigationStorageKey, navigationReadyKey, store.selectedDocId, selectedPathKey, store.loadState]);

  useEffect(() => {
    if (!store.navigationStorageKey || navigationReadyKey !== store.navigationStorageKey || store.loadState !== "ready") return;
    try { window.localStorage.setItem(store.navigationStorageKey, JSON.stringify({ expanded: Array.from(expandedIds), recent: recentDocIds, selected: store.selectedDocId, collapsed: sidebarCollapsed })); } catch { /* Navigation remains usable without storage. */ }
    const url = new URL(window.location.href);
    if (store.workspace) url.searchParams.set("workspace", store.workspace.id);
    if (view === "docs" && store.selectedDocId && !store.selectedDoc?.isLocalDraft) url.searchParams.set("doc", store.selectedDocId);
    else url.searchParams.delete("doc");
    if (view === "home") url.searchParams.delete("view"); else url.searchParams.set("view", view);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [store.navigationStorageKey, navigationReadyKey, expandedIds, recentDocIds, sidebarCollapsed, store.selectedDocId, store.loadState, view]);

  function selectDoc(id: string) {
    setView("docs");
    store.setQuery(""); setSidebarTab("tree");
    setExpandedIds(current => new Set([...current, ...ancestorIds(activeDocs, id)]));
    setRevealVersion(value => value + 1);
    store.setSelectedDocId(id);
    setRecentDocIds((ids) => {
      const next = [id, ...ids.filter((item) => item !== id)].slice(0, 8);
      return next;
    });
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="claw-product" data-view={view}>
      <a className="cn-skip-link" href="#workspace-content">跳转到内容</a>
      <div className="cn-workspace" data-collapsed={sidebarCollapsed}>
      <aside id="workspace-navigation" className="cn-sidebar" data-level={moduleNavigationOpen ? view : "root"} aria-label={moduleNavigationOpen ? `${moduleLabel}导航` : "工作空间导航"} onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        if (moduleNavigationOpen) backToMainNavigation();
        else { setSidebarCollapsed(true); requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".cn-collapse")?.focus()); }
      }}>
        <div className="cn-sidebar-brand">
          {moduleNavigationOpen ? <div className="cn-sidebar-heading">{view === "bitable" ? <Grid3x3 size={16} /> : view === "ai" ? <Bot size={16} /> : <FileText size={16} />}<span>{moduleLabel}</span></div> : <UIButton className="cn-brand" onClick={() => setView("home")} aria-label="ClawNote 主页">
            <span className="cn-brand-mark"><BookOpen size={19} strokeWidth={1.8} /></span>
            <span className="cn-brand-name">ClawNote<span title={store.workspace?.name}>{store.workspace?.name || "文档工作区"}</span></span>
          </UIButton>}
          {moduleNavigationOpen ? <UIButton className="cn-icon-button cn-sidebar-back" onClick={backToMainNavigation} aria-label="返回功能导航" title="返回功能导航" aria-controls="workspace-primary-navigation"><ArrowLeft size={16} /></UIButton> : <UIButton className="cn-icon-button cn-collapse" aria-controls="workspace-navigation" aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(!sidebarCollapsed)} aria-label={sidebarCollapsed ? "展开侧栏" : "收起侧栏"} title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}>
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </UIButton>}
        </div>
        <div className="cn-workspace-context" hidden={!showSidebar}>
          <label htmlFor="document-workspace">文档工作区</label>
          {store.workspaces.length > 1 ? <UISelect id="document-workspace" aria-label="文档工作区" value={store.workspace?.id ?? ""} disabled={store.loadState === "loading"} onChange={event => void store.switchWorkspace(event.target.value)}>{store.workspaces.map(item => <option key={item.id} value={item.id}>{item.name}{item.role === "GUEST" ? " · 只读" : ""}</option>)}</UISelect> : <strong title={store.workspace?.name}>{store.workspace?.name || "正在载入…"}</strong>}
          {store.environment && <span className="cn-environment-label">{store.environment}</span>}
          <span>{store.loadState === "ready" ? `${activeDocs.length} 篇文档${store.canWrite ? "" : " · 只读"}` : store.loadState === "loading" ? "正在加载目录…" : "目录未确认"}</span>
          {store.workspaceNotice && <p role="alert">{store.workspaceNotice}</p>}
        </div>
        <UIButton className="cn-sidebar-search" onClick={() => setPaletteOpen(true)} aria-label="搜索工作空间">
          <Search size={16} /><span>搜索工作空间</span><kbd>⌘ K</kbd>
        </UIButton>
        <nav id="workspace-primary-navigation" className="cn-primary-nav" aria-label="主要功能" hidden={moduleNavigationOpen}>
          {([
            { key: "home", label: "主页", icon: <Home />, count: undefined },
            { key: "docs", label: "文档", icon: <FileText />, count: store.loadState === "ready" ? activeDocs.length : "—" },
            { key: "bitable", label: "多维表格", icon: <Grid3x3 />, count: undefined },
            { key: "production", label: "生产记录", icon: <FolderTree />, count: undefined },
            { key: "calendar", label: "日历", icon: <CalendarDays />, count: undefined },
            { key: "ai", label: "AI 助手", icon: <Bot />, count: undefined },
          ] as const).map((item) => (
            <UIButton key={item.key} className="cn-nav-item" data-active={view === item.key} aria-current={view === item.key ? "page" : undefined} aria-label={item.label} title={sidebarCollapsed ? item.label : undefined} onClick={() => { if (folderViews.includes(item.key)) openDocumentNavigation(item.key); else setView(item.key); }}>
              {item.icon}<span>{item.label}</span>{item.count !== undefined && <small>{item.count}</small>}
            </UIButton>
          ))}
        </nav>
        <div className="cn-sidebar-divider" />
        <div className="cn-sidebar-context" hidden={!documentNavigationOpen}>
          <div className="cn-tree-search"><Search size={14} /><UIInput aria-label="筛选文档" value={store.query} onChange={(event) => store.setQuery(event.target.value)} placeholder="筛选目录…" /></div>
        <div className="cn-sidebar-detail">
          {(
            <DocsSidebar
              status={store.loadState}
              error={store.loadError}
              onRetry={store.retryLoad}
              readOnly={!store.canWrite}
              tab={sidebarTab}
              setTab={setSidebarTab}
              docs={docTree}
              flatDocs={store.filteredDocs}
              searchPending={store.searchPending}
              searchError={store.searchError}
              searchHasMore={store.searchHasMore}
              activeDocs={activeDocs}
              favoriteDocs={store.favoriteDocs ?? []}
              archivedDocs={store.archivedDocs ?? []}
              recentDocs={recentDocIds.map((id) => activeDocs.find((doc) => doc.id === id)).filter(Boolean) as Doc[]}
              searching={store.query.trim().length > 0}
              selectedDocId={store.selectedDocId}
              revealVersion={revealVersion}
              selectedPathVisible={selectedPathVisible}
              onRevealSelected={revealSelectedDocument}
              expandedIds={expandedIds}
              selectDoc={selectDoc}
              createRootDoc={createRootDoc}
              createChildDoc={createChildDoc}
              toggleExpanded={toggleExpanded}
              moveDoc={store.moveDoc}
              restoreDoc={store.restoreDoc}
              toggleFavorite={store.toggleFavorite}
              deleteDoc={deleteDocWithUndo}
              purgeDoc={store.purgeDoc}
              emptyTrash={store.emptyTrash}
            />
          )}

        </div>
        </div>
        <div ref={setModuleNavigationTarget} className="cn-module-navigation" hidden={!moduleNavigationOpen || view !== "bitable"} />
        {view === "ai" && <div className="cn-module-navigation" hidden={!moduleNavigationOpen}><AgentSidebar tab={aiTab} setTab={setAiTab} /></div>}
        <div className="cn-sidebar-footer">
          <div className="cn-sidebar-tools">
            <UIButton className="cn-icon-button" onClick={toggleTheme} aria-label={dark ? "浅色模式" : "深色模式"} title={dark ? "浅色模式" : "深色模式"}>{dark ? <Sun size={16} /> : <Moon size={16} />}</UIButton>
            <UIButton className="cn-icon-button" data-active={glass} onClick={toggleGlass} aria-label={glass ? "关闭玻璃质感" : "液体玻璃"} title="玻璃质感"><Droplets size={16} /></UIButton>
            <UIButton className="cn-icon-button" data-active={view === "settings"} onClick={() => setView("settings")} aria-label="设置" title="设置"><Settings size={16} /></UIButton>
          </div>
          <Link href="/account" className="cn-account"><span className="cn-account-avatar">C</span><span>我的工作空间<small>账户与偏好设置</small></span><ChevronRight size={14} /></Link>
        </div>
      </aside>

      <main id="workspace-content" className="cn-main" tabIndex={-1}>
        {(view === "home" || view === "docs") && store.loadState !== "ready" && <DirectoryStatus status={store.loadState} error={store.loadError} onRetry={store.retryLoad} />}
        {view === "home" && store.loadState === "ready" && (
          <WorkspaceHome
            docs={activeDocs}
            recentDocIds={recentDocIds}
            onOpenDoc={selectDoc}
            onCreateDoc={createRootDoc}
            onCreateWith={(input) => {
              setView("docs");
              void store.createDoc(input);
            }}
            onNavigate={setView}
            onSearch={() => setPaletteOpen(true)}
          />
        )}
        {view === "docs" && store.loadState === "ready" && sidebarTab === "trash" && <WorkspaceTrash docs={store.archivedDocs} onRestore={async (id) => { if (await store.restoreDoc(id)) showToast("文档已恢复"); }} />}
        {view === "docs" && store.selectedDoc?.contentLoaded !== false && store.documentLoadError && <p role="alert" className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">正文更新检查失败：{store.documentLoadError}。当前显示已读取版本，保存仍受版本冲突保护。<UIButton className="ml-2 underline" onClick={store.retryDocumentLoad}>重试检查</UIButton></p>}
        {view === "docs" && store.loadState === "ready" && sidebarTab !== "trash" && (
          store.selectedDoc?.contentLoaded === false ? <article className="cn-readonly-document" aria-busy={!store.documentLoadError}>
            <h1>{docDisplayTitle(store.selectedDoc)}</h1>
            <p role={store.documentLoadError ? "alert" : "status"}>{store.documentLoadError || "正在加载正文…"}</p>
            {store.documentLoadError && <UIButton className="cn-icon-button" onClick={store.retryDocumentLoad}>重试加载正文</UIButton>}
          </article> : !store.canWrite ? <article className="cn-readonly-document"><UIButton className="cn-icon-button" aria-label="打开文档目录" onClick={() => window.innerWidth < 1000 ? setMobileTreeOpen(true) : setSidebarCollapsed(value => !value)}><FolderTree size={16} /></UIButton><p>只读工作区</p><h1>{store.selectedDoc ? docDisplayTitle(store.selectedDoc) : "暂无文档"}</h1>{store.selectedDoc && <PublicDocumentRenderer html={store.selectedDoc.html} workspaceId={store.workspace?.id} />}</article> : <DocumentPanel
            doc={store.selectedDoc}
            workspaceId={store.workspace?.id}
            onOpenGalleryPage={async id => {
              const workspaceId = store.workspace?.id;
              if (!activeDocs.some(doc => doc.id === id)) await store.reloadDocs();
              if (galleryWorkspace.current === workspaceId) selectDoc(id);
            }}
            docs={activeDocs}
            updateDoc={store.updateDoc}
            saveState={store.saveState}
            saveError={store.saveError}
            onRetrySave={store.retrySave}
            autoFocusTitle={!!store.selectedDoc && (store.selectedDoc.clientKey ?? store.selectedDoc.id) === store.lastCreatedKey}
            onTitleFocused={store.clearLastCreated}
            onToggleNavigation={() => { if (window.innerWidth < 1000) setMobileTreeOpen(true); else if (!documentNavigationOpen) openDocumentNavigation(); else setSidebarCollapsed(true); }}
            deleteDoc={deleteDocWithUndo}
            createChild={() => store.selectedDoc && createChildDoc(store.selectedDoc.id)}
            duplicateDoc={() => store.selectedDoc && void store.duplicateDoc(store.selectedDoc.id)}
            toggleFavorite={() => store.selectedDoc && store.toggleFavorite(store.selectedDoc.id)}
            onRestored={() => void store.reloadSelectedDoc()}
          />
        )}
        {view === "production" && <ProductionApp onDocumentsChanged={store.reloadDocs} onOpenDocument={(id) => { void store.reloadDocs().then(() => { store.setSelectedDocId(id); setView("docs"); }); }} />}
        {view === "calendar" && <CalendarApp />}
        {view === "bitable" && <BitableApp navigationTarget={desktopNavigation ? moduleNavigationTarget : null} />}
        {view === "ai" && (
          <div className="cn-ai-workspace flex h-full min-h-0 flex-col">
            <header className="cn-topbar"><div className="cn-breadcrumb"><Bot size={15} /><strong>AI 助手</strong><ChevronRight size={13} /><span>{AI_TABS.find((item) => item.key === aiTab)?.label}</span></div><span className="cn-header-caption">读写有记录，操作可撤销</span></header>
            <MobileAgentNav tab={aiTab} setTab={setAiTab} />
            <div className="min-h-0 flex-1 overflow-y-auto">
              {aiTab === "chat" ? (
                <AgentChat
                  onOpenDoc={async (id) => {
                    if (!activeDocs.some((doc) => doc.id === id)) await store.reloadDocs();
                    selectDoc(id);
                  }}
                />
              ) : aiTab === "config" ? (
                <AiConfigPanel />
              ) : aiTab === "skills" ? (
                <AgentSkillPanel />
              ) : (
                <AiAccessPanel tab={aiTab} memories={store.memories} reviewMemory={store.reviewMemory} />
              )}
            </div>
          </div>
        )}
        {view === "settings" && <SettingsPanel workspaceName={store.workspace?.name} />}
      </main>
      </div>

      {paletteOpen && (
        <CommandPalette
          docs={activeDocs} workspaceId={store.workspace?.id}
          onClose={() => setPaletteOpen(false)}
          onSelectDoc={(id) => {
            selectDoc(id);
            setPaletteOpen(false);
          }}
          onCreate={() => {
            createRootDoc();
            setPaletteOpen(false);
          }}
          onNavigate={(v) => {
            if (v === "ai") openAiWorkspace();
            else setView(v);
            setPaletteOpen(false);
          }}
        />
      )}

      {/* Mobile document tree opens from the persistent toolbar. */}
      {mobileTreeOpen && (
        <MobileTreeDrawer onClose={() => setMobileTreeOpen(false)}>
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h1 className="text-sm font-semibold leading-5">ClawNote</h1>
              <p className="text-xs text-slate-500">{store.workspace?.name || "文档目录"} · {store.loadState === "ready" ? `${activeDocs.length} 篇` : "目录未确认"}</p>
              {store.environment && <p className="text-xs text-slate-500">{store.environment}</p>}
            </div>
            <div className="flex items-center gap-1">
              <UIButton disabled={!store.canWrite || store.loadState !== "ready"} onClick={createRootDoc} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200" title="新建文档">
                <Plus className="h-4 w-4" />
              </UIButton>
              <UIButton onClick={() => setMobileTreeOpen(false)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200" title="关闭">
                <X className="h-4 w-4" />
              </UIButton>
            </div>
          </div>
          <div className="px-3 pt-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
              <Search className="h-4 w-4 text-slate-400" />
              <UIInput
                value={store.query}
                onChange={(event) => store.setQuery(event.target.value)}
                placeholder="搜索标题、正文、标签"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-3">
            <DocsSidebar
              status={store.loadState}
              error={store.loadError}
              onRetry={store.retryLoad}
              readOnly={!store.canWrite}
              tab={sidebarTab}
              setTab={setSidebarTab}
              docs={docTree}
              flatDocs={store.filteredDocs}
              searchPending={store.searchPending}
              searchError={store.searchError}
              searchHasMore={store.searchHasMore}
              activeDocs={activeDocs}
              favoriteDocs={store.favoriteDocs ?? []}
              archivedDocs={store.archivedDocs ?? []}
              recentDocs={recentDocIds.map((id) => activeDocs.find((doc) => doc.id === id)).filter(Boolean) as Doc[]}
              searching={store.query.trim().length > 0}
              selectedDocId={store.selectedDocId}
              revealVersion={revealVersion}
              selectedPathVisible={selectedPathVisible}
              onRevealSelected={revealSelectedDocument}
              expandedIds={expandedIds}
              selectDoc={(id) => {
                selectDoc(id);
                setMobileTreeOpen(false);
              }}
              createRootDoc={createRootDoc}
              createChildDoc={createChildDoc}
              toggleExpanded={toggleExpanded}
              moveDoc={store.moveDoc}
              restoreDoc={store.restoreDoc}
              toggleFavorite={store.toggleFavorite}
              deleteDoc={deleteDocWithUndo}
              purgeDoc={store.purgeDoc}
              emptyTrash={store.emptyTrash}
            />
          </div>
        </MobileTreeDrawer>
      )}

      <nav aria-label="移动端导航" className="cn-mobile-nav fixed inset-x-0 bottom-0 z-40 flex h-14 items-stretch border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        <MobileTab active={view === "home"} onClick={() => setView("home")} icon={<Home />} label="主页" />
        <MobileTab active={view === "docs"} onClick={() => setView("docs")} icon={<FileText />} label="文档" />
        <MobileTab active={view === "bitable"} onClick={() => setView("bitable")} icon={<Grid3x3 />} label="表格" />
        <MobileTab active={view === "production"} onClick={() => setView("production")} icon={<FolderTree />} label="生产" />
        <MobileTab active={view === "calendar"} onClick={() => setView("calendar")} icon={<CalendarDays />} label="日历" />
        <MobileTab active={view === "ai"} onClick={openAiWorkspace} icon={<Bot />} label="AI" />
      </nav>

      {/* 操作反馈 Toast（删除可撤销等） */}
      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-20 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-2xl lg:bottom-6">
          <span>{toast.message}</span>
          {toast.undo && (
            <UIButton onClick={toast.undo} className="rounded-md px-2 py-0.5 font-medium text-amber-300 hover:bg-white/10">
              撤销
            </UIButton>
          )}
          <UIButton onClick={() => setToast(null)} className="rounded-md p-0.5 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </UIButton>
        </div>
      )}
    </div>
  );
}

function cleanExcerpt(raw: string): string {
  const text = (raw || "").trim();
  if (/\{[^}]*:[^}]*\}/.test(text) && /\b(?:font-family|font-size|margin|padding|background|color|display)\s*:/i.test(text)) return "";
  return text;
}

function MobileTreeDrawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width="min(280px,calc(100vw - 48px))" maxHeight="100dvh" position={{start:0,top:0,bottom:0}} padding={0} aria-label="页面树"><div className="cn-mobile-tree-content">{children}</div></Dialog>;

}

function MobileTab({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <UIButton
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] [&_svg]:h-5 [&_svg]:w-5",
        active ? "text-slate-950" : "text-slate-400",
      )}
    >
      {icon}
      {label}
    </UIButton>
  );
}

function DirectoryStatus({ status, error, onRetry }: { status: string; error: string; onRetry: () => unknown }) {
  return <div className="cn-directory-status" role={status === "loading" ? "status" : "alert"}>
    <strong>{status === "loading" ? "正在加载文档目录…" : status === "forbidden" ? "无法访问这个文档工作区" : "文档目录加载失败"}</strong>
    {status !== "loading" && <><p>{error}</p><p>未将请求失败当作空文档库。请检查连接或使用有权限的账户。</p><UIButton onClick={() => void onRetry()}>重试加载</UIButton></>}
  </div>;
}

function DocsSidebar({
  status = "ready", error = "", onRetry = () => {}, readOnly = false,
  revealVersion = 0, selectedPathVisible = true, onRevealSelected,
  searchPending = false, searchError = "", searchHasMore = false,
  tab,
  setTab,
  docs,
  flatDocs,
  activeDocs,
  favoriteDocs,
  archivedDocs,
  recentDocs,
  searching,
  selectedDocId,
  expandedIds,
  selectDoc,
  createRootDoc,
  createChildDoc,
  toggleExpanded,
  moveDoc,
  restoreDoc,
  toggleFavorite,
  deleteDoc,
  purgeDoc,
  emptyTrash,
}: {
  status?: string; error?: string; onRetry?: () => unknown; readOnly?: boolean;
  revealVersion?: number; selectedPathVisible?: boolean; onRevealSelected?: () => void;
  searchPending?: boolean; searchError?: string; searchHasMore?: boolean;
  tab: SidebarTab;
  setTab: (tab: SidebarTab) => void;
  docs: PageNode[];
  flatDocs: Doc[];
  activeDocs: Doc[];
  favoriteDocs: Doc[];
  archivedDocs: Doc[];
  recentDocs: Doc[];
  searching: boolean;
  selectedDocId: string;
  expandedIds: Set<string>;
  selectDoc: (id: string) => void;
  createRootDoc: () => void;
  createChildDoc: (parentId: string) => void;
  toggleExpanded: (id: string) => void;
  moveDoc: (id: string, parentId: string | null) => void;
  restoreDoc: (id: string) => void;
  toggleFavorite: (id: string) => void;
  deleteDoc: (id: string) => void;
  purgeDoc: (id: string) => void;
  emptyTrash: () => void;
}) {
  const navigationRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (status !== "ready" || searching || tab !== "tree" || !selectedPathVisible || typeof window === "undefined") return;
    function reveal() {
        const root = navigationRef.current;
        const row = root?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"] > .cn-tree-row');
        if (!row || !root) return;
        let scroller = row.parentElement;
        while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(window.getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
        if (!scroller) return;
        const viewport = scroller.getBoundingClientRect(), item = row.getBoundingClientRect();
        const next = directoryRevealOffset(scroller.scrollTop, viewport.top, viewport.bottom, item.top, item.bottom);
        if (Math.abs(next - scroller.scrollTop) > 1) scroller.scrollTop = next;
    }
    reveal();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reveal) : null;
    if (navigationRef.current) observer?.observe(navigationRef.current);
    window.addEventListener("resize", reveal);
    return () => { observer?.disconnect(); window.removeEventListener("resize", reveal); };
  }, [status, tab, searching, selectedDocId, selectedPathVisible, revealVersion]);
  const treeActions = <div className="flex items-center gap-1"><UIButton type="button" onClick={onRevealSelected} disabled={!selectedDocId} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200" title="定位当前文档" aria-label="定位当前文档"><LocateFixed className="h-4 w-4" /></UIButton><UIButton onClick={createRootDoc} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200" disabled={readOnly} title="新建根页面"><FilePlus2 className="h-4 w-4" /></UIButton></div>;
  if (status !== "ready") return <DirectoryStatus status={status} error={error} onRetry={onRetry} />;
  if (searching) {
    return (
      <SidebarSection
        title="搜索结果"
        action={<UIButton onClick={createRootDoc} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200" disabled={readOnly} title="新建文档"><FilePlus2 className="h-4 w-4" /></UIButton>}
      >
        <SearchGroup title="标题或内容匹配" docs={flatDocs} selectedDocId={selectedDocId} onSelect={selectDoc} />
        {searchPending && <p role="status" className="px-2 py-2 text-xs text-slate-500">正在搜索正文…</p>}
        {searchError && <p role="alert" className="px-2 py-2 text-xs text-rose-600">{searchError}</p>}
        {searchHasMore && <p className="px-2 py-2 text-xs text-slate-500">显示前200条匹配，请缩小关键词范围。</p>}
        {!searchPending && !searchError && flatDocs.length === 0 && <EmptyState>没有找到相关文档</EmptyState>}
      </SidebarSection>
    );
  }

  return (
    <div ref={navigationRef} className="cn-document-navigation" data-read-only={readOnly} data-current-path={selectedPathVisible ? "visible" : "collapsed"}>
      <div role="tablist" aria-label="页面分组" className="mb-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
        {(() => {
          const tabs: [SidebarTab, string][] = [
            ["tree", "目录"],
            ["recent", "最近"],
            ["favorites", "收藏"],
            ["trash", "回收"],
          ];
          return tabs.map(([key, label], i) => (
            <UIButton
              key={key}
              role="tab"
              aria-selected={tab === key}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => setTab(key)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                event.preventDefault();
                const dir = event.key === "ArrowRight" ? 1 : -1;
                const next = tabs[(i + dir + tabs.length) % tabs.length];
                setTab(next[0]);
                const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                buttons?.[(i + dir + tabs.length) % tabs.length]?.focus();
              }}
              className={cn(
                "inline-flex h-8 items-center justify-center rounded-md px-2 text-xs text-slate-500 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                tab === key && "bg-white text-slate-950 shadow-sm",
              )}
            >
              {label}
            </UIButton>
          ));
        })()}
      </div>

      {tab === "tree" && (
        <SidebarSection
          title="页面树"
          action={treeActions}
        >
          <div
            role="tree" aria-label="文档目录"
            className="rounded-lg border border-dashed border-transparent"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const id = event.dataTransfer.getData("text/plain");
              if (id) moveDoc(id, null);
            }}
          >
            {docs.map((doc) => (
              <DocTreeItem
                key={doc.id}
                node={doc}
                level={0}
                selectedDocId={selectedDocId}
                expandedIds={expandedIds}
                selectDoc={selectDoc}
                createChildDoc={createChildDoc}
                toggleExpanded={toggleExpanded}
                moveDoc={moveDoc}
                toggleFavorite={toggleFavorite}
                deleteDoc={deleteDoc}
              />
            ))}
          </div>
          {activeDocs.length === 0 && <EmptyState>暂无文档</EmptyState>}
        </SidebarSection>
      )}

      {tab === "recent" && (
        <SidebarSection title="最近访问">
          <DocList docs={recentDocs.length ? recentDocs : activeDocs.slice(0, 8)} selectedDocId={selectedDocId} onSelect={selectDoc} />
        </SidebarSection>
      )}

      {tab === "favorites" && (
        <SidebarSection title="收藏">
          <DocList docs={favoriteDocs} selectedDocId={selectedDocId} onSelect={selectDoc} />
          {favoriteDocs.length === 0 && <EmptyState>还没有收藏页面</EmptyState>}
        </SidebarSection>
      )}

      {tab === "trash" && (
        <SidebarSection
          title="回收站"
          action={
            archivedDocs.length > 0 ? (
              <UIButton
                onClick={async () => {
                  if (
                    await confirm({
                      title: "清空回收站",
                      body: `彻底删除回收站里的 ${archivedDocs.length} 篇文档？此操作不可恢复。`,
                      danger: true,
                      confirmText: "彻底删除",
                    })
                  )
                    emptyTrash();
                }}
                className="rounded-md px-2 py-1 text-xs text-red-500 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
              >
                清空
              </UIButton>
            ) : undefined
          }
        >
          <div className="space-y-1">
            {archivedDocs.map((doc) => (
              <div key={doc.id} className="group flex min-h-8 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-slate-500 hover:bg-slate-100">
                <PageIcon icon={doc.icon} muted />
                <span className="min-w-0 flex-1 truncate" title={docDisplayTitle(doc)}>{docDisplayTitle(doc)}</span>
                <UIButton onClick={() => restoreDoc(doc.id)} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-white hover:text-slate-700 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 [@media(hover:none)]:opacity-100" title="恢复" aria-label="恢复">
                  <RotateCcw className="h-3.5 w-3.5" />
                </UIButton>
                <UIButton
                  onClick={async () => {
                    if (
                      await confirm({
                        title: "彻底删除",
                        body: `彻底删除「${docDisplayTitle(doc)}」？此操作不可恢复。`,
                        danger: true,
                        confirmText: "彻底删除",
                      })
                    )
                      purgeDoc(doc.id);
                  }}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 [@media(hover:none)]:opacity-100"
                  title="彻底删除"
                  aria-label="彻底删除"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </UIButton>
              </div>
            ))}
          </div>
          {archivedDocs.length === 0 && <EmptyState>回收站为空</EmptyState>}
        </SidebarSection>
      )}
    </div>
  );
}

function DocTreeItem({
  node,
  level,
  selectedDocId,
  expandedIds,
  selectDoc,
  createChildDoc,
  toggleExpanded,
  moveDoc,
  toggleFavorite,
  deleteDoc,
}: {
  node: PageNode;
  level: number;
  selectedDocId: string;
  expandedIds: Set<string>;
  selectDoc: (id: string) => void;
  createChildDoc: (parentId: string) => void;
  toggleExpanded: (id: string) => void;
  moveDoc: (id: string, parentId: string | null) => void;
  toggleFavorite: (id: string) => void;
  deleteDoc: (id: string) => void;
}) {
  const expanded = expandedIds.has(node.id);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div role="treeitem" data-document-id={node.id} aria-level={level + 1} aria-label={docDisplayTitle(node)} aria-selected={node.id === selectedDocId} aria-expanded={node.children.length ? expanded : undefined}>
      <div
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", node.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          if (!dragOver) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          const draggedId = event.dataTransfer.getData("text/plain");
          if (draggedId && draggedId !== node.id) moveDoc(draggedId, node.id);
        }}
        className={cn(
          "cn-tree-row group flex min-h-8 items-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100",
          node.id === selectedDocId && "bg-slate-200 text-slate-950",
          dragOver && "bg-blue-50 ring-2 ring-inset ring-blue-400",
        )}
        style={{ paddingLeft: `${level * 14}px` }}
      >
        <UIButton
          onClick={() => node.children.length > 0 && toggleExpanded(node.id)}
          disabled={node.children.length === 0}
          tabIndex={node.children.length === 0 ? -1 : undefined}
          className="ml-1 flex h-7 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-white hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 disabled:pointer-events-none"
          title={node.children.length === 0 ? undefined : expanded ? "收起" : "展开"}
          aria-expanded={node.children.length ? expanded : undefined}
          aria-label={node.children.length === 0 ? undefined : `${expanded ? "收起" : "展开"} ${docDisplayTitle(node)} 的子页面`}
        >
          {node.children.length > 0 ? (
            expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <span className="h-3.5 w-3.5" />
          )}
        </UIButton>
        <UIButton aria-current={node.id === selectedDocId ? "page" : undefined} title={docDisplayTitle(node)} onKeyDown={event => {
          if (event.key === "ArrowRight" && node.children.length && !expanded) { event.preventDefault(); toggleExpanded(node.id); }
          if (event.key === "ArrowLeft" && node.children.length && expanded) { event.preventDefault(); toggleExpanded(node.id); }
        }} onClick={() => selectDoc(node.id)} className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-1">
          <PageIcon icon={node.icon} muted={node.id !== selectedDocId} />
          <span className="flex-1 truncate">{docDisplayTitle(node)}</span>
        </UIButton>
        <UIButton
          onClick={() => toggleFavorite(node.id)}
          title={node.isFavorite ? "取消收藏" : "收藏"}
          aria-label={node.isFavorite ? "取消收藏" : "收藏"}
          className={cn("inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-white hover:text-amber-500 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 [@media(hover:none)]:opacity-100", node.isFavorite && "opacity-100 text-amber-500")}
        >
          <Star className={cn("h-3.5 w-3.5", node.isFavorite && "fill-current")} />
        </UIButton>
        <UIButton
          onClick={() => createChildDoc(node.id)}
          title="新建子页面"
          aria-label="新建子页面"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-white hover:text-slate-950 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 [@media(hover:none)]:opacity-100"
        >
          <Plus className="h-3.5 w-3.5" />
        </UIButton>
        <UIButton
          onClick={(event) => {
            event.stopPropagation();
            deleteDoc(node.id);
          }}
          title="移到回收站"
          aria-label="移到回收站"
          className="mr-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-white hover:text-red-500 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 [@media(hover:none)]:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </UIButton>
      </div>
      {expanded && <div role="group">{node.children.map((child) => (
        <DocTreeItem
          key={child.id}
          node={child}
          level={level + 1}
          selectedDocId={selectedDocId}
          expandedIds={expandedIds}
          selectDoc={selectDoc}
          createChildDoc={createChildDoc}
          toggleExpanded={toggleExpanded}
          moveDoc={moveDoc}
          toggleFavorite={toggleFavorite}
          deleteDoc={deleteDoc}
        />
      ))}</div>}
    </div>
  );
}

function SidebarSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="cn-doc-section">
      <div className="cn-doc-section-header mb-2 flex items-center justify-between px-2 text-xs font-medium text-slate-500">
        <span>{title}</span>
        {action}
      </div>
      <div className="cn-doc-section-body">{children}</div>
    </section>
  );
}

function SearchGroup({ title, docs, selectedDocId, onSelect }: { title: string; docs: Doc[]; selectedDocId: string; onSelect: (id: string) => void }) {
  if (docs.length === 0) return null;
  return (
    <div className="mb-3">
      <div className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">{title}</div>
      <DocList docs={docs} selectedDocId={selectedDocId} onSelect={onSelect} />
    </div>
  );
}

function DocList({ docs, selectedDocId, onSelect }: { docs: Doc[]; selectedDocId: string; onSelect: (id: string) => void }) {
  return (
    <div className="space-y-1">
      {docs.map((doc) => (
        <UIButton
          key={doc.id}
          onClick={() => onSelect(doc.id)}
          className={cn(
            "flex min-h-8 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-1",
            doc.id === selectedDocId && "bg-slate-200 text-slate-950"
          )}
        >
          <PageIcon icon={doc.icon} muted={doc.id !== selectedDocId} />
          <span className="flex-1 truncate">{docDisplayTitle(doc)}</span>
        </UIButton>
      ))}
    </div>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center text-sm text-slate-400">{children}</div>;
}

type PaletteCommand = {
  id: string;
  group: "操作" | "前往" | "页面";
  label: string;
  sub?: string;
  icon: ReactNode;
  keywords: string;
  run: () => void;
};

function CommandPalette({
  docs, workspaceId,
  onClose,
  onSelectDoc,
  onCreate,
  onNavigate,
}: {
  docs: Doc[]; workspaceId?: string;
  onClose: () => void;
  onSelectDoc: (id: string) => void;
  onCreate: () => void;
  onNavigate: (view: View) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const listboxId = "claw-palette-listbox";
  const documentSearch = useDocumentSearch(docs, query, workspaceId);

  const commands = useMemo<PaletteCommand[]>(() => {
    const actions: PaletteCommand[] = [
      { id: "new", group: "操作", label: "新建文档", sub: "立即开始写作", icon: <FilePlus2 className="h-4 w-4" />, keywords: "new doc 新建 创建", run: onCreate },
      { id: "go-docs", group: "前往", label: "文档", icon: <FileText className="h-4 w-4" />, keywords: "docs 文档 page", run: () => onNavigate("docs") },
      { id: "go-cal", group: "前往", label: "日历", icon: <CalendarDays className="h-4 w-4" />, keywords: "calendar 日历 日程", run: () => onNavigate("calendar") },
      { id: "go-production", group: "前往", label: "生产记录", icon: <FolderTree className="h-4 w-4" />, keywords: "production stage 生产 阶段", run: () => onNavigate("production") },
      { id: "go-bit", group: "前往", label: "多维表格", icon: <Grid3x3 className="h-4 w-4" />, keywords: "bitable table 表格 多维", run: () => onNavigate("bitable") },
      { id: "go-ai", group: "前往", label: "AI 助手", icon: <Bot className="h-4 w-4" />, keywords: "ai chat 助手 对话", run: () => onNavigate("ai") },
      { id: "go-set", group: "前往", label: "设置", icon: <Settings className="h-4 w-4" />, keywords: "settings 设置", run: () => onNavigate("settings") },
    ];
    const q = query.trim().toLowerCase();
    const docCmds: PaletteCommand[] = documentSearch.documents
      .slice(0, q ? 8 : 5)
      .map((doc) => ({
        id: `doc-${doc.id}`,
        group: "页面",
        label: docDisplayTitle(doc),
        sub: cleanExcerpt(doc.summary),
        icon: <PageIcon icon={doc.icon} size="md" />,
        keywords: `${doc.title} ${doc.text}`,
        run: () => onSelectDoc(doc.id),
      }));
    const filteredActions = q ? actions.filter((a) => `${a.label} ${a.keywords}`.toLowerCase().includes(q)) : actions;
    return [...filteredActions, ...docCmds];
  }, [query, documentSearch.documents, onCreate, onNavigate, onSelectDoc]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelectorAll("[data-cmd]")[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((i) => Math.min(i + 1, commands.length - 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
      } else if (event.key === "Enter") {
        event.preventDefault();
        commands[active]?.run();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commands, active]);

  const groups: PaletteCommand["group"][] = ["操作", "前往", "页面"];

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={560} padding={0} aria-label="命令面板">
      <div
        ref={dialogRef}
        className="cn-command-content"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
          <Search className="h-5 w-5 text-slate-400" />
          <UIInput
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            role="combobox"
            aria-expanded
            aria-controls={listboxId}
            aria-activedescendant={commands[active] ? `claw-cmd-${commands[active].id}` : undefined}
            aria-label="搜索文档或命令"
            placeholder="搜索文档，或输入命令：新建、日历、表格…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          <kbd className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-400">ESC</kbd>
        </div>
        {documentSearch.pending && <p role="status" className="px-4 py-2 text-xs text-slate-500">正在搜索正文…</p>}
        {documentSearch.error && <p role="alert" className="px-4 py-2 text-xs text-rose-600">{documentSearch.error}</p>}
        <div ref={listRef} id={listboxId} role="listbox" aria-label="命令与页面" className="max-h-[420px] overflow-y-auto p-2">
          {groups.map((group) => {
            const items = commands.filter((c) => c.group === group);
            if (!items.length) return null;
            return (
              <div key={group} className="mb-1.5 last:mb-0">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">{group}</div>
                {items.map((cmd) => {
                  const idx = commands.indexOf(cmd);
                  return (
                    <UIButton
                      key={cmd.id}
                      id={`claw-cmd-${cmd.id}`}
                      data-cmd
                      role="option"
                      aria-selected={idx === active}
                      onMouseEnter={() => setActive(idx)}
                      onClick={cmd.run}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm",
                        idx === active ? "bg-slate-100 text-slate-950" : "hover:bg-slate-50",
                      )}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">{cmd.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{cmd.label}</span>
                        {cmd.sub && <span className="block truncate text-xs text-slate-500">{cmd.sub}</span>}
                      </span>
                    </UIButton>
                  );
                })}
              </div>
            );
          })}
          {commands.length === 0 && <EmptyState>没有匹配的命令或页面</EmptyState>}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-400">
          <span>↑↓ 选择 · Enter 执行</span>
          <span>⌘K 随时唤起</span>
        </div>
      </div>
    </Dialog>
  );
}

function AgentSidebar({ tab, setTab }: { tab: AiTab; setTab: (t: AiTab) => void }) {
  return (
    <div className="cn-agent-nav px-1 py-1">
      <div className="space-y-0.5">
        {AI_TABS.map((item) => (
          <UIButton
            key={item.key}
            onClick={() => setTab(item.key)}
            aria-current={tab === item.key ? "page" : undefined}
            className={cn(
              "flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-1",
              tab === item.key && "bg-slate-200 text-slate-950",
            )}
          >
            <span className="cn-agent-nav-copy">
              <span className="cn-agent-nav-title">{item.label}</span>
              <span className="cn-agent-nav-description">{item.desc}</span>
            </span>
          </UIButton>
        ))}
      </div>
      <Link
        href="/tokens"
        className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-600 hover:bg-white"
      >
        <span className="flex items-center gap-2"><KeyRound className="h-4 w-4" /> 管理 Token</span>
        <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
      </Link>
    </div>
  );
}

function MobileAgentNav({ tab, setTab }: { tab: AiTab; setTab: (tab: AiTab) => void }) {
  return (
    <nav aria-label="AI 工作区" className="shrink-0 overflow-x-auto border-b border-slate-200 bg-white/95 px-2 py-2 backdrop-blur lg:hidden">
      <div className="flex min-w-max items-center gap-1">
        {AI_TABS.map((item) => (
          <UIButton
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            aria-current={tab === item.key ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
              tab === item.key && "bg-slate-900 text-white hover:bg-slate-900 hover:text-white",
            )}
          >
            {item.label}
          </UIButton>
        ))}
      </div>
    </nav>
  );
}

function AiAccessPanel({ tab, memories, reviewMemory }: { tab: AiTab; memories: Memory[]; reviewMemory: (id: string, status: Memory["status"]) => void }) {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [mutations, setMutations] = useState<AgentMutation[]>([]);

  useEffect(() => {
    void fetch("/api/activity").then((res) => res.json()).then((data) => setActivity(data.items ?? [])).catch(() => setActivity([]));
    void fetch("/api/agent/mutations").then((res) => res.json()).then((data) => setMutations(data.mutations ?? [])).catch(() => setMutations([]));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-8 py-9">
      {tab === "overview" && (
        <>
          <div className="mb-6 flex items-start justify-between gap-6">
            <div>
              <h1 className="text-2xl font-bold">接入概览</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">外部 CLI / Agent 通过 Token、审计日志、Mutation Queue 和 Memory 审核链路接入；所有写入都可审计、可回滚。</p>
            </div>
            <Link href="/tokens" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm text-white hover:bg-slate-800">
              管理 Token <ExternalLink className="h-4 w-4" />
            </Link>
          </div>

          <div className="mb-8 grid gap-4 lg:grid-cols-3">
            <CapabilityCard icon={<Database />} title="文档即 API" desc="页面、块、数据库、评论和版本都提供稳定接口。" />
            <CapabilityCard icon={<ShieldCheck />} title="可审计写入" desc="Agent 写入先进入提案和日志，可接受、拒绝、回滚。" />
            <CapabilityCard icon={<Network />} title="知识自动成网" desc="Memory、双链、标签和搜索索引共同沉淀长期知识。" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-center gap-2 font-semibold"><Database className="h-4 w-4 text-slate-700" />Agent API 面</div>
              <div className="grid gap-2 text-sm text-slate-600 md:grid-cols-2">
                <Endpoint method="GET" path="/api/blocks/:documentId" desc="读取页面块树" />
                <Endpoint method="POST" path="/api/blocks/:documentId" desc="插入块" />
                <Endpoint method="POST" path="/api/pages/:id/move" desc="移动页面" />
                <Endpoint method="GET" path="/api/activity" desc="审计日志" />
                <Endpoint method="POST" path="/api/agent/mutations" desc="创建变更提案" />
                <Endpoint method="PUT" path="/api/share/:documentId" desc="发布与分享设置" />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="font-semibold">Mutation Queue</div>
                <span className="rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-700">{mutations.length} 条</span>
              </div>
              <div className="space-y-2">
                {mutations.slice(0, 5).map((item) => (
                  <div key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="font-medium">{item.agentName}</div>
                    <div className="mt-1 text-xs text-slate-500">{item.status} · {formatDateTime(item.createdAt)}</div>
                  </div>
                ))}
                {mutations.length === 0 && <EmptyState>暂无 Agent 变更提案</EmptyState>}
              </div>
            </section>
          </div>
        </>
      )}

      {tab === "memory" && (
        <section>
          <div className="mb-4">
            <h1 className="text-2xl font-bold">Memory 审核</h1>
            <p className="mt-1 text-sm text-slate-500">外部 Agent 写入的长期记忆默认进入待审核列表，确认后才进入知识网络。</p>
          </div>
          <MemoryBoard memories={memories} reviewMemory={reviewMemory} />
        </section>
      )}

      {tab === "activity" && (
        <section>
          <div className="mb-4">
            <h1 className="text-2xl font-bold">活动日志</h1>
            <p className="mt-1 text-sm text-slate-500">版本、评论和 Agent 运行统一记录。</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="space-y-3">
              {activity.slice(0, 20).map((item) => (
                <div key={item.id} className="flex gap-3 text-sm">
                  <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    {item.type === "version" ? <Clock3 className="h-4 w-4" /> : item.type === "comment" ? <FileText className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.title}</div>
                    <div className="truncate text-xs text-slate-500">{item.desc}</div>
                  </div>
                </div>
              ))}
              {activity.length === 0 && <EmptyState>暂无活动</EmptyState>}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function CapabilityCard({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 [&_svg]:h-5 [&_svg]:w-5">{icon}</div>
      <div className="font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p>
    </section>
  );
}

function Endpoint({ method, path, desc }: { method: string; path: string; desc: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <code className="text-xs font-semibold text-slate-800">{method} {path}</code>
      <div className="mt-1 text-xs text-slate-500">{desc}</div>
    </div>
  );
}

function MemoryBoard({ memories, reviewMemory }: { memories: Memory[]; reviewMemory: (id: string, status: Memory["status"]) => void }) {
  const statuses: Array<{ key: Memory["status"]; label: string }> = [
    { key: "pending", label: "待审核" },
    { key: "accepted", label: "已接受" },
    { key: "rejected", label: "已拒绝" },
    { key: "archived", label: "已归档" },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {statuses.map((status) => {
        const items = memories.filter((memory) => memory.status === status.key);
        return (
          <section key={status.key} className="min-h-48 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{status.label}</h3>
              <span className="text-xs text-slate-500">{items.length}</span>
            </div>
            <div className="space-y-2">
              {items.slice(0, 3).map((memory) => (
                <div key={memory.id} className="rounded-xl bg-white p-3 text-sm shadow-sm">
                  <p className="line-clamp-3 leading-6 text-slate-700">{memory.content}</p>
                  <div className="mt-2 text-xs text-slate-500">置信度 {Math.round(memory.confidence * 100)}%</div>
                  {status.key === "pending" && (
                    <div className="mt-3 flex gap-2">
                      <UIButton onClick={() => reviewMemory(memory.id, "accepted")} className="rounded-lg bg-emerald-500 p-1.5 text-white" title="接受">
                        <Check className="h-4 w-4" />
                      </UIButton>
                      <UIButton onClick={() => reviewMemory(memory.id, "rejected")} className="rounded-lg bg-red-500 p-1.5 text-white" title="拒绝">
                        <X className="h-4 w-4" />
                      </UIButton>
                    </div>
                  )}
                </div>
              ))}
              {items.length === 0 && <EmptyState>暂无数据</EmptyState>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

type Appearance = { blur: number; alpha: number; radius: number };
const APPEARANCE_DEFAULT: Appearance = { blur: 16, alpha: 0.58, radius: 8 };

function SettingsPanel({ workspaceName }: { workspaceName?: string }) {
  const { dark, toggle: toggleTheme, glass, toggleGlass } = useTheme();
  const [appr, setAppr] = useState<Appearance>(APPEARANCE_DEFAULT);

  useEffect(() => {
    try {
      const a = JSON.parse(localStorage.getItem("clawnote.astryx.appearance") || "{}");
      setAppr((p) => ({ ...p, ...a }));
    } catch {
      /* ignore */
    }
  }, []);

  function applyAppearance(next: Appearance) {
    setAppr(next);
    const s = document.documentElement.style;
    s.setProperty("--cn-user-glass-blur", `${next.blur}px`);
    s.setProperty("--cn-user-glass-alpha", String(next.alpha));
    s.setProperty("--cn-user-control-radius", `${next.radius}px`);
    s.setProperty("--glass-blur", `${next.blur}px`);
    s.setProperty("--glass-alpha", String(next.alpha));
    s.setProperty("--glass-alpha-dark", String(Math.max(0, next.alpha - 0.06)));
    s.setProperty("--claw-radius", `${next.radius}px`);
    try {
      localStorage.setItem("clawnote.astryx.appearance", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }
  const setAppr1 = (patch: Partial<Appearance>) => applyAppearance({ ...appr, ...patch });

  return (
    <div className="cn-settings h-full overflow-y-auto">
      <header className="cn-module-topbar"><span><Settings size={16} /> 设置</span></header>
      <div className="cn-settings-content mx-auto max-w-5xl px-8 py-10">
        <div className="mb-7">
          <h1 className="text-3xl font-bold tracking-tight">空间设置</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">外观、材质、空间与底层能力都在这里，实时生效，不打扰正文写作。</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* 外观与材质 */}
          <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-900/5">
            <h2 className="mb-5 flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Droplets className="h-4 w-4 text-slate-500" /> 外观与材质
            </h2>

            {/* 主题 */}
            <SettingRow label="主题" hint="浅色 / 深色">
              <SegmentedControl className="cn-theme-segments" label="主题" value={dark ? "dark" : "light"} onChange={value => { if ((value === "dark") !== dark) toggleTheme(); }} ><SegmentedControlItem value="light" label="浅色"/><SegmentedControlItem value="dark" label="深色"/></SegmentedControl>
            </SettingRow>

            {/* 玻璃质感 */}
            <SettingRow label="液体玻璃" hint="导航与浮层的半透磨砂质感">
              <SettingsSwitch checked={glass} onChange={toggleGlass} label="液体玻璃" />
            </SettingRow>

            {/* 材质滑块 */}
            <div className={cn("space-y-4 border-t border-slate-100 pt-4 transition-opacity", !glass && "pointer-events-none opacity-40")}>
              <SliderRow label="模糊" value={`${appr.blur}px`} min={0} max={40} step={1} v={appr.blur} disabled={!glass} onChange={(blur) => setAppr1({ blur })} />
              <SliderRow label="透明度" value={`${Math.round(appr.alpha * 100)}%`} min={45} max={95} step={1} v={Math.round(appr.alpha * 100)} disabled={!glass} onChange={(p) => setAppr1({ alpha: p / 100 })} />
              <SliderRow label="控件圆角" value={`${appr.radius}px`} min={4} max={16} step={1} v={appr.radius} disabled={!glass} onChange={(radius) => setAppr1({ radius })} />
            </div>
            <UIButton onClick={() => applyAppearance(APPEARANCE_DEFAULT)} className="mt-4 text-xs font-medium text-slate-400 hover:text-blue-600">
              恢复默认材质
            </UIButton>
          </section>

          {/* 空间与成员（实时预览随上方设置变化的浮层即整页外壳本身） */}
          <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-900/5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-slate-500" /> 空间与成员
            </h2>
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg text-white">🧠</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-800">{workspaceName || "我的工作空间"}</div>
                <div className="text-xs text-slate-400">当前工作空间</div>
              </div>
            </div>
            <Link href="/settings" className="mt-3 flex items-center justify-between rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-50">
              成员与权限 <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>
            <Link href="/tokens" className="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-50">
              访问密钥（Agent / CLI） <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>
          </section>
        </div>

        {/* 管理入口 */}
        <h2 className="mb-3 mt-8 text-sm font-semibold text-slate-700">空间能力</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SettingsLink href="/files" icon={<Upload />} title="旧版附件管理" desc="查看此前上传的附件和公开链接" />
          <SettingsCard icon={<Share2 />} title="发布与分享" desc="公开链接、只读发布、链接过期和密码访问。" />
          <SettingsCard icon={<ShieldCheck />} title="权限模型" desc="workspace / page / database / view 五层权限。" />
          <SettingsCard icon={<Database />} title="数据库" desc="表格 / 看板 / 画册 / 日历 / 甘特 视图。" />
          <SettingsCard icon={<Network />} title="知识地图" desc="双链、标签、父子与引用关系形成图谱。" />
          <SettingsCard icon={<Link2 />} title="导入导出" desc="Markdown、HTML 与 JSON API 交换格式。" />
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <div>
        <div className="text-sm font-medium text-slate-700">{label}</div>
        {hint && <div className="text-xs text-slate-400">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function SliderRow({ label, value, v, min, max, step, onChange, disabled }: { label: string; value: string; v: number; min: number; max: number; step: number; onChange: (v: number) => void; disabled?: boolean }) {
  // 自绘轨道：bg-slate-200 会被 .dark 重映射为深灰，进度用蓝色渐变按百分比铺底，
  // 拇指经 ::-webkit-slider-thumb / ::-moz-range-thumb 统一为蓝色——深色下轨道不再是 UA 的刺眼纯白。
  const pct = max > min ? Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) : 0;
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-400">{value}</span>
      </span>
      <UIInput
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-blue-600 disabled:cursor-not-allowed disabled:opacity-50 [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-blue-600 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-600 [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(15,23,42,0.35)]"
        style={{ backgroundImage: "linear-gradient(#2563eb,#2563eb)", backgroundSize: `${pct}% 100%`, backgroundRepeat: "no-repeat" }}
      />
    </label>
  );
}

function SettingsSwitch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
 return <AstryxSwitch label={label} isLabelHidden value={checked} onChange={() => onChange()} />;
}

function SettingsLink({ href, icon, title, desc }: { href: string; icon: ReactNode; title: string; desc: string }) {
  return (
    <Link href={href} className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-slate-300 hover:bg-slate-50">
      <SettingsCardBody icon={icon} title={title} desc={desc} />
    </Link>
  );
}

function SettingsCard({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <Card padding={0} variant="transparent" className="cn-settings-capability">
      <SettingsCardBody icon={icon} title={title} desc={desc} />
    </Card>
  );
}

function SettingsCardBody({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <>
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 [&_svg]:h-5 [&_svg]:w-5">{icon}</div>
      <div className="font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p>
    </>
  );
}
