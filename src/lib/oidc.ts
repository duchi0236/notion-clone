// 最小 OIDC/OAuth2 授权码流程（SSO & ChatGPT Remote MCP）：
// 第三方应用 → (可选 DCR /register) → authorize 拿 code → token 换 access_token / refresh_token。
// 静态应用注册表来自环境变量 OIDC_CLIENTS（JSON）；DCR 客户端使用服务端 HMAC 签名（无状态、强校验 redirect_uris）。
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";

export type OidcClient = { clientId: string; clientSecret?: string; redirectUris: string[]; name?: string };

const DCR_PREFIX = "dcr_";
const RT_PREFIX = "clnrt_";

function authSecret(): string {
  return process.env.NEXTAUTH_SECRET || process.env.OTP_SECRET || "clawnote-dev-oidc-secret";
}

function signHmac(input: string): string {
  return createHmac("sha256", authSecret()).update(input).digest("base64url");
}

function timingEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export function isAllowedDcrRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === "https:") {
      return host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "chat.openai.com" || host.endsWith(".openai.com") || host === "claude.ai";
    }
    if (parsed.protocol === "http:") {
      return host === "localhost" || host === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
}

export function registerDynamicClient(input: { redirectUris: string[]; clientName?: string }): OidcClient {
  const uris = Array.from(new Set(input.redirectUris.map((u) => u.trim()).filter(Boolean)));
  if (uris.length === 0 || uris.length > 5 || !uris.every(isAllowedDcrRedirectUri)) {
    throw new Error("invalid_redirect_uri");
  }
  const payload = Buffer.from(
    JSON.stringify({ r: uris, n: (input.clientName || "MCP Client").slice(0, 64), iat: Math.floor(Date.now() / 1000) }),
    "utf8",
  ).toString("base64url");
  const sig = signHmac(`dcr:${payload}`);
  return {
    clientId: `${DCR_PREFIX}${payload}.${sig}`,
    redirectUris: uris,
    name: input.clientName || "MCP Client",
  };
}

function parseDynamicClient(clientId: string): OidcClient | null {
  if (!clientId.startsWith(DCR_PREFIX)) return null;
  const rest = clientId.slice(DCR_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot <= 0) return null;
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expected = signHmac(`dcr:${payload}`);
  if (!timingEqualStr(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { r?: unknown; n?: unknown };
    if (!Array.isArray(data.r) || !data.r.every((u): u is string => typeof u === "string" && isAllowedDcrRedirectUri(u))) {
      return null;
    }
    return {
      clientId,
      redirectUris: data.r,
      name: typeof data.n === "string" ? data.n : "MCP Client",
    };
  } catch {
    return null;
  }
}

function loadClients(): OidcClient[] {
  const raw = process.env.OIDC_CLIENTS;
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    } catch {
      /* ignore */
    }
  }
  // 开发期默认客户端，便于本地联调（生产请用 OIDC_CLIENTS 覆盖）
  if (process.env.NODE_ENV !== "production") {
    return [{ clientId: "demo-client", clientSecret: "demo-secret", redirectUris: ["http://localhost:8080/callback", "https://oidcdebugger.com/debug"], name: "Demo Client" }];
  }
  return [];
}

export function getClient(clientId: string): OidcClient | null {
  const dynamic = parseDynamicClient(clientId);
  if (dynamic) return dynamic;
  return loadClients().find((c) => c.clientId === clientId) ?? null;
}

export function issueRefreshToken(input: { userId: string; tokenVersion: number; clientId: string; scope: string }): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: input.userId,
      tv: input.tokenVersion,
      cid: input.clientId,
      scope: input.scope,
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    }),
    "utf8",
  ).toString("base64url");
  const sig = signHmac(`rt:${payload}`);
  return `${RT_PREFIX}${payload}.${sig}`;
}

export function verifyRefreshToken(token: string, expectedClientId: string): { userId: string; tokenVersion: number; scope: string } | null {
  if (!token.startsWith(RT_PREFIX)) return null;
  const rest = token.slice(RT_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot <= 0) return null;
  const payload = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  if (!timingEqualStr(sig, signHmac(`rt:${payload}`))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: string; tv?: number; cid?: string; scope?: string; exp?: number;
    };
    if (!data.sub || data.cid !== expectedClientId || !data.exp || data.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { userId: data.sub, tokenVersion: Number(data.tv ?? 0), scope: data.scope || "openid profile" };
  } catch {
    return null;
  }
}

export function isValidRedirect(client: OidcClient, redirectUri: string): boolean {
  return client.redirectUris.includes(redirectUri);
}

export function checkClientSecret(client: OidcClient, secret: string | null): boolean {
  if (!client.clientSecret) return true; // 公共客户端（PKCE）
  if (!secret) return false;
  const a = Buffer.from(client.clientSecret);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function issueCode(input: {
  clientId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  nonce?: string;
  codeChallenge?: string;
}): Promise<string> {
  const code = randomBytes(24).toString("base64url");
  await prisma.oAuthCode.create({
    data: {
      code,
      clientId: input.clientId,
      userId: input.userId,
      redirectUri: input.redirectUri,
      scope: input.scope,
      nonce: input.nonce ?? null,
      codeChallenge: input.codeChallenge ?? null,
      expiresAt: new Date(Date.now() + 60_000), // 60s 一次性
    },
  });
  return code;
}

export async function consumeCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier?: string;
}): Promise<{ ok: true; userId: string; scope: string; nonce: string | null } | { ok: false; error: string }> {
  const rec = await prisma.oAuthCode.findUnique({ where: { code: input.code } });
  if (!rec || rec.consumedAt || rec.expiresAt < new Date()) return { ok: false, error: "invalid_grant" };
  if (rec.clientId !== input.clientId || rec.redirectUri !== input.redirectUri) return { ok: false, error: "invalid_grant" };
  if (rec.codeChallenge) {
    if (!input.codeVerifier) return { ok: false, error: "invalid_request" };
    const challenge = createHash("sha256").update(input.codeVerifier).digest("base64url");
    if (challenge !== rec.codeChallenge) return { ok: false, error: "invalid_grant" };
  }
  await prisma.oAuthCode.update({ where: { id: rec.id }, data: { consumedAt: new Date() } });
  return { ok: true, userId: rec.userId, scope: rec.scope, nonce: rec.nonce };
}

export function issuerUrl(): string {
  return (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
}
