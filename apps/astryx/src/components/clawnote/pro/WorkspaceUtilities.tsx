import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ArrowLeft, Copy, File, KeyRound, Plus, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { UIInput } from "@/components/clawnote/ui/controls";
import { formatDateTime } from "@/lib/utils";
import { apiResult } from "./api";

type StoredFile = { filename: string; size: number; updatedAt: string; url: string };
type AccessKey = { id: string; name: string; scopes: string[]; lastUsedAt?: string | null };
type Notice = { text: string; error?: boolean };

function useUtilitiesList<T>(path: string, key: string) {
  const [items, setItems] = useState<T[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await apiResult<Record<string, T[]>>(path, { signal });
    if (signal?.aborted) return;
    if (response.ok && Array.isArray(response.data?.[key])) {
      setItems(response.data[key]);
    } else {
      setNotice({ text: response.ok ? "无法读取列表" : response.error, error: true });
    }
  }, [key, path]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  async function remove(url: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await apiResult(url, { method: "DELETE" });
      if (response.ok) await load();
      else setNotice({ text: response.error, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice({ text: message });
    } catch {
      setNotice({ text: "无法访问剪贴板，请手动复制。", error: true });
    }
  }

  return { items, busy, setBusy, notice, setNotice, load, remove, copy };
}

export function UtilityPage({ title, description, icon, children, backHref = "/clawnote", backLabel = "返回工作台", className = "", label = title, workbench = false }: {
  title: string; description?: string; icon: ReactNode; children: ReactNode;
  backHref?: string | null; backLabel?: string; className?: string; label?: string; workbench?: boolean;
}) {
  const content = (
    <VStack as="section" gap={5} className="cn-utility-content">
      <VStack gap={1}>
        <Heading level={1}>{title}</Heading>
        {description && <Text color="secondary">{description}</Text>}
      </VStack>
      {children}
    </VStack>
  );
  return (
    <main className={`claw-product cn-utility-page ${workbench ? "cn-utility-workbench" : ""} ${className}`}>
      <HStack as="header" gap={2} vAlign="center" className="cn-module-topbar">
        {backHref && <Button href={backHref} label={backLabel} icon={<ArrowLeft size={16} />} variant="ghost" />}
        <HStack gap={2} vAlign="center" className="cn-utility-module">{icon}<span>{label}</span></HStack>
      </HStack>
      {workbench ? <div className="cn-utility-workspace">{content}</div> : content}
    </main>
  );
}

export function UtilityNotice({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return <Text role={notice.error ? "alert" : "status"} className="cn-utility-notice" data-error={notice.error || undefined}>{notice.text}</Text>;
}

function formatSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function WorkspaceFiles() {
  const list = useUtilitiesList<StoredFile>("/api/files", "files");
  const input = useRef<HTMLInputElement>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || list.busy || list.items === null) return;
    list.setBusy(true);
    list.setNotice(null);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/files", { method: "POST", body: data });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        list.setNotice({ text: error?.error || "上传失败，请重试。", error: true });
        return;
      }
      list.setNotice({ text: "上传成功" });
      await list.load();
    } catch {
      list.setNotice({ text: "无法连接服务器，请重新选择文件。", error: true });
    } finally {
      list.setBusy(false);
    }
  }

  return (
    <UtilityPage title="文件" description="上传图片、PDF、Markdown 或附件，复制链接插入文档。" icon={<File size={16} />}>
      <HStack wrap="wrap" gap={3} vAlign="center">
        <UIInput ref={input} type="file" hidden aria-label="选择上传文件" onChange={upload} />
        <Button label={list.busy ? "正在处理…" : "上传文件"} icon={<Upload size={16} />} variant="primary"
          className="cn-utility-primary bg-blue-600 hover:bg-blue-700"
          isDisabled={list.busy || list.items === null} onClick={() => input.current?.click()} />
        <Text type="supporting" color="secondary">单个文件最大 20 MB</Text>
      </HStack>
      <UtilityNotice notice={list.notice} />
      <Card padding={0} className="cn-utility-list" aria-label="已上传文件">
        {list.items?.length ? list.items.map(file => (
          <HStack key={file.filename} gap={3} vAlign="center" justify="between" className="cn-utility-row">
            <VStack gap={1} className="cn-utility-row-text">
              <a href={file.url} target="_blank" rel="noreferrer">{file.filename}</a>
              <Text type="supporting" color="secondary">{formatSize(file.size)} · {formatDateTime(file.updatedAt)}</Text>
            </VStack>
            <HStack gap={1} className="cn-utility-row-actions">
              <Button label="复制链接" icon={<Copy size={16} />} isIconOnly variant="ghost" onClick={() => list.copy(file.url, "已复制链接")} />
              <Button label="删除文件" icon={<Trash2 size={16} />} isIconOnly variant="ghost" isDisabled={list.busy}
                onClick={() => list.remove(`/api/files?filename=${encodeURIComponent(file.filename)}`)} />
            </HStack>
          </HStack>
        )) : <Text className="cn-utility-empty" color="secondary">{list.items ? "暂无上传文件" : list.notice ? "文件列表不可用" : "正在读取文件…"}</Text>}
      </Card>
    </UtilityPage>
  );
}

