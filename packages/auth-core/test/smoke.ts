// 端到端冒烟测试：node/tsx 直接跑，不依赖服务器/DB。
// 验证：密码注册/登录、手机验证码登录、账号归并、防接管(未验证拒绝)、微信票据兑换、JWT/JWKS 验签。
import { createAuthCore, AuthError } from "../src/index";
import { hmac } from "../src/util";
import { createMemoryStore, bcryptHasher, createMemoryRateLimiter, createMockEmail, createMockSms, createMockWechat, allowCaptcha } from "../src/memory-store";

const OTP_SECRET = "test-otp-secret";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name); }
}
async function expectThrow(name: string, fn: () => Promise<unknown>, code?: string) {
  try {
    await fn();
    fail++; console.log("  ✗ " + name + "（应抛错却通过）");
  } catch (e) {
    const c = e instanceof AuthError ? e.code : "?";
    if (!code || c === code) { pass++; console.log(`  ✓ ${name}（${c}）`); }
    else { fail++; console.log(`  ✗ ${name}（期望 ${code} 实得 ${c}）`); }
  }
}

async function main() {
  const emailSink: { lastVerify?: { email: string; token: string }; lastReset?: { email: string; token: string } } = {};
  const smsSink: { lastPhone?: string; lastCode?: string; lastPurpose?: string } = {};
  const store = createMemoryStore();
  const core = await createAuthCore({
    store,
    hasher: bcryptHasher,
    rateLimiter: createMemoryRateLimiter(),
    email: createMockEmail(emailSink),
    sms: createMockSms(smsSink),
    wechat: createMockWechat({ openid: "ox_123", unionid: "un_abc", name: "微信用户" }),
    captcha: allowCaptcha,
    otpSecret: OTP_SECRET,
    jwt: { issuer: "clawnote-auth", audience: "clawnote", ttlSec: 3600 },
  });

  console.log("【密码】");
  const reg = await core.password.register({ email: "Alice@X.com", password: "supersecret123", name: "Alice" });
  ok("注册返回 token", !!reg.accessToken && reg.user.email === "alice@x.com");
  const login = await core.password.login({ email: "alice@x.com", password: "supersecret123" });
  ok("登录同一用户", login.user.id === reg.user.id);
  await expectThrow("错误密码被拒", () => core.password.login({ email: "alice@x.com", password: "wrongwrong123" }), "INVALID_CREDENTIALS");
  await expectThrow("不存在用户同样文案", () => core.password.login({ email: "nobody@x.com", password: "whatever123" }), "INVALID_CREDENTIALS");
  await expectThrow("弱密码拒绝", () => core.password.register({ email: "b@x.com", password: "short" }), "WEAK_PASSWORD");
  await expectThrow("重复注册拒绝", () => core.password.register({ email: "alice@x.com", password: "anotherpass123" }), "IDENTITY_TAKEN");
  await expectThrow("无效邮箱拒绝", () => core.password.register({ email: "invalid", password: "anotherpass123" }), "INVALID_CREDENTIALS");
  await expectThrow("超过 bcrypt 字节上限拒绝", () => core.password.register({ email: "b@x.com", password: "界".repeat(25) }), "WEAK_PASSWORD");
  await expectThrow("超长密码不能通过相同前缀登录", () => core.password.login({ email: "alice@x.com", password: "x".repeat(73) }), "INVALID_CREDENTIALS");

  for (let attempt = 0; attempt < 10; attempt++) {
    await expectThrow("错误密码尝试被拒", () => core.password.login({ email: "rate@x.com", password: "wrong-password" }), "INVALID_CREDENTIALS");
  }
  await expectThrow("重复尝试登录被限流", () => core.password.login({ email: "rate@x.com", password: "wrong-password" }), "RATE_LIMITED");

  console.log("【JWT / JWKS】");
  const claims = await core.verify(reg.accessToken);
  ok("验签得到 sub", claims.sub === reg.user.id);
  const jwks = await core.jwks();
  ok("JWKS 暴露公钥", Array.isArray(jwks.keys) && jwks.keys.length === 1);
  await expectThrow("篡改 token 验签失败", () => core.verify(reg.accessToken + "x"));

  console.log("【手机验证码】");
  await core.phone.sendOtp({ phone: "13800138000", ip: "1.2.3.4" });
  ok("短信发出且拿到码", !!smsSink.lastCode && smsSink.lastPhone === "+8613800138000");
  await expectThrow("60s 内重复发码被限流", () => core.phone.sendOtp({ phone: "13800138000", ip: "1.2.3.4" }), "RATE_LIMITED");
  await expectThrow("错码被拒", () => core.phone.login({ phone: "13800138000", code: "000000" }), "OTP_INVALID");
  const phoneLogin = await core.phone.login({ phone: "13800138000", code: smsSink.lastCode! });
  ok("验证码登录建号", !!phoneLogin.accessToken && phoneLogin.user.phone === "+8613800138000");
  await expectThrow("验证码一次性（已消费）", () => core.phone.login({ phone: "13800138000", code: smsSink.lastCode! }), "OTP_INVALID");

  console.log("【账号归并：同手机号复用同一 User】");
  // 直接植入一条 OTP（绕过 60s 发码限流，仅为验证登录归并路径）
  await store.saveOtp({ phone: "+8613800138000", purpose: "LOGIN", codeHash: hmac("654321", OTP_SECRET), expiresAt: Date.now() + 60000, attempts: 0, consumedAt: null });
  const phoneLogin2 = await core.phone.login({ phone: "13800138000", code: "654321" });
  ok("同手机号 → 同 User", phoneLogin2.user.id === phoneLogin.user.id);

  console.log("【微信扫码：state → callback → ticket → exchange】");
  const start = await core.wechat.start();
  ok("生成 state + authUrl", !!start.state && start.authUrl.includes(start.state));
  const cb = await core.wechat.callback({ code: "wxcode", state: start.state });
  ok("回调产出 ticket", !!cb.ticket);
  const poll = await core.wechat.poll(start.state);
  ok("轮询 CONFIRMED", poll.status === "CONFIRMED" && poll.ticket === cb.ticket);
  const wx = await core.wechat.exchange(cb.ticket);
  ok("票据兑换得到 token", !!wx.accessToken && !!wx.user.id);
  await expectThrow("票据一次性（不可重放）", () => core.wechat.exchange(cb.ticket), "TICKET_INVALID");
  await expectThrow("错误 state 回调被拒", () => core.wechat.callback({ code: "x", state: "bogus" }), "STATE_INVALID");
  const parallel = await core.wechat.start();
  const callbacks = await Promise.allSettled([
    core.wechat.callback({ code: "wxcode", state: parallel.state }),
    core.wechat.callback({ code: "wxcode", state: parallel.state }),
  ]);
  const confirmations = callbacks.filter((result) => result.status === "fulfilled");
  ok("并发回调只能确认一次", confirmations.length === 1);
  if (confirmations.length === 1 && confirmations[0].status === "fulfilled") {
    const { ticket } = confirmations[0].value;
    const exchanges = await Promise.allSettled([core.wechat.exchange(ticket), core.wechat.exchange(ticket)]);
    ok("并发兑换只能登录一次", exchanges.filter((result) => result.status === "fulfilled").length === 1);
  }
  const binding = await core.wechat.start();
  const bound = await core.wechat.callback({ code: "wxcode", state: binding.state, currentUserId: wx.user.id });
  await expectThrow("绑定微信不产生登录票据", () => core.wechat.exchange(bound.ticket), "TICKET_INVALID");
  const otherBinding = await core.wechat.start();
  await expectThrow("禁止把已绑定的微信转到另一个账号",
    () => core.wechat.callback({ code: "wxcode", state: otherBinding.state, currentUserId: phoneLogin.user.id }), "IDENTITY_TAKEN");

  console.log("【微信未配置】");
  const coreNoWx = await createAuthCore({
    store: createMemoryStore(),
    hasher: bcryptHasher,
    rateLimiter: createMemoryRateLimiter(),
    captcha: allowCaptcha,
    otpSecret: OTP_SECRET,
    jwt: { issuer: "clawnote-auth", audience: "clawnote", ttlSec: 3600 },
  });
  await expectThrow("未配置微信客户端时 start 拒绝", () => coreNoWx.wechat.start(), "PROVIDER_UNAVAILABLE");
  await expectThrow("未配置时 callback 拒绝", () => coreNoWx.wechat.callback({ code: "x", state: "s" }), "PROVIDER_UNAVAILABLE");

  console.log("【邮箱验证】");
  const sentVerify = await core.emailVerification.send({ userId: reg.user.id, ip: "1.2.3.4" });
  ok("发送验证邮件成功", sentVerify.sent && !sentVerify.alreadyVerified && emailSink.lastVerify?.email === "alice@x.com");
  const verifyToken = emailSink.lastVerify!.token;
  await expectThrow("60s 内重复发送验证邮件被限流", () => core.emailVerification.send({ userId: reg.user.id, ip: "1.2.3.4" }), "RATE_LIMITED");
  const verified = await core.emailVerification.verify({ token: verifyToken });
  ok("验证后写入 emailVerifiedAt", Boolean(verified.user.emailVerifiedAt));
  await expectThrow("验证链接一次性（不可重放）", () => core.emailVerification.verify({ token: verifyToken }), "TOKEN_INVALID");
  const alreadyVerified = await core.emailVerification.send({ userId: reg.user.id, ip: "1.2.3.4" });
  ok("已验证邮箱不重复发信", !alreadyVerified.sent && alreadyVerified.alreadyVerified);

  console.log("【修改密码 & 找回重置密码】");
  await expectThrow("当前密码错误拒绝修改", () => core.password.change({ userId: reg.user.id, currentPassword: "wrongpassword1", newPassword: "newsecret12345" }), "INVALID_CREDENTIALS");
  await expectThrow("新旧密码相同拒绝修改", () => core.password.change({ userId: reg.user.id, currentPassword: "supersecret123", newPassword: "supersecret123" }), "WEAK_PASSWORD");
  const changed = await core.password.change({ userId: reg.user.id, currentPassword: "supersecret123", newPassword: "newsecret12345" });
  ok("改密后递增 tokenVersion", changed.user.tokenVersion === reg.user.tokenVersion + 1);
  await expectThrow("旧密码登录失败", () => core.password.login({ email: "alice@x.com", password: "supersecret123" }), "INVALID_CREDENTIALS");
  const loginNew = await core.password.login({ email: "alice@x.com", password: "newsecret12345" });
  ok("新密码登录成功", loginNew.user.id === reg.user.id);

  // 无密码手机账号设置密码
  await expectThrow("无邮箱手机账号设密缺少邮箱被拒", () => core.password.change({ userId: phoneLogin.user.id, newPassword: "phonesetpass123" }), "INVALID_CREDENTIALS");
  await expectThrow("设密时占用他人邮箱被拒", () => core.password.change({ userId: phoneLogin.user.id, email: "alice@x.com", newPassword: "phonesetpass123" }), "IDENTITY_TAKEN");
  const phoneWithPwd = await core.password.change({ userId: phoneLogin.user.id, email: "phoneuser@x.com", newPassword: "phonesetpass123" });
  ok("纯手机账号成功设置邮箱与密码", phoneWithPwd.user.email === "phoneuser@x.com" && phoneWithPwd.user.tokenVersion === 1);

  // 找回密码（防枚举 + 一次性重置）
  const unknownReset = await core.password.requestReset({ email: "nonexistent@x.com", ip: "1.2.3.4" });
  ok("不存在邮箱找回密码仍静默返回 accepted", unknownReset.accepted && !emailSink.lastReset);
  const reqReset = await core.password.requestReset({ email: "alice@x.com", ip: "1.2.3.4" });
  ok("已注册邮箱发出重置令牌", reqReset.accepted && emailSink.lastReset?.email === "alice@x.com");
  const resetToken = emailSink.lastReset!.token;
  const resetDone = await core.password.reset({ token: resetToken, newPassword: "resetpass98765" });
  ok("重置密码后递增 tokenVersion", resetDone.user.tokenVersion === changed.user.tokenVersion + 1);
  await expectThrow("重置令牌一次性（不可重放）", () => core.password.reset({ token: resetToken, newPassword: "resetpass99999" }), "TOKEN_INVALID");
  const loginAfterReset = await core.password.login({ email: "alice@x.com", password: "resetpass98765" });
  ok("重置后新密码可登录", loginAfterReset.user.id === reg.user.id);
  await expectThrow("未配置邮件通道时找回密码返回 PROVIDER_UNAVAILABLE", () => coreNoWx.password.requestReset({ email: "alice@x.com" }), "PROVIDER_UNAVAILABLE");

  console.log("【手机号绑定】");
  await expectThrow("无效手机号被拒", () => core.phone.sendOtp({ phone: "123", ip: "1.2.3.4" }), "INVALID_CREDENTIALS");
  await core.phone.sendOtp({ phone: "13900139000", ip: "1.2.3.4", purpose: "BIND" });
  const boundPhone = await core.phone.login({ phone: "13900139000", code: smsSink.lastCode!, purpose: "BIND", currentUserId: reg.user.id });
  ok("已登录账号成功绑定手机号", boundPhone.user.id === reg.user.id && boundPhone.user.phone === "+8613900139000");
  await store.saveOtp({ phone: "+8613900139000", purpose: "BIND", codeHash: hmac("112233", OTP_SECRET), expiresAt: Date.now() + 60000, attempts: 0, consumedAt: null });
  await expectThrow("已被占用的手机号不可绑到其他账号", () => core.phone.login({ phone: "13900139000", code: "112233", purpose: "BIND", currentUserId: phoneLogin.user.id }), "IDENTITY_TAKEN");

  console.log("【Google OAuth & 一次性票据】");
  await expectThrow("Google 邮箱与既有账号冲突时拒绝自动接管", () => core.google.authenticate({ sub: "g_conflict", email: "alice@x.com", emailVerified: true, name: "Alice G" }), "IDENTITY_TAKEN");
  const googleNew = await core.google.authenticate({ sub: "g_fresh_001", email: "fresh-google@x.com", emailVerified: true, name: "Fresh Google" });
  ok("新 Google 账号建号并标记邮箱已验证", googleNew.user.email === "fresh-google@x.com" && Boolean(googleNew.user.emailVerifiedAt));
  const googleAgain = await core.google.authenticate({ sub: "g_fresh_001", email: "fresh-google@x.com", emailVerified: true });
  ok("重复 Google 登录命中同一 User", googleAgain.user.id === googleNew.user.id);
  const googleBind = await core.google.authenticate({ sub: "g_bound_alice", email: "alice@x.com", emailVerified: true, currentUserId: reg.user.id });
  ok("已登录邮箱账号可显式绑定 Google", googleBind.user.id === reg.user.id);
  await expectThrow("已绑定的 Google 不可绑给他人", () => core.google.authenticate({ sub: "g_bound_alice", currentUserId: phoneLogin.user.id }), "IDENTITY_TAKEN");

  const issuedTicket = await core.oauthTicket.issue(googleNew.user.id);
  const ticketRaces = await Promise.allSettled([
    core.oauthTicket.exchange(issuedTicket.ticket),
    core.oauthTicket.exchange(issuedTicket.ticket),
  ]);
  ok("Google 一次性票据并发兑换只能成功一次", ticketRaces.filter((r) => r.status === "fulfilled").length === 1);

  console.log("【防接管：未验证凭证不得归并】");
  const { linkOrCreateUser } = await import("../src/identity");
  await expectThrow("verified=false 直接拒绝", () => linkOrCreateUser(createMemoryStore(), { provider: "PHONE", providerAccountId: "+8613800138000", verified: false }), "UNVERIFIED_CREDENTIAL");

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error("测试异常：", e);
  process.exit(1);
});
