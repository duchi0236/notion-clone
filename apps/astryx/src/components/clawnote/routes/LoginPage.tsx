import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { BookOpen, Globe, LockKeyhole, Mail, QrCode, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

type LoginMethod = "password" | "phone" | "wechat" | "google";
type Provider = "credentials" | "phone-otp" | "wechat" | "google";
type PasswordMode = "login" | "register" | "forgot";

interface AuthCapabilities {
  password: boolean;
  emailDelivery: "resend" | "smtp" | "mock" | "disabled";
  phone: "webhook" | "mock" | "disabled";
  wechat: "website" | "mock" | "disabled";
  google: "oauth" | "mock" | "disabled";
}

function returnPath() {
  const query = new URLSearchParams(window.location.search);
  const value = query.get("callbackUrl") ?? query.get("from") ?? "/clawnote";
  try {
    const url = new URL(value, window.location.origin);
    const backend = url.origin === "http://127.0.0.1:32182" || url.origin === "http://localhost:32182";
    if ((url.origin === window.location.origin || backend) && !url.pathname.startsWith("//")) {
      return url.pathname + url.search + url.hash;
    }
  } catch { /* Use the workbench when the callback is malformed. */ }
  return "/clawnote";
}

// NextAuth v4 credentials protocol. The backend continues to issue the session cookie.
async function signIn(provider: Provider, fields: Record<string, string>, callbackUrl: string) {
  const csrf = await apiResult<{ csrfToken: string }>("/api/auth/csrf");
  if (!csrf.ok || !csrf.data?.csrfToken) throw new Error("无法建立登录会话，请重试。");
  const response = await fetch(`/api/auth/callback/${provider}`, {
    method: "POST",
    body: new URLSearchParams({ ...fields, csrfToken: csrf.data.csrfToken, callbackUrl, json: "true" }),
    redirect: "error",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.url !== "string") return false;
  const redirect = new URL(result.url, window.location.origin);
  return !redirect.searchParams.has("error") && !redirect.pathname.startsWith("/api/auth/error");
}

export function LoginPage() {
  const [capabilities, setCapabilities] = useState<AuthCapabilities>({
    password: true,
    emailDelivery: "disabled",
    phone: "disabled",
    wechat: "disabled",
    google: "disabled",
  });
  const [method, setMethod] = useState<LoginMethod>("password");
  const [mode, setMode] = useState<PasswordMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [devLink, setDevLink] = useState<{ label: string; url: string } | null>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const oauthReturnHandled = useRef(false);

  const methods = useMemo(() => {
    const items: Array<{ id: LoginMethod; label: string; Icon: typeof LockKeyhole }> = [
      { id: "password", label: "邮箱密码", Icon: LockKeyhole },
    ];
    if (capabilities.phone !== "disabled") items.push({ id: "phone", label: "手机验证码", Icon: Smartphone });
    if (capabilities.wechat !== "disabled") items.push({ id: "wechat", label: "微信", Icon: QrCode });
    if (capabilities.google !== "disabled") items.push({ id: "google", label: "Google", Icon: Globe });
    return items;
  }, [capabilities]);

  useEffect(() => {
    const ctrl = new AbortController();
    void apiResult<AuthCapabilities>("/api/auth/capabilities", { signal: ctrl.signal }).then((res) => {
      if (!ctrl.signal.aborted && res.ok && res.data) setCapabilities(res.data);
    });
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (oauthReturnHandled.current) return;
    const url = new URL(window.location.href);
    const wechatResult = url.searchParams.get("wechat");
    const googleResult = url.searchParams.get("google");
    const noticeParam = url.searchParams.get("notice");
    const resetParam = url.searchParams.get("reset");
    const verifiedParam = url.searchParams.get("verified");

    if (noticeParam === "password-changed") {
      setNotice({ text: "密码已更新，请使用新密码重新登录。" });
    } else if (resetParam === "ok") {
      setNotice({ text: "密码已重置，请使用新密码登录。" });
    } else if (verifiedParam === "ok") {
      setNotice({ text: "邮箱已验证，请登录继续使用。" });
    }

    const oauthProvider: "wechat" | "google" | null = wechatResult ? "wechat" : googleResult ? "google" : null;
    const result = wechatResult || googleResult;
    if (!oauthProvider || !result) return;

    oauthReturnHandled.current = true;
    url.searchParams.delete(oauthProvider);
    window.history.replaceState(window.history.state, "", url);
    const label = oauthProvider === "wechat" ? "微信" : "Google";

    if (result !== "confirmed") {
      setNotice({
        text: result === "taken"
          ? `该邮箱或 ${label} 账号已关联其他账户，请先用原方式登录后在「账户设置」中绑定。`
          : `${label} 授权未完成或已过期，请重试。`,
        error: true,
      });
      return;
    }

    setBusy(true);
    setNotice({ text: `正在完成 ${label} 登录…` });
    const destination = returnPath();
    void signIn(oauthProvider, {}, destination)
      .then((ok) => {
        if (!ok) throw new Error(`${label} 登录失败，请重新授权。`);
        window.location.assign(destination);
      })
      .catch((error) => {
        setBusy(false);
        setNotice({ text: error instanceof Error ? error.message : `${label} 登录失败，请重试。`, error: true });
      });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tick = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(tick);
  }, [cooldown]);

  async function authenticate(provider: Provider, credentials: () => Promise<Record<string, string>>, failure: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setDevLink(null);
    try {
      const destination = returnPath();
      if (!await signIn(provider, await credentials(), destination)) throw new Error(failure);
      setNotice({ text: "登录成功，正在进入…" });
      window.location.assign(destination);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "登录失败，请重试。", error: true });
      setBusy(false);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "forgot") {
      if (busy) return;
      setBusy(true);
      setNotice(null);
      setDevLink(null);
      const res = await apiResult<{ accepted: boolean; devActionUrl?: string }>("/api/auth/password/forgot", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setBusy(false);
      if (!res.ok) {
        setNotice({ text: res.error, error: true });
        return;
      }
      setNotice({ text: "如果该邮箱已注册，我们已发送密码重置链接，请在 30 分钟内查收邮件。" });
      if (res.data?.devActionUrl) {
        setDevLink({ label: "开发模拟：打开密码重置链接", url: res.data.devActionUrl });
      }
      return;
    }

    if (mode === "register" && password !== confirmPassword) {
      setNotice({ text: "两次输入的密码不一致。", error: true });
      return;
    }

    void authenticate("credentials", async () => {
      if (mode === "register") {
        const registration = await apiResult<{ verificationSent?: boolean; devVerificationUrl?: string }>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ email, name, password }),
        });
        if (!registration.ok) throw new Error(registration.error);
      }
      return { email, password };
    }, "邮箱或密码不正确");
  }

  async function sendCode() {
    if (sending || cooldown > 0 || !phone.trim()) return;
    setSending(true);
    setNotice(null);
    const result = await apiResult<{ devCode?: string }>("/api/auth/otp/send", {
      method: "POST",
      body: JSON.stringify({ phone, purpose: "LOGIN" }),
    });
    setSending(false);
    if (!result.ok) {
      setNotice({ text: result.error, error: true });
      return;
    }
    setCooldown(60);
    if (result.data?.devCode) {
      setCode(result.data.devCode);
      setNotice({ text: "开发模拟验证码已自动填入。" });
      submit.current?.focus();
    } else {
      setNotice({ text: "验证码已发送，请注意查收短信。" });
    }
  }

  function submitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void authenticate("phone-otp", async () => ({ phone, code }), "验证码无效或已过期");
  }

  async function startOAuth(endpoint: string, label: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setDevLink(null);
    const res = await apiResult<{ authUrl: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({ next: returnPath() }),
    });
    if (!res.ok || !res.data?.authUrl) {
      setBusy(false);
      setNotice({ text: res.ok ? `无法发起 ${label} 授权，请重试。` : res.error, error: true });
      return;
    }
    window.location.assign(res.data.authUrl);
  }

  return (
    <UtilityPage workbench title="登录工作台" label="ClawNote" icon={<BookOpen size={17} />} backHref={null}
      className="cn-auth-page" description="登录后继续使用你的工作区。">
      <Card padding={5} className="cn-route-surface cn-route-card">
        <VStack gap={4}>
          {methods.length > 1 && (
            <TabList role="tablist" aria-label="登录方式" value={method} onChange={(value) => {
              if (busy) return;
              setMethod(value as LoginMethod);
              setNotice(null);
              setDevLink(null);
            }} className="cn-auth-tabs">
              {methods.map(({ id, label, Icon }) => (
                <Tab key={id} id={`login-${id}`} panelId="login-method-panel" value={id} label={label}
                  icon={<Icon size={15} aria-hidden="true" />} aria-disabled={busy || undefined} />
              ))}
            </TabList>
          )}

          <div id="login-method-panel" role="tabpanel" aria-labelledby={`login-${method}`}>
            {method === "password" && (
              <form onSubmit={submitPassword} className="cn-route-form">
                <SegmentedControl label="密码账户操作" value={mode} onChange={(value) => {
                  setMode(value as PasswordMode);
                  setNotice(null);
                  setDevLink(null);
                }} className="cn-auth-switch">
                  <SegmentedControlItem value="login" label="登录" />
                  <SegmentedControlItem value="register" label="注册" />
                  <SegmentedControlItem value="forgot" label="找回密码" />
                </SegmentedControl>

                {mode === "register" && (
                  <TextInput label="名称（选填）" value={name} onChange={setName} autoComplete="name" />
                )}
                <TextInput label="邮箱" type="email" value={email} onChange={setEmail} autoComplete="email" isRequired />

                {mode !== "forgot" && (
                  <TextInput
                    label={mode === "register" ? "密码（至少 10 位）" : "密码"}
                    type="password"
                    value={password}
                    onChange={setPassword}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    isRequired
                  />
                )}
                {mode === "register" && (
                  <TextInput
                    label="确认密码"
                    type="password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    autoComplete="new-password"
                    isRequired
                  />
                )}
                {mode === "forgot" && capabilities.emailDelivery === "disabled" && (
                  <Text type="supporting" color="secondary">
                    当前服务端尚未配置邮件发送（SMTP / Resend），提交后会提示未配置。
                  </Text>
                )}

                <Button
                  type="submit"
                  label={mode === "register" ? "注册并登录" : mode === "forgot" ? "发送重置邮件" : "登录"}
                  variant="primary"
                  className="cn-route-primary"
                  isLoading={busy}
                  icon={mode === "forgot" ? <Mail size={15} /> : undefined}
                />
              </form>
            )}

            {method === "phone" && (
              <form onSubmit={submitPhone} className="cn-route-form">
                <TextInput label="手机号" type="tel" value={phone} onChange={setPhone} autoComplete="tel" isRequired />
                <div className="cn-auth-code">
                  <TextInput label="验证码" value={code} onChange={setCode} inputMode="numeric" autoComplete="one-time-code" isRequired />
                  <Button label={cooldown > 0 ? `${cooldown} 秒后重发` : "获取验证码"} isLoading={sending}
                    isDisabled={busy || cooldown > 0 || !phone.trim()} onClick={() => void sendCode()} />
                </div>
                <Text type="supporting" color="secondary">
                  {capabilities.phone === "webhook" ? "验证码通过短信网关发送，5 分钟内有效。" : "当前为本地开发模拟模式。"}
                </Text>
                <Button ref={submit} type="submit" label="登录 / 注册" variant="primary" className="cn-route-primary" isLoading={busy} />
              </form>
            )}

            {method === "wechat" && (
              <VStack gap={4}>
                <HStack gap={3} vAlign="center">
                  <QrCode size={28} aria-hidden="true" />
                  <Text color="secondary">
                    {capabilities.wechat === "website"
                      ? "点击后跳转到微信开放平台扫码授权页，确认后返回工作台。"
                      : "当前为本地微信模拟模式，仅用于联调扫码回调链路。"}
                  </Text>
                </HStack>
                <Button
                  label={capabilities.wechat === "website" ? "微信扫码登录" : "微信登录（本地模拟）"}
                  variant="primary"
                  className="cn-route-primary"
                  isLoading={busy}
                  onClick={() => void startOAuth("/api/auth/wechat/qrconnect", "微信")}
                />
              </VStack>
            )}

            {method === "google" && (
              <VStack gap={4}>
                <HStack gap={3} vAlign="center">
                  <Globe size={28} aria-hidden="true" />
                  <Text color="secondary">
                    {capabilities.google === "oauth"
                      ? "使用 Google 账号安全登录，已有邮箱账号请先邮箱登录后在账户页绑定。"
                      : "当前为本地 Google OAuth 模拟模式，用于联调回调与建号流程。"}
                  </Text>
                </HStack>
                <Button
                  label={capabilities.google === "oauth" ? "使用 Google 登录" : "Google 登录（本地模拟）"}
                  variant="primary"
                  className="cn-route-primary"
                  isLoading={busy}
                  onClick={() => void startOAuth("/api/auth/google/start", "Google")}
                />
              </VStack>
            )}
          </div>

          <UtilityNotice notice={notice} />
          {devLink && (
            <Button href={devLink.url} label={devLink.label} variant="secondary" className="cn-dev-link" />
          )}
        </VStack>
      </Card>
      <Text type="supporting" color="secondary">登录即代表同意隐私政策与用户协议。</Text>
    </UtilityPage>
  );
}
