import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { MailCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

export function VerifyEmailPage() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token")?.trim() ?? "", []);
  const [busy, setBusy] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  async function confirmVerify() {
    if (busy || !token) return;
    setBusy(true);
    setNotice(null);
    const res = await apiResult<{ ok: boolean; email?: string | null }>("/api/auth/email/verify", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ text: res.error, error: true });
      return;
    }
    setVerifiedEmail(res.data?.email ?? "你的邮箱");
    setNotice({ text: "邮箱验证成功。" });
  }

  return (
    <UtilityPage
      workbench
      title="验证邮箱"
      label="ClawNote"
      icon={<MailCheck size={17} />}
      backHref="/account"
      className="cn-auth-page"
      description="确认此邮箱归你本人使用，以接收安全通知和找回密码。"
    >
      <Card padding={5} className="cn-route-surface cn-route-card">
        <VStack gap={4}>
          {!token ? (
            <VStack gap={3}>
              <UtilityNotice notice={{ text: "验证链接无效或缺少凭据，请在账户设置中重新发送验证邮件。", error: true }} />
              <Button href="/account" label="前往账户设置" variant="secondary" />
            </VStack>
          ) : verifiedEmail ? (
            <VStack gap={3}>
              <UtilityNotice notice={notice} />
              <Text color="secondary">已验证邮箱：{verifiedEmail}</Text>
              <HStack gap={2} wrap="wrap">
                <Button href="/clawnote" label="进入工作台" variant="primary" className="cn-route-primary" />
                <Button href="/account" label="返回账户设置" variant="secondary" />
              </HStack>
            </VStack>
          ) : (
            <VStack gap={3}>
              <Text color="secondary">点击下方按钮完成邮箱验证，避免邮件客户端自动预取消耗一次性链接。</Text>
              <Button
                label="确认验证邮箱"
                variant="primary"
                className="cn-route-primary"
                isLoading={busy}
                onClick={() => void confirmVerify()}
              />
              <UtilityNotice notice={notice} />
            </VStack>
          )}
        </VStack>
      </Card>
    </UtilityPage>
  );
}
