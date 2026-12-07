import { AuthError, type SmsSender } from "../../packages/auth-core/src/index";

export type SmsDeliveryMode = "webhook" | "mock" | "disabled";

export interface SmsWebhookConfig {
  url: string;
  token?: string;
}

export function smsWebhookConfig(env: Readonly<Record<string, string | undefined>> = process.env): SmsWebhookConfig | null {
  const rawUrl = env.SMS_WEBHOOK_URL?.trim();
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const isProd = env.NODE_ENV === "production";
    if (isProd && parsed.protocol !== "https:") return null;
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    return {
      url: parsed.href,
      token: env.SMS_WEBHOOK_TOKEN?.trim() || undefined,
    };
  } catch {
    return null;
  }
}

export function smsDeliveryMode(env: Readonly<Record<string, string | undefined>> = process.env): SmsDeliveryMode {
  if (smsWebhookConfig(env)) return "webhook";
  const explicitMock = env.CLAWNOTE_SMS_MOCK === "1" || env.CLAWNOTE_AUTH_DEV_MOCKS === "1";
  return env.NODE_ENV !== "production" && explicitMock ? "mock" : "disabled";
}

export function createWebhookSmsSender(config: SmsWebhookConfig): SmsSender {
  return {
    async send(phone, code, purpose = "LOGIN") {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (config.token) headers.Authorization = `Bearer ${config.token}`;
        const response = await fetch(config.url, {
          method: "POST",
          headers,
          body: JSON.stringify({
            phone,
            code,
            purpose,
            template: "clawnote_otp",
            expiresInSec: 300,
          }),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) {
          throw new AuthError("PROVIDER_UNAVAILABLE", "短信发送失败，请稍后重试", 502);
        }
      } catch (error) {
        if (error instanceof AuthError) throw error;
        throw new AuthError("PROVIDER_UNAVAILABLE", "短信服务暂不可用，请稍后重试", 502);
      }
    },
  };
}
