"use client";


import {UIButton,UIInput} from '@/components/clawnote/ui/controls';
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUpRight, Bot, ChevronRight, Clock3, FilePlus2, FileText, LayoutTemplate, Plus, RotateCcw, Search, Settings, Star, Trash2, Upload, X } from "lucide-react";
import {Button} from '@astryxdesign/core/Button';
import {Table,proportional,pixel,type TableColumn} from '@astryxdesign/core/Table';
import {TabList,Tab} from '@astryxdesign/core/TabList';
import {Dialog} from '@astryxdesign/core/Dialog';
import {Heading,Text} from '@astryxdesign/core/Text';
import {HStack,VStack} from '@astryxdesign/core/Layout';
import { useModalA11y } from "@/hooks/useModalA11y";
import { documentTemplates } from "@/components/document-mode/document-templates";
import { markdownToHtml } from "@/lib/markdown";
import { docDisplayTitle } from "./api";
import { PageIcon } from "./PageIcon";
import type { Doc, View } from "./types";

type Props = {
  docs: Doc[];
  recentDocIds: string[];
  onOpenDoc: (id: string) => void;
  onCreateDoc: () => void;
  onCreateWith: (input: { title?: string; html?: string; icon?: string; tags?: string[] }) => void;
  onNavigate: (view: View) => void;
  onSearch: () => void;
};

function excerpt(doc: Doc) {
  const text = doc.text || doc.summary || "";
  if (/\{[^}]*:[^}]*\}/.test(text) && /(?:font-family|margin|padding|background|display)\s*:/i.test(text)) return "打开查看交互页面与完整内容";
  return text.replace(/\s+/g, " ").trim() || "空白的一页，等待你的第一个想法。";
}

function updatedLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", timeZone: "Asia/Shanghai" }).format(date);
}

export function WorkspaceHome({ docs, recentDocIds, onOpenDoc, onCreateDoc, onCreateWith, onNavigate, onSearch }: Props) {
  const [filter, setFilter] = useState("all");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLElement>(null);
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("zh-CN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Shanghai" }).format(now));
  const greeting = hour < 5 ? "夜深了" : hour < 11 ? "早上好" : hour < 13 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  const dateLabel = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Shanghai" }).format(now);

  const orderedDocs = useMemo(() => [...docs].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [docs]);
  const recent = useMemo(() => {
    const ids = [...new Set([...recentDocIds, ...orderedDocs.map((doc) => doc.id)])];
    return ids.map((id) => docs.find((doc) => doc.id === id)).filter((doc): doc is Doc => Boolean(doc)).slice(0, 3);
  }, [docs, orderedDocs, recentDocIds]);
  const tags = useMemo(() => [...new Set(docs.flatMap((doc) => doc.tags))].slice(0, 5), [docs]);
  const visibleDocs = orderedDocs.filter((doc) => filter === "all" || (filter === "favorites" ? doc.isFavorite : doc.tags.includes(filter.slice(4))));

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportError("");
    try {
      const raw = await file.text();
      const html = /\.html?$/i.test(file.name) ? raw : /\.(md|markdown)$/i.test(file.name) ? markdownToHtml(raw) : `<p>${raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").split(/\n{2,}/).filter(Boolean).join("</p><p>").replace(/\n/g, "<br/>")}</p>`;
      onCreateWith({ title: file.name.replace(/\.[^.]+$/, ""), html });
    } catch {
      setImportError("文件读取失败，请重新选择文件。");
    }
  }

  const columns:TableColumn<Doc>[]=[
    {key:'title',header:'名称',width:proportional(1),renderCell:doc=><UIButton className="cn-library-link" onClick={()=>onOpenDoc(doc.id)}><PageIcon icon={doc.icon}/><span className="cn-library-title">{docDisplayTitle(doc)}</span>{doc.isFavorite&&<Star size={12}/>}</UIButton>},
    {key:'tags',header:'分类',width:pixel(160),renderCell:doc=><Text className="cn-home-tag">{doc.tags.slice(0,2).join(' · ')||'未分类'}</Text>},
    {key:'updated',header:'最后编辑',width:pixel(136),renderCell:doc=><Text className="cn-home-time">{updatedLabel(doc.updatedAt)}</Text>},
  ];
  return <VStack className="cn-home" gap={0}>
    <HStack className="cn-topbar" hAlign="between" vAlign="center"><Text className="cn-header-caption">主页</Text><HStack gap={2}><UIButton className="cn-icon-button cn-home-settings" onClick={()=>onNavigate("settings")} aria-label="工作空间设置"><Settings size={16}/></UIButton><UIButton className="cn-icon-button" onClick={onSearch} aria-label="搜索工作空间"><Search size={16}/></UIButton><UIButton className="cn-icon-button" onClick={onCreateDoc} aria-label="新建文档"><Plus size={16}/></UIButton></HStack></HStack>
    <VStack className="cn-home-content" gap={0}>
      <HStack className="cn-home-intro" hAlign="between" vAlign="start"><VStack gap={1}><Heading level={1}>我的工作空间</Heading><Text className="cn-home-description">{dateLabel}。接着上次的想法，继续写。</Text></VStack><UIButton className="cn-ai-shortcut" onClick={()=>onNavigate('ai')}><Bot size={16}/>与 AI 一起思考</UIButton></HStack>
      <HStack className="cn-quick-actions" gap={2}><Button label="空白文档" icon={<Plus size={16}/>} onClick={onCreateDoc}/><Button label="从模板开始" icon={<LayoutTemplate size={16}/>} onClick={()=>setTemplatesOpen(true)}/><Button label="导入文件" icon={<Upload size={16}/>} onClick={()=>fileRef.current?.click()}/></HStack>
      {importError&&<Text role="alert" className="cn-inline-error">{importError}</Text>}
      <section className="cn-recents" aria-labelledby="recent-heading"><HStack className="cn-section-heading" hAlign="between" vAlign="center"><Heading level={2} id="recent-heading">最近打开</Heading><UIButton onClick={()=>libraryRef.current?.scrollIntoView({behavior:'instant',block:'start'})}><ArrowUpRight size={14}/>全部文档</UIButton></HStack>
        {recent.length?<VStack className="cn-recent-list" gap={0}>{recent.map(doc=><UIButton key={doc.id} className="cn-recent-row" onClick={()=>onOpenDoc(doc.id)} aria-label={`打开文档：${docDisplayTitle(doc)}`}><span className="cn-recent-icon"><PageIcon icon={doc.icon}/></span><span className="cn-recent-copy"><strong>{docDisplayTitle(doc)}</strong><small>{excerpt(doc)}</small></span><time>{updatedLabel(doc.updatedAt)}</time><ChevronRight size={14}/></UIButton>)}</VStack>:<VStack className="cn-home-empty" gap={3}><FileText size={24}/><Heading level={2}>开始你的第一篇文档</Heading><Text>创建空白文档，或从模板开始。</Text><Button label="新建文档" variant="primary" onClick={onCreateDoc}/></VStack>}
      </section>
      <section ref={libraryRef} className="cn-library" aria-labelledby="library-heading"><HStack className="cn-section-heading" hAlign="between" vAlign="center"><Heading level={2} id="library-heading">我的文档</Heading><Text className="cn-header-caption">{docs.length} 篇文档</Text></HStack>
        <TabList value={filter} onChange={setFilter} aria-label="筛选我的文档" hasDivider={false} size="sm"><Tab value="all" label="全部"/><Tab value="favorites" label="已收藏"/>{tags.map(tag=><Tab key={tag} value={'tag:'+tag} label={tag}/>)}</TabList>
        <div className="cn-home-table"><Table columns={columns} data={visibleDocs.slice(0,8)}/></div>
        {!visibleDocs.length&&<Text className="cn-filter-empty">{filter==='favorites'?'还没有收藏的文档。在文档右上角点击星标，即可收藏。':'这个分类下还没有文档。'}</Text>}
        {visibleDocs.length>8&&<UIButton className="cn-list-more" onClick={()=>onNavigate('docs')}>查看全部 {visibleDocs.length} 篇文档<ChevronRight size={13}/></UIButton>}
      </section>
    </VStack>
    <UIInput ref={fileRef} type="file" accept=".md,.markdown,.txt,.html,.htm" hidden onChange={importFile}/>
    {templatesOpen&&<TemplateChooser onClose={()=>setTemplatesOpen(false)} onChoose={id=>{const template=documentTemplates.find(item=>item.id===id);if(template)onCreateWith({title:template.title,html:template.contentHtml,icon:template.icon,tags:template.tags});setTemplatesOpen(false)}}/>}
  </VStack>;
}

