"use client";
import {Dialog} from "@astryxdesign/core/Dialog";


import {UIButton,UIInput} from '@/components/clawnote/ui/controls';
import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Copy, Download, FileArchive, FileText, Film, Image as ImageIcon, Images, Loader2, Search, Upload, X } from "lucide-react";
import { ASSET_GALLERY_LIMIT } from "@/lib/asset-gallery";
import { useModalA11y } from "@/hooks/useModalA11y";
import { ASSET_FORMATS, ASSET_KINDS, ASSET_KIND_LABEL, ASSET_MAX_BYTES, ASSET_PAGE_SIZE, type AssetKind, type AssetPage, type WorkspaceAsset } from "@/lib/asset-library-types";

type Category = "all" | AssetKind;
const fileAccept = Object.keys(ASSET_FORMATS).map(ext => "." + ext).join(",");
const imageAccept = Object.keys(ASSET_FORMATS).filter(ext => ASSET_FORMATS[ext][0] === "image").map(ext => "." + ext).join(",");
const assetsChanged = "clawnote:assets-changed";

function notifyAssetsChanged(workspaceId: string) {
  window.dispatchEvent(new CustomEvent(assetsChanged, { detail: workspaceId }));
}

const date = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });

async function assetRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "无法读取素材，请重试");
  return data as T;
}

async function uploadAsset(workspaceId: string, file: File, signal?: AbortSignal) {
  if (file.size > ASSET_MAX_BYTES) throw new Error("超过 20 MB");
  const body = new FormData();
  body.set("file", file);
  const { asset } = await assetRequest<{ asset: WorkspaceAsset }>(`/api/assets/${encodeURIComponent(workspaceId)}`, { method: "POST", body, signal });
  return asset;
}

function useAssets(workspaceId: string, query: string, category: Category, archived: boolean, page: number, ids?: string[]) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: AssetPage; error?: string }>();
  const params = new URLSearchParams({ q: query.trim(), offset: String(page * ASSET_PAGE_SIZE) });
  if (category !== "all") params.set("kind", category);
  if (archived) params.set("archived", "1");
  if (ids) params.set("ids", ids.join(","));
  const url = `/api/assets/${encodeURIComponent(workspaceId)}?${params}`;
  const key = `${url}:${revision}`;
  useEffect(() => {
    function refresh(event: Event) {
      if ((event as CustomEvent<string>).detail === workspaceId) setRevision(value => value + 1);
    }
    window.addEventListener(assetsChanged, refresh);
    return () => window.removeEventListener(assetsChanged, refresh);
  }, [workspaceId]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      assetRequest<AssetPage>(url, { signal: controller.signal })
        .then(data => { if (!controller.signal.aborted) setResult({ key, data }); })
        .catch((error: Error) => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    }, query.trim() ? 180 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [url, key, query]);
  return { data: result?.key === key ? result.data : undefined, error: result?.key === key ? result.error : undefined, reload: () => setRevision(value => value + 1) };
}

