import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Bell, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

type Identity = { name?: string | null; email?: string | null };
const sections = [
  { id: "profile", label: "个人资料", Icon: UserRound },
  { id: "login", label: "密码与登录", Icon: KeyRound },
  { id: "security", label: "权限与安全", Icon: ShieldCheck },
  { id: "notifications", label: "通知", Icon: Bell },
];

export function AccountPage() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    void apiResult<{ user?: Identity }>("/api/auth/session", { signal: request.signal }).then(result => {
      if (request.signal.aborted) return;
      if (result.ok) setIdentity(result.data?.user ?? null);
      else setError(result.error);
      setLoading(false);
    });
    return () => request.abort();
  }, []);

  return (
    <UtilityPage workbench title="账户设置" icon={<UserRound size={16} />} description="查看当前登录身份、安全和通知状态。" className="cn-account-page">
      <div className="cn-account-layout">
        <nav aria-label="账户设置栏目" className="cn-route-surface cn-route-rail">
          {sections.map(({ id, label, Icon }) => <Button key={id} href={`#account-${id}`} label={label} icon={<Icon size={16} />} variant="ghost" />)}
        </nav>
        <VStack gap={4} className="cn-route-main">
          <UtilityNotice notice={error ? { text: error, error: true } : null} />
          <Card id="account-profile" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <HStack gap={2} wrap="wrap" vAlign="center" justify="between">
                <Heading level={2}>个人资料</Heading>
                <Badge label={loading ? "读取会话中" : identity ? "已登录" : "未登录"} />
              </HStack>
              <div className="cn-route-fields">
                <TextInput label="名称" value={identity?.name || "未设置"} isReadOnly />
                <TextInput label="邮箱" value={identity?.email || "未设置"} isReadOnly />
              </div>
            </VStack>
          </Card>
          <Card id="account-login" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <Heading level={2}>密码与登录</Heading>
              <Text color="secondary">修改密码、找回密码与邮件验证尚未接入当前服务。</Text>
              <Button href="/login" label="打开登录页" variant="secondary" className="cn-account-action" icon={<KeyRound size={15} />} />
            </VStack>
          </Card>
          <Card id="account-security" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <Heading level={2}>权限与安全</Heading>
              <Text color="secondary">工作区权限由当前账户与成员角色决定。</Text>
              <Button href="/settings" label="查看成员与权限" variant="secondary" className="cn-account-action" icon={<ShieldCheck size={15} />} />
            </VStack>
          </Card>
          <Card id="account-notifications" padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={2}>
              <Heading level={2}>通知</Heading>
              <Text color="secondary">邮件通知依赖服务端 SMTP 配置。</Text>
            </VStack>
          </Card>
        </VStack>
      </div>
    </UtilityPage>
  );
}
