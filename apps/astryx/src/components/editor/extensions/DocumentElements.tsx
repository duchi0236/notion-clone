"use client";


import {UIInput} from '@/components/clawnote/ui/controls';
import { Node, mergeAttributes, nodeInputRule } from "@tiptap/core";
import { NodeViewWrapper, NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { MathPreview, MermaidPreview } from "../notion-grade/RenderedBlocks";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    documentElements: {
      setMath: (expression?: string) => ReturnType;
      setInlineMath: (expression?: string) => ReturnType;
      setMermaid: (source?: string) => ReturnType;
      setFootnote: () => ReturnType;
      setColumns: () => ReturnType;
      addColumn: () => ReturnType;
      setSubpage: (attrs: { id: string; title: string }) => ReturnType;
    };
  }
}

function MathBlockView({ node, updateAttributes, editor }: NodeViewProps) {
  return <NodeViewWrapper data-math-preview="" contentEditable={false} className="my-3">
    <MathPreview expression={node.attrs.expression} />
    {editor.isEditable && <label className="block text-xs text-slate-500">LaTeX 公式
      <UIInput aria-label="LaTeX 公式" className="mt-1 w-full rounded border p-2 font-mono" value={node.attrs.expression} onChange={event => updateAttributes({ expression: event.target.value })} />
    </label>}
  </NodeViewWrapper>;
}

