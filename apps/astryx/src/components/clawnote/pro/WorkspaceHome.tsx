"use client";

import { UIButton, UIInput } from "@/components/clawnote/ui/controls";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { ChevronRight, FileText, Plus, RotateCcw, Star, Trash2, X } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { List, ListItem } from "@astryxdesign/core/List";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Layout";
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
  const raw = doc.text || doc.summary || "";
  if (/\{[^}]*:[^}]*\}/.test(raw) && /(?:font-family|margin|padding|background|display)\s*:/i.test(raw)) {
    return "交互式页面文档";
  }
  const cleaned = raw
    .replace(/(?:本地来源|文件路径|Source|Path)\s*[:：]\s*\S+/gi, "")
    .replace(/\/Users\/[^\s]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "空白文档";
}

function updatedLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", timeZone: "Asia/Shanghai" }).format(date);
}

export function WorkspaceHome({ docs, recentDocIds, onOpenDoc, onCreateDoc, onCreateWith, onNavigate }: Props) {
  const [filter, setFilter] = useState("all");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("zh-CN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Shanghai" }).format(now),
  );
  const greeting = hour < 5 ? "夜深了" : hour < 11 ? "早上好" : hour < 13 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  const dateLabel = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Shanghai",
  }).format(now);

  const orderedDocs = useMemo(
    () => [...docs].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [docs],
  );
  const recent = useMemo(() => {
    const ids = [...new Set([...recentDocIds, ...orderedDocs.map((doc) => doc.id)])];
    return ids
      .map((id) => docs.find((doc) => doc.id === id))
      .filter((doc): doc is Doc => Boolean(doc))
      .slice(0, 3);
  }, [docs, orderedDocs, recentDocIds]);
  const tags = useMemo(() => [...new Set(docs.flatMap((doc) => doc.tags))].slice(0, 3), [docs]);
  const visibleDocs = orderedDocs.filter(
    (doc) => filter === "all" || (filter === "favorites" ? doc.isFavorite : doc.tags.includes(filter.slice(4))),
  );

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportError("");
    try {
      const raw = await file.text();
      const html = /\.html?$/i.test(file.name)
        ? raw
        : /\.(md|markdown)$/i.test(file.name)
          ? markdownToHtml(raw)
          : `<p>${raw
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .split(/\n{2,}/)
              .filter(Boolean)
              .join("</p><p>")
              .replace(/\n/g, "<br/>")}</p>`;
      onCreateWith({ title: file.name.replace(/\.[^.]+$/, ""), html });
    } catch {
      setImportError("文件读取失败，请重新选择文件。");
    }
  }

  return (
    <div className="cn-home">
      <div className="cn-home-content">
        {/* Minimalist Hero: focus & breathing room */}
        <header className="cn-home-hero">
          <div className="cn-home-hero-copy">
            <h1>{greeting}</h1>
            <p className="cn-home-description">
              {dateLabel} · {docs.length} 篇文档
            </p>
          </div>
          <div className="cn-quick-actions">
            <Button
              label="新建文档"
              variant="primary"
              className="cn-route-primary"
              icon={<Plus size={15} />}
              onClick={onCreateDoc}
            />
            <UIButton className="cn-home-text-action" onClick={() => setTemplatesOpen(true)}>
              从模板
            </UIButton>
            <UIButton className="cn-home-text-action" onClick={() => fileRef.current?.click()}>
              导入
            </UIButton>
          </div>
        </header>

        {importError && (
          <Text role="alert" className="cn-inline-error">
            {importError}
          </Text>
        )}

        {/* Recent: 3 pure cards */}
        <section className="cn-home-section" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="cn-home-label">
            最近
          </h2>

          {recent.length ? (
            <div className="cn-home-recent-grid">
              {recent.map((doc) => (
                <UIButton
                  key={doc.id}
                  className="cn-home-recent-card"
                  onClick={() => onOpenDoc(doc.id)}
                  aria-label={`打开文档：${docDisplayTitle(doc)}`}
                >
                  <div className="cn-home-recent-top">
                    <span className="cn-home-recent-icon">
                      <PageIcon icon={doc.icon} />
                    </span>
                    <span className="cn-home-recent-date">{updatedLabel(doc.updatedAt)}</span>
                  </div>
                  <strong className="cn-home-recent-title">{docDisplayTitle(doc)}</strong>
                  <p className="cn-home-recent-excerpt">{excerpt(doc)}</p>
                </UIButton>
              ))}
            </div>
          ) : (
            <div className="cn-home-empty-card">
              <FileText size={22} />
              <strong>开始你的第一篇文档</strong>
              <p>空白一页，随时记录。</p>
            </div>
          )}
        </section>

        {/* Library: quiet borderless list */}
        <section className="cn-home-section" aria-labelledby="library-heading">
          <div className="cn-home-lib-head">
            <h2 id="library-heading" className="cn-home-label">
              文档
            </h2>
            <div className="cn-home-filters" role="tablist" aria-label="筛选我的文档">
              {[
                { key: "all", label: "全部" },
                { key: "favorites", label: "收藏" },
                ...tags.map((tag) => ({ key: `tag:${tag}`, label: tag })),
              ].map((item) => (
                <UIButton
                  key={item.key}
                  role="tab"
                  aria-selected={filter === item.key}
                  className="cn-home-filter-pill"
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}
                </UIButton>
              ))}
            </div>
          </div>

          {visibleDocs.length ? (
            <div className="cn-library-list" role="list">
              {visibleDocs.slice(0, 8).map((doc) => (
                <UIButton
                  key={doc.id}
                  role="listitem"
                  className="cn-library-row"
                  onClick={() => onOpenDoc(doc.id)}
                >
                  <span className="cn-library-row-main">
                    <PageIcon icon={doc.icon} />
                    <span className="cn-library-row-title">{docDisplayTitle(doc)}</span>
                    {doc.isFavorite && <Star size={12} className="cn-home-star" />}
                  </span>
                  <span className="cn-library-row-meta">
                    {doc.tags[0] && <span className="cn-home-tag-text">{doc.tags[0]}</span>}
                    <time className="cn-home-time">{updatedLabel(doc.updatedAt)}</time>
                  </span>
                </UIButton>
              ))}
            </div>
          ) : (
            <p className="cn-filter-empty">
              {filter === "favorites" ? "还没有收藏的文档。" : "这个分类下还没有文档。"}
            </p>
          )}

          {visibleDocs.length > 8 && (
            <UIButton className="cn-home-more-link" onClick={() => onNavigate("docs")}>
              <span>查看全部 {visibleDocs.length} 篇</span>
              <ChevronRight size={13} />
            </UIButton>
          )}
        </section>
      </div>

      <UIInput ref={fileRef} type="file" accept=".md,.markdown,.txt,.html,.htm" hidden onChange={importFile} />
      {templatesOpen && (
        <TemplateChooser
          onClose={() => setTemplatesOpen(false)}
          onChoose={(id) => {
            const template = documentTemplates.find((item) => item.id === id);
            if (template) onCreateWith({ title: template.title, html: template.contentHtml, icon: template.icon, tags: template.tags });
            setTemplatesOpen(false);
          }}
        />
      )}
    </div>
  );
}

