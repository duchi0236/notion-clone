"use client";


import {UIButton,UIInput} from '@/components/clawnote/ui/controls';
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUpRight, Bot, CalendarDays, ChevronRight, Clock3, FilePlus2, FileText, FolderTree, LayoutTemplate, Plus, RotateCcw, Search, Settings, Star, Trash2, Upload, X } from "lucide-react";
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {List,ListItem} from '@astryxdesign/core/List';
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
    {key:'title',header:'名称',width:proportional(1),renderCell:doc=><Button className="cn-row-button" variant="ghost" width="100%" icon={<span className="cn-library-marks"><PageIcon icon={doc.icon}/>{doc.isFavorite&&<Star size={12}/>}</span>} label={docDisplayTitle(doc)} onClick={()=>onOpenDoc(doc.id)}/>},
    {key:'tags',header:'分类',width:pixel(160),renderCell:doc=><Text className="cn-home-tag">{doc.tags.slice(0,2).join(' · ')||'未分类'}</Text>},
    {key:'updated',header:'最后编辑',width:pixel(136),renderCell:doc=><Text className="cn-home-time">{updatedLabel(doc.updatedAt)}</Text>},
  ];
  return <VStack className="cn-home" gap={0}>
    <HStack className="cn-topbar" hAlign="between" vAlign="center"><Text className="cn-header-caption">主页</Text><HStack gap={2}><UIButton className="cn-icon-button cn-home-settings" onClick={()=>onNavigate("settings")} aria-label="工作空间设置"><Settings size={16}/></UIButton><UIButton className="cn-icon-button" onClick={onSearch} aria-label="搜索工作空间"><Search size={16}/></UIButton><UIButton className="cn-icon-button" onClick={onCreateDoc} aria-label="新建文档"><Plus size={16}/></UIButton></HStack></HStack>
    <VStack className="cn-home-content" gap={0}>
      <HStack className="cn-home-intro" hAlign="between" vAlign="start"><VStack gap={1}><Heading level={1}>我的工作空间</Heading><Text className="cn-home-description">{dateLabel}。接着上次的想法，继续写。</Text></VStack><UIButton className="cn-ai-shortcut" onClick={()=>onNavigate('ai')}><Bot size={16}/>与 AI 一起思考</UIButton></HStack>
      <HStack className="cn-quick-actions" gap={2}><Button label="空白文档" icon={<Plus size={16}/>} onClick={onCreateDoc}/><Button label="从模板开始" icon={<LayoutTemplate size={16}/>} onClick={()=>setTemplatesOpen(true)}/><Button label="导入文件" icon={<Upload size={16}/>} onClick={()=>fileRef.current?.click()}/></HStack>
      {importError&&<Text role="alert" className="cn-inline-error">{importError}</Text>}
      <Grid className="cn-home-overview" gap={6}>
      <Card padding={6} className="cn-recents cn-raised-panel" aria-labelledby="recent-heading"><HStack className="cn-section-heading" hAlign="between" vAlign="center"><Heading level={2} id="recent-heading">最近打开</Heading><UIButton label="全部文档" icon={<ArrowUpRight size={14}/>} onClick={()=>libraryRef.current?.scrollIntoView({behavior:'instant',block:'start'})} /></HStack>
        {recent.length?<List density="compact" edge="flush">{recent.map(doc=><ListItem key={doc.id} label={docDisplayTitle(doc)} description={`${excerpt(doc)} · ${updatedLabel(doc.updatedAt)}`} startContent={<PageIcon icon={doc.icon}/>} endContent={<ChevronRight size={16}/>} onClick={()=>onOpenDoc(doc.id)} aria-label={`打开文档：${docDisplayTitle(doc)}`}/>)}</List>:<VStack className="cn-home-empty" gap={3}><FileText size={24}/><Heading level={2}>开始你的第一篇文档</Heading><Text>创建空白文档，或从模板开始。</Text><Button label="新建文档" variant="primary" onClick={onCreateDoc}/></VStack>}
      </Card>
      <Card padding={6} className="cn-home-desk cn-raised-panel" aria-label="工作台入口">
        <Heading level={2}>工作台</Heading>
        <List density="compact" edge="flush">
          <ListItem label="生产记录" description="进展与每一次迭代" startContent={<FolderTree size={18}/>} endContent={<ChevronRight size={14}/>} onClick={()=>onNavigate('production')} />
          <ListItem label="日历" description="安排接下来的工作" startContent={<CalendarDays size={18}/>} endContent={<ChevronRight size={14}/>} onClick={()=>onNavigate('calendar')} />
          <ListItem label="AI 助手" description="整理、规划与执行" startContent={<Bot size={18}/>} endContent={<ChevronRight size={14}/>} onClick={()=>onNavigate('ai')} />
        </List>
      </Card>
      </Grid>
      <section ref={libraryRef} className="cn-library-section" aria-labelledby="library-heading"><Card padding={0} className="cn-library cn-raised-panel"><VStack padding={6} gap={0} className="cn-library-heading"><HStack className="cn-section-heading" hAlign="between" vAlign="center"><Heading level={2} id="library-heading">我的文档</Heading><Text className="cn-header-caption">{docs.length} 篇文档</Text></HStack>
        <TabList value={filter} onChange={setFilter} aria-label="筛选我的文档" hasDivider={false} size="sm"><Tab value="all" label="全部"/><Tab value="favorites" label="已收藏"/>{tags.map(tag=><Tab key={tag} value={'tag:'+tag} label={tag}/>)}</TabList></VStack>
        <div className="cn-home-table"><Table columns={columns} data={visibleDocs.slice(0,8)}/></div>
        {!visibleDocs.length&&<Text className="cn-filter-empty">{filter==='favorites'?'还没有收藏的文档。在文档右上角点击星标，即可收藏。':'这个分类下还没有文档。'}</Text>}
        {visibleDocs.length>8&&<UIButton className="cn-list-more" onClick={()=>onNavigate('docs')}>查看全部 {visibleDocs.length} 篇文档<ChevronRight size={13}/></UIButton>}
      </Card></section>
    </VStack>
    <UIInput ref={fileRef} type="file" accept=".md,.markdown,.txt,.html,.htm" hidden onChange={importFile}/>
    {templatesOpen&&<TemplateChooser onClose={()=>setTemplatesOpen(false)} onChoose={id=>{const template=documentTemplates.find(item=>item.id===id);if(template)onCreateWith({title:template.title,html:template.contentHtml,icon:template.icon,tags:template.tags});setTemplatesOpen(false)}}/>}
  </VStack>;
}

