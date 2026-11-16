import { decodeHTML } from "entities";
type HtmlNode = { tag: string; attrs: Record<string, string>; children: HtmlNode[]; text?: string };
// Editor-generated HTML is well formed. A tree preserves nested lists, table
// cells and multiline code that the old regex replacement exporter flattened.
function parseEditorHtml(html: string) {
  const root: HtmlNode = { tag: "root", attrs: {}, children: [] }, stack = [root];
  for (const match of html.matchAll(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+|</g)) {
    const value = match[0];
    if (value.startsWith("<!--")) continue;
    if (!value.startsWith("<") || value === "<") {
      stack[stack.length - 1].children.push({ tag: "text", attrs: {}, children: [], text: decodeHTML(value) });continue;
    }
    const tag = value.match(/^<\/?([\w-]+)/)?.[1].toLowerCase();if (!tag) continue;
    if (value.startsWith("</")) { const index = stack.map(n => n.tag).lastIndexOf(tag);if (index > 0) stack.length = index;continue; }
    const attrs: Record<string, string> = {};
    for (const a of value.slice(tag.length + 1).matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = decodeHTML(a[2] ?? a[3] ?? a[4] ?? "");
    const node: HtmlNode = { tag, attrs, children: [] };stack[stack.length - 1].children.push(node);
    if (!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !value.endsWith("/>")) stack.push(node);
  }
  return root;
}
const plain = (node: HtmlNode): string => node.tag === "text" ? node.text || "" : node.children.map(plain).join("");
const escapeText = (text: string) => text.replace(/([\\`*_[\]<>])/g, "\\$1");
function render(node: HtmlNode): string {
  const inner = () => node.children.map(render).join("");
  if ("data-math-block" in node.attrs) return `$$\n${node.attrs["data-expression"] || plain(node)}\n$$\n\n`;
  if ("data-inline-math" in node.attrs) return `$${node.attrs["data-expression"] || plain(node)}$`;
  if ("data-footnote-ref" in node.attrs) return `[^${node.attrs["data-footnote-ref"]}]`;
  if ("data-footnote" in node.attrs) return `[^${node.attrs["data-footnote"]}]: ${inner().trim()}\n\n`;
  if (node.tag === "text") return escapeText(node.text || "");
  if (/^h[1-6]$/.test(node.tag)) return `${"#".repeat(Number(node.tag[1]))} ${inner().trim()}\n\n`;
  switch (node.tag) {
    case "script": case "style": case "input": case "label": case "colgroup": return "";
    case "p": return `${inner().trim()}\n\n`;
    case "br": return "  \n";
    case "strong": case "b": return `**${inner()}**`;
    case "em": case "i": return `*${inner()}*`;
    case "s": case "del": return `~~${inner()}~~`;
    case "code": {
      const text = plain(node), fence = "`".repeat(Math.max(0, ...(text.match(/`+/g) || []).map(s => s.length)) + 1), pad = /^`|`$|^ .* $/.test(text) ? " " : "";
      return `${fence}${pad}${text}${pad}${fence}`;
    }
    case "pre": {
      const code = node.children.find(n => n.tag === "code") || node, language = (code.attrs.class || "").match(/(?:^|\s)language-([^\s]+)/)?.[1] || "", text = plain(code).replace(/\n$/, "");
      const fence = "`".repeat(Math.max(2, ...(text.match(/`+/g) || []).map(s => s.length)) + 1);
      return `${fence}${language}\n${text}\n${fence}\n\n`;
    }
    case "a": return `[${inner()}](${(node.attrs.href || "").replace(/\(/g, "%28").replace(/\)/g, "%29")}${node.attrs.title ? ` "${node.attrs.title.replace(/"/g, "&quot;")}"` : ""})`;
    case "img": return `![${escapeText(node.attrs.alt || "")}](${node.attrs.src || ""})`;
    case "hr": return "---\n\n";
    case "blockquote": return inner().trim().split("\n").map(line => `> ${line}`).join("\n") + "\n\n";
    case "ul": case "ol": {
      let index = Number(node.attrs.start || 1);
      return node.children.filter(n => n.tag === "li").map(li => {
        const task = li.attrs["data-type"] === "taskItem", marker = task ? `- [${li.attrs["data-checked"] === "true" ? "x" : " "}] ` : node.tag === "ol" ? `${index++}. ` : "- ";
        const content = li.children.filter(n => n.tag !== "label").map(render).join("").trim(), lines = content.split("\n");
        return marker + lines[0] + (lines.length > 1 ? "\n" + lines.slice(1).map(line => " ".repeat(marker.length) + line).join("\n") : "");
      }).join("\n") + "\n\n";
    }
    case "table": {
      const rows: HtmlNode[] = [], collect = (n: HtmlNode) => { if (n.tag === "tr") rows.push(n);else n.children.forEach(collect); };collect(node);
      const cells = (row: HtmlNode) => row.children.filter(n => n.tag === "td" || n.tag === "th");
      const lines = rows.map(row => "| " + cells(row).map(cell => cell.children.map(render).join("").trim().replace(/\n+/g, "<br>").replace(/\|/g, "\\|")).join(" | ") + " |");
      if (!lines.length) return "";lines.splice(1, 0, "| " + Array(cells(rows[0]).length).fill("---").join(" | ") + " |");return lines.join("\n") + "\n\n";
    }
    default: return inner();
  }
}
export function htmlToMarkdown(html: string) {
  return render(parseEditorHtml(html)).replace(/\n{3,}/g, "\n\n").trim();
}
