"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DocumentDatabaseGallery } from "@/components/database/DocumentDatabaseGallery";
import { AssetLibrary } from "@/components/clawnote/assets/AssetLibrary";
import { parseGalleryIds } from "@/lib/asset-gallery";
import { EmbeddedDatabasePreview, MathPreview, MermaidPreview, renderAdvancedHtml } from "./RenderedBlocks";

type Part =
  | { type: "html"; content: string }
  | { type: "mermaid"; content: string }
  | { type: "math"; content: string }
  | { type: "database"; collectionId: string };

function parseRenderedHtml(html: string): Part[] {
  const transformed = renderAdvancedHtml(html);
  const parts: Part[] = [];
  const regex = /<div data-render="(mermaid|math|database)"(?: data-collection-id="([^"]+)")?>([\s\S]*?)<\/div>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(transformed))) {
    if (match.index > lastIndex) {
      parts.push({ type: "html", content: transformed.slice(lastIndex, match.index) });
    }
    if (match[1] === "mermaid") parts.push({ type: "mermaid", content: match[3] });
    if (match[1] === "math") parts.push({ type: "math", content: match[3] });
    if (match[1] === "database") parts.push({ type: "database", collectionId: match[2] });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < transformed.length) parts.push({ type: "html", content: transformed.slice(lastIndex) });
  return parts;
}

function DocumentHtml({ html, workspaceId }: { html: string; workspaceId?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [galleries, setGalleries] = useState<HTMLElement[]>([]);
  useEffect(() => {
    setGalleries(workspaceId ? Array.from(root.current?.querySelectorAll<HTMLElement>("div[data-asset-gallery], div[data-collection-gallery]") ?? []) : []);
  }, [html, workspaceId]);
  const markup = useMemo(() => ({ __html: html }), [html]);
  return <>
    <div ref={root} dangerouslySetInnerHTML={markup} />
    {workspaceId && galleries.filter(element => root.current?.contains(element)).map((element, index) =>
      createPortal(
        element.hasAttribute("data-collection-gallery")
          ? <DocumentDatabaseGallery workspaceId={workspaceId} collectionId={element.dataset.collectionGallery ?? ""} viewId={element.dataset.galleryView ?? ""} />
          : <AssetLibrary workspaceId={workspaceId} canWrite={false} ids={element.dataset.assetGallery === "workspace" ? undefined : parseGalleryIds(element.dataset.assetIds ?? null)} />,
        element,
        String(index),
      )
    )}
  </>;
}

export function AdvancedBlockRenderer({ html, readOnly = false, workspaceId }: { html: string; readOnly?: boolean; workspaceId?: string }) {
  const parts = useMemo(() => parseRenderedHtml(html), [html]);

  return (
    <div className="space-y-4">
      {parts.map((part, index) => {
        if (part.type === "html") return <DocumentHtml key={index} html={part.content} workspaceId={workspaceId} />;
        if (part.type === "mermaid") return <MermaidPreview key={index} code={part.content} />;
        if (part.type === "math") return <MathPreview key={index} expression={part.content} />;
        return <EmbeddedDatabasePreview key={index} collectionId={part.collectionId} readOnly={readOnly} />;
      })}
    </div>
  );
}
