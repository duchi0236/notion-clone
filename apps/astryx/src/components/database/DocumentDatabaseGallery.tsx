"use client";


import {UIButton} from '@/components/clawnote/ui/controls';
import { useEffect, useRef, useState } from "react";
import { FileText, LayoutGrid } from "lucide-react";

type Gallery = {
  name: string;
  canCreatePages: boolean;
  coverFit?: "cover" | "contain";
  cards: { rowId: string; id: string | null; title: string; coverImage: string | null;
    properties?: { id: string; name: string; value: string; type: string }[] }[];
};

type GalleryResult = { key: string; gallery?: Gallery; error?: string };

export function DocumentDatabaseGallery({ workspaceId, collectionId, viewId, onOpenPage }: {
  workspaceId: string; collectionId: string; viewId: string;
  onOpenPage?: (id: string) => void | Promise<void>;
}) {
  const [result, setResult] = useState<GalleryResult>();
  const [retry, setRetry] = useState(0);
  const [opening, setOpening] = useState<string>();
  const [openError, setOpenError] = useState("");
  const openingRequest = useRef<AbortController | null>(null);
  const query = new URLSearchParams({ workspaceId, viewId });
  const url = `/api/collections/${encodeURIComponent(collectionId)}/gallery?${query}`;
  const current = result?.key === url ? result : undefined;

  useEffect(() => {
    let request: AbortController | undefined;
    function load() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void fetch(url, { signal: controller.signal }).then(async response => {
        const data = await response.json();
        if (!response.ok || !data.gallery) throw new Error(data.error || "无法打开数据库画廊");
        if (!controller.signal.aborted) setResult({ key: url, gallery: data.gallery });
      }).catch(error => {
        if (!controller.signal.aborted) setResult({ key: url, error: error.message });
      });
    }
    load();
    window.addEventListener("focus", load);
    return () => { request?.abort(); window.removeEventListener("focus", load); };
  }, [url, retry]);

  useEffect(() => () => openingRequest.current?.abort(), [url]);

  function pageUrl(id: string) {
    return `/clawnote?${new URLSearchParams({ workspace: workspaceId, doc: id })}`;
  }

  async function openRecord(rowId: string, documentId?: string) {
    if (openingRequest.current) return;
    const controller = new AbortController();
    openingRequest.current = controller;
    setOpening(rowId);
    setOpenError("");
    try {
      if (documentId && onOpenPage) {
        await onOpenPage(documentId);
        return;
      }
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowId }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || typeof data.documentId !== "string") throw new Error(data.error || "无法打开记录页面");
      if (!controller.signal.aborted) {
        if (onOpenPage) await onOpenPage(data.documentId);
        else window.location.assign(pageUrl(data.documentId));
      }
    } catch (error) {
      if (!controller.signal.aborted) setOpenError((error as Error).message);
    } finally {
      openingRequest.current = null;
      if (!controller.signal.aborted) setOpening(undefined);
    }
  }

  return (
    <section className="cn-database-gallery" data-cover-fit={current?.gallery?.coverFit} aria-label={current?.gallery?.name ?? "数据库画廊"}>
      <div className="cn-database-gallery-view"><LayoutGrid size={16} />{current?.gallery?.name ?? "数据库画廊"}</div>
      {openError && <p role="alert" className="cn-database-gallery-message">{openError}</p>}
      {current?.error ? <div className="cn-database-gallery-message" role="alert">
        {current.error} <UIButton type="button" className="cn-asset-button" onClick={() => { setResult(undefined); setRetry(value => value + 1); }}>重试</UIButton>
      </div> : !current?.gallery ? <p role="status" className="cn-database-gallery-message">正在加载页面…</p>
        : current.gallery.cards.length ? (
          <ul className="cn-database-gallery-cards">
            {current.gallery.cards.map(card => {
              const content = <span className="cn-database-card-inner">
                <div className="cn-database-card-cover">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {card.coverImage ? <img src={card.coverImage} alt="" loading="lazy" /> : <FileText size={22} aria-hidden="true" />}
                </div>
                <strong>{opening === card.rowId ? "正在打开…" : card.title || "无标题"}</strong>
                {!!card.properties?.length && <dl className="cn-database-card-properties">
                  {card.properties.map(property => <div key={property.id}>
                    <dt>{property.name}</dt>
                    <dd data-property-type={property.type}>{property.value}</dd>
                  </div>)}
                </dl>}
              </span>;
              return <li key={card.rowId}>
                {card.id ? <a className="cn-database-page-card" href={pageUrl(card.id)} onClick={event => {
                  if (!onOpenPage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  void openRecord(card.rowId, card.id!);
                }}>{content}</a>
                  : current.gallery!.canCreatePages ? (
                    <UIButton type="button" className="cn-database-page-card" title="为记录创建并打开页面" disabled={Boolean(opening)} onClick={() => void openRecord(card.rowId)}>{content}</UIButton>
                  ) : <div className="cn-database-page-card" title="尚未关联页面">{content}</div>}
              </li>;
            })}
          </ul>
        ) : <p className="cn-database-gallery-message">此视图还没有页面</p>}
    </section>
  );
}
