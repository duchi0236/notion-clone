import { decodeHTML } from 'entities';
export function searchableHtmlText(html: string) {
  return decodeHTML(html.replace(/<(head|style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
export function documentMatchesQuery(title: string, tags: string[], html: string, query: string) {
  const needle = query.trim().toLocaleLowerCase();
  return `${title} ${tags.join(' ')} ${searchableHtmlText(html)}`.toLocaleLowerCase().includes(needle);
}
