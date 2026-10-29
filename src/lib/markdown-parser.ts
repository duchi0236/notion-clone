import MarkdownIt from "markdown-it";
// Shared by file import, API import and Markdown clipboard input.
// Raw HTML is text; explicit .html import remains separate.
const parser = new MarkdownIt({ html: false, linkify: false, breaks: false });
parser.inline.ruler.before("escape", "clawnote_math", (state, silent) => {
  if (state.src[state.pos] !== "$" || state.src[state.pos + 1] === "$") return false;
  const end = state.src.indexOf("$", state.pos + 1);
  if (end < 0 || /[\n\r]/.test(state.src.slice(state.pos + 1, end))) return false;
  const expression = state.src.slice(state.pos + 1, end);
  if (!expression.trim()) return false;
  if (!silent) { const token = state.push("math_inline", "", 0); token.content = expression; }
  state.pos = end + 1; return true;
});
parser.renderer.rules.math_inline = (tokens, index) => `<span data-inline-math="" data-expression="${parser.utils.escapeHtml(tokens[index].content)}">${parser.utils.escapeHtml(tokens[index].content)}</span>`;
parser.block.ruler.before("fence", "clawnote_math_block", (state, startLine, endLine, silent) => {
  const first = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine]);
  if (!first.startsWith("$$")) return false;
  let content = first.slice(2), next = startLine + 1;
  if (content.endsWith("$$")) content = content.slice(0, -2);
  else {
    let closed = false;
    while (next < endLine) {
      const line = state.src.slice(state.bMarks[next] + state.tShift[next], state.eMarks[next]); next++;
      if (line.trimEnd().endsWith("$$")) { content += "\n" + line.trimEnd().slice(0, -2); closed = true; break; }
      content += "\n" + line;
    }
    if (!closed) return false;
  }
  if (silent) return true;
  const token = state.push("math_block", "", 0); token.content = content.trim(); token.block = true;
  state.line = next; return true;
}, { alt: ["paragraph", "reference", "blockquote", "list"] });
parser.renderer.rules.math_block = (tokens, index) => `<div class="notion-math" data-math-block="" data-expression="${parser.utils.escapeHtml(tokens[index].content)}">${parser.utils.escapeHtml(tokens[index].content)}</div>\n`;
parser.inline.ruler.before("link", "clawnote_footnote_ref", (state, silent) => {
  const match = state.src.slice(state.pos).match(/^\[\^([\w-]+)\]/);
  if (!match) return false;
  if (!silent) { const token = state.push("footnote_ref", "", 0); token.content = match[1]; }
  state.pos += match[0].length; return true;
});
parser.renderer.rules.footnote_ref = (tokens, index) => { const label = parser.utils.escapeHtml(tokens[index].content); return `<sup data-footnote-ref="${label}"><a href="#footnote-${encodeURIComponent(label)}">[${label}]</a></sup>`; };
parser.block.ruler.before("reference", "clawnote_footnote", (state, startLine, _endLine, silent) => {
  const line = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine]);
  const match = line.match(/^\[\^([\w-]+)\]:\s*(.*)$/);
  if (!match) return false;
  if (silent) return true;
  const token = state.push("footnote_definition", "", 0); token.meta = { label: match[1] }; token.content = match[2]; token.block = true;
  state.line = startLine + 1; return true;
}, { alt: ["paragraph", "reference"] });
parser.renderer.rules.footnote_definition = (tokens, index, options, env) => {
  const token = tokens[index], label = parser.utils.escapeHtml(token.meta.label);
  return `<section data-footnote="${label}" id="footnote-${encodeURIComponent(label)}"><p>${parser.renderInline(token.content, env)}</p></section>\n`;
};
parser.core.ruler.after("inline", "clawnote_tasks", (state) => {
  const lists: typeof state.tokens = [];
  for (let i = 0; i < state.tokens.length; i += 1) {
    const token = state.tokens[i];
    if (token.type === "bullet_list_open" || token.type === "ordered_list_open") lists.push(token);
    if (token.type === "bullet_list_close" || token.type === "ordered_list_close") lists.pop();
    if (token.type !== "list_item_open") continue;
    const inline = state.tokens[i + 2];
    const first = inline?.type === "inline" ? inline.children?.[0] : undefined;
    const match = first?.type === "text" ? first.content.match(/^\[([ xX])\]\s+/) : null;
    if (!match || lists[lists.length - 1]?.type !== "bullet_list_open") continue;
    lists[lists.length - 1].attrSet("data-type", "taskList");
    token.attrSet("data-type", "taskItem");
    token.attrSet("data-checked", String(match[1].toLowerCase() === "x"));
    first!.content = first!.content.slice(match[0].length);
  }
});
export function markdownToHtml(markdown: string) {
  return parser.render(markdown.replace(/\r\n?/g, "\n")) || "<p></p>";
}
export function looksLikeMarkdown(text: string) {
  if (/\$[^$\n]+\$|\[\^[\w-]+\]/.test(text)) return true;
  return /^(?: {0,3}#{1,6}\s| {0,3}[-*+]\s| {0,3}\d+[.)]\s| {0,3}>\s| {0,3}```| {0,3}~~~| {0,3}(?:---|\*\*\*)\s*$|\|.*\|)/m.test(text)
    || /(?:\*\*[^*]+\*\*|`[^`\n]+`|!?\[[^\]\n]+\]\([^\n]+\))/.test(text);
}
