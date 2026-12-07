import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  createGoogleOAuthClient,
  createPkcePair,
  googleCallbackPath,
  googleCookieNames,
  googleCookieOptions,
  googleLoginMode,
  googleOAuthConfig,
  googleReturnPath,
} from "@/lib/google-oauth";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const mode = googleLoginMode();
  return mode === "disabled"
    ? NextResponse.json({ error: "Google 登录未配置", code: "PROVIDER_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } })
    : NextResponse.json({ mode }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const mode = googleLoginMode();
  if (mode === "disabled") return GET();
  try {
    const body = await req.json().catch(() => ({}));
    const bind = body?.bind === true;
    const userId = bind ? (await getServerSession(authOptions))?.user?.id : undefined;
    if (bind && !userId) {
      return NextResponse.json({ error: "请先登录 ClawNote 再绑定 Google" }, { status: 401 });
    }
    const state = randomBytes(18).toString("base64url");
    const { codeVerifier, codeChallenge } = createPkcePair();
    const config = googleOAuthConfig();
    const authUrl = config
      ? createGoogleOAuthClient(config).authUrl(state, codeChallenge)
      : `${googleCallbackPath}?code=devcode&state=${encodeURIComponent(state)}`;

    const secure = Boolean(config?.origin.startsWith("https://"));
    const names = googleCookieNames(secure);
    const options = googleCookieOptions(secure);
    const res = NextResponse.json({ authUrl }, { headers: { "Cache-Control": "no-store" } });
    res.cookies.set(
      names.flow,
      JSON.stringify({ state, codeVerifier, next: googleReturnPath(body?.next), userId }),
      { ...options, maxAge: 300 },
    );
    res.cookies.set(names.ticket, "", { ...options, maxAge: 0 });
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "无法发起 Google 授权，请稍后重试" }, { status: 500 });
  }
}
