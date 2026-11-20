import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { FileText, Save, Table2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { fieldOptionLabel, fieldOptionValue, type CollectionRow, type FieldSchema } from "@/components/database/types";
import { confirm } from "@/components/ui/confirm";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

type RecordDetail = CollectionRow & { collection?: { id: string; name: string; schema: FieldSchema[] } };
type Notice = { text: string; error?: boolean };

export function DatabaseRecordPage({ rowId }: { rowId: string }) {
  const [row, setRow] = useState<RecordDetail | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDocument, setPendingDocument] = useState<string | null>(null);
  const path = `/api/collection-rows/${encodeURIComponent(rowId)}`;

  useEffect(() => {
    const request = new AbortController();
    void apiResult<{ row: RecordDetail }>(path, { signal: request.signal }).then(response => {
      if (request.signal.aborted) return;
      if (response.ok && response.data?.row) {
        setRow(response.data.row);
        setDraft(response.data.row.data ?? {});
      } else setNotice({ text: response.ok ? "记录不可用" : response.error, error: true });
    });
    return () => request.abort();
  }, [path]);

  async function persist(documentId?: string) {
    const response = await apiResult<{ row: RecordDetail }>(path, {
      method: "PUT", body: JSON.stringify({ data: draft, documentId }),
    });
    if (!response.ok) throw new Error(response.error);
    if (!response.data?.row) throw new Error("服务未返回更新后的记录。");
    setRow(response.data.row);
  }

  async function act(operation: () => Promise<void>, done?: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await operation();
      if (done) setNotice({ text: done });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "操作失败，请重试。", error: true });
    } finally { setBusy(false); }
  }

  async function linkDocument() {
    let id = pendingDocument;
    if (!id) {
      const title = String(draft.name ?? "未命名记录");
      const heading = document.createElement("h1");
      heading.textContent = title;
      const response = await apiResult<{ document: { id: string } }>("/api/documents", {
        method: "POST", body: JSON.stringify({
          title, icon: "📄", contentHtml: `${heading.outerHTML}<p>由数据库记录创建。</p>`,
          contentText: title, tags: [row?.collection?.name ?? "Database"],
        }),
      });
      if (!response.ok) throw new Error(response.error);
      if (!response.data?.document?.id) throw new Error("服务未返回文档 ID。");
      id = response.data.document.id;
      setPendingDocument(id);
    }
    await persist(id);
    setPendingDocument(null);
  }

  async function remove() {
    if (!await confirm({ title: "删除这条记录？", confirmText: "删除", danger: true })) return;
    void act(async () => {
      const response = await apiResult(path, { method: "DELETE" });
      if (!response.ok) throw new Error(response.error);
      window.location.assign("/database");
    });
  }

  return (
    <UtilityPage workbench title={row ? String(draft.name ?? "未命名记录") : "数据库记录"} label="数据库记录" backHref="/database"
      backLabel="返回数据库" icon={<Table2 size={16} />} description={row?.collection?.name} className="cn-record-page">
      <UtilityNotice notice={notice} />
      {!row && !notice && <Text role="status" color="secondary">正在读取记录…</Text>}
      {row && <>
        <HStack gap={2} wrap="wrap" vAlign="center">
          <Button label="保存记录" icon={<Save size={15} />} variant="primary" className="cn-route-primary" isDisabled={busy}
            onClick={() => void act(() => persist(), "已保存记录")} />
          {row.documentId ? <Button href={`/clawnote?doc=${encodeURIComponent(row.documentId)}`} label="打开关联页面" icon={<FileText size={15} />} />
            : <Button label={pendingDocument ? "重试关联页面" : "创建关联页面"} icon={<FileText size={15} />} isDisabled={busy}
                onClick={() => void act(linkDocument, "已关联页面")} />}
          <Button label="删除记录" icon={<Trash2 size={15} />} variant="ghost" isDisabled={busy} onClick={() => void remove()} />
        </HStack>
        <Card padding={5} className="cn-route-surface cn-route-card">
          <VStack gap={4}>
            <Heading level={2}>记录属性</Heading>
            {row.collection?.schema.map(field => {
              const value = String(draft[field.id] ?? "");
              const change = (next: string) => setDraft(previous => ({ ...previous, [field.id]: next }));
              return field.type === "select"
                ? <Selector key={field.id} label={field.name} value={value} onChange={change} isDisabled={busy}
                    options={[{ value: "", label: "空" }, ...(field.options ?? []).map(option => ({ value: fieldOptionValue(option), label: fieldOptionLabel(option) }))]} />
                : <TextInput key={field.id} label={field.name} value={value} onChange={change} isDisabled={busy} />;
            })}
          </VStack>
        </Card>
      </>}
    </UtilityPage>
  );
}