export const MathBlock = Node.create({
  name: "mathBlock", group: "block", atom: true,
  addAttributes() { return { expression: { default: "E = mc^2", parseHTML: element => element.getAttribute("data-expression") || element.textContent || "", renderHTML: attrs => ({ "data-expression": attrs.expression }) } }; },
  parseHTML() { return [{ tag: "div[data-math-block]" }, { tag: "div.notion-math" }]; },
  renderHTML({ node, HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-math-block": "", class: "notion-math" }), node.attrs.expression]; },
  addNodeView() { return ReactNodeViewRenderer(MathBlockView); },
  addCommands() { return { setMath: (expression = "E = mc^2") => ({ commands }) => commands.insertContent({ type: this.name, attrs: { expression } }) }; },
  addInputRules() { return [nodeInputRule({ find: /^\$\$(.+)\$\$\s$/, type: this.type, getAttributes: match => ({ expression: match[1] }) })]; },
});

function InlineMathView({ node, updateAttributes, editor }: NodeViewProps) {
  let html: string;
  try { html = katex.renderToString(node.attrs.expression, { throwOnError: false, trust: false }); } catch { html = ""; }
  return <NodeViewWrapper as="span" contentEditable={false} data-inline-math="">
    <span dangerouslySetInnerHTML={{ __html: html }} />
    {editor.isEditable && <UIInput aria-label="行内 LaTeX" className="mx-1 w-24 rounded border px-1 text-xs" value={node.attrs.expression} onChange={event => updateAttributes({ expression: event.target.value })} />}
  </NodeViewWrapper>;
}
export const InlineMath = Node.create({
  name: "mathInline", group: "inline", inline: true, atom: true,
  addAttributes() { return { expression: { default: "x^2", parseHTML: element => element.getAttribute("data-expression") || element.textContent || "", renderHTML: attrs => ({ "data-expression": attrs.expression }) } }; },
  parseHTML() { return [{ tag: "span[data-inline-math]" }]; },
  renderHTML({ node, HTMLAttributes }) { return ["span", mergeAttributes(HTMLAttributes, { "data-inline-math": "" }), node.attrs.expression]; },
  addNodeView() { return ReactNodeViewRenderer(InlineMathView); },
  addCommands() { return { setInlineMath: (expression = "x^2") => ({ commands }) => commands.insertContent({ type: this.name, attrs: { expression } }) }; },
  addInputRules() { return [nodeInputRule({ find: /(?:^|\s)\$([^$\n]+)\$$/, type: this.type, getAttributes: match => ({ expression: match[1] }) })]; },
});

export function CodeBlockView({ node }: NodeViewProps) {
  return <NodeViewWrapper className="my-2">
    <pre><NodeViewContent as="code" className={node.attrs.language ? `language-${node.attrs.language}` : undefined} /></pre>
    {node.attrs.language === "mermaid" && <div contentEditable={false} data-mermaid-preview=""><MermaidPreview code={node.textContent} /></div>}
  </NodeViewWrapper>;
}

export const FootnoteReference = Node.create({
  name: "footnoteReference", inline: true, group: "inline", atom: true,
  addAttributes() { return { label: { default: "1", parseHTML: e => e.getAttribute("data-footnote-ref"), renderHTML: a => ({ "data-footnote-ref": a.label }) } }; },
  parseHTML() { return [{ tag: "sup[data-footnote-ref]" }]; },
  renderHTML({ node, HTMLAttributes }) { return ["sup", HTMLAttributes, ["a", { href: `#footnote-${encodeURIComponent(node.attrs.label)}`, "aria-label": `脚注 ${node.attrs.label}` }, `[${node.attrs.label}]`]]; },
});
export const Footnote = Node.create({
  name: "footnote", group: "block", content: "block+", defining: true,
  addAttributes() { return { label: { default: "1", parseHTML: e => e.getAttribute("data-footnote"), renderHTML: a => ({ "data-footnote": a.label, id: `footnote-${encodeURIComponent(a.label)}` }) } }; },
  parseHTML() { return [{ tag: "section[data-footnote]" }]; },
  renderHTML({ HTMLAttributes }) { return ["section", mergeAttributes(HTMLAttributes, { class: "document-footnote" }), 0]; },
  addCommands() { return { setFootnote: () => ({ commands, state }) => {
    const labels = new Set<string>(); state.doc.descendants(node => { if (node.type.name === "footnote") labels.add(String(node.attrs.label)); });
    let count = 1; while (labels.has(String(count))) count++;
    const label = String(count);
    return commands.insertContent([{ type: "paragraph", content: [{ type: "text", text: "参考" }, { type: "footnoteReference", attrs: { label } }] }, { type: this.name, attrs: { label }, content: [{ type: "paragraph", content: [{ type: "text", text: "参考资料：请填写作者、标题与来源链接。" }] }] }]);
  } }; },
});
function ColumnView({ node, updateAttributes, editor }: NodeViewProps) {
  const width = Number(node.attrs.width) || 0;
  return (
    <NodeViewWrapper data-column="" className="cn-column" style={width ? { flex: `0 0 ${width}%` } : undefined}>
      <NodeViewContent />
      {editor.isEditable && <span className="cn-column-resize" contentEditable={false} onMouseDown={event => {
        event.preventDefault();
        const column = event.currentTarget.parentElement;
        const row = column?.parentElement;
        const total = row?.getBoundingClientRect().width || 1;
        const startX = event.clientX;
        const start = width || ((column?.getBoundingClientRect().width || 0) / total) * 100;
        const move = (ev: MouseEvent) => {
          const next = Math.min(70, Math.max(18, start + ((ev.clientX - startX) / total) * 100));
          updateAttributes({ width: Math.round(next) });
        };
        const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
      }} />}
    </NodeViewWrapper>
  );
}
export const Column = Node.create({
  name: "column", content: "block+", isolating: true,
  addAttributes() { return { width: { default: null, parseHTML: element => element.getAttribute("data-width"), renderHTML: attributes => attributes.width ? { "data-width": attributes.width, style: `flex: 0 0 ${attributes.width}%` } : {} } }; },
  parseHTML() { return [{ tag: "div[data-column]" }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-column": "" }), 0]; },
  addNodeView() { return ReactNodeViewRenderer(ColumnView); },
});
export const Columns = Node.create({
  name: "columns", group: "block", content: "column{2,4}", defining: true,
  parseHTML() { return [{ tag: "div[data-columns]" }, { tag: "div.notion-columns" }]; },
  renderHTML({ node, HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-columns": "", "data-count": String(node.childCount), class: "document-columns" }), 0]; },
  addCommands() { return {
    setColumns: () => ({ commands }) => commands.insertContent({ type: this.name, content: ["左栏内容", "右栏内容"].map(text => ({ type: "column", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })) }),
    addColumn: () => ({ state, dispatch }) => {
      const { $from } = state.selection;
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);
        if (node.type.name !== "columns" || node.childCount >= 4) continue;
        const column = state.schema.nodes.column.create(null, state.schema.nodes.paragraph.create());
        if (dispatch) dispatch(state.tr.insert($from.end(depth), column));
        return true;
      }
      return false;
    },
  }; },
});
export const Subpage = Node.create({
  name: "subpage", group: "block", atom: true,
  addAttributes() { return {
    id: { default: "", parseHTML: e => e.getAttribute("data-subpage"), renderHTML: a => ({ "data-subpage": a.id }) },
    title: { default: "子页面", parseHTML: e => e.textContent || "子页面", renderHTML: () => ({}) },
  }; },
  parseHTML() { return [{ tag: "div[data-subpage]" }]; },
  renderHTML({ node, HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { class: "document-subpage" }), ["a", { href: `/clawnote?doc=${encodeURIComponent(node.attrs.id)}` }, node.attrs.title]]; },
  addCommands() { return { setSubpage: attrs => ({ commands }) => commands.insertContent({ type: this.name, attrs }) }; },
});
