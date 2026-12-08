"use client";
import { UIButton,UIInput,UITextarea } from '@/components/clawnote/ui/controls';
import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { Selector } from "@astryxdesign/core/Selector";

import { cn } from "@/lib/utils";
import {
AlignLeft,
AtSign,
CalendarDays,
CheckSquare,
CircleDollarSign,
Clock,
Hash,
Link2,
List,
ListOrdered,
Loader2,
Paperclip,
Phone,
Plus,
Search,
Sigma,
Star,
Tag,
Type,
User,
UserCheck,
UserPlus,
X,
} from "lucide-react";
import { useEffect,useRef,useState,type ReactNode } from "react";
import { DatePicker } from "./DatePicker";
import { findOption,formatValue,lookupValue,optionColor } from "./fieldMeta";
import { evalFormula,formatFormulaValue } from "./formula";
import type { AttachmentValue,BitableContext,Field,FieldType,Row } from "./types";

export const FIELD_TYPE_LIST: { type: FieldType; label: string; icon: ReactNode }[] = [
  { type: "text", label: "文本", icon: <Type className="h-4 w-4" /> },
  { type: "longText", label: "多行文本", icon: <AlignLeft className="h-4 w-4" /> },
  { type: "number", label: "数字", icon: <Hash className="h-4 w-4" /> },
  { type: "select", label: "单选", icon: <Tag className="h-4 w-4" /> },
  { type: "multiSelect", label: "多选", icon: <List className="h-4 w-4" /> },
  { type: "date", label: "日期", icon: <CalendarDays className="h-4 w-4" /> },
  { type: "checkbox", label: "复选框", icon: <CheckSquare className="h-4 w-4" /> },
  { type: "rating", label: "评分", icon: <Star className="h-4 w-4" /> },
  { type: "progress", label: "进度", icon: <Hash className="h-4 w-4" /> },
  { type: "person", label: "人员", icon: <User className="h-4 w-4" /> },
  { type: "url", label: "链接", icon: <Link2 className="h-4 w-4" /> },
  { type: "email", label: "邮箱", icon: <AtSign className="h-4 w-4" /> },
  { type: "phone", label: "电话", icon: <Phone className="h-4 w-4" /> },
  { type: "currency", label: "货币", icon: <CircleDollarSign className="h-4 w-4" /> },
  { type: "link", label: "关联", icon: <Search className="h-4 w-4" /> },
  { type: "lookup", label: "查找引用", icon: <Search className="h-4 w-4" /> },
  { type: "formula", label: "公式", icon: <Sigma className="h-4 w-4" /> },
  { type: "attachment", label: "附件", icon: <Paperclip className="h-4 w-4" /> },
  { type: "autoNumber", label: "自动编号", icon: <ListOrdered className="h-4 w-4" /> },
  { type: "createdTime", label: "创建时间", icon: <Clock className="h-4 w-4" /> },
  { type: "modifiedTime", label: "修改时间", icon: <Clock className="h-4 w-4" /> },
  { type: "createdBy", label: "创建人", icon: <UserPlus className="h-4 w-4" /> },
  { type: "modifiedBy", label: "修改人", icon: <UserCheck className="h-4 w-4" /> },
];

export function fieldIcon(type: FieldType): ReactNode {
  return FIELD_TYPE_LIST.find((f) => f.type === type)?.icon ?? <Type className="h-4 w-4" />;
}

function Chip({ field, id }: { field: Field; id: unknown }) {
  const opt = findOption(field, id);
  if (!opt) return null;
  const c = optionColor(opt.color);
  return (
    <span className={cn("cn-chip", c.chip)}>
      <span className={cn("cn-chip-dot", c.dot)} aria-hidden="true" />
      <span>{opt.name}</span>
    </span>
  );
}

function asAttachments(value: unknown): AttachmentValue[] {
  return Array.isArray(value) ? (value as AttachmentValue[]) : [];
}