export function WorkspaceAccessKeys() {
  const list = useUtilitiesList<AccessKey>("/api/tokens", "tokens");
  const [name, setName] = useState("OpenClaw Access Key");
  const [newValue, setNewValue] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (list.busy || list.items === null || !name.trim()) return;
    list.setNotice(null);
    setNewValue("");
    list.setBusy(true);
    try {
      const response = await apiResult<{ token: string }>("/api/tokens", {
        method: "POST", body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        list.setNotice({ text: response.error, error: true });
        return;
      }
      if (!response.data?.token) {
        list.setNotice({ text: "服务未返回完整密钥，请核对列表。", error: true });
      } else {
        setNewValue(response.data.token);
        list.setNotice({ text: "已创建，请立即复制保存。完整值只显示一次。" });
      }
      await list.load();
    } finally {
      list.setBusy(false);
    }
  }

  return (
    <UtilityPage title="访问密钥" description="供 OpenClaw 或其他 Agent 调用 ClawNote API。创建后请保存完整密钥。" icon={<KeyRound size={16} />}>
      <Card padding={4} className="cn-utility-list">
        <form onSubmit={create} className="cn-utility-form">
          <TextInput label="名称" value={name} onChange={setName} isRequired controlClassName="cn-ui-input" />
          <Button type="submit" label="创建密钥" icon={<Plus size={16} />} variant="primary"
            className="cn-utility-primary bg-blue-600 hover:bg-blue-700"
            isDisabled={list.busy || list.items === null || !name.trim()} />
        </form>
      </Card>
      <UtilityNotice notice={list.notice} />
      {newValue && <Card padding={4} className="cn-utility-list">
        <VStack gap={2}>
          <Heading level={2}>新建密钥</Heading>
          <HStack gap={2} vAlign="center" justify="between">
            <code className="cn-utility-secret">{newValue}</code>
            <Button label="复制密钥" icon={<Copy size={16} />} isIconOnly variant="ghost" onClick={() => list.copy(newValue, "已复制密钥")} />
          </HStack>
        </VStack>
      </Card>}
      <Card padding={0} className="cn-utility-list" aria-label="已创建密钥">
        {list.items?.length ? list.items.map(record => (
          <HStack key={record.id} gap={3} vAlign="center" justify="between" className="cn-utility-row">
            <VStack gap={1} className="cn-utility-row-text">
              <Text>{record.name}</Text>
              <Text type="supporting" color="secondary">{record.scopes.join("、")}</Text>
              <Text type="supporting" color="secondary">{record.lastUsedAt ? `最后使用 ${formatDateTime(record.lastUsedAt)}` : "未使用"}</Text>
            </VStack>
            <Button label="撤销密钥" icon={<Trash2 size={16} />} isIconOnly variant="ghost" isDisabled={list.busy}
              onClick={() => list.remove(`/api/tokens/${encodeURIComponent(record.id)}`)} />
          </HStack>
        )) : <Text className="cn-utility-empty" color="secondary">{list.items ? "暂无访问密钥" : list.notice ? "密钥列表不可用" : "正在读取访问密钥…"}</Text>}
      </Card>
    </UtilityPage>
  );
}
