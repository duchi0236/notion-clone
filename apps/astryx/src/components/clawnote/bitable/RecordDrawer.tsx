"use client";
import { UIInput } from '@/components/clawnote/ui/controls';
import { Card } from "@astryxdesign/core/Card";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Field as FormField } from "@astryxdesign/core/Field";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack,VStack } from "@astryxdesign/core/Stack";
import { Tab,TabList } from "@astryxdesign/core/TabList";
import { Heading,Text } from "@astryxdesign/core/Text";

import { confirm } from "@/components/ui/confirm";
import { ChevronDown,ChevronUp,Paperclip,Send,Trash2,X } from "lucide-react";
import { useEffect,useMemo,useState } from "react";
import { CellInput,CellValue } from "./Cell";
import { bitableApi } from "./api";
import { cellValue,formatValue } from "./fieldMeta";
import type { AttachmentValue,BitableContext,Field,FieldType,RowComment,RowRevision,Table } from "./types";

// 只读展示的字段类型（值来自计算 / 行元数据，抽屉里不可编辑）
const READONLY_TYPES: FieldType[] = [
  "formula",
  "lookup",
  "autoNumber",
  "createdTime",
  "modifiedTime",
  "createdBy",
  "modifiedBy",
];

type TabKey = "fields" | "comments" | "history";

const TABS: { key: TabKey; label: string }[] = [
  { key: "fields", label: "字段" },
  { key: "comments", label: "评论" },
  { key: "history", label: "历史" },
];

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const diff = Date.now() - t;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return new Date(t).toLocaleDateString("zh-CN");
}

