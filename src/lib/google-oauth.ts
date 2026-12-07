import { createHash, randomBytes } from "node:crypto";
import { AuthError } from "../../packages/auth-core/src/index";

export const googleCallbackPath = "/api/auth/google/callback";

export type GoogleLoginMode = "oauth" | "mock" | "disabled";

export type GoogleFlow = {
  state: string;
  codeVerifier: string;
  next: string;
  userId?: string;
};

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  origin: string;
}

export interface GoogleProfile {
  sub: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  avatarUrl?: string;
}

export function googleCookieNames(secure: boolean) {
  const prefix = secure ? "__Host-" : "";
  return { flow: `${prefix}clawnote.google.flow`, ticket: `${prefix}clawnote.google.ticket` };
}

export function googleCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };
}

export function googleOAuthConfig(env: Readonly<Record<string, string | undefined>> = process.env): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const nextAuthUrl = env.NEXTAUTH_URL?.trim();
  if (!clientId || !clientSecret || !nextAuthUrl) return null;
  try {
    const url = new URL(nextAuthUrl);
    const isProd = env.NODE_ENV === "production";
    if (isProd && url.protocol !== "https:") return null;
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return { clientId, clientSecret, origin: url.origin };
  } catch {
    return null;
  }
}

export function googleLoginMode(env: Readonly<Record<string, string | undefined>> = process.env): GoogleLoginMode {
  if (googleOAuthConfig(env)) return "oauth";
  const explicitMock = env.CLAWNOTE_GOOGLE_MOCK === "1" || env.CLAWNOTE_AUTH_DEV_MOCKS === "1";
  return env.NODE_ENV !== "production" && explicitMock ? "mock" : "disabled";
}

export function googleReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\u0000-\u0020]/.test(value)) return "/clawnote";
  const root = "https://clawnote.invalid";
  try {
    const target = new URL(value, root);
    return target.origin === root ? target.pathname + target.search + target.hash : "/clawnote";
  } catch {
    return "/clawnote";
  }
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function readGoogleFlow(value: string | undefined): GoogleFlow | null {
  if (!value) return null;
  try {
    const flow = JSON.parse(value);
    if (
      typeof flow?.state !== "string" ||
      typeof flow?.codeVerifier !== "string" ||
      typeof flow?.next !== "string" ||
      (flow.userId !== undefined && typeof flow.userId !== "string")
    ) {
      return null;
    }
    return flow;
  } catch {
    return null;
  }
}

export function readGoogleTicket(cookieHeader: unknown, secure: boolean): string {
  if (typeof cookieHeader !== "string") return "";
  const prefix = `${googleCookieNames(secure).ticket}=`;
  const value = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
  return value && /^[A-Za-z0-9_-]{32}$/.test(value) ? value : "";
}

export function createGoogleOAuthClient(config: GoogleOAuthConfig) {
  const failure = () => new AuthError("PROVIDER_UNAVAILABLE", "Google 授权服务暂不可用，请稍后重试", 502);
  const redirectUri = new URL(googleCallbackPath, config.origin).href;

  return {
    authUrl(state: string, codeChallenge: string): string {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      }).toString();
      return url.href;
    },

    async exchangeCode(code: string, codeVerifier: string): Promise<GoogleProfile> {
      try {
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: config.clientId,
            client_secret: config.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
            code_verifier: codeVerifier,
          }),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (!tokenRes.ok) throw failure();
        const tokenData = await tokenRes.json().catch(() => null);
        const accessToken = typeof tokenData?.access_token === "string" ? tokenData.access_token : "";
        if (!accessToken) throw failure();

        const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (!userRes.ok) throw failure();
        const profile = await userRes.json().catch(() => null);
        if (!profile || typeof profile.sub !== "string" || !profile.sub || profile.sub.length > 191) {
          throw failure();
        }
        return {
          sub: profile.sub,
          email: typeof profile.email === "string" ? profile.email : undefined,
          emailVerified: profile.email_verified === true,
          name: typeof profile.name === "string" ? profile.name : undefined,
          avatarUrl: typeof profile.picture === "string" ? profile.picture : undefined,
        };
      } catch (error) {
        if (error instanceof AuthError) throw error;
        throw failure();
      }
    },
  };
}
