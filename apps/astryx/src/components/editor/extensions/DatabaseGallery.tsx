"use client";

import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { DocumentDatabaseGallery } from "@/components/database/DocumentDatabaseGallery";

function GalleryBlockView({ extension, node }: NodeViewProps) {
  const workspaceId: string | undefined = extension.options.workspaceId;
  return <NodeViewWrapper contentEditable={false} className="cn-database-gallery-block">
    {workspaceId
      ? <DocumentDatabaseGallery workspaceId={workspaceId} collectionId={node.attrs.collectionId} viewId={node.attrs.viewId} onOpenPage={extension.options.openPage} />
      : <span>数据库画廊</span>}
  </NodeViewWrapper>;
}

export const DatabaseGallery = Node.create<{ workspaceId?: string; openPage?: (id: string) => void | Promise<void> }>({
  name: "databaseGallery",
  group: "block",
  atom: true,
  draggable: true,
  addOptions() { return { workspaceId: undefined, openPage: undefined }; },
  addAttributes() {
    return {
      collectionId: {
        default: "",
        parseHTML: element => element.getAttribute("data-collection-gallery"),
        renderHTML: attrs => ({ "data-collection-gallery": attrs.collectionId }),
      },
      viewId: {
        default: "",
        parseHTML: element => element.getAttribute("data-gallery-view"),
        renderHTML: attrs => ({ "data-gallery-view": attrs.viewId }),
      },
    };
  },
  parseHTML() { return [{ tag: "div[data-collection-gallery]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes, ["span", { "data-database-gallery-label": "" }, "数据库画廊"]];
  },
  addNodeView() { return ReactNodeViewRenderer(GalleryBlockView); },
});
