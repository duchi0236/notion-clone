"use client";


import {UIInput} from '@/components/clawnote/ui/controls';
import {Button} from "@astryxdesign/core/Button";
import {List,ListItem} from "@astryxdesign/core/List";
import {HStack,VStack} from "@astryxdesign/core/Stack";
import {Switch as AstryxSwitch} from "@astryxdesign/core/Switch";
import {Heading,Text} from "@astryxdesign/core/Text";
import {Popover} from "@astryxdesign/core/Popover";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Bot, Check, Copy, ExternalLink, Globe, Lock, X } from "lucide-react";
import { useDismiss } from "@/hooks/useDismiss";

type ShareState = {
  isPublished: boolean;
  agentReadable: boolean;
  agentWritable: boolean;
  publicUrl: string | null;
};

export function SharePopover({
  documentId,
  onClose,
  onPublishedChange,
  triggerRef,
}: {
  documentId: string;
  onClose: () => void;
  onPublishedChange?: (published: boolean) => void;
  /** 触发按钮 ref；传入后点击触发按钮不会与「点外部关闭」冲突，由父级 toggle 统一收口。 */
  triggerRef?: RefObject<HTMLElement | null>;
}) {
  const [state, setState] = useState<ShareState | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void fetch(`/api/share/${documentId}`)
      .then((r) => r.json())
      .then((d) => d.share && setState({
        isPublished: d.share.isPublished,
        agentReadable: d.share.agentReadable,
        agentWritable: d.share.agentWritable,
        publicUrl: d.share.isPublished ? new URL(`/share/${encodeURIComponent(documentId)}`, location.origin).href : null,
      }))
      .catch(() => setState({ isPublished: false, agentReadable: true, agentWritable: false, publicUrl: null }));
  }, [documentId]);

  // Esc + 点外部关闭；把触发按钮纳入白名单，避免点触发按钮关→父级再 toggle 重开的闪烁。
  useDismiss({ open: true, onClose, refs: triggerRef ? [ref, triggerRef] : [ref] });

  // 打开时把焦点送入弹层首个控件
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>(
      'button, [href], input, [tabindex]:not([tabindex="-1"])',
    );
    first?.focus();
  }, []);

  async function patch(next: Partial<ShareState>) {
    if (!state) return;
    const prev = state;
    const merged = { ...state, ...next };
    // recompute publicUrl locally so the link appears immediately on publish
    if (next.isPublished !== undefined) {
      merged.publicUrl = next.isPublished ? new URL(`/share/${encodeURIComponent(documentId)}`, location.origin).href : null;
      onPublishedChange?.(next.isPublished);
    }
    setState(merged);
    setError("");
    const res = await fetch(`/api/share/${documentId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!res?.share) {
      // 失败回滚乐观更新并提示
      setState(prev);
      if (next.isPublished !== undefined) onPublishedChange?.(prev.isPublished);
      setError("保存失败，请重试");
      return;
    }
    if (res.share.isPublished !== undefined) {
      onPublishedChange?.(res.share.isPublished);
    }
  }

  function copyLink() {
    if (!state?.publicUrl) return;
    navigator.clipboard?.writeText(state.publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const published = state?.isPublished ?? false;

  return (
    <Popover anchorRef={triggerRef as RefObject<HTMLElement>} isOpen onOpenChange={open=>{if(!open)onClose()}} label="分享" width={320} padding={2} content={<div ref={ref}>
      <VStack gap={3}>
        <HStack vAlign="center" justify="between">
          <Heading level={3}>分享</Heading>
          <Button label="关闭" icon={<X size={16} />} isIconOnly variant="ghost" onClick={onClose} />
        </HStack>
        {error && <Text role="status">{error}</Text>}
        <List density="compact" edge="flush">
          <ListItem
            label="发布到网络"
            description={published ? "任何拿到链接的人都可只读访问。" : "开启后生成一个公开只读链接。"}
            startContent={published ? <Globe size={16} /> : <Lock size={16} />}
            endContent={<AstryxSwitch label="发布到网络" isLabelHidden value={published} onChange={(v) => void patch({ isPublished: v })} />}
          />
          <ListItem
            label="允许 Agent 读取"
            startContent={<Bot size={16} />}
            endContent={<AstryxSwitch label="允许 Agent 读取" isLabelHidden value={state?.agentReadable ?? true} onChange={(v) => void patch({ agentReadable: v })} />}
          />
          <ListItem
            label="允许 Agent 写入"
            description="写入仍进入提案与审计链路"
            startContent={<Bot size={16} />}
            endContent={<AstryxSwitch label="允许 Agent 写入" isLabelHidden value={state?.agentWritable ?? false} onChange={(v) => void patch({ agentWritable: v })} />}
          />
        </List>
        {published && state?.publicUrl && (
          <HStack vAlign="center" gap={2}>
            <UIInput readOnly aria-label="公开链接" value={state.publicUrl} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()} />
            <Button variant="primary" label={copied ? "已复制" : "复制"} icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copyLink} />
            <Button label="在新标签打开公开链接" icon={<ExternalLink size={16} />} isIconOnly variant="ghost" onClick={() => window.open(state.publicUrl ?? "", "_blank", "noopener")} />
          </HStack>
        )}
      </VStack>
    </div>}/>
  );
}
