"use client";

import { AdvancedBlockRenderer } from "@/components/editor/notion-grade/AdvancedBlockRenderer";

export function PublicDocumentRenderer({ html, workspaceId }: { html: string; workspaceId?: string }) {
  return (
    <div className="prose prose-slate max-w-none">
      <AdvancedBlockRenderer html={html} readOnly workspaceId={workspaceId} />
    </div>
  );
}
