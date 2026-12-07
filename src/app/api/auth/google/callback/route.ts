import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAuthCore } from "@/lib/auth-core";
import { prismaAuthStore } from "@/lib/auth-store";
import {
  createGoogleOAuthClient,
  googleCookieNames,
  googleCookieOptions,
  googleLoginMode,
  googleOAuthConfig,
  googleReturnPath,
  readGoogleFlow,
} from "@/lib/google-oauth";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const mode = googleLoginMode();
  if (mode === "disabled") {
    return NextResponse.json({ error: "Google 登录未配置" }, { status: 503 });
  }
  const config = googleOAuthConfig();
  const previewHost = req.headers.get("x-clawnote-preview-host")?.trim() ?? "";
  const loopbackPreview = mode === "mock" && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(previewHost)
    ? `http://${previewHost}`
    : null;
  const origin = config?.origin ?? loopbackPreview ?? req.nextUrl.origin;
  const secure = Boolean(config?.origin.startsWith("https://"));
  const names = googleCookieNames(secure);
  const options = googleCookieOptions(secure);

  const code = req.nextUrl.searchParams.get("code") ?? "";
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const flow = readGoogleFlow(req.cookies.get(names.flow)?.value);
  const valid = Boolean(state && flow?.state === state);
  const next = googleReturnPath(valid ? flow?.next : null);
  const target = new URL(valid && flow?.userId ? "/account" : "/login", origin);
  if (target.pathname === "/login") target.searchParams.set("callbackUrl", next);

  function finish(result: string, ticket?: string) {
    target.searchParams.set("google", result);
    const res = NextResponse.redirect(target);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    if (valid) res.cookies.set(names.flow, "", { ...options, maxAge: 0 });
    if (ticket) res.cookies.set(names.ticket, ticket, { ...options, maxAge: 60 });
    return res;
  }

  if (!valid || !code || code.length > 1024) return finish("error");

  try {
    if (flow?.userId) {
      const session = await getServerSession(authOptions);
      const user = session?.user?.id === flow.userId ? await prismaAuthStore.findUserById(flow.userId) : null;
      if (!user || user.tokenVersion !== (session?.user as { tv?: number } | undefined)?.tv) {
        return finish("error");
      }
    }

    const profile = config
      ? await createGoogleOAuthClient(config).exchangeCode(code, flow!.codeVerifier)
      : {
          sub: "dev_google_sub_devcode",
          email: "google-dev@clawnote.local",
          emailVerified: true,
          name: "Google 开发用户",
        };

    const core = await getAuthCore();
    const { user } = await core.google.authenticate({
      sub: profile.sub,
      email: profile.email,
      emailVerified: profile.emailVerified,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      currentUserId: flow?.userId,
    });

    if (flow?.userId) {
      return finish("linked");
    }
    const { ticket } = await core.oauthTicket.issue(user.id);
    return finish("confirmed", ticket);
  } catch (error) {
    return finish(error instanceof AuthError && error.code === "IDENTITY_TAKEN" ? "taken" : "error");
  }
}