function Skeleton() {
  return (
    <div className="space-y-3 py-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="animate-pulse space-y-1.5">
          <div className="h-3 w-24 rounded bg-slate-100" />
          <div className="h-3 w-full rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function EmptyHint({ children }: { children: string }) {
  return <Text type="supporting" display="block" justify="center" className="cn-record-empty">{children}</Text>;
}

const CUSTOM_FIELD_TYPES: FieldType[] = ["checkbox", "rating", "progress", "link", "attachment"];

export function RecordDrawer({
  table,
  ctx,
  rowId,
  orderedRowIds,
  onClose,
  onUpdateCell,
  onDelete,
  onNavigate,
}: {
  table: Table;
  ctx: BitableContext;
  rowId: string;
  orderedRowIds: string[];
  onClose: () => void;
  onUpdateCell: (rowId: string, fieldId: string, value: unknown) => void;
  onDelete: (rowId: string) => Promise<void> | void;
  onNavigate: (rowId: string) => void;
}) {
  const row = table.rows.find((r) => r.id === rowId);
  const primary = useMemo(() => table.schema.find((f) => f.primary) ?? table.schema[0], [table.schema]);
  const [tab, setTab] = useState<TabKey>("fields");
  const [comments, setComments] = useState<RowComment[] | null>(null);
  const [revisions, setRevisions] = useState<RowRevision[] | null>(null);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);

  // 行被删（或不在当前表里）时直接关闭
  useEffect(() => {
    if (!row) onClose();
  }, [row, onClose]);

  // 切换记录时清空已加载的评论/历史，回到对应 tab 会按需重新加载
  useEffect(() => {
    setComments(null);
    setRevisions(null);
    setCommentText("");
  }, [rowId]);

  useEffect(() => {
    if (tab !== "comments" || comments !== null) return;
    let alive = true;
    void bitableApi.listComments(rowId).then((res) => {
      if (alive) setComments(res?.comments ?? []);
    });
    return () => {
      alive = false;
    };
  }, [tab, comments, rowId]);

  useEffect(() => {
    if (tab !== "history" || revisions !== null) return;
    let alive = true;
    void bitableApi.listRevisions(rowId).then((res) => {
      if (alive) setRevisions(res?.revisions ?? []);
    });
    return () => {
      alive = false;
    };
  }, [tab, revisions, rowId]);

  const idx = orderedRowIds.indexOf(rowId);
  const prevId = idx > 0 ? orderedRowIds[idx - 1] : null;
  const nextId = idx >= 0 && idx < orderedRowIds.length - 1 ? orderedRowIds[idx + 1] : null;

  if (!row) return null;
  const currentRow = row;

  const title = formatValue(primary, cellValue(primary, currentRow), ctx);

  async function handleDelete() {
    if (await confirm({ title: "删除这条记录？", body: "删除后无法恢复。", danger: true, confirmText: "删除" })) {
      await onDelete(rowId);
    }
  }

  async function sendComment() {
    const text = commentText.trim();
    if (!text || sending) return;
    setSending(true);
    const res = await bitableApi.addComment(rowId, text);
    setSending(false);
    if (res?.comment) {
      setComments((prev) => [...(prev ?? []), res.comment]);
      setCommentText("");
    }
  }

  async function removeComment(comment: RowComment) {
    if (!(await confirm({ title: "删除这条评论？", danger: true, confirmText: "删除" }))) return;
    await bitableApi.deleteComment(rowId, comment.id);
    setComments((prev) => (prev ? prev.filter((c) => c.id !== comment.id) : prev));
  }

  function renderField(field: Field) {
    const value = cellValue(field, currentRow);
    const custom = READONLY_TYPES.includes(field.type) || CUSTOM_FIELD_TYPES.includes(field.type);
    if (!custom) {
      return (
        <CellInput
          key={field.id}
          labeled
          field={field}
          value={value}
          onChange={(v) => onUpdateCell(currentRow.id, field.id, v)}
        />
      );
    }
    let body;
    if (field.type === "attachment") {
      const files = Array.isArray(currentRow.data[field.id]) ? (currentRow.data[field.id] as AttachmentValue[]) : [];
      body = files.length === 0 ? <Text type="supporting">无附件</Text> : (
        <HStack gap={1} className="cn-record-files">
          {files.map((f, i) => (
            <span key={`${f.url}_${i}`} className="cn-record-file">
              <Paperclip size={12} strokeWidth={1.5} />
              <span>{f.name}</span>
            </span>
          ))}
        </HStack>
      );
    } else if (READONLY_TYPES.includes(field.type) || field.type === "link") {
      body = <CellValue field={field} value={value} row={currentRow} schema={table.schema} ctx={ctx} />;
    } else {
      body = (
        <CellInput
          field={field}
          value={value}
          onChange={(v) => onUpdateCell(currentRow.id, field.id, v)}
        />
      );
    }
    return (
      <FormField key={field.id} label={field.name} inputID={`record-${field.id}`} isGroupLabel>
        <div id={`record-${field.id}`} className="cn-record-value">{body}</div>
      </FormField>
    );
  }

  return (
    <Drawer isOpen onOpenChange={open=>{if(!open)onClose()}} label={`${table.name} 记录详情`} width={440} padding={0} className="cn-record-drawer">
      <div className="flex h-full min-h-0 flex-col">
        {/* 头部：标题 + 上下条导航 + 删除 + 关闭 */}
        <HStack gap={1} vAlign="center" className="cn-record-header">
          <Heading level={3} maxLines={1} color={title ? "primary" : "secondary"} className="cn-record-title">
            {title || "未命名记录"}
          </Heading>
          <IconButton label="上一条记录" icon={<ChevronUp size={16} strokeWidth={1.5} />} variant="ghost" isDisabled={!prevId} onClick={() => prevId && onNavigate(prevId)} />
          <Text type="supporting" hasTabularNumbers>{idx >= 0 ? idx + 1 : "—"} / {orderedRowIds.length}</Text>
          <IconButton label="下一条记录" icon={<ChevronDown size={16} strokeWidth={1.5} />} variant="ghost" isDisabled={!nextId} onClick={() => nextId && onNavigate(nextId)} />
          <span className="cn-record-divider" aria-hidden />
          <IconButton label="删除记录" icon={<Trash2 size={16} strokeWidth={1.5} />} variant="ghost" className="cn-record-delete" onClick={handleDelete} />
          <IconButton label="关闭" icon={<X size={16} strokeWidth={1.5} />} variant="ghost" onClick={onClose} />
        </HStack>

        {/* Tab 切换 */}
        <TabList role="tablist" aria-label="记录详情分区" value={tab} onChange={value=>setTab(value as TabKey)} layout="fill" className="cn-record-tabs">
          {TABS.map(({key,label})=><Tab key={key} value={key} label={label}/>)}
        </TabList>

        {/* 字段 */}
        {tab === "fields" && (
          <div role="tabpanel" aria-label="字段" className="cn-record-panel">
            <FormLayout direction="horizontal-labels" className="cn-record-fields">
              {table.schema.map((field) => renderField(field))}
            </FormLayout>
          </div>
        )}

        {/* 评论 */}
        {tab === "comments" && (
          <div role="tabpanel" aria-label="评论" className="flex min-h-0 flex-1 flex-col">
            <div className="cn-record-panel">
              {comments === null ? (
                <Skeleton />
              ) : comments.length === 0 ? (
                <EmptyHint>还没有评论</EmptyHint>
              ) : (
                <VStack gap={2}>
                  {comments.map((c) => (
                    <Card key={c.id} variant="muted" padding={3} className="cn-record-comment">
                      <HStack gap={2} vAlign="center">
                        <span className="cn-record-avatar" aria-hidden>{c.author.slice(0, 1)}</span>
                        <Text type="label" weight="medium" maxLines={1}>{c.author}</Text>
                        <Text type="supporting">{relativeTime(c.createdAt)}</Text>
                        <IconButton label="删除评论" icon={<Trash2 size={14} strokeWidth={1.5} />} variant="ghost" size="sm" className="cn-record-comment-delete" onClick={() => void removeComment(c)} />
                      </HStack>
                      <Text type="body" display="block" className="cn-record-comment-body">{c.body}</Text>
                    </Card>
                  ))}
                </VStack>
              )}
            </div>
            <HStack gap={2} vAlign="center" className="cn-record-composer">
              <UIInput
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void sendComment();
                  }
                }}
                placeholder="写下评论…"
                aria-label="评论内容"
              />
              <IconButton label="发送评论" icon={<Send size={16} strokeWidth={1.5} />} variant="primary" isDisabled={!commentText.trim() || sending} onClick={() => void sendComment()} />
            </HStack>
          </div>
        )}

        {/* 历史 */}
        {tab === "history" && (
          <div role="tabpanel" aria-label="历史" className="cn-record-panel">
            {revisions === null ? (
              <Skeleton />
            ) : revisions.length === 0 ? (
              <EmptyHint>暂无修改记录</EmptyHint>
            ) : (
              <VStack gap={2}>
                {revisions.map((rev) => (
                  <Card key={rev.id} variant="muted" padding={3}>
                    <HStack gap={2} vAlign="center">
                      <Text type="label" weight="medium">{rev.author || "系统"}</Text>
                      <Text type="supporting">{relativeTime(rev.createdAt)}</Text>
                    </HStack>
                    <VStack gap={1} className="cn-record-diff">
                      {Object.entries(rev.diff).map(([fieldId, change]) => {
                        const field = table.schema.find((f) => f.id === fieldId);
                        const fromText = field ? formatValue(field, change.from, ctx) : String(change.from ?? "");
                        const toText = field ? formatValue(field, change.to, ctx) : String(change.to ?? "");
                        return (
                          <HStack key={fieldId} gap={1} vAlign="center" className="cn-record-diff-row">
                            <Text type="supporting">{field?.name ?? fieldId}</Text>
                            <Text type="body" color={fromText ? "secondary" : "placeholder"} hasStrikethrough={Boolean(fromText)}>{fromText || "空"}</Text>
                            <Text type="supporting">→</Text>
                            <Text type="body" weight={toText ? "medium" : "normal"} color={toText ? "primary" : "placeholder"}>{toText || "空"}</Text>
                          </HStack>
                        );
                      })}
                    </VStack>
                  </Card>
                ))}
              </VStack>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
