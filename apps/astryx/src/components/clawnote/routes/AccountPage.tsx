import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Bell, Globe, KeyRound, LogOut, Mail, QrCode, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

interface ProfileUser {
  id: string;
  name?: string | null;
  email?: string | null;
  emailVerifiedAt?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  hasPassword: boolean;
}

interface LinkedIdentity {
  provider: "PASSWORD" | "PHONE" | "WECHAT" | "GOOGLE";
  label: string;
  isPrimary: boolean;
}

interface AuthCapabilities {
  password: boolean;
  emailDelivery: "resend" | "smtp" | "mock" | "disabled";
  phone: "webhook" | "mock" | "disabled";
  wechat: "website" | "mock" | "disabled";
  google: "oauth" | "mock" | "disabled";
}

const sections = [
  { id: "profile", label: "个人资料", Icon: UserRound },
  { id: "login", label: "密码与登录", Icon: KeyRound },
  { id: "bindings", label: "关联方式", Icon: Smartphone },
  { id: "security", label: "权限与安全", Icon: ShieldCheck },
  { id: "notifications", label: "通知", Icon: Bell },
];

export function AccountPage() {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [identities, setIdentities] = useState<LinkedIdentity[]>([]);
  const [capabilities, setCapabilities] = useState<AuthCapabilities>({
    password: true,
    emailDelivery: "disabled",
    phone: "disabled",
    wechat: "disabled",
    google: "disabled",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusNotice, setStatusNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [verifyDevUrl, setVerifyDevUrl] = useState<string | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);

  // Change / set password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordEmail, setPasswordEmail] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ text: string; error?: boolean } | null>(null);

  // Phone binding
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneCooldown, setPhoneCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [bindingPhone, setBindingPhone] = useState(false);
  const [bindNotice, setBindNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [bindingOAuth, setBindingOAuth] = useState<"wechat" | "google" | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const loadAccount = useCallback(async (signal?: AbortSignal) => {
    const [profileRes, capRes] = await Promise.all([
      apiResult<{ user: ProfileUser; identities: LinkedIdentity[] }>("/api/account/profile", { signal }),
      apiResult<AuthCapabilities>("/api/auth/capabilities", { signal }),
    ]);
    if (signal?.aborted) return;
    if (capRes.ok && capRes.data) setCapabilities(capRes.data);
    if (profileRes.ok) {
      setUser(profileRes.data?.user ?? null);
      setIdentities(profileRes.data?.identities ?? []);
      setError("");
    } else if (profileRes.status === 401) {
      // 兼容本地演示模式或未登录会话读取
      const sessionRes = await apiResult<{ user?: { name?: string | null; email?: string | null } }>("/api/auth/session", { signal });
      if (signal?.aborted) return;
      if (sessionRes.ok && sessionRes.data?.user) {
        setUser({
          id: "",
          name: sessionRes.data.user.name,
          email: sessionRes.data.user.email,
          hasPassword: false,
        });
      } else {
        setUser(null);
      }
      setError("");
    } else {
      setError(profileRes.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadAccount(ctrl.signal);
    return () => ctrl.abort();
  }, [loadAccount]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const wx = url.searchParams.get("wechat");
    const gg = url.searchParams.get("google");
    if (!wx && !gg) return;
    const provider = wx ? "wechat" : "google";
    const result = wx || gg;
    const label = provider === "wechat" ? "微信" : "Google";
    url.searchParams.delete(provider);
    window.history.replaceState(window.history.state, "", url);
    setBindNotice({
      text: result === "linked"
        ? `${label} 已成功绑定到当前账号。`
        : result === "taken"
          ? `该 ${label} 账号已绑定其他账户，无法重复绑定。`
          : `${label} 授权未完成，请重试。`,
      error: result !== "linked",
    });
  }, []);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const timer = setTimeout(() => setPhoneCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneCooldown]);

  const hasWechat = identities.some((item) => item.provider === "WECHAT");
  const hasGoogle = identities.some((item) => item.provider === "GOOGLE");
  const hasPhone = identities.some((item) => item.provider === "PHONE") || Boolean(user?.phone);

  async function sendVerificationEmail() {
    if (sendingVerify) return;
    setSendingVerify(true);
    setStatusNotice(null);
    setVerifyDevUrl(null);
    const res = await apiResult<{ sent: boolean; alreadyVerified?: boolean; devActionUrl?: string }>(
      "/api/auth/email/send-verification",
      { method: "POST" },
    );
    setSendingVerify(false);
    if (!res.ok) {
      setStatusNotice({ text: res.error, error: true });
      return;
    }
    if (res.data?.alreadyVerified) {
      setStatusNotice({ text: "你的邮箱已经完成验证。" });
      void loadAccount();
      return;
    }
    setStatusNotice({ text: "验证邮件已发送，请在 24 小时内查收邮件并点击确认。" });
    if (res.data?.devActionUrl) setVerifyDevUrl(res.data.devActionUrl);
  }

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword || !user?.id) return;
    if (newPassword !== confirmPassword) {
      setPasswordNotice({ text: "两次输入的新密码不一致。", error: true });
      return;
    }
    setSavingPassword(true);
    setPasswordNotice(null);
    const res = await apiResult<{ ok: boolean; reloginRequired?: boolean }>("/api/auth/password/change", {
      method: "POST",
      body: JSON.stringify({
        ...(user.hasPassword ? { currentPassword } : {}),
        ...(!user.email && passwordEmail.trim() ? { email: passwordEmail.trim() } : {}),
        newPassword,
      }),
    });
    setSavingPassword(false);
    if (!res.ok) {
      setPasswordNotice({ text: res.error, error: true });
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordNotice({ text: "密码已保存，所有旧会话已失效，正在跳转到登录页…" });
    window.location.assign("/login?notice=password-changed");
  }

  async function sendBindOtp() {
    if (sendingOtp || phoneCooldown > 0 || !phoneInput.trim()) return;
    setSendingOtp(true);
    setBindNotice(null);
    const res = await apiResult<{ devCode?: string }>("/api/auth/otp/send", {
      method: "POST",
      body: JSON.stringify({ phone: phoneInput.trim(), purpose: "BIND" }),
    });
    setSendingOtp(false);
    if (!res.ok) {
      setBindNotice({ text: res.error, error: true });
      return;
    }
    setPhoneCooldown(60);
    if (res.data?.devCode) {
      setPhoneCode(res.data.devCode);
      setBindNotice({ text: "开发模拟验证码已自动填入，请点击绑定。" });
    } else {
      setBindNotice({ text: "验证码已发送，请查收短信。" });
    }
  }

  async function submitPhoneBind(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bindingPhone || !phoneInput.trim() || !phoneCode.trim()) return;
    setBindingPhone(true);
    setBindNotice(null);
    const res = await apiResult<{ ok: boolean; phone?: string | null }>("/api/auth/phone/bind", {
      method: "POST",
      body: JSON.stringify({ phone: phoneInput.trim(), code: phoneCode.trim() }),
    });
    setBindingPhone(false);
    if (!res.ok) {
      setBindNotice({ text: res.error, error: true });
      return;
    }
    setPhoneInput("");
    setPhoneCode("");
    setBindNotice({ text: "手机号已绑定到当前账号。" });
    void loadAccount();
  }

  async function startBindOAuth(provider: "wechat" | "google") {
    if (bindingOAuth) return;
    setBindingOAuth(provider);
    setBindNotice(null);
    const endpoint = provider === "wechat" ? "/api/auth/wechat/qrconnect" : "/api/auth/google/start";
    const label = provider === "wechat" ? "微信" : "Google";
    const res = await apiResult<{ authUrl: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({ bind: true, next: "/account" }),
    });
    if (!res.ok || !res.data?.authUrl) {
      setBindingOAuth(null);
      setBindNotice({ text: res.ok ? `无法打开 ${label} 授权页，请重试。` : res.error, error: true });
      return;
    }
    window.location.assign(res.data.authUrl);
  }

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const csrf = await apiResult<{ csrfToken: string }>("/api/auth/csrf");
      if (!csrf.ok || !csrf.data?.csrfToken) throw new Error("无法退出登录，请重试。");
      await fetch("/api/auth/signout", {
        method: "POST",
        body: new URLSearchParams({ csrfToken: csrf.data.csrfToken, callbackUrl: "/login", json: "true" }),
      });
      window.location.assign("/login");
    } catch (err) {
      setSigningOut(false);
      setStatusNotice({ text: err instanceof Error ? err.message : "退出登录失败，请重试。", error: true });
    }
  }

  return (
    <UtilityPage workbench title="账户设置" icon={<UserRound size={16} />} description="管理个人资料、密码、邮箱验证与关联登录方式。" className="cn-account-page">
      <div className="cn-account-layout">
        <nav aria-label="账户设置栏目" className="cn-route-surface cn-route-rail">
          {sections.map(({ id, label, Icon }) => (
            <Button key={id} href={`#account-${id}`} label={label} icon={<Icon size={16} />} variant="ghost" />
          ))}
        </nav>

        <VStack gap={4} className="cn-route-main">
          <UtilityNotice notice={error ? { text: error, error: true } : statusNotice} />
          {verifyDevUrl && (
            <Button href={verifyDevUrl} label="开发模拟：打开邮箱验证链接" variant="secondary" className="cn-account-action" />
          )}

          <Card id="account-profile" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <HStack gap={2} wrap="wrap" vAlign="center" justify="between">
                <Heading level={2}>个人资料</Heading>
                <HStack gap={2} wrap="wrap">
                  <Badge label={loading ? "读取会话中" : user?.id ? "已登录" : "未登录"} />
                  {user?.email && (
                    <Badge label={user.emailVerifiedAt ? "邮箱已验证" : "邮箱未验证"} />
                  )}
                </HStack>
              </HStack>
              <div className="cn-route-fields">
                <TextInput label="名称" value={user?.name || "未设置"} isReadOnly />
                <TextInput label="邮箱" value={user?.email || "未绑定"} isReadOnly />
                <TextInput label="手机号" value={user?.phone || "未绑定"} isReadOnly />
              </div>
              {user?.id && user.email && !user.emailVerifiedAt && (
                <HStack gap={3} wrap="wrap" vAlign="center">
                  <Button
                    label="发送验证邮件"
                    variant="secondary"
                    icon={<Mail size={15} />}
                    isLoading={sendingVerify}
                    isDisabled={capabilities.emailDelivery === "disabled"}
                    onClick={() => void sendVerificationEmail()}
                  />
                  {capabilities.emailDelivery === "disabled" && (
                    <Text type="supporting" color="secondary">
                      服务端尚未配置 SMTP 或 Resend，配置后即可发送验证邮件。
                    </Text>
                  )}
                </HStack>
              )}
            </VStack>
          </Card>

          <Card id="account-login" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <Heading level={2}>{user?.hasPassword ? "修改密码" : "设置登录密码"}</Heading>
              {user?.id ? (
                <form onSubmit={submitPasswordChange} className="cn-route-form">
                  {!user.email && (
                    <TextInput
                      label="登录邮箱"
                      type="email"
                      value={passwordEmail}
                      onChange={setPasswordEmail}
                      autoComplete="email"
                      isRequired
                    />
                  )}
                  {user.hasPassword && (
                    <TextInput
                      label="当前密码"
                      type="password"
                      value={currentPassword}
                      onChange={setCurrentPassword}
                      autoComplete="current-password"
                      isRequired
                    />
                  )}
                  <div className="cn-route-fields">
                    <TextInput
                      label="新密码（至少 10 位）"
                      type="password"
                      value={newPassword}
                      onChange={setNewPassword}
                      autoComplete="new-password"
                      isRequired
                    />
                    <TextInput
                      label="确认新密码"
                      type="password"
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      autoComplete="new-password"
                      isRequired
                    />
                  </div>
                  <Text type="supporting" color="secondary">
                    保存后将递增会话版本（tokenVersion），其他设备会自动退出登录。
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    <Button
                      type="submit"
                      label={user.hasPassword ? "更新密码" : "设置密码"}
                      variant="primary"
                      className="cn-route-primary"
                      isLoading={savingPassword}
                    />
                    <Button href="/login" label="打开登录页" variant="secondary" icon={<KeyRound size={15} />} />
                  </HStack>
                  <UtilityNotice notice={passwordNotice} />
                </form>
              ) : (
                <VStack gap={3}>
                  <Text color="secondary">请先登录后再管理密码和安全设置。</Text>
                  <Button href="/login" label="前往登录" variant="primary" className="cn-route-primary" />
                </VStack>
              )}
            </VStack>
          </Card>

          <Card id="account-bindings" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={4}>
              <Heading level={2}>关联登录方式</Heading>
              <UtilityNotice notice={bindNotice} />

              <div className="cn-account-bind-row">
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center">
                    <QrCode size={16} aria-hidden="true" />
                    <Text>微信</Text>
                    <Badge label={hasWechat ? "已绑定" : "未绑定"} />
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {capabilities.wechat === "website"
                      ? "支持微信开放平台网站扫码登录与绑定。"
                      : capabilities.wechat === "mock"
                        ? "当前为本地微信模拟模式，可用于联调绑定链路。"
                        : "未配置微信开放平台凭据（WECHAT_APP_ID / WECHAT_APP_SECRET）。"}
                  </Text>
                </VStack>
                {user?.id && !hasWechat && capabilities.wechat !== "disabled" && (
                  <Button
                    label={capabilities.wechat === "website" ? "绑定微信" : "绑定微信（模拟）"}
                    variant="secondary"
                    isLoading={bindingOAuth === "wechat"}
                    onClick={() => void startBindOAuth("wechat")}
                  />
                )}
              </div>

              <div className="cn-account-bind-row">
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center">
                    <Globe size={16} aria-hidden="true" />
                    <Text>Google</Text>
                    <Badge label={hasGoogle ? "已绑定" : "未绑定"} />
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {capabilities.google === "oauth"
                      ? "绑定后可直接使用 Google 账号登录当前工作区。"
                      : capabilities.google === "mock"
                        ? "当前为本地 Google 模拟模式。"
                        : "未配置 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET。"}
                  </Text>
                </VStack>
                {user?.id && !hasGoogle && capabilities.google !== "disabled" && (
                  <Button
                    label={capabilities.google === "oauth" ? "绑定 Google" : "绑定 Google（模拟）"}
                    variant="secondary"
                    isLoading={bindingOAuth === "google"}
                    onClick={() => void startBindOAuth("google")}
                  />
                )}
              </div>

              <div className="cn-account-bind-row cn-account-bind-stack">
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center">
                    <Smartphone size={16} aria-hidden="true" />
                    <Text>手机号</Text>
                    <Badge label={hasPhone ? "已绑定" : "未绑定"} />
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {hasPhone
                      ? `当前绑定号码：${user?.phone ?? "已绑定"}`
                      : capabilities.phone === "webhook"
                        ? "绑定手机号后可使用短信验证码快捷登录。"
                        : capabilities.phone === "mock"
                          ? "当前为本地短信模拟模式。"
                          : "未配置短信网关（SMS_WEBHOOK_URL）。"}
                  </Text>
                </VStack>
                {user?.id && !hasPhone && capabilities.phone !== "disabled" && (
                  <form onSubmit={submitPhoneBind} className="cn-route-form">
                    <TextInput label="手机号" type="tel" value={phoneInput} onChange={setPhoneInput} autoComplete="tel" isRequired />
                    <div className="cn-auth-code">
                      <TextInput label="验证码" value={phoneCode} onChange={setPhoneCode} inputMode="numeric" autoComplete="one-time-code" isRequired />
                      <Button
                        label={phoneCooldown > 0 ? `${phoneCooldown} 秒后重发` : "获取验证码"}
                        isLoading={sendingOtp}
                        isDisabled={bindingPhone || phoneCooldown > 0 || !phoneInput.trim()}
                        onClick={() => void sendBindOtp()}
                      />
                    </div>
                    <Button type="submit" label="绑定手机号" variant="secondary" isLoading={bindingPhone} />
                  </form>
                )}
              </div>
            </VStack>
          </Card>

          <Card id="account-security" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <Heading level={2}>权限与安全</Heading>
              <Text color="secondary">工作区权限由当前账户与成员角色决定。</Text>
              <HStack gap={2} wrap="wrap">
                <Button href="/settings" label="查看成员与权限" variant="secondary" className="cn-account-action" icon={<ShieldCheck size={15} />} />
                {user?.id && (
                  <Button
                    label="退出登录"
                    variant="secondary"
                    icon={<LogOut size={15} />}
                    isLoading={signingOut}
                    onClick={() => void logout()}
                  />
                )}
              </HStack>
            </VStack>
          </Card>

          <Card id="account-notifications" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={2}>
              <Heading level={2}>通知</Heading>
              <Text color="secondary">
                当前邮件通道状态：{
                  capabilities.emailDelivery === "resend" ? "Resend API 已启用"
                    : capabilities.emailDelivery === "smtp" ? "SMTP 已启用"
                      : capabilities.emailDelivery === "mock" ? "本地开发模拟"
                        : "未配置（配置 RESEND_API_KEY 或 SMTP_HOST 后启用）"
                }
              </Text>
            </VStack>
          </Card>
        </VStack>
      </div>
    </UtilityPage>
  );
}
