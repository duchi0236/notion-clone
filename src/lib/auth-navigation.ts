// Shared by the edge middleware and the client session boundary.
const PRIVATE_ROUTES = [
  "/clawnote", "/workspace", "/docs", "/account", "/trash", "/files",
  "/tokens", "/lists", "/archive", "/page", "/database", "/ai-drafts",
  "/inbox", "/knowledge", "/calendar", "/memory", "/settings",
  "/document-audit", "/loading-audit",
];

export function isPrivateRoute(pathname: string) {
  return PRIVATE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function loginDestination(value: string | null, origin: string) {
  if (!value) return "/clawnote";
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password || url.pathname === "/login") return "/clawnote";
    // Return a path, never an absolute or protocol-relative URL.
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) return "/clawnote";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/clawnote";
  }
}
