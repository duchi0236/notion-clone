import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { prismaAuthStore } from "@/lib/auth-store";
import { checkClientSecret, consumeCode, getClient, issueRefreshToken, verifyRefreshToken } from "@/lib/oidc";

export const runtime = "nodejs";

const TOKEN_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "no-store",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TOKEN_HEADERS });
}

function extractBasicAuth(req: NextRequest): { clientId?: string; clientSecret?: string } {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Basic ")) return {};
  try {
    const decoded = Buffer.from(auth.slice(6).trim(), "base64").toString("utf8");
    const colon = decoded.indexOf(":");
    if (colon < 0) return {};
    return {
      clientId: decodeURIComponent(decoded.slice(0, colon)),
      clientSecret: decodeURIComponent(decoded.slice(colon + 1)),
    };
  } catch {
    return {};
  }
}

// OIDC token 端点：authorization_code / refresh_token → access_token + refresh_token + id_token
export async function POST(req: NextRequest) {
  const ct = req.headers.get("content-type") || "";
  let body: Record<string, string> = {};
  if (ct.includes("application/json")) body = await req.json().catch(() => ({}));
  else {
    const f = await req.formData().catch(() => null);
    if (f) Array.from(f.entries()).forEach(([k, v]) => { body[k] = String(v); });
  }

  const basic = extractBasicAuth(req);
  const clientId = body.client_id || basic.clientId || "";
  const clientSecret = body.client_secret ?? basic.clientSecret ?? null;
  const client = getClient(clientId);
  if (!client) return NextResponse.json({ error: "invalid_client" }, { status: 400, headers: TOKEN_HEADERS });
  if (!checkClientSecret(client, clientSecret)) return NextResponse.json({ error: "invalid_client" }, { status: 401, headers: TOKEN_HEADERS });

  const grantType = body.grant_type || "";
  let userId = "";
  let scope = "openid profile";
  let nonce: string | null = null;

  if (grantType === "authorization_code") {
    const r = await consumeCode({ code: body.code || "", clientId, redirectUri: body.redirect_uri || "", codeVerifier: body.code_verifier });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400, headers: TOKEN_HEADERS });
    userId = r.userId;
    scope = r.scope;
    nonce = r.nonce;
  } else if (grantType === "refresh_token") {
    const rt = verifyRefreshToken(body.refresh_token || "", clientId);
    if (!rt) return NextResponse.json({ error: "invalid_grant" }, { status: 400, headers: TOKEN_HEADERS });
    const existing = await prismaAuthStore.findUserById(rt.userId);
    if (!existing || existing.tokenVersion !== rt.tokenVersion) {
      return NextResponse.json({ error: "invalid_grant" }, { status: 400, headers: TOKEN_HEADERS });
    }
    userId = existing.id;
    scope = rt.scope;
  } else {
    return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400, headers: TOKEN_HEADERS });
  }

  const user = await prismaAuthStore.findUserById(userId);
  if (!user) return NextResponse.json({ error: "invalid_grant" }, { status: 400, headers: TOKEN_HEADERS });

  const core = await getAuthCore();
  const accessToken = await core.signFor(user);
  const refreshToken = issueRefreshToken({ userId: user.id, tokenVersion: user.tokenVersion, clientId, scope });
  const idToken = await core.jwt.signCustom(
    { name: user.name, email: user.email, phone: user.phone, nonce: nonce ?? undefined, scope },
    { subject: user.id, audience: clientId, expiresInSec: 3600 },
  );

  return NextResponse.json(
    { access_token: accessToken, refresh_token: refreshToken, id_token: idToken, token_type: "Bearer", expires_in: 604800, scope },
    { headers: TOKEN_HEADERS },
  );
}
