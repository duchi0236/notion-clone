// 邮箱账号使用真实数据库；邮件/短信/微信/Google 通过环境变量切换真实适配器。
// 未配置真实通道时默认禁用；仅非生产环境显式设置 CLAWNOTE_AUTH_DEV_MOCKS=1 或对应 *_MOCK=1 时启用本地开发模拟。
import { createAuthCore, type AuthCore, type RateLimiter, type SmsSender, type WechatClient } from "../../packages/auth-core/src/index";
import { bcryptHasher, createMemoryRateLimiter } from "../../packages/auth-core/src/memory-store";
import { prismaAuthStore } from "@/lib/auth-store";
import { resolveJwtKeys } from "@/lib/dev-keys";
import { createConfiguredEmailSender } from "@/lib/email-sender";
import { createRedisRateLimiter } from "@/lib/redis-rate-limiter";
import { createWebhookSmsSender, smsDeliveryMode, smsWebhookConfig } from "@/lib/sms-sender";
import { createWechatWebClient, wechatCallbackPath, wechatLoginMode, wechatWebConfig } from "@/lib/wechat-web";

// 开发期短信：把验证码打到服务端日志，并暂存供 /otp/send 在 mock 模式下回显（便于本地体验）
const devCodes = new Map<string, string>();
const devSms: SmsSender = {
  async send(phone, code, purpose) {
    devCodes.set(phone, code);
    console.log(`[DEV SMS][${purpose ?? "LOGIN"}] ${phone} 验证码：${code}`);
  },
};
export function peekDevCode(phone: string): string | undefined {
  return smsDeliveryMode() === "mock" ? devCodes.get(phone) : undefined;
}

// 显式启用的开发模拟：固定身份，仅用于本地测试扫码链路
const devWechat: WechatClient = {
  authUrl: (state) => `${wechatCallbackPath}?code=devcode&state=${encodeURIComponent(state)}`,
  exchangeCode: async () => ({ openid: "dev_openid_devcode", unionid: "dev_union_devcode", name: "微信用户" }),
};

function resolveSmsSender(): SmsSender | undefined {
  const webhook = smsWebhookConfig();
  if (webhook) return createWebhookSmsSender(webhook);
  return smsDeliveryMode() === "mock" ? devSms : undefined;
}

// Share counters across route bundles; keep the core in its own module so
// AuthError constructors remain consistent with each route's imports.
const authGlobal = globalThis as typeof globalThis & { clawnoteAuthRateLimiter?: RateLimiter };
let corePromise: Promise<AuthCore> | undefined;
export function getAuthCore(): Promise<AuthCore> {
  if (!corePromise) {
    authGlobal.clawnoteAuthRateLimiter ??= createRedisRateLimiter() ?? createMemoryRateLimiter();
    corePromise = createAuthCore({
      store: prismaAuthStore,
      hasher: bcryptHasher,
      // REDIS_URL 配置时用 Redis 原子限流（多实例安全）,否则内存限流（仅单实例）
      rateLimiter: authGlobal.clawnoteAuthRateLimiter,
      email: createConfiguredEmailSender(),
      sms: resolveSmsSender(),
      wechat: wechatWebConfig() ? createWechatWebClient(wechatWebConfig()!) : wechatLoginMode() === "mock" ? devWechat : undefined,
      otpSecret: process.env.OTP_SECRET || process.env.NEXTAUTH_SECRET || "dev-otp-secret-change-me",
      jwt: {
        issuer: "clawnote-auth",
        audience: "clawnote",
        ...resolveJwtKeys(), // 生产：env；dev：落盘的稳定密钥（保证 JWKS/签发/验签同一把钥）
      },
    }).catch((error) => {
      corePromise = undefined;
      throw error;
    });
  }
  return corePromise;
}
