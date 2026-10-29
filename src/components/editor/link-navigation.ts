/** Browser-independent policy, also used to verify unsafe/selection cases. */
export function safeLinkUrl(href: string, origin: string): URL | null {
  if (!href.trim() || /[\u0000-\u001f\u007f]/.test(href)) return null;
  try {
    const url = new URL(href, origin);
    if (url.username || url.password) return null;
    return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol) ? url : null;
  } catch { return null; }
}

export function handleEditorLinkClick(event: MouseEvent, root: HTMLElement, browser: Window = window) {
  const target = event.target instanceof Element ? event.target : null;
  const anchor = target?.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || !root.contains(anchor) || event.button !== 0) return false;
  // Keep native local anchors (footnotes) and ordinary selection/edit gestures.
  const href = anchor.getAttribute("href") || "";
  if (href.startsWith("#")) return false;
  const url = safeLinkUrl(href, browser.location.origin);
  if (!url) { event.preventDefault(); return true; }
  if (event.altKey || event.shiftKey || event.detail > 1 || browser.getSelection()?.isCollapsed === false) { event.preventDefault(); return false; }
  event.preventDefault();
  browser.open(url.href, "_blank", "noopener,noreferrer");
  return true;
}
