"use client";


import {UIButton,UIInput,UITextarea} from '@/components/clawnote/ui/controls';
import { createPortal } from "react-dom";
import { forwardRef, useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Clock3, Code2, Copy, Download, FileText, FolderOpen, Image, List, Loader2, Lock, Menu, MoreHorizontal, MessageSquare, PanelRightClose, Plus, Search, Share2, Star, Trash2, Unlock, X } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack,VStack } from "@astryxdesign/core/Stack";
import { Heading,Text } from "@astryxdesign/core/Text";
import {Popover} from "@astryxdesign/core/Popover";
import {DropdownMenu} from '@astryxdesign/core/DropdownMenu';
import {Dialog} from '@astryxdesign/core/Dialog';
import {Bot} from 'lucide-react';
import {AgentChat} from '../agent/AgentChat';
import { AssetPicker } from "@/components/clawnote/assets/AssetLibrary";
import { useModalA11y } from "@/hooks/useModalA11y";
import { ClawTipTapEditor } from "@/components/editor/ClawTipTapEditor";
import { HtmlDocView } from "./HtmlDocView";
import { isFullHtmlDoc, starterFullHtml } from "@/lib/html-doc";
import { confirm } from "@/components/ui/confirm";
import { formatDate } from "@/lib/utils";
import { formatDocumentTimestamp } from "@/lib/document-timestamp";
import type { Doc } from "./types";
import { docDisplayTitle, htmlToText, summarize } from "./api";
import { DocumentMetaPanel } from "./DocumentMetaPanel";
import { DocumentOutline, OutlinePanel } from "./DocumentOutline";
import { SharePopover } from "./SharePopover";
import { PageIcon } from "./PageIcon";

type InspectorMode = "outline" | "versions" | "comments" | "agent";

const PAGE_ICON_OPTIONS = [
  { value: "📄", label: "文档" },
  { value: "📝", label: "笔记" },
  { value: "📘", label: "书本" },
  { value: "🧠", label: "知识" },
  { value: "✏️", label: "记录" },
  { value: "📗", label: "项目" },
];

