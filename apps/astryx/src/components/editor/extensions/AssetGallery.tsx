"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { AssetLibrary } from "@/components/clawnote/assets/AssetLibrary";
import { ASSET_GALLERY_LIMIT, parseGalleryIds, type AssetGalleryScope } from "@/lib/asset-gallery";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    assetGallery: {
      setAssetGallery: (scope?: AssetGalleryScope) => ReturnType;
    };
  }
}

function AssetGalleryView({ editor, extension, node, getPos, selected }: NodeViewProps) {
  const workspaceId: string | undefined = extension.options.workspaceId;
  const scope: AssetGalleryScope = node.attrs.scope;
  const ids = scope === "selection" ? parseGalleryIds(node.attrs.ids) : undefined;

  function changeSelection(add: string[], remove?: string) {
    if (!editor.isEditable) return;
    const position = typeof getPos === "function" ? getPos() : undefined;
    if (typeof position !== "number") return;
    const current = editor.state.doc.nodeAt(position);
    if (current?.type.name !== "assetGallery" || current.attrs.scope !== "selection") return;
    const existing = parseGalleryIds(current.attrs.ids).filter(id => id !== remove);
    const next = [...new Set([...existing, ...add])].slice(0, ASSET_GALLERY_LIMIT).join(",");
    if (next === current.attrs.ids) return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(position, undefined, { ...current.attrs, ids: next }));
  }

  return (
    <NodeViewWrapper className="cn-document-asset-node" contentEditable={false} data-gallery-selected={selected}>
      {workspaceId ? <AssetLibrary
        workspaceId={workspaceId}
        canWrite={editor.isEditable}
        ids={ids}
        onAdd={ids && editor.isEditable ? added => changeSelection(added) : undefined}
        onRemove={ids && editor.isEditable ? id => changeSelection([], id) : undefined}
      /> : <p>请在工作区文档中打开素材画廊。</p>}
    </NodeViewWrapper>
  );
}

export const AssetGallery = Node.create<{ workspaceId?: string }>({
  name: "assetGallery",
  group: "block",
  atom: true,
  draggable: true,
  addOptions() { return { workspaceId: undefined }; },
  addAttributes() {
    return {
      scope: {
        default: "selection",
        parseHTML: element => element.getAttribute("data-asset-gallery") === "workspace" ? "workspace" : "selection",
        renderHTML: attrs => ({ "data-asset-gallery": attrs.scope === "workspace" ? "workspace" : "selection" }),
      },
      ids: {
        default: "",
        parseHTML: element => parseGalleryIds(element.getAttribute("data-asset-ids")).join(","),
        renderHTML: attrs => attrs.ids ? { "data-asset-ids": attrs.ids } : {},
      },
    };
  },
  parseHTML() { return [{ tag: "div[data-asset-gallery]" }]; },
  renderHTML({ node, HTMLAttributes }) {
    const label = node.attrs.scope === "workspace" ? "工作区素材" : "素材画廊";
    return ["div", mergeAttributes(HTMLAttributes), ["span", { "data-asset-gallery-label": "" }, label]];
  },
  addNodeView() { return ReactNodeViewRenderer(AssetGalleryView); },
  addCommands() {
    return {
      setAssetGallery: (scope = "selection") => ({ commands }) => commands.insertContent([
        { type: this.name, attrs: { scope } }, { type: "paragraph" },
      ]),
    };
  },
});