function formatSize(size: number) {
  return size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` : size >= 1024 ? `${(size / 1024).toFixed(1)} KB` : `${size} B`;
}

function AssetArtwork({ asset, preview = false }: { asset: WorkspaceAsset; preview?: boolean }) {
  const [failed, setFailed] = useState(false);
  const Icon = asset.kind === "media" ? Film : asset.kind === "document" ? FileText : asset.kind === "image" ? ImageIcon : FileArchive;
  return (
    <div className="cn-asset-artwork" data-preview={preview}>
      {asset.kind === "image" && !failed ? (
        // Private media uses the browser session directly.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={asset.url} alt={preview ? asset.name : ""} loading={preview ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} />
      ) : <div className="cn-asset-file-mark"><Icon size={preview ? 40 : 26} /><span>{failed ? "无法预览" : asset.extension.toUpperCase()}</span></div>}
    </div>
  );
}

function AssetGrid({ assets, pick, selection, action, onSelect }: { assets: WorkspaceAsset[]; pick?: boolean; selection?: Set<string>; action?: string; onSelect: (asset: WorkspaceAsset) => void }) {
  return (
    <ul className="cn-asset-grid" data-picker={Boolean(pick)}>
      {assets.map(asset => (
        <li key={asset.id}>
          <UIButton type="button" className="cn-asset-tile" onClick={() => onSelect(asset)} aria-label={`${action ?? (selection ? "选择" : pick ? "插入" : "查看")} ${asset.name}`} aria-pressed={selection?.has(asset.id)} title={asset.name}>
            <span className="cn-asset-tile-inner">
              <AssetArtwork asset={asset} />
              <div className="cn-asset-tile-caption">
                <strong>{asset.name}</strong>
                <span>{asset.extension.toUpperCase()} · {formatSize(asset.size)}{!pick && asset.tags.length > 0 ? ` · ${asset.tags.join("、")}` : ""}</span>
              </div>
            </span>
          </UIButton>
        </li>
      ))}
    </ul>
  );
}

function AssetSearch({ query, onChange }: { query: string; onChange: (value: string) => void }) {
  return <label className="cn-asset-search"><Search size={16} /><UIInput type="search" aria-label="搜索素材" placeholder="搜索名称或标签" maxLength={120} value={query} onChange={event => onChange(event.target.value)} /></label>;
}

function AssetPagination({ total, page, onChange }: { total: number; page: number; onChange: (page: number) => void }) {
  if (total <= ASSET_PAGE_SIZE) return null;
  const pages = Math.ceil(total / ASSET_PAGE_SIZE);
  return <nav className="cn-asset-pages" aria-label="素材分页">
    <UIButton type="button" className="cn-asset-button" onClick={() => onChange(page - 1)} disabled={page === 0} aria-label="上一页"><ChevronLeft size={16} /></UIButton>
    <span>{page + 1} / {pages}</span>
    <UIButton type="button" className="cn-asset-button" onClick={() => onChange(page + 1)} disabled={page + 1 >= pages} aria-label="下一页"><ChevronRight size={16} /></UIButton>
  </nav>;
}

function AssetResultState({ error, reload, empty }: { error?: string; reload: () => void; empty?: string }) {
  return <div className="cn-asset-empty" role={error ? "alert" : "status"}>
    {error ? <><strong>{error}</strong><UIButton type="button" className="cn-asset-button" onClick={reload}>重新加载</UIButton></>
      : empty ? <><Images size={24} /><strong>{empty}</strong></>
      : <><Loader2 size={20} className="animate-spin" /><span>正在加载素材…</span></>}
  </div>;
}

export function AssetPicker({ workspaceId, onInsert, purpose = "insert" }: { workspaceId: string; onInsert: (src: string, alt: string) => void; purpose?: "insert" | "cover" }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const { data, error, reload } = useAssets(workspaceId, query, "image", false, page);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  async function uploadAndInsert(file?: File) {
    if (!file || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setUploading(true);
    setUploadError("");
    try {
      const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
      if (!Object.prototype.hasOwnProperty.call(ASSET_FORMATS, extension) || ASSET_FORMATS[extension][0] !== "image") throw new Error("请选择受支持的图片格式");
      const asset = await uploadAsset(workspaceId, file, controller.signal);
      notifyAssetsChanged(workspaceId);
      if (!controller.signal.aborted) onInsert(asset.url, asset.name);
    } catch (error) {
      if (!controller.signal.aborted) setUploadError((error as Error).message);
    } finally {
      requestRef.current = null;
      if (!controller.signal.aborted) setUploading(false);
    }
  }

  return (
    <div className="cn-asset-picker">
      <div className="cn-asset-picker-controls">
        <AssetSearch query={query} onChange={value => { setQuery(value); setPage(0); }} />
        <UIButton type="button" className="cn-asset-button" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}{uploading ? "正在上传…" : purpose === "cover" ? "上传封面" : "上传并插入"}
        </UIButton>
        <UIInput ref={inputRef} type="file" hidden aria-label="选择要上传的图片" accept={imageAccept} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void uploadAndInsert(file); }} />
      </div>
      <p>{purpose === "cover" ? "选择一张工作区图片作为文档封面。" : "从当前工作区选择图片。"}</p>
      {uploadError && <p role="alert" className="cn-asset-error">{uploadError}</p>}
      {data?.assets.length ? <AssetGrid assets={data.assets} pick action={purpose === "cover" ? "设为封面" : undefined} onSelect={asset => onInsert(asset.url, asset.name)} />
        : <AssetResultState error={error} reload={reload} empty={data ? query.trim() ? "没有找到匹配的图片" : "暂无已有图片" : undefined} />}
      {data && <AssetPagination total={data.total} page={page} onChange={setPage} />}
    </div>
  );
}

type AssetLibraryProps = {
  workspaceId: string;
  canWrite: boolean;
  ids?: string[];
  onAdd?: (ids: string[]) => void;
  onRemove?: (id: string) => void;
};

export function AssetLibrary({ workspaceId, canWrite, ids, onAdd, onRemove }: AssetLibraryProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("all");
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const heading = useId();
  const [choosing, setChoosing] = useState(false);
  const [selected, setSelected] = useState<WorkspaceAsset | null>(null);
  const [uploading, setUploading] = useState("");
  const [uploadSummary, setUploadSummary] = useState<{ success: number; errors: string[] } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const uploadRequest = useRef<AbortController | null>(null);
  useEffect(() => () => uploadRequest.current?.abort(), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data, error, reload } = useAssets(workspaceId, query, category, archived, page, ids);
  const filterActive = Boolean(query.trim()) || category !== "all";

  const remaining = ids ? ASSET_GALLERY_LIMIT - ids.length : Infinity;
  const limited = remaining <= 0;

  function resetFilters() {
    setPage(0);
    setArchived(false);
    setQuery("");
    setCategory("all");
  }

  async function upload(files: File[]) {
    if (!canWrite || !files.length || uploadRequest.current) return;
    if (files.length > remaining) {
      setUploadSummary({ success: 0, errors: [`此画廊还可添加 ${remaining} 项素材。`] });
      return;
    }
    const controller = new AbortController();
    uploadRequest.current = controller;
    const errors: string[] = [];
    const uploaded: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        if (controller.signal.aborted) break;
        setUploading(`正在上传 ${index + 1} / ${files.length}`);
        try {
          const asset = await uploadAsset(workspaceId, file, controller.signal);
          if (!controller.signal.aborted) {
            uploaded.push(asset.id);
            onAdd?.([asset.id]);
          }
        } catch (error) {
          if (!controller.signal.aborted) errors.push(`${file.name}：${(error as Error).message}`);
        }
      }
    } finally {
      uploadRequest.current = null;
      if (!controller.signal.aborted) {
        setUploading("");
        setUploadSummary({ success: uploaded.length, errors });
        if (uploaded.length) {
          resetFilters();
          notifyAssetsChanged(workspaceId);
        }
      }
    }
  }

  return (
    <section className="cn-asset-library" aria-labelledby={heading}
      onDragEnter={event => { if (canWrite && !limited && !archived && event.dataTransfer.types.includes("Files")) { event.preventDefault(); dragDepth.current++; setDragging(true); } }}
      onDragOver={event => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = canWrite && !limited && !archived && !uploadRequest.current ? "copy" : "none"; } }}
      onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
      onDrop={event => { if (!event.dataTransfer.files.length) return; event.preventDefault(); dragDepth.current = 0; setDragging(false); if (!archived) void upload(Array.from(event.dataTransfer.files)); }}>
      <div className="cn-asset-body">
        <div className="cn-asset-heading">
          <h2 id={heading}><Images size={17} />{ids ? "素材画廊" : "工作区素材"}</h2>
          {canWrite && <div className="cn-asset-actions">
            {onAdd && <UIButton type="button" className="cn-asset-button" disabled={Boolean(uploading) || limited} onClick={() => setChoosing(true)}>添加已有素材</UIButton>}
            <UIButton type="button" className="cn-asset-button cn-asset-primary" disabled={Boolean(uploading) || limited} onClick={() => inputRef.current?.click()}>
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}{uploading || "上传素材"}
            </UIButton>
            <UIInput ref={inputRef} type="file" aria-label="选择素材文件" hidden multiple accept={fileAccept} onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; setUploadSummary(null); void upload(files); }} />
          </div>}
        </div>
        <div className="cn-asset-controls">
          <div className="cn-asset-filters" aria-label="素材类型">
            {(["all", ...ASSET_KINDS] as const).map(kind => <UIButton key={kind} type="button" aria-pressed={category === kind} onClick={() => { setCategory(kind); setPage(0); }}>{kind === "all" ? "全部" : ASSET_KIND_LABEL[kind]}</UIButton>)}
          </div>
          <AssetSearch query={query} onChange={value => { setQuery(value); setPage(0); }} />
        </div>
        <div className="cn-asset-results">
          <span aria-live="polite">{data ? `${data.total} 项${archived ? "已归档" : "素材"}` : archived ? "已归档" : "当前素材"}</span>
          {!ids && <UIButton type="button" className="cn-asset-button cn-asset-subtle" aria-pressed={archived} onClick={() => { setArchived(value => !value); setPage(0); }}>
            {archived ? <ChevronLeft size={16} /> : <Archive size={16} />}{archived ? "返回工作区素材" : "已归档"}
          </UIButton>}
        </div>
        {uploadSummary && <div className="cn-asset-feedback" role={uploadSummary.errors.length ? "alert" : "status"}>
          <div><strong>{uploadSummary.success ? `已上传 ${uploadSummary.success} 项` : "没有上传成功的素材"}{uploadSummary.errors.length > 0 && ` · ${uploadSummary.errors.length} 项失败`}</strong>
            {uploadSummary.errors.length > 0 && <ul>{uploadSummary.errors.map((message, index) => <li key={index}>{message}</li>)}</ul>}
          </div>
          <UIButton type="button" className="cn-asset-button cn-asset-subtle" aria-label="关闭上传结果" onClick={() => setUploadSummary(null)}><X size={16} /></UIButton>
        </div>}
        {data?.assets.length ? <AssetGrid assets={data.assets} onSelect={setSelected} /> : data && !filterActive && !archived ? (
          <div className="cn-asset-empty cn-asset-first">
            <Images size={26} /><strong>{ids ? "这个画廊还没有素材" : "工作区还没有素材"}</strong>
            <p>{canWrite ? "拖放文件到这里，每个文件最多 20 MB。" : "工作区成员上传后，素材会出现在这里。"}</p>
            {canWrite && <UIButton type="button" className="cn-asset-button" disabled={Boolean(uploading)} onClick={() => inputRef.current?.click()}>选择文件</UIButton>}
          </div>
        ) : <AssetResultState error={error} reload={reload} empty={data ? filterActive ? "没有符合条件的素材" : "暂无已归档的素材" : undefined} />}
        {data && <AssetPagination total={data.total} page={page} onChange={setPage} />}
      </div>
      {dragging && !uploading && <div className="cn-asset-drop" aria-hidden="true"><Upload size={32} />松开以上传素材</div>}
      {choosing && onAdd && createPortal(<ExistingAssetChooser workspaceId={workspaceId} currentIds={ids ?? []} onClose={() => setChoosing(false)} onChoose={added => { onAdd(added.map(asset => asset.id)); setChoosing(false); resetFilters(); }} />, document.body)}
      {selected && createPortal(<AssetDetails key={selected.id} workspaceId={workspaceId} asset={selected} canWrite={canWrite} onRemove={onRemove ? () => { onRemove(selected.id); setSelected(null); setPage(0); } : undefined} onClose={() => setSelected(null)} onChange={() => { setSelected(null); setPage(0); }} />, document.body)}
    </section>
  );
}

export function ExistingAssetChooser({ workspaceId, currentIds, onChoose, onClose, onUpload }: {
  workspaceId: string;
  currentIds?: string[];
  onChoose: (assets: WorkspaceAsset[]) => void;
  onClose: () => void;
  onUpload?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Map<string, WorkspaceAsset>>(new Map());
  const { data, error, reload } = useAssets(workspaceId, query, "all", false, page);
  const dialog = useRef<HTMLDivElement>(null);
  const available = data?.assets.filter(asset => !currentIds?.includes(asset.id)) ?? [];
  const capacity = currentIds ? ASSET_GALLERY_LIMIT - currentIds.length : Infinity;
  const title = onUpload ? "插入文件" : "添加已有素材";

  function toggle(asset: WorkspaceAsset) {
    setSelected(previous => {
      const next = new Map(previous);
      if (next.has(asset.id)) next.delete(asset.id);
      else if (next.size < capacity) next.set(asset.id, asset);
      return next;
    });
  }

  return <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={680} maxHeight="90dvh" padding={0} aria-label="选择素材">
    <section ref={dialog}   aria-label={title} className="cn-asset-dialog" tabIndex={-1}>
      <header><h2>{title}</h2><UIButton type="button" className="cn-asset-button cn-asset-subtle" onClick={onClose} aria-label="关闭素材选择"><X size={18} /></UIButton></header>
      <div className="cn-asset-image-content cn-asset-picker">
        <AssetSearch query={query} onChange={value => { setQuery(value); setPage(0); }} />
        {available.length ? <AssetGrid assets={available} pick selection={new Set(selected.keys())} onSelect={toggle} />
          : <AssetResultState error={error} reload={reload} empty={data ? "当前页没有可添加的素材" : undefined} />}
        {data && <AssetPagination total={data.total} page={page} onChange={setPage} />}
      </div>
      <footer>
        {onUpload && <UIButton type="button" className="cn-asset-button" onClick={onUpload}><Upload size={16} />上传文件</UIButton>}
        <UIButton type="button" className="cn-asset-button cn-asset-primary" disabled={!selected.size} onClick={() => onChoose([...selected.values()])}>
          {selected.size ? `${onUpload ? "插入" : "添加"} ${selected.size} 项` : onUpload ? "插入已有文件" : "添加到画廊"}
        </UIButton>
      </footer>
    </section>
  </Dialog>;
}

function AssetDetails({ workspaceId, asset, canWrite, onClose, onChange, onRemove }: { workspaceId: string; asset: WorkspaceAsset; canWrite: boolean; onClose: () => void; onChange: () => void; onRemove?: () => void }) {
  const titleId = useId();
  const [name, setName] = useState(asset.name);
  const [tags, setTags] = useState(asset.tags.join("，"));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await assetRequest(asset.url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      notifyAssetsChanged(workspaceId);
      onChange();
    } catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(asset.url, window.location.origin).href);
      setNotice("已复制工作区链接");
    } catch { setNotice("无法复制链接，请重试"); }
  }

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open && !busy)onClose()}} width={680} maxHeight="90dvh" padding={0} aria-label="素材详情">
      <div ref={dialog}   aria-labelledby={titleId} className="cn-asset-dialog" tabIndex={-1}>
        <header><h2 id={titleId}>素材详情</h2><UIButton type="button" className="cn-asset-button cn-asset-subtle" onClick={onClose} disabled={busy} aria-label="关闭素材详情"><X size={18} /></UIButton></header>
        <div className="cn-asset-dialog-body">
          <AssetArtwork asset={asset} preview />
          <form id={titleId + "-form"} onSubmit={event => { event.preventDefault(); void save({ name, tags: tags.split(/[,，\n]/).map(value => value.trim()).filter(Boolean) }); }}>
            <dl className="cn-asset-info"><div><dt>原文件</dt><dd>{asset.originalName}</dd></div><div><dt>文件大小</dt><dd>{formatSize(asset.size)}</dd></div><div><dt>上传时间</dt><dd>{date.format(new Date(asset.createdAt))}</dd></div></dl>
            {canWrite ? <>
              <label className="cn-asset-field">素材名称<UIInput value={name} required maxLength={180} onChange={event => setName(event.target.value)} /></label>
              <label className="cn-asset-field">标签<UIInput value={tags} maxLength={310} placeholder="例如：封面，产品截图" onChange={event => setTags(event.target.value)} /><small>用逗号分隔，最多 12 个。</small></label>
            </> : <div className="cn-asset-info"><strong>{asset.name}</strong>{asset.tags.length > 0 && <span>{asset.tags.join(" · ")}</span>}</div>}
            {asset.archivedAt && <p className="cn-asset-hint">已归档，现有文档引用仍然可用。</p>}
            {error && <p className="cn-asset-error" >{error}</p>}
            {notice && <p className="cn-asset-hint" >{notice}</p>}
          </form>
        </div>
        <footer>
          <a className="cn-asset-button" href={asset.url + "?download=1"}><Download size={16} />下载</a>
          <UIButton type="button" className="cn-asset-button" onClick={() => void copyLink()}><Copy size={16} />复制链接</UIButton>
          {canWrite && <>{onRemove ? <UIButton type="button" className="cn-asset-button" disabled={busy} onClick={onRemove}>从画廊移除</UIButton> : <UIButton type="button" className="cn-asset-button" disabled={busy} onClick={() => void save({ archived: !asset.archivedAt })}>
            {asset.archivedAt ? <ArchiveRestore size={16} /> : <Archive size={16} />}{asset.archivedAt ? "恢复" : "归档"}
          </UIButton>}<UIButton type="submit" form={titleId + "-form"} className="cn-asset-button cn-asset-primary" disabled={busy || !name.trim() || (name === asset.name && tags === asset.tags.join("，"))}>保存</UIButton></>}
        </footer>
      </div>
    </Dialog>
  );
}
