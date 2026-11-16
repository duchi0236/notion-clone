"use client";
import { UIButton } from '@/components/clawnote/ui/controls';
import { Collapsible } from "@astryxdesign/core/Collapsible";

import type { ProductionGitBaseline } from "@/lib/production-git";
import type { ProductionEvidence } from "@/lib/production-records";
import { GitBranch } from "lucide-react";
import { useState } from "react";

export function ProductionGitPanel({ projectId, root, evidence, onUseCommit }: {
  projectId: string;
  root: string;
  evidence?: ProductionEvidence;
  onUseCommit: (commit: string) => void;
}) {
  const [baseline, setBaseline] = useState<ProductionGitBaseline | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function readBaseline() {
    setLoading(true);
    setError("");
    setBaseline(null);
    try {
      const response = await fetch(`/api/production/projects/${projectId}/git`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "无法读取 Git 基线");
      setBaseline(data.baseline);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取 Git 基线");
    } finally {
      setLoading(false);
    }
  }

  const commit = baseline?.commit;
  const evidenceCommit = evidence?.codeRevision;
  const comparable = commit && evidenceCommit && /^[a-f0-9]+$/i.test(evidenceCommit) && evidenceCommit.length === commit.length;

  return (
    <Collapsible defaultIsOpen={false} className="cn-production-git" trigger={<span className="cn-disclosure-label">
        <GitBranch size={15} aria-hidden="true" />
        <strong>代码基线</strong>
        <code>{root}</code>
        
      </span>}>
      <div className="cn-production-git-body">
      <div className="cn-production-git-heading">
        <p>核对 Git 分支、worktree 和当前提交。</p>
        <UIButton className="cn-production-button" disabled={loading} onClick={() => void readBaseline()}>
          {loading ? "正在读取…" : baseline ? "重新读取 Git" : "读取 Git 基线"}
        </UIButton>
      </div>
      {error && <p role="alert" className="cn-production-error">{error}</p>}
      {baseline && (
        <>
          <dl>
            <div><dt>工作区</dt><dd>{baseline.linkedWorktree ? "独立 worktree" : "主工作区"}</dd></div>
            <div><dt>分支</dt><dd>{baseline.branch ?? "分离 HEAD"}</dd></div>
            <div><dt>HEAD</dt><dd><code>{commit ?? "尚无提交"}</code></dd></div>
          </dl>
          <small>读取于 {new Date(baseline.observedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}。测试环境和未提交改动由登记人核对。</small>
          {comparable && (
            <p className="cn-production-git-comparison" role="status">
              {evidenceCommit.toLowerCase() === commit
                ? "当前阶段最近证据与此次读取的 HEAD 一致。"
                : "当前阶段最近证据对应其他提交，请核对是否需要重新验收。"}
            </p>
          )}
          {commit && <UIButton className="cn-production-button" onClick={() => onUseCommit(commit)}>填入当前阶段的代码版本</UIButton>}
        </>
      )}
      </div>
    </Collapsible>
  );
}
