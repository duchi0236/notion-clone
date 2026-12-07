import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { KeyRound } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

export function ResetPasswordPage() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token")?.trim() ?? "", []);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    if (newPassword !== confirmPassword) {
      setNotice({ text: "两次输入的新密码不一致。", error: true });
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await apiResult<{ ok: boolean }>("/api/auth/password/reset", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ text: res.error, error: true });
      return;
    }
    setDone(true);
    setNotice({ text: "密码已重置，所有旧登录会话已自动失效。" });
  }

  return (
    <UtilityPage
      workbench
      title="重置密码"
      label="ClawNote"
      icon={<KeyRound size={17} />}
      backHref="/login"
      className="cn-auth-page"
      description="设置一个至少 10 位的新密码。"
    >
      <Card padding={5} className="cn-route-surface cn-route-card">
        <VStack gap={4}>
          {!token ? (
            <VStack gap={3}>
              <UtilityNotice notice={{ text: "重置链接缺少有效凭据，请重新发起找回密码。", error: true }} />
              <Button href="/login" label="返回登录页" variant="secondary" />
            </VStack>
          ) : done ? (
            <VStack gap={3}>
              <UtilityNotice notice={notice} />
              <Button href="/login?reset=ok" label="使用新密码登录" variant="primary" className="cn-route-primary" />
            </VStack>
          ) : (
            <form onSubmit={handleSubmit} className="cn-route-form">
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
              <Text type="supporting" color="secondary">
                最多 72 个字节，不能与邮箱或手机号相同。
              </Text>
              <Button type="submit" label="确认重置密码" variant="primary" className="cn-route-primary" isLoading={busy} />
              <UtilityNotice notice={notice} />
            </form>
          )}
        </VStack>
      </Card>
    </UtilityPage>
  );
}
