// 邮箱账号使用真实数据库。短信/微信尚无真实适配器，默认禁用。
// 只有非生产环境显式设置 CLAWNOTE_AUTH_DEV_MOCKS=1 才启用开发模拟。
import { createAuthCore, type AuthCore, type RateLimiter, type SmsSender, type WechatClient } from "../../packages/auth-core/src/index";
import { bcryptHasher, createMemoryRateLimiter } from "../../packages/auth-core/src/memory-store";
import { prismaAuthStore } from "@/lib/auth-store";
import { resolveJwtKeys } from "@/lib/dev-keys";
import { createRedisRateLimiter } from "@/lib/redis-rate-limiter";
import { createWechatWebClient, wechatCallbackPath, wechatLoginMode, wechatWebConfig } from "@/lib/wechat-web";

const isDev = process.env.NODE_ENV !== "production";
const devMocks = isDev && process.env.CLAWNOTE_AUTH_DEV_MOCKS === "1";

// 开发期短信：把验证码打到服务端日志，并暂存供 /otp/send 在 dev 下回显（便于本地体验）
const devCodes = new Map<string, string>();
const devSms: SmsSender = {
  async send(phone, code) {
    devCodes.set(phone, code);
    console.log(`[DEV SMS] ${phone} 验证码：${code}`);
  },
};
export function peekDevCode(phone: string): string | undefined {
  return devMocks ? devCodes.get(phone) : undefined;
}

// 显式启用的开发模拟：固定身份，仅用于本地测试扫码链路
const devWechat: WechatClient = {
  authUrl: (state) => `${wechatCallbackPath}?code=devcode&state=${encodeURIComponent(state)}`,
  exchangeCode: async () => ({ openid: "dev_openid_devcode", unionid: "dev_union_devcode", name: "微信用户" }),
};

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
      sms: devMocks ? devSms : undefined,
      wechat: wechatWebConfig() ? createWechatWebClient(wechatWebConfig()!) : wechatLoginMode() === "mock" ? devWechat : undefined,
      otpSecret: process.env.OTP_SECRET || "dev-otp-secret-change-me",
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
