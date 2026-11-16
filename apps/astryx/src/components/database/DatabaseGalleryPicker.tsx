"use client";
import {useRef} from "react";
import {Dialog} from "@astryxdesign/core/Dialog";


import {UIButton,UISelect} from '@/components/clawnote/ui/controls';
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useModalA11y } from "@/hooks/useModalA11y";
import type { GallerySource } from "@/lib/database-gallery";

export type GallerySelection = { collectionId: string; viewId: string };

export function DatabaseGalleryPicker({ workspaceId, onClose, onInsert }: {
  workspaceId: string;
  onClose: () => void;
  onInsert: (selection: GallerySelection) => boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [sources, setSources] = useState<GallerySource[]>();
  const [loadError, setLoadError] = useState("");
  const [insertError, setInsertError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [collectionId, setCollectionId] = useState("");
  const [viewId, setViewId] = useState("");
  const collection = sources?.find(source => source.id === collectionId);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ workspaceId });
    void fetch(`/api/collections/galleries?${query}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.sources)) throw new Error(data.error || "无法加载数据库");
        if (!controller.signal.aborted) setSources(data.sources);
      }).catch(error => {
        if (!controller.signal.aborted) setLoadError(error.message);
      });
    return () => controller.abort();
  }, [workspaceId, attempt]);

  function selectCollection(id: string) {
    const views = sources?.find(source => source.id === id)?.views;
    setCollectionId(id);
    setViewId(views?.length === 1 ? views[0].id : "");
  }

  return (
    <Dialog isOpen onOpenChange={open=>{if(!open)onClose()}} width={680} maxHeight="90dvh" padding={0} aria-label="插入数据库画廊">
      <section ref={dialog}   aria-label="插入数据库画廊" tabIndex={-1} className="cn-asset-dialog cn-database-gallery-picker">
        <header>
          <h2>插入数据库画廊</h2>
          <UIButton type="button" className="cn-asset-button cn-asset-subtle" aria-label="关闭数据库选择" onClick={onClose}><X size={18} /></UIButton>
        </header>
        <form onSubmit={event => {
          event.preventDefault();
          if (collection?.views.some(view => view.id === viewId) && !onInsert({ collectionId, viewId })) {
            setInsertError("正文已变化。请关闭窗口，在要插入的位置重新打开菜单。");
          }
        }}>
          <div className="cn-database-gallery-fields">
            {loadError ? <div >
              <p>{loadError}</p>
              <UIButton type="button" className="cn-asset-button" onClick={() => { setLoadError(""); setAttempt(value => value + 1); }}>重试</UIButton>
            </div> : !sources ? <p >正在加载数据库…</p> : !sources.length ? (
              <p>当前工作区还没有画廊视图。请先在数据库中添加画廊视图。</p>
            ) : <>
              <label className="cn-asset-field">数据库
                <UISelect value={collectionId} onChange={event => selectCollection(event.target.value)}>
                  <option value="">选择数据库</option>
                  {sources.map(source => <option key={source.id} value={source.id}>
                    {source.baseName ? `${source.baseName} / ${source.name}` : source.name}
                  </option>)}
                </UISelect>
              </label>
              <label className="cn-asset-field">画廊视图
                <UISelect disabled={!collection} value={viewId} onChange={event => setViewId(event.target.value)}>
                  <option value="">选择画廊视图</option>
                  {collection?.views.map(view => <option key={view.id} value={view.id}>{view.name}</option>)}
                </UISelect>
              </label>
              <p className="cn-asset-hint">没有关联页面的记录会在首次打开卡片时创建页面。</p>
            </>}
            {insertError && <p >{insertError}</p>}
          </div>
          <footer>
            <UIButton type="button" className="cn-asset-button" onClick={onClose}>取消</UIButton>
            <UIButton type="submit" className="cn-asset-button cn-asset-primary" disabled={!viewId || Boolean(insertError)}>插入画廊</UIButton>
          </footer>
        </form>
      </section>
    </Dialog>
  );
}
