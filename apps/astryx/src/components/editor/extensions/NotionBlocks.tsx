"use client";

import { Extension, Mark, Node, mergeAttributes } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { UIInput } from "@/components/clawnote/ui/controls";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    notionBlocks: {
      setTextColor: (color: string) => ReturnType;
      unsetTextColor: () => ReturnType;
      setSyncedBlock: () => ReturnType;
      setBookmark: (url?: string) => ReturnType;
      setEmbed: (url?: string) => ReturnType;
    };
  }
}

const BLOCK_TYPES = [
  "paragraph", "heading", "blockquote", "codeBlock", "bulletList", "orderedList", "taskList",
  "horizontalRule", "table", "image", "callout", "toggleBlock", "columns", "mathBlock", "subpage",
  "syncedBlock", "bookmark", "embed",
];

export const TextColor = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: element => (element as HTMLElement).style.color || null,
        renderHTML: attributes => attributes.color ? { style: `color: ${attributes.color}` } : {},
      },
    };
  },
  parseHTML() { return [{ tag: "span[data-text-color]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-text-color": "" }), 0];
  },
  addCommands() {
    return {
      setTextColor: color => ({ chain }) => chain().setMark(this.name, { color }).run(),
      unsetTextColor: () => ({ chain }) => chain().unsetMark(this.name).run(),
    };
  },
});

export const BlockAnchor = Extension.create({
  name: "blockAnchor",
  addGlobalAttributes() {
    return [{
      types: BLOCK_TYPES,
      attributes: {
        blockId: {
          default: null,
          parseHTML: element => element.getAttribute("data-block-id"),
          renderHTML: attributes => attributes.blockId ? { "data-block-id": attributes.blockId, id: `b-${attributes.blockId}` } : {},
        },
      },
    }];
  },
});

function SyncedView({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper className="cn-synced-block" data-synced-block="" data-sync-id={node.attrs.syncId}>
      <span className="cn-synced-label" contentEditable={false}>同步块</span>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}

export const SyncedBlock = Node.create({
  name: "syncedBlock",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      syncId: {
        default: null,
        parseHTML: element => element.getAttribute("data-sync-id"),
        renderHTML: attributes => ({ "data-sync-id": attributes.syncId }),
      },
    };
  },
  parseHTML() { return [{ tag: "div[data-synced-block]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-synced-block": "", class: "cn-synced-block" }), 0];
  },
  addNodeView() { return ReactNodeViewRenderer(SyncedView); },
  addCommands() {
    return {
      setSyncedBlock: () => ({ commands }) => commands.insertContent({
        type: this.name,
        attrs: { syncId: crypto.randomUUID() },
        content: [{ type: "paragraph", content: [{ type: "text", text: "这里的修改会同步到同一份内容" }] }],
      }),
    };
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction: (transactions, oldState, state) => {
        if (transactions.some(tr => tr.getMeta("syncMirror"))) return null;
        if (!transactions.some(tr => tr.docChanged)) return null;
        const collect = (doc: typeof state.doc) => {
          const groups = new Map<string, { pos: number; json: string }[]>();
          doc.descendants((node, pos) => {
            if (node.type.name !== "syncedBlock" || !node.attrs.syncId) return;
            const id = String(node.attrs.syncId);
            const list = groups.get(id) ?? [];
            list.push({ pos, json: JSON.stringify(node.content.toJSON()) });
            groups.set(id, list);
          });
          return groups;
        };
        const previous = collect(oldState.doc);
        const current = collect(state.doc);
        const replacements: { pos: number; size: number; content: NonNullable<ReturnType<typeof state.doc.nodeAt>>["content"] }[] = [];
        current.forEach((list, id) => {
          if (list.length < 2) return;
          const before = previous.get(id) ?? [];
          let source = list[0];
          list.forEach((item, index) => {
            if (!before[index] || before[index].json !== item.json) source = item;
          });
          list.forEach(item => {
            if (item.json === source.json) return;
            const node = state.doc.nodeAt(item.pos);
            const sourceNode = state.doc.nodeAt(source.pos);
            if (!node || !sourceNode) return;
            replacements.push({ pos: item.pos, size: node.nodeSize, content: sourceNode.content });
          });
        });
        if (!replacements.length) return null;
        replacements.sort((a, b) => b.pos - a.pos);
        let tr = state.tr;
        replacements.forEach(item => {
          tr = tr.replaceWith(item.pos + 1, item.pos + item.size - 1, item.content);
        });
        tr.setMeta("syncMirror", true);
        return tr;
      },
    })];
  },
});

function LinkCard({ node, updateAttributes, editor, kind }: NodeViewProps & { kind: "bookmark" | "embed" }) {
  const url = String(node.attrs.url || "");
  const ready = /^https?:\/\//.test(url);
  return (
    <NodeViewWrapper className={kind === "embed" ? "cn-embed-block" : "cn-bookmark-block"} data-bookmark={kind === "bookmark" ? "" : undefined} data-embed={kind === "embed" ? "" : undefined}>
      {editor.isEditable && (
        <UIInput
          aria-label={kind === "embed" ? "嵌入地址" : "书签地址"}
          value={url}
          placeholder="https://"
          onChange={event => updateAttributes({ url: event.target.value.trim() })}
        />
      )}
      {ready && kind === "bookmark" && (
        <a href={url} target="_blank" rel="noopener noreferrer">{node.attrs.title || url}</a>
      )}
      {ready && kind === "embed" && (
        <iframe title={node.attrs.title || "嵌入内容"} src={url} sandbox="" />
      )}
    </NodeViewWrapper>
  );
}

export const Bookmark = Node.create({
  name: "bookmark",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      url: { default: "https://", parseHTML: element => element.getAttribute("data-url") || "https://", renderHTML: attributes => ({ "data-url": attributes.url }) },
      title: { default: "", parseHTML: element => element.getAttribute("data-title") || "", renderHTML: attributes => attributes.title ? { "data-title": attributes.title } : {} },
    };
  },
  parseHTML() { return [{ tag: "div[data-bookmark]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-bookmark": "", class: "cn-bookmark-block" })];
  },
  addNodeView() { return ReactNodeViewRenderer(props => <LinkCard {...props} kind="bookmark" />); },
  addCommands() {
    return { setBookmark: (url = "https://") => ({ commands }) => commands.insertContent({ type: this.name, attrs: { url } }) };
  },
});

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      url: { default: "https://", parseHTML: element => element.getAttribute("data-url") || "https://", renderHTML: attributes => ({ "data-url": attributes.url }) },
      title: { default: "嵌入", parseHTML: element => element.getAttribute("data-title") || "嵌入", renderHTML: attributes => ({ "data-title": attributes.title }) },
    };
  },
  parseHTML() { return [{ tag: "div[data-embed]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-embed": "", class: "cn-embed-block" })];
  },
  addNodeView() { return ReactNodeViewRenderer(props => <LinkCard {...props} kind="embed" />); },
  addCommands() {
    return { setEmbed: (url = "https://") => ({ commands }) => commands.insertContent({ type: this.name, attrs: { url } }) };
  },
});