// 附件小 chip：图片 mime 显示 16px 缩略图（点击 window.open 预览），其余 Paperclip + 文件名截断
function AttachmentChip({ file, onRemove }: { file: AttachmentValue; onRemove?: () => void }) {
  const isImage = file.mime.startsWith("image/");
  return (
    <span className="inline-flex max-w-[150px] items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
      {isImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={file.url}
          alt={file.name}
          className="h-4 w-4 shrink-0 cursor-zoom-in rounded object-cover"
          onClick={(e) => {
            e.stopPropagation();
            window.open(file.url, "_blank", "noopener,noreferrer");
          }}
        />
      ) : (
        <Paperclip className="h-3 w-3 shrink-0 text-slate-400" />
      )}
      <span className="truncate">{file.name}</span>
      {onRemove && (
        <UIButton
          type="button"
          aria-label={`移除 ${file.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="shrink-0 rounded text-slate-400 hover:text-red-500"
        >
          <X className="h-3 w-3" />
        </UIButton>
      )}
    </span>
  );
}

// ---- Read-only cell value -------------------------------------------------
export function CellValue({
  field,
  value,
  row,
  schema,
  ctx,
}: {
  field: Field;
  value: unknown;
  row?: Row;
  schema?: Field[];
  ctx?: BitableContext;
}) {
  switch (field.type) {
    case "select":
      return value ? <Chip field={field} id={value} /> : null;
    case "multiSelect": {
      const ids = Array.isArray(value) ? value : [];
      return (
        <div className="flex flex-wrap gap-1">
          {ids.map((id) => (
            <Chip key={String(id)} field={field} id={id} />
          ))}
        </div>
      );
    }
    case "checkbox":
      return (
        <span className={cn("cn-bitable-check inline-flex h-4 w-4 items-center justify-center rounded", value ? "is-checked" : "is-unchecked")}>
          {value ? "✓" : ""}
        </span>
      );
    case "rating": {
      const n = Number(value) || 0;
      const max = field.max ?? 5;
      return (
        <span className="flex">
          {Array.from({ length: max }, (_, i) => (
            <Star key={i} className={cn("h-3.5 w-3.5", i < n ? "fill-yellow-400 text-yellow-400" : "text-slate-300")} />
          ))}
        </span>
      );
    }
    case "progress": {
      const n = Math.max(0, Math.min(100, Number(value) || 0));
      return (
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-full bg-blue-500" style={{ width: `${n}%` }} />
          </span>
          <span className="text-xs text-slate-500">{n}%</span>
        </span>
      );
    }
    case "url":
      return value ? (
        <span className="flex min-w-0 items-center gap-1 text-blue-600">
          <span className="truncate">{String(value)}</span>
          <UIButton
            type="button"
            aria-label="在新标签打开链接"
            title="打开链接"
            onClick={(e) => {
              e.stopPropagation();
              window.open(String(value), "_blank", "noopener,noreferrer");
            }}
            className="shrink-0 rounded p-0.5 text-blue-500 hover:bg-blue-50 active:scale-90"
          >
            <Link2 className="h-3 w-3" />
          </UIButton>
        </span>
      ) : null;
    case "email":
      return value ? <span className="truncate text-blue-600">{String(value)}</span> : null;
    case "person":
      return value ? (
        <span className="inline-flex items-center gap-1.5">
          <span className="cn-person-avatar inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium">
            {String(value).slice(0, 1)}
          </span>
          <span className="truncate">{String(value)}</span>
        </span>
      ) : null;
    case "link": {
      const ids = Array.isArray(value) ? value : [];
      if (!ctx || !field.linkTableId) return <span className="text-slate-400">{ids.length ? `${ids.length} 条` : ""}</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {ids.map((id) => (
            <span key={String(id)} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
              {ctx.primaryValue(field.linkTableId as string, String(id)) || "—"}
            </span>
          ))}
        </div>
      );
    }
    case "lookup":
      return row && schema && ctx ? <span className="truncate text-slate-600">{lookupValue(field, row, schema, ctx)}</span> : null;
    case "formula":
      return row && schema ? <span className="truncate font-medium text-slate-700">{formatFormulaValue(evalFormula(field, row, schema))}</span> : null;
    case "autoNumber":
      return <span className="tabular-nums text-slate-500">{row ? row.sortIndex + 1 : ""}</span>;
    case "createdTime":
    case "modifiedTime":
      return <span className="text-slate-500">{value ? new Date(String(value)).toLocaleString("zh-CN") : ""}</span>;
    case "createdBy":
    case "modifiedBy":
      return value ? <span className="truncate text-slate-500">{String(value)}</span> : null;
    case "attachment": {
      const files = asAttachments(value);
      const MAX_CHIPS = 3;
      if (!files.length) return null;
      return (
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {files.slice(0, MAX_CHIPS).map((f, i) => (
            <AttachmentChip key={`${f.url}-${i}`} file={f} />
          ))}
          {files.length > MAX_CHIPS && (
            <span className="shrink-0 text-xs text-slate-400">+{files.length - MAX_CHIPS}</span>
          )}
        </div>
      );
    }
    default:
      return <span className="truncate">{formatValue(field, value, ctx)}</span>;
  }
}

// ---- Editable cell --------------------------------------------------------
export function CellInput({
  field,
  value,
  onChange,
  onCommit,
  onPickLink,
  autoFocus,
  labeled = false,
}: {
  field: Field;
  value: unknown;
  onChange: (v: unknown) => void;
  onCommit?: () => void;
  onPickLink?: () => void;
  autoFocus?: boolean;
  /** Show the Astryx field label. Grid cells keep the label hidden. */
  labeled?: boolean;
}) {
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  const base = "w-full bg-transparent text-sm outline-none";

  // 附件上传：逐个 POST /api/files（响应形如 { file: { name, filename, size, type, url } }），
  // 全部成功后提交；任一失败则内联提示并保留编辑态（已成功的仍在草稿里，可 Enter 保存）。
  async function uploadFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setUploadError(null);
    setUploading(true);
    const next = [...asAttachments(value)];
    let failed: string | null = null;
    for (const f of Array.from(list)) {
      try {
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch("/api/files", { method: "POST", body: fd });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { file?: { name?: string; size?: number; type?: string; url?: string } };
        if (!json.file?.url) throw new Error("响应缺少 url");
        next.push({
          name: json.file.name || f.name,
          url: json.file.url,
          size: json.file.size ?? f.size,
          mime: json.file.type || f.type,
        });
        onChange([...next]);
      } catch (err) {
        failed = `「${f.name}」上传失败：${err instanceof Error ? err.message : String(err)}`;
        break;
      }
    }
    setUploading(false);
    if (failed) {
      setUploadError(failed);
    } else {
      onCommit?.();
    }
  }

  switch (field.type) {
    case "longText":
      return (
        <UITextarea
          ref={ref as React.RefObject<HTMLTextAreaElement>}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onCommit?.()}
          rows={3}
          aria-label={labeled ? field.name : undefined}
          isLabelHidden={!labeled}
          className={labeled ? "resize-none" : cn(base, "resize-none")}
        />
      );
    case "number":
    case "currency":
      return (
        <UIInput
          ref={ref as React.RefObject<HTMLInputElement>}
          type="number"
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          onBlur={() => onCommit?.()}
          aria-label={labeled ? field.name : undefined}
          isLabelHidden={!labeled}
          className={labeled ? undefined : base}
        />
      );
    case "date":
      if (labeled) {
        return (
          <UIInput
            type="date"
            aria-label={field.name}
            isLabelHidden={false}
            value={String(value ?? "").slice(0, 10)}
            onChange={(e) => {
              onChange(e.target.value);
              onCommit?.();
            }}
          />
        );
      }
      return (
        <DatePicker
          value={String(value ?? "")}
          autoFocus={autoFocus}
          onChange={(v) => {
            onChange(v);
            onCommit?.();
          }}
        />
      );
    case "checkbox":
      return (
        <UIInput
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => {
            onChange(e.target.checked);
            onCommit?.();
          }}
          className="h-[18px] w-[18px] cursor-pointer rounded border-slate-300 accent-blue-600"
        />
      );
    case "rating": {
      const n = Number(value) || 0;
      const max = field.max ?? 5;
      const shown = hoverStar ?? n;
      return (
        <span className="flex" onMouseLeave={() => setHoverStar(null)}>
          {Array.from({ length: max }, (_, i) => (
            <UIButton
              key={i}
              type="button"
              aria-label={`评 ${i + 1} 分`}
              onMouseEnter={() => setHoverStar(i + 1)}
              onClick={() => {
                onChange(i + 1 === n ? 0 : i + 1);
                onCommit?.();
              }}
              className="rounded p-1 transition-transform active:scale-90"
            >
              <Star className={cn("h-4 w-4", i < shown ? "fill-yellow-400 text-yellow-400" : "text-slate-300")} />
            </UIButton>
          ))}
        </span>
      );
    }
    case "progress": {
      const n = Math.max(0, Math.min(100, Number(value) || 0));
      return (
        <span className="flex w-full items-center gap-2">
          <UIInput
            type="range"
            min={0}
            max={100}
            value={n}
            onChange={(e) => onChange(Number(e.target.value))}
            onMouseUp={onCommit}
            className="flex-1 accent-blue-500"
          />
          <span className="w-9 text-right text-xs text-slate-500">{n}%</span>
        </span>
      );
    }
    case "select":
    case "multiSelect": {
      const options=(field.options??[]).map(option=>({value:option.id,label:option.name,icon:<span className={cn("inline-block h-2.5 w-2.5 rounded-full",optionColor(option.color).chip)}/>}));
      if(field.type === "multiSelect") {
        const selector = <MultiSelector placeholder="选择…" formatValue={items=>items.map(item=>item.label).join("、")} label={field.name} isLabelHidden={!labeled} options={options} value={Array.isArray(value)?value.map(String):[]} onChange={onChange} onOpenChange={open=>{if(!open)onCommit?.()}} hasClear hasSearch containerClassName="cn-ui-select-field"/>;
        if (labeled) return selector;
        return <div className="w-full">{selector}{onCommit && <UIButton onClick={onCommit} className="w-full text-xs">完成</UIButton>}</div>;
      }
      return <Selector label={field.name} isLabelHidden={!labeled} options={options} value={String(value??'')} hasClear onChange={next=>{onChange(next);onCommit?.()}} containerClassName="cn-ui-select-field"/>;
    }
    case "link": {
      const ids = Array.isArray(value) ? value : [];
      return (
        <UIButton type="button" onClick={onPickLink} className="flex w-full flex-wrap items-center gap-1 text-left">
          {ids.length === 0 && <span className="text-slate-300">关联记录…</span>}
          {ids.map((id) => (
            <span key={String(id)} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
              已关联
            </span>
          ))}
          <Plus className="h-3.5 w-3.5 text-slate-400" />
        </UIButton>
      );
    }
    case "attachment": {
      const files = asAttachments(value);
      return (
        <div className="flex w-full flex-wrap items-center gap-1">
          {files.map((f, i) => (
            <AttachmentChip
              key={`${f.url}-${i}`}
              file={f}
              onRemove={() => onChange(files.filter((_, j) => j !== i))}
            />
          ))}
          <UIButton
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-dashed border-slate-300 px-1.5 py-0.5 text-xs text-slate-500 hover:border-slate-400 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            {uploading ? "上传中…" : "上传"}
          </UIButton>
          <UIInput
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            aria-label="选择要上传的附件"
            onChange={(e) => {
              void uploadFiles(e.target.files);
              e.target.value = "";
            }}
          />
          {uploadError && <span className="w-full text-[11px] text-red-600">{uploadError}</span>}
        </div>
      );
    }
    case "lookup":
    case "createdTime":
    case "modifiedTime":
    case "createdBy":
    case "modifiedBy":
      return <span className="text-sm text-slate-400">（自动）</span>;
    default:
      return (
        <UIInput
          ref={ref as React.RefObject<HTMLInputElement>}
          type={field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onCommit?.()}
          aria-label={labeled ? field.name : undefined}
          isLabelHidden={!labeled}
          className={labeled ? undefined : base}
        />
      );
  }
}