function BookMark() { return <FileText size={12} aria-hidden="true" />; }

export function WorkspaceTrash({ docs, onRestore }: { docs: Doc[]; onRestore: (id: string) => void }) {
  return (
    <VStack gap={0} className="cn-home">
      <HStack as="header" gap={3} vAlign="center" justify="between" className="cn-topbar"><HStack gap={2} vAlign="center" className="cn-breadcrumb"><Text type="supporting">我的工作空间</Text><ChevronRight size={13} /><Text type="label" weight="medium">回收站</Text></HStack><Text type="supporting" className="cn-header-caption">{docs.length} 篇文档</Text></HStack>
      <VStack gap={4} className="cn-home-content">
        <HStack className="cn-home-intro"><VStack gap={1}><Heading level={1}>回收站</Heading><Text type="large" color="secondary" className="cn-home-description">移除的文档保留在这里，你可以随时恢复。</Text></VStack></HStack>
        {docs.length ? <List density="compact" edge="flush">{docs.map((doc) => <ListItem key={doc.id} label={docDisplayTitle(doc)} description={`最后更新 ${updatedLabel(doc.updatedAt)}`} startContent={<PageIcon icon={doc.icon} />} endContent={<Button label="恢复" icon={<RotateCcw size={16} />} variant="ghost" onClick={() => onRestore(doc.id)} />} />)}</List> : <VStack gap={3} hAlign="center" className="cn-home-empty"><Trash2 size={28} /><Heading level={3}>回收站是空的</Heading><Text type="supporting">删除的文档会出现在这里，重要内容仍有找回的余地。</Text></VStack>}
      </VStack>
    </VStack>
  );
}

function TemplateChooser({ onClose, onChoose }: { onClose: () => void; onChoose: (id: string) => void }) {
  return <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={640} padding={6} aria-label="选择文档模板"><VStack gap={5}><HStack hAlign="between" vAlign="center"><Heading level={2}>从模板开始</Heading><Button label="关闭模板选择" icon={<X size={16}/>} isIconOnly variant="ghost" onClick={onClose}/></HStack><Text>选好结构，把注意力留给内容。</Text><List density="compact" edge="flush">{documentTemplates.map(template=><ListItem key={template.id} label={template.title} description={template.description} startContent={<PageIcon icon={template.icon}/>} onClick={()=>onChoose(template.id)}/>)}</List></VStack></Dialog>;
}
