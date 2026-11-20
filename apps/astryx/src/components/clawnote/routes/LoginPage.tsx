import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { BookOpen, LockKeyhole, QrCode, Smartphone } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

type LoginMethod = "password" | "phone" | "wechat";
type Provider = "credentials" | "phone-otp" | "wechat";

const methods = [
  { id: "password", label: "密码", Icon: LockKeyhole },
  { id: "phone", label: "验证码", Icon: Smartphone },
  { id: "wechat", label: "微信", Icon: QrCode },
] as const;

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

// NextAuth v4's credentials protocol. The backend continues to issue the session cookie.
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
  const [method, setMethod] = useState<LoginMethod>("password");
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const submit = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tick = setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => clearTimeout(tick);
  }, [cooldown]);

  async function authenticate(provider: Provider, credentials: () => Promise<Record<string, string>>, failure: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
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

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void authenticate("credentials", async () => {
      if (mode === "register") {
        const registration = await apiResult("/api/auth/register", {
          method: "POST", body: JSON.stringify({ email, name, password }),
        });
        if (!registration.ok && registration.status !== 409) throw new Error(registration.error);
      }
      return { email, password };
    }, "邮箱或密码不正确");
  }

  async function sendCode() {
    if (sending || cooldown > 0 || !phone.trim()) return;
    setSending(true);
    setNotice(null);
    const result = await apiResult<{ devCode?: string }>("/api/auth/otp/send", {
      method: "POST", body: JSON.stringify({ phone }),
    });
    setSending(false);
    if (!result.ok) {
      setNotice({ text: result.error, error: true });
      return;
    }
    setCooldown(60);
    if (result.data?.devCode) {
      setCode(result.data.devCode);
      setNotice({ text: "开发模式验证码已自动填入。" });
      submit.current?.focus();
    } else setNotice({ text: "验证码已发送。" });
  }

  function submitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void authenticate("phone-otp", async () => ({ phone, code }), "验证码无效或已过期");
  }

  function submitWeChat() {
    void authenticate("wechat", async () => {
      const start = await apiResult<{ state: string; authUrl: string }>("/api/auth/wechat/qrconnect");
      if (!start.ok) throw new Error(start.error);
      // The attached service exposes an existing local WeChat simulation.
      if (!start.data?.state || new URL(start.data.authUrl).searchParams.get("appid") !== "DEV") {
        throw new Error("当前工作台未启用微信模拟登录。");
      }
      const params = new URLSearchParams({ code: "devcode", state: start.data.state });
      const callback = await apiResult<{ ticket: string }>(`/api/auth/wechat/callback?${params}`);
      if (!callback.ok) throw new Error(callback.error);
      if (!callback.data?.ticket) throw new Error("微信服务未返回登录票据。");
      return { ticket: callback.data.ticket };
    }, "微信登录失败");
  }

  return (
    <UtilityPage workbench title="登录工作台" label="ClawNote" icon={<BookOpen size={17} />} backHref={null}
      className="cn-auth-page" description="登录后继续使用你的工作区。">
      <Card padding={5} className="cn-route-surface cn-route-card">
        <VStack gap={4}>
          <TabList role="tablist" aria-label="登录方式" value={method} onChange={value => {
            if (busy) return;
            setMethod(value as LoginMethod);
            setNotice(null);
          }} className="cn-auth-tabs">
            {methods.map(({ id, label, Icon }) => <Tab key={id} id={`login-${id}`} panelId="login-method-panel" value={id} label={label}
              icon={<Icon size={15} aria-hidden="true" />} aria-disabled={busy || undefined} />)}
          </TabList>
          <div id="login-method-panel" role="tabpanel" aria-labelledby={`login-${method}`}>
            {method === "password" && <form onSubmit={submitPassword} className="cn-route-form">
              <SegmentedControl label="密码账户操作" value={mode} onChange={setMode} className="cn-auth-switch">
                <SegmentedControlItem value="login" label="登录" /><SegmentedControlItem value="register" label="注册" />
              </SegmentedControl>
              {mode === "register" && <TextInput label="名称（选填）" value={name} onChange={setName} autoComplete="name" />}
              <TextInput label="邮箱" type="email" value={email} onChange={setEmail} autoComplete="email" isRequired />
              <TextInput label={mode === "register" ? "密码（至少 10 位）" : "密码"} type="password" value={password}
                onChange={setPassword} autoComplete={mode === "register" ? "new-password" : "current-password"} isRequired />
              <Button type="submit" label={mode === "register" ? "注册并登录" : "登录"} variant="primary" className="cn-route-primary" isLoading={busy} />
            </form>}
            {method === "phone" && <form onSubmit={submitPhone} className="cn-route-form">
              <TextInput label="手机号" type="tel" value={phone} onChange={setPhone} autoComplete="tel" isRequired />
              <div className="cn-auth-code">
                <TextInput label="验证码" value={code} onChange={setCode} inputMode="numeric" autoComplete="one-time-code" isRequired />
                <Button label={cooldown > 0 ? `${cooldown} 秒后重发` : "获取验证码"} isLoading={sending}
                  isDisabled={busy || cooldown > 0 || !phone.trim()} onClick={() => void sendCode()} />
              </div>
              <Button ref={submit} type="submit" label="登录 / 注册" variant="primary" className="cn-route-primary" isLoading={busy} />
            </form>}
            {method === "wechat" && <VStack gap={4}>
              <HStack gap={3} vAlign="center"><QrCode size={28} aria-hidden="true" />
                <Text color="secondary">当前本机服务提供微信开发模拟。</Text>
              </HStack>
              <Button label="微信登录（开发模拟）" variant="primary" className="cn-route-primary" isLoading={busy} onClick={submitWeChat} />
            </VStack>}
          </div>
          <UtilityNotice notice={notice} />
        </VStack>
      </Card>
      <Text type="supporting" color="secondary">登录即代表同意隐私政策与用户协议。</Text>
    </UtilityPage>
  );
}
