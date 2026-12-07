import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { isPrivateRoute } from "@/lib/auth-navigation";

// Keep in sync with src/lib/runtime-mode.ts (middleware runs on the edge and
// must not import server-only modules).
const LOCAL_MODE = process.env.CLAWNOTE_LOCAL_MODE === "1";

// APIs that must stay reachable without a session:
// - /api/auth/*: login, register, OTP, OIDC, WeChat callbacks (NextAuth itself)
// - /api/register: email registration on the auth-tightened line
// - /api/health: container / uptime probes
// - /api/agent/*: authenticated separately via Bearer token (verifyAgentRequest)
const PUBLIC_API = [/^\/api\/auth(\/|$)/, /^\/api\/register$/, /^\/api\/health$/, /^\/api\/agent(\/|$)/];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // User-facing dev preview must not expose diagnostic pages or evidence writers.
  if (process.env.CLAWNOTE_USER_PREVIEW === "1" && ["/document-audit", "/loading-audit", "/api/diagnostic-evidence"].some(route => pathname === route || pathname.startsWith(route + "/"))) {
    return new NextResponse(null, { status: 404 });
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/clawnote", request.url));
  }

  if (!LOCAL_MODE && isPrivateRoute(pathname)) {
    const token = await getToken({ req: request });
    if (!token?.id) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (pathname.startsWith("/api/")) {
    // CSRF hardening: browsers always send Origin on cross-site mutating
    // requests; reject when it doesn't match. Server-to-server calls (agent,
    // OIDC token exchange, mobile apps) send no Origin header and pass.
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      const origin = request.headers.get("origin");
      if (origin) {
        let originHost = "";
        let authHost = "";
        try {
          originHost = new URL(origin).host;
          if (!LOCAL_MODE && /^\/api\/auth(\/|$)/.test(pathname) && process.env.NEXTAUTH_URL) {
            authHost = new URL(process.env.NEXTAUTH_URL).host;
          }
        } catch {
          /* malformed origin → reject below */
        }
        const originUrl = originHost ? new URL(origin) : null;
        const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
        const isEquivalentLocalOrigin =
          (LOCAL_MODE || process.env.NODE_ENV !== "production") &&
          originUrl !== null &&
          loopbackHosts.has(originUrl.hostname) &&
          loopbackHosts.has(request.nextUrl.hostname) &&
          originUrl.port === request.nextUrl.port;
        const matchesHost = originHost === request.nextUrl.host || (authHost !== "" && originHost === authHost);
        if (!matchesHost && !isEquivalentLocalOrigin) {
          return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
        }
      }
    }

    if (!LOCAL_MODE && !PUBLIC_API.some((pattern) => pattern.test(pathname))) {
      const token = await getToken({ req: request });
      if (!token?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }
  }

  const response = NextResponse.next();
  const isAuthTokenPage = pathname === "/reset-password" || pathname === "/verify-email";
  if (isPrivateRoute(pathname) || pathname.startsWith("/api/") || pathname === "/login" || isAuthTokenPage) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
  }
  if (isAuthTokenPage) {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