export function WorkspaceTrash({ docs, onRestore }: { docs: Doc[]; onRestore: (id: string) => void }) {
  return (
    <VStack gap={0} className="cn-home">
      <HStack as="header" gap={3} vAlign="center" justify="between" className="cn-topbar">
        <HStack gap={2} vAlign="center" className="cn-breadcrumb">
          <Text type="supporting">我的工作空间</Text>
          <ChevronRight size={13} />
          <Text type="label" weight="medium">
            回收站
          </Text>
        </HStack>
        <Text type="supporting" className="cn-header-caption">
          {docs.length} 篇文档
        </Text>
      </HStack>
      <VStack gap={4} className="cn-home-content">
        <HStack className="cn-home-intro">
          <VStack gap={1}>
            <Heading level={1}>回收站</Heading>
            <Text type="large" color="secondary" className="cn-home-description">
              移除的文档保留在这里，你可以随时恢复。
            </Text>
          </VStack>
        </HStack>
        {docs.length ? (
          <List density="compact" edge="flush">
            {docs.map((doc) => (
              <ListItem
                key={doc.id}
                label={docDisplayTitle(doc)}
                description={`最后更新 ${updatedLabel(doc.updatedAt)}`}
                startContent={<PageIcon icon={doc.icon} />}
                endContent={<Button label="恢复" icon={<RotateCcw size={16} />} variant="ghost" onClick={() => onRestore(doc.id)} />}
              />
            ))}
          </List>
        ) : (
          <VStack gap={3} hAlign="center" className="cn-home-empty">
            <Trash2 size={28} />
            <Heading level={3}>回收站是空的</Heading>
            <Text type="supporting">删除的文档会出现在这里，重要内容仍有找回的余地。</Text>
          </VStack>
        )}
      </VStack>
    </VStack>
  );
}

function TemplateChooser({ onClose, onChoose }: { onClose: () => void; onChoose: (id: string) => void }) {
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      width={640}
      padding={6}
      aria-label="选择文档模板"
    >
      <VStack gap={5}>
        <HStack hAlign="between" vAlign="center">
          <Heading level={2}>从模板开始</Heading>
          <Button label="关闭模板选择" icon={<X size={16} />} isIconOnly variant="ghost" onClick={onClose} />
        </HStack>
        <Text>选好结构，把注意力留给内容。</Text>
        <List density="compact" edge="flush">
          {documentTemplates.map((template) => (
            <ListItem
              key={template.id}
              label={template.title}
              description={template.description}
              startContent={<PageIcon icon={template.icon} />}
              onClick={() => onChoose(template.id)}
            />
          ))}
        </List>
      </VStack>
    </Dialog>
  );
}