function BookMark() { return <FileText size={12} aria-hidden="true" />; }

export function WorkspaceTrash({ docs, onRestore }: { docs: Doc[]; onRestore: (id: string) => void }) {
  return (
    <div className="cn-home">
      <header className="cn-topbar"><div className="cn-breadcrumb"><span>我的工作空间</span><ChevronRight size={13} /><strong>回收站</strong></div><span className="cn-header-caption">{docs.length} 篇文档</span></header>
      <div className="cn-home-content">
        <header className="cn-home-intro"><div><h1>回收站</h1><p className="cn-home-description">移除的文档保留在这里，你可以随时恢复。</p></div></header>
        {docs.length ? <div className="cn-trash-list">{docs.map((doc) => <div key={doc.id} className="cn-trash-row"><PageIcon icon={doc.icon} /><div><strong>{docDisplayTitle(doc)}</strong><small>最后更新 {updatedLabel(doc.updatedAt)}</small></div><UIButton className="cn-button" onClick={() => onRestore(doc.id)}><RotateCcw size={14} />恢复</UIButton></div>)}</div> : <div className="cn-home-empty"><Trash2 size={28} /><h3>回收站是空的</h3><p>删除的文档会出现在这里，重要内容仍有找回的余地。</p></div>}
      </div>
    </div>
  );
}

function TemplateChooser({ onClose, onChoose }: { onClose: () => void; onChoose: (id: string) => void }) {
  return <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={640} padding={6} aria-label="选择文档模板"><VStack gap={5}><HStack hAlign="between" vAlign="center"><Heading level={2}>从模板开始</Heading><UIButton aria-label="关闭模板选择" onClick={onClose}><X size={16}/></UIButton></HStack><Text>选好结构，把注意力留给内容。</Text><div className="cn-template-grid">{documentTemplates.map(template=><UIButton key={template.id} onClick={()=>onChoose(template.id)}><PageIcon icon={template.icon}/><strong>{template.title}</strong><p>{template.description}</p></UIButton>)}</div></VStack></Dialog>;
}
