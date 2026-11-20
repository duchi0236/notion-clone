import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Plus, Save, Trash2, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { confirm } from "@/components/ui/confirm";
import { apiResult } from "../pro/api";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

type Member = { id: string; role: string; user: { email: string; name?: string | null } };
type Workspace = {
  name: string; icon: string; description?: string | null; members?: Member[];
  _count?: { documents: number; collections: number; memories: number; inboxItems: number };
};

const roles = [
  { value: "OWNER", label: "所有者" },
  { value: "ADMIN", label: "管理员" },
  { value: "MEMBER", label: "成员" },
  { value: "GUEST", label: "访客" },
];
const newRoles = roles.slice(1);
const emptyDraft = { name: "", icon: "🧠", description: "" };

function workspaceError(error: string) {
  if (error === "Forbidden") return "当前账户没有执行此操作的权限。";
  if (error === "Cannot demote the last owner") return "至少保留一位工作区所有者。";
  if (error === "Cannot remove the last owner") return "不能移除最后一位工作区所有者。";
  return error;
}

export function WorkspaceSettingsPage() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [email, setEmail] = useState("");
  const [memberName, setMemberName] = useState("");
  const [newRole, setNewRole] = useState("MEMBER");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    void apiResult<{ workspace: Workspace }>("/api/workspace", { signal: request.signal }).then(result => {
      if (request.signal.aborted) return;
      const item = result.ok ? result.data?.workspace : null;
      if (item) {
        setWorkspace(item);
        setDraft({ name: item.name ?? "", icon: item.icon ?? "🧠", description: item.description ?? "" });
      } else setNotice({ text: result.ok ? "无法读取工作区" : workspaceError(result.error), error: true });
    });
    return () => request.abort();
  }, []);

  async function mutation(path: string, method: "POST" | "PUT" | "DELETE", body: object | null, success: string) {
    if (busy || !workspace) return false;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiResult<{ workspace?: Workspace }>(path, {
        method, body: body ? JSON.stringify(body) : undefined,
      });
      if (!result.ok) {
        setNotice({ text: workspaceError(result.error), error: true });
        return false;
      }
      if (result.data?.workspace) setWorkspace(result.data.workspace);
      else {
        const fresh = await apiResult<{ workspace: Workspace }>("/api/workspace");
        if (fresh.ok && fresh.data?.workspace) setWorkspace(fresh.data.workspace);
        else {
          setNotice({ text: `${success}，成员列表暂时无法刷新。`, error: true });
          return true;
        }
      }
      setNotice({ text: success });
      return true;
    } finally { setBusy(false); }
  }

  function saveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void mutation("/api/workspace", "PUT", draft, "已保存工作区信息");
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim()) return;
    if (await mutation("/api/workspace/members", "POST", { email, name: memberName, role: newRole }, "成员已添加")) {
      setEmail(""); setMemberName(""); setNewRole("MEMBER");
    }
  }

  async function removeMember(member: Member) {
    if (!await confirm({ title: "移除成员？", body: member.user.name || member.user.email, confirmText: "移除", danger: true })) return;
    void mutation(`/api/workspace/members/${encodeURIComponent(member.id)}`, "DELETE", null, "成员已移除");
  }

  const disabled = busy || !workspace;
  return (
    <UtilityPage workbench title="成员与权限" icon={<Users size={16} />} description="管理工作区信息、成员和角色。" className="cn-members-page">
      <UtilityNotice notice={notice} />
      <div className="cn-members-layout">
        <VStack gap={4} className="cn-route-main">
          <Card padding={5} className="cn-route-surface cn-route-card">
            <form onSubmit={saveWorkspace} className="cn-route-form">
              <Heading level={2}>基础信息</Heading>
              <div className="cn-workspace-name-fields">
                <TextInput label="图标" value={draft.icon} onChange={icon => setDraft(value => ({ ...value, icon }))} isDisabled={disabled} />
                <TextInput label="名称" value={draft.name} onChange={name => setDraft(value => ({ ...value, name }))} isDisabled={disabled} />
              </div>
              <TextArea label="描述" value={draft.description} onChange={description => setDraft(value => ({ ...value, description }))} isDisabled={disabled} rows={3} />
              <Button type="submit" label="保存信息" icon={<Save size={15} />} variant="primary" className="cn-route-primary" isDisabled={disabled} />
            </form>
          </Card>
          <Card padding={5} className="cn-route-surface cn-route-card">
            <form onSubmit={addMember} className="cn-route-form">
              <Heading level={2}>添加成员</Heading>
              <div className="cn-route-fields">
                <TextInput label="邮箱" type="email" value={email} onChange={setEmail} isDisabled={disabled} isRequired />
                <TextInput label="名称（选填）" value={memberName} onChange={setMemberName} isDisabled={disabled} />
              </div>
              <Selector label="新成员角色" value={newRole} onChange={setNewRole} options={newRoles} isDisabled={disabled} />
              <Button type="submit" label="添加成员" icon={<Plus size={15} />} variant="primary" className="cn-route-primary" isDisabled={disabled || !email.trim()} />
            </form>
          </Card>
        </VStack>
        <VStack gap={4} className="cn-route-main">
          <Card padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <HStack gap={2} vAlign="center" justify="between">
                <Heading level={2}>当前成员</Heading>
                {workspace && <Badge label={String(workspace.members?.length ?? 0)} />}
              </HStack>
              {!workspace && !notice && <Text role="status" color="secondary">正在读取工作区…</Text>}
              {workspace && !workspace.members?.length && <Text color="secondary">暂无成员</Text>}
              {workspace?.members?.map(member => (
                <div className="cn-member-row" key={member.id}>
                  <VStack gap={1} className="cn-route-wrap">
                    <Text weight="medium">{member.user.name || member.user.email}</Text>
                    {member.user.name && <Text type="supporting" color="secondary">{member.user.email}</Text>}
                  </VStack>
                  <HStack gap={2} vAlign="center" className="cn-member-actions">
                    <Selector label={`${member.user.name || member.user.email}的角色`} isLabelHidden value={member.role} options={roles} isDisabled={disabled}
                      onChange={role => void mutation(`/api/workspace/members/${encodeURIComponent(member.id)}`, "PUT", { role }, "成员角色已更新")} />
                    <Button label="移除成员" icon={<Trash2 size={15} />} isIconOnly variant="ghost" isDisabled={disabled} onClick={() => void removeMember(member)} />
                  </HStack>
                </div>
              ))}
            </VStack>
          </Card>
          {workspace?._count && <Card padding={5} className="cn-route-surface cn-route-card">
            <VStack gap={3}>
              <Heading level={2}>工作区统计</Heading>
              <dl className="cn-route-stats">
                {(["documents", "collections", "memories", "inboxItems"] as const).map((key, index) => <div key={key}>
                  <dt>{["文档", "表格", "Memory", "Inbox"][index]}</dt><dd>{workspace._count?.[key] ?? 0}</dd>
                </div>)}
              </dl>
            </VStack>
          </Card>}
        </VStack>
      </div>
    </UtilityPage>
  );
}