export function DocumentPanel({
  doc,
  workspaceId,
  onOpenGalleryPage,
  docs,
  updateDoc,
  deleteDoc,
  createChild,
  duplicateDoc,
  toggleFavorite,
  onRestored,
  saveState = "idle",
  saveError = "",
  onRetrySave,
  autoFocusTitle = false,
  onTitleFocused,
  onToggleNavigation,
  onCreateDoc,
}: {
  doc?: Doc;
  workspaceId?: string;
  onOpenGalleryPage?: (id: string) => void | Promise<void>;
  docs?: Doc[];
  updateDoc: (patch: Partial<Doc>) => void;
  deleteDoc: () => void;
  createChild: () => void;
  duplicateDoc: () => void;
  toggleFavorite: () => void;
  onRestored: () => void;
  saveState?: "idle" | "saving" | "saved" | "error";
  saveError?: string;
  onRetrySave?: () => void;
  autoFocusTitle?: boolean;
  onTitleFocused?: () => void;
  onToggleNavigation?: () => void;
  onCreateDoc?: () => void;
}) {
  const [coverDocumentKey, setCoverDocumentKey] = useState<string | null>(null);
  const [inspector, setInspector] = useState<InspectorMode | null>(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [customIcon, setCustomIcon] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const iconPickerWrapRef = useRef<HTMLDivElement>(null);
  const shareTriggerRef = useRef<HTMLButtonElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  // 打开右侧 inspector / 分享弹层前记录触发元素，关闭后归还焦点
  const inspectorRestoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = titleRef.current;
    if (!element) return;
    const resize = () => {
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    };
    resize();
    // The title also reflows when the directory or inspector changes width.
    let previousWidth = element.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const width = element.getBoundingClientRect().width;
      if (width !== previousWidth) { previousWidth = width; resize(); }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [doc?.title]);

  // 新建文档后自动聚焦标题，避免攒出一堆「无标题」
  useEffect(() => {
    if (!autoFocusTitle) return;
    // titleRef 尚未挂载时不要提前消费 onTitleFocused（否则 autoFocus 标记会被清掉而错过聚焦）
    if (!titleRef.current) return;
    // 用 rAF 包裹，等布局稳定后再聚焦，避免新建瞬间时序错过
    const raf = requestAnimationFrame(() => {
      titleRef.current?.focus();
      titleRef.current?.select();
      onTitleFocused?.();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.clientKey ?? doc?.id, autoFocusTitle]);

  // Esc 关闭右侧面板 / 图标选择器（与编辑器自身的快捷键不冲突）。
  // 作为多层弹层 Esc 的唯一协调者：命中一层即 preventDefault/stopPropagation 并 return，
  // 避免一次 Esc 连关多层。捕获阶段绑定，先于子组件内部处理。
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (moreOpen) {
        e.preventDefault(); e.stopPropagation();
        setMoreOpen(false); moreTriggerRef.current?.focus(); return;
      }
      if (iconPickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIconPickerOpen(false);
        return;
      }
      if (shareOpen) {
        e.preventDefault();
        e.stopPropagation();
        setShareOpen(false);
        return;
      }
      if (inspector) {
        e.preventDefault();
        e.stopPropagation();
        setInspector(null);
        return;
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [iconPickerOpen, shareOpen, inspector, moreOpen]);

  // 右侧 inspector 抽屉的焦点管理（非阻断侧栏，不锁滚、不强制 Tab 陷阱，Esc 交由协调者处理）：
  // 打开时记录触发元素并把焦点送入抽屉首个可聚焦元素，关闭后把焦点归还触发元素。
  useEffect(() => {
    if (inspector === null) return;
    inspectorRestoreRef.current = (document.activeElement as HTMLElement) ?? null;
    const raf = requestAnimationFrame(() => {
      const root = inspectorRef.current;
      const first = root?.querySelector<HTMLElement>(
        'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
      );
      (first ?? root)?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      inspectorRestoreRef.current?.focus?.();
    };
  }, [inspector]);

  useEffect(() => {
    if (!moreOpen) return;
    const raf = requestAnimationFrame(() => Array.from(moreMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []).find(item => item.getClientRects().length > 0)?.focus());
    function outside(e: MouseEvent) {
      if (!moreMenuRef.current?.contains(e.target as Node) && !moreTriggerRef.current?.contains(e.target as Node)) setMoreOpen(false);
    }
    document.addEventListener("mousedown", outside, true);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("mousedown", outside, true); };
  }, [moreOpen]);

  function menuAction(action: () => void) {
    setMoreOpen(false); moreTriggerRef.current?.focus(); action();
  }

  useEffect(() => {
    setLocked(window.localStorage.getItem(`cn-page-lock:${doc?.id ?? ""}`) === "1");
  }, [doc?.id]);

  function toggleLock() {
    if (!doc) return;
    const next = !locked;
    setLocked(next);
    window.localStorage.setItem(`cn-page-lock:${doc.id}`, next ? "1" : "0");
  }

  function downloadFile(filename: string, body: string, type: string) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!doc) {
    return (
      <VStack gap={0} hAlign="center" vAlign="center" className="cn-document-empty">
        <Card padding={6} className="cn-document-empty-card">
          <VStack gap={3} hAlign="center">
            <span className="cn-document-empty-icon" aria-hidden="true">
              <FileText size={20} strokeWidth={1.6} />
            </span>
            <VStack gap={1} hAlign="center">
              <Heading level={2} className="cn-document-empty-title">还没有打开文档</Heading>
              <Text type="supporting" color="secondary" justify="center">从左侧选择一篇文档，或新建一页开始写作。</Text>
            </VStack>
            {(onCreateDoc || onToggleNavigation) && (
              <HStack gap={2} wrap="wrap" hAlign="center" className="cn-document-empty-actions">
                {onCreateDoc && (
                  <Button
                    variant="primary"
                    label="新建文档"
                    icon={<Plus size={15} />}
                    className="cn-route-primary"
                    onClick={onCreateDoc}
                  />
                )}
                {onToggleNavigation && (
                  <Button
                    variant="secondary"
                    label="打开目录"
                    icon={<FolderOpen size={15} />}
                    onClick={onToggleNavigation}
                  />
                )}
              </HStack>
            )}
          </VStack>
        </Card>
      </VStack>
    );
  }

  const currentDoc = doc;
  const breadcrumbs = buildBreadcrumbs(docs ?? [], currentDoc);
  const fullBreadcrumbLabel = breadcrumbs.map((item) => docDisplayTitle(item)).join(" / ");
  const displayBreadcrumbs = breadcrumbs.length > 2 ? breadcrumbs.slice(-2) : breadcrumbs;

  return (
    <div className="cn-document-panel flex h-full min-w-0 bg-transparent">
      <article className="cn-document-article min-w-0 flex-1 overflow-y-auto scroll-smooth">
        <HStack as="header" gap={3} vAlign="center" justify="between" className="cn-document-toolbar">
          <HStack gap={1} vAlign="center" className="cn-document-location">
            {onToggleNavigation && <UIButton className="cn-icon-button" title="显示页面导航" aria-label="显示页面导航" onClick={onToggleNavigation}><Menu size={19} /></UIButton>}
            {breadcrumbs.length > 2 && (
              <span className="flex shrink-0 items-center gap-1 text-slate-400" title={fullBreadcrumbLabel}>
                <span>···</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              </span>
            )}
            {displayBreadcrumbs.map((item, index) => (
              <span key={item.id} className="flex min-w-0 items-center gap-1">
                {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />}
                <span className={index === displayBreadcrumbs.length - 1 ? "truncate font-medium text-slate-900" : "truncate text-slate-500"}>{docDisplayTitle(item)}</span>
              </span>
            ))}
          </HStack>
          <HStack gap={2} vAlign="center" className="cn-document-actions">
            <IconButton title="Agent 助手" active={inspector === "agent"} onClick={() => setInspector(value => value === "agent" ? null : "agent")}><Bot size={16}/></IconButton>
            <div className="relative">
              <UIButton ref={shareTriggerRef} title="分享" aria-label="分享" className="cn-document-share" onClick={() => setShareOpen((v) => !v)}>
                <Share2 size={16} aria-hidden="true" className="cn-document-share-icon" />
                <span className="cn-document-share-text">分享</span>
              </UIButton>
              {shareOpen && <SharePopover documentId={currentDoc.id} triggerRef={shareTriggerRef} onClose={() => { setShareOpen(false); shareTriggerRef.current?.focus(); }} onPublishedChange={(published) => updateDoc({ isPublished: published })} />}
            </div>
            <IconButton title="评论" active={inspector === "comments"} onClick={() => setInspector((value) => value === "comments" ? null : "comments")}><MessageSquare className="h-4 w-4" /></IconButton>
            <IconButton title="版本历史" active={inspector === "versions"} onClick={() => setInspector((value) => value === "versions" ? null : "versions")}><Clock3 className="h-4 w-4" /></IconButton>
            <IconButton title={doc.isFavorite ? "取消收藏" : "收藏"} active={doc.isFavorite} onClick={toggleFavorite}><Star className={`h-4 w-4 ${doc.isFavorite ? "fill-current" : ""}`} /></IconButton>
            <DropdownMenu button={{label:'更多页面操作',icon:<MoreHorizontal size={18}/>,isIconOnly:true,variant:'ghost',size:'md'}} items={[
              {label:doc.isFavorite?'取消收藏':'收藏',icon:<Star size={16}/>,onClick:toggleFavorite},
              {label:'版本历史',icon:<Clock3 size={16}/>,onClick:()=>setInspector('versions')},
              ...(workspaceId?[{label:doc.coverImage?'更换封面':'添加封面',icon:<Image size={16}/>,onClick:()=>setCoverDocumentKey(doc.clientKey??doc.id)}]:[]),
              {label:'新建子页面',icon:<Plus size={16}/>,onClick:createChild},
              {label:'大纲',icon:<List size={16}/>,onClick:()=>setInspector(value=>value==='outline'?null:'outline')},
              {label:'查找替换',icon:<Search size={16}/>,onClick:()=>window.dispatchEvent(new Event('clawnote:find'))},
              {label:'导出 Markdown',icon:<Download size={16}/>,onClick:()=>downloadFile(`${currentDoc.title||'文档'}.md`, htmlToMarkdown(currentDoc.html), 'text/markdown;charset=utf-8')},
              {label:'导出 HTML',icon:<Code2 size={16}/>,onClick:()=>downloadFile(`${currentDoc.title||'文档'}.html`, currentDoc.html, 'text/html;charset=utf-8')},
              {label:'打印或存储 PDF',icon:<Download size={16}/>,onClick:()=>printDocument(currentDoc.title, document.querySelector('.cn-document-page')?.innerHTML ?? currentDoc.html)},
              {label:locked?'解除锁定':'锁定页面',icon:locked?<Unlock size={16}/>:<Lock size={16}/>,onClick:toggleLock},
              {label:'复制页面',icon:<Copy size={16}/>,onClick:duplicateDoc},
              {label:isFullHtmlDoc(doc.html)?'切回富文本编辑':'切换为整页 HTML 渲染',icon:<Code2 size={16}/>,onClick:async()=>{
                if(isFullHtmlDoc(doc.html)){
                  if(await confirm({title:'切回富文本编辑？',body:'整页 HTML 将作为普通内容显示，建议先复制源码备份。',confirmText:'切回富文本'}))updateDoc({html:'<p></p>',text:'',summary:''});
                }else updateDoc({html:starterFullHtml(doc.title||'新 HTML 页面'),text:'（HTML 页面）',summary:'HTML 渲染文档'});
              }},
              {label:'移到回收站',icon:<Trash2 size={16}/>,onClick:()=>deleteDoc()},
            ]}/>

          </HStack>
        </HStack>

          {doc.coverImage && <div className="cn-document-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={doc.coverImage} alt="" />
            {workspaceId && !locked && (
              <div className="cn-document-cover-actions" role="group" aria-label="封面操作">
                <UIButton
                  type="button"
                  className="cn-document-cover-btn"
                  onClick={() => setCoverDocumentKey(doc.clientKey ?? doc.id)}
                >
                  <Image size={14} aria-hidden="true" />
                  <span>更换封面</span>
                </UIButton>
                <UIButton
                  type="button"
                  className="cn-document-cover-btn cn-document-cover-btn-remove"
                  onClick={() => updateDoc({ coverImage: null })}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>移除封面</span>
                </UIButton>
              </div>
            )}
          </div>}

        <div className="cn-document-page mx-auto max-w-[820px] px-6 pb-28 pt-8 sm:px-10 lg:pt-10" data-gallery-document={/data-(?:asset|collection)-gallery=/.test(doc.html) || undefined}>
          {workspaceId && coverDocumentKey === (doc.clientKey ?? doc.id) && createPortal(<DocumentCoverPicker
            workspaceId={workspaceId}
            hasCover={Boolean(doc.coverImage)}
            onClose={() => setCoverDocumentKey(null)}
            onChange={coverImage => { updateDoc({ coverImage }); setCoverDocumentKey(null); }}
          />, document.body)}
          <div className="cn-document-header mb-7">
            {workspaceId && !locked && !doc.coverImage && (
              <div className="cn-document-quick-actions" role="group" aria-label="页面快捷设置">
                <UIButton
                  type="button"
                  className="cn-document-quick-btn"
                  onClick={() => setCoverDocumentKey(doc.clientKey ?? doc.id)}
                >
                  <Image size={14} aria-hidden="true" />
                  <span>添加封面</span>
                </UIButton>
              </div>
            )}
            <div className="cn-document-heading flex items-start gap-3">
              <div ref={iconPickerWrapRef} className="cn-document-icon relative mt-1">
                <UIButton
                  className="cn-document-icon-trigger inline-flex rounded-xl outline-none transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-300"
                  title="更改页面图标"
                  onClick={() => setIconPickerOpen((value) => !value)}
                >
                  <PageIcon icon={doc.icon} size="lg" />
                </UIButton>
                {iconPickerOpen && (
                  <Popover anchorRef={iconPickerWrapRef as React.RefObject<HTMLElement>} isOpen onOpenChange={setIconPickerOpen} label="页面图标" width={320} padding={3} content={<div className="cn-icon-picker">
                    <div className="cn-icon-picker-head">
                      <span className="cn-icon-picker-title">页面图标</span>
                      <UIButton className="cn-icon-button" aria-label="关闭" onClick={() => setIconPickerOpen(false)}>
                        <X size={16} strokeWidth={1.5} />
                      </UIButton>
                    </div>
                    <div className="cn-icon-picker-grid">
                      {PAGE_ICON_OPTIONS.map((item) => (
                        <UIButton
                          key={item.value}
                          className="cn-icon-option"
                          aria-pressed={doc.icon === item.value}
                          onClick={() => {
                            updateDoc({ icon: item.value });
                            setIconPickerOpen(false);
                          }}
                        >
                          <div className="cn-icon-option-row">
                            <PageIcon icon={item.value} muted={doc.icon !== item.value} />
                            <span className="cn-icon-option-label">{item.label}</span>
                          </div>
                        </UIButton>
                      ))}
                    </div>
                    <div className="cn-icon-custom">
                      <label className="cn-icon-custom-label" htmlFor="cn-custom-icon">自定义符号</label>
                      <div className="cn-icon-custom-row">
                        <UIInput
                          id="cn-custom-icon"
                          value={customIcon}
                          onChange={(event) => setCustomIcon(event.target.value.slice(0, 2))}
                          placeholder="如 A"
                          aria-label="自定义符号"
                        />
                        <UIButton
                          className="cn-icon-apply"
                          disabled={!customIcon.trim()}
                          onClick={() => {
                            updateDoc({ icon: customIcon.trim() });
                            setIconPickerOpen(false);
                            setCustomIcon("");
                          }}
                        >
                          应用
                        </UIButton>
                      </div>
                    </div>
                  </div>}/>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <UITextarea
                  rows={1}
                  aria-label="文档标题"
                  ref={titleRef}
                  value={doc.title}
                  onChange={(event) => updateDoc({ title: event.target.value })}
                  onKeyDown={(event) => {
                    // Enter（非 IME 拼写中）把焦点移入正文首段，自然衔接写作
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      const editor = document.querySelector<HTMLElement>(".ProseMirror");
                      editor?.focus();
                    }
                  }}
                  placeholder="无标题"
                  className="cn-document-title block w-full bg-transparent text-[38px] font-semibold leading-[1.1] tracking-normal text-slate-950 outline-none placeholder:text-slate-300 sm:text-[44px]"
                />
                <div className="cn-document-meta mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-400">
                  <span className="cn-document-property"><Clock3 size={15} /><span>创建时间</span><span>{formatDate(doc.createdAt)}</span></span>
                  <span className="cn-document-property"><Clock3 size={15} /><span>最后编辑</span><time dateTime={doc.serverUpdatedAt} title="北京时间 · 最后一次保存成功的服务器时间">{formatDocumentTimestamp(doc.serverUpdatedAt)}</time></span>
                  {saveState === "saving" && <span className="flex items-center gap-1 text-slate-400"><Loader2 className="h-3 w-3 animate-spin" />保存中</span>}
                  {saveState === "saved" && <span className="flex items-center gap-1 text-emerald-600"><Check className="h-3 w-3" />已保存</span>}
                  {saveState === "error" && (
                    <span className="flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
                      <span role="alert">{saveError || "保存失败"}</span>
                      {onRetrySave && (
                        <UIButton type="button" onClick={onRetrySave} className="font-medium underline underline-offset-2 hover:text-rose-900">
                          重试
                        </UIButton>
                      )}
                    </span>
                  )}
                  {doc.isPublished && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">已发布</span>}
                  {locked && <span className="cn-page-lock-chip"><Lock size={14} />已锁定</span>}
                </div>
              </div>
            </div>
          </div>
          {doc.tags.length > 0 && (
            <div className="cn-document-tags-row" aria-label="文档标签">
              <span className="cn-document-tags-label">标签</span>
              <div className="cn-document-tag-values">
                {doc.tags.map((tag) => (
                  <span key={tag} className="cn-document-tag">{tag}</span>
                ))}
              </div>
            </div>
          )}
          <Backlinks docs={docs ?? []} doc={doc} onOpen={onOpenGalleryPage} />

          {doc.contentLoaded === false ? (
            <div className="py-6 text-sm text-slate-400">正在加载正文…</div>
          ) : isFullHtmlDoc(doc.html) ? (
            <HtmlDocView
              key={doc.clientKey ?? doc.id}
              html={doc.html}
              onChange={(html) => updateDoc({ html, text: "（HTML 页面）", summary: "HTML 渲染文档" })}
            />
          ) : (
            <ClawTipTapEditor
              key={doc.clientKey ?? doc.id}
              docId={doc.id}
              workspaceId={workspaceId}
              pages={(docs ?? []).filter(item => !item.isArchived).map(item => ({ id: item.id, title: docDisplayTitle(item) }))}
              readOnly={locked}
              onCommented={() => setInspector("comments")}
              onOpenGalleryPage={onOpenGalleryPage}
              content={doc.html}
              onChange={(html) => {
                const text = htmlToText(html);
                updateDoc({ html, text, summary: summarize(text) });
              }}
            />
          )}
        </div>
      </article>

      {!inspector && <DocumentOutline key={doc.clientKey ?? doc.id} docId={doc.id} />}

      {inspector && (
        <aside
          ref={inspectorRef}
          data-inspector={inspector}
          role="region"
          aria-label={inspector === "outline" ? "大纲" : inspector === "versions" ? "版本历史" : inspector === "agent" ? "Agent 助手" : "评论"}
          tabIndex={-1}
          className="w-[360px] shrink-0 overflow-y-auto border-l border-slate-200/70 bg-white/72 backdrop-blur-xl outline-none"
        >
          <div className="sticky top-0 z-10 flex h-12 items-center justify-between border-b border-slate-200/70 bg-white/78 px-4 backdrop-blur-xl">
            <h2 className="text-sm font-semibold">{inspector === "outline" ? "大纲" : inspector === "versions" ? "版本历史" : inspector === "agent" ? "Agent 助手" : "评论"}</h2>
            <UIButton aria-label="关闭侧面板" onClick={() => setInspector(null)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-950">
              <PanelRightClose className="h-4 w-4" />
            </UIButton>
          </div>
          {inspector === "agent" ? <div className="cn-agent-drawer"><p className="cn-agent-context">工作区助手 · 写入前确认</p><AgentChat onOpenDoc={onOpenGalleryPage}/></div> : inspector === "outline" ? (
            <OutlinePanel key={doc.clientKey ?? doc.id} docId={doc.id} />
          ) : (
            <DocumentMetaPanel key={doc.id} documentId={doc.id} mode={inspector} onRestored={onRestored} expectedUpdatedAt={doc.serverUpdatedAt ?? doc.updatedAt} canWriteHistory={!doc.isLocalDraft && saveState !== "saving" && saveState !== "error"} />
          )}
        </aside>
      )}
    </div>
  );
}

function DocumentCoverPicker({ workspaceId, hasCover, onClose, onChange }: { workspaceId: string; hasCover: boolean; onClose: () => void; onChange: (url: string | null) => void }) {
  return <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={680} padding={6} aria-label="文档封面"><div className="cn-asset-theme cn-cover-dialog"><header><h2>文档封面</h2><UIButton aria-label="关闭封面选择" onClick={onClose}><X size={18}/></UIButton></header><AssetPicker workspaceId={workspaceId} purpose="cover" onInsert={src=>onChange(src)}/>{hasCover&&<UIButton onClick={()=>onChange(null)}>移除封面</UIButton>}</div></Dialog>;
}

function Backlinks({ docs, doc, onOpen }: { docs: Doc[]; doc: Doc; onOpen?: (id: string) => void | Promise<void> }) {
  const links = docs.filter(item => item.id !== doc.id && (item.html.includes(`data-subpage="${doc.id}"`) || item.html.includes(`doc=${doc.id}`) || item.html.includes(`doc=${encodeURIComponent(doc.id)}`)));
  if (!links.length) return null;
  return (
    <div className="cn-backlinks">
      <span>反向链接</span>
      {links.map(item => (
        <UIButton key={item.id} onClick={() => onOpen?.(item.id)}>{docDisplayTitle(item)}</UIButton>
      ))}
    </div>
  );
}

function htmlToMarkdown(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return Array.from(node.childNodes).map(walk).join("");
    const inner = Array.from(node.childNodes).map(walk).join("");
    if (node.tagName === "H1") return `# ${inner}\n\n`;
    if (node.tagName === "H2") return `## ${inner}\n\n`;
    if (node.tagName === "H3") return `### ${inner}\n\n`;
    if (node.tagName === "P" || node.tagName === "DIV") return `${inner}\n\n`;
    if (node.tagName === "LI") return `- ${inner.trim()}\n`;
    if (node.tagName === "STRONG" || node.tagName === "B") return `**${inner}**`;
    if (node.tagName === "EM" || node.tagName === "I") return `*${inner}*`;
    if (node.tagName === "CODE") return `\`${inner}\``;
    if (node.tagName === "PRE") return `\`\`\`\n${inner.trim()}\n\`\`\`\n\n`;
    if (node.tagName === "A") return `[${inner}](${node.getAttribute("href") ?? ""})`;
    if (node.tagName === "HR") return `---\n\n`;
    if (node.tagName === "BR") return "\n";
    return inner;
  };
  return `${walk(parsed.body).replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

function printDocument(title: string, html: string) {
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) return;
  popup.document.write(`<!doctype html><title>${title}</title><style>body{font:15px/28px "PingFang SC",sans-serif;color:#272b30;max-width:720px;margin:48px auto;padding:0 24px}img{max-width:100%}</style><h1>${title}</h1>${html}`);
  popup.document.close();
  popup.focus();
  popup.print();
}

function buildBreadcrumbs(docs: Doc[], doc: Doc) {
  const byId = new Map(docs.map((item) => [item.id, item]));
  const items: Doc[] = [doc];
  let current = doc;
  while (current.parentId) {
    const parent = byId.get(current.parentId);
    if (!parent) break;
    items.unshift(parent);
    current = parent;
  }
  return items;
}

const IconButton = forwardRef<
  HTMLButtonElement,
  {
    children: React.ReactNode;
    title: string;
    onClick?: () => void;
    active?: boolean;
    tone?: "default" | "danger";
  }
>(function IconButton({ children, title, onClick, active, tone = "default" }, ref) {
  return (
    <UIButton
      ref={ref}
      title={title}
      aria-label={title}
      onClick={onClick}
      className={
        tone === "danger"
          ? "inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-500 active:scale-95 active:bg-red-100"
          : `inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 active:scale-95 active:bg-slate-200 ${active ? "bg-slate-100 text-slate-950" : ""}`
      }
    >
      {children}
    </UIButton>
  );
});
