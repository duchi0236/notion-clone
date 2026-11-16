"use client";
import { UISelect } from '@/components/clawnote/ui/controls';
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Table,TableBody,TableCell,TableHeader,TableHeaderCell,TableRow } from "@astryxdesign/core/Table";

import type { ProductionEvent,ProductionEvidence,ProductionStage } from "@/lib/production-records";
import { formatDateTime } from "@/lib/utils";
import { useState } from "react";

const actionLabel: Record<string, string> = {
  configure: "调整计划与验收范围", start: "开始阶段", block: "登记阻塞", evidence: "登记证据",
  linkJob: "关联任务", accept: "通过验收", reopen: "重新打开阶段",
  adoptPrd: "采纳 PRD 基线", adoptStatus: "更新 DEV_STATUS 受控区",
};
const fieldLabel: Record<string, string> = {
  status: "阶段状态", baselineEpoch: "基线轮次", inputVersion: "PRD 版本", inputUpdatedAt: "PRD 更新时间",
  plannedStart: "计划开始", plannedEnd: "计划结束", actualStart: "实际开始", actualEnd: "实际完成",
  requiredCases: "验收用例", dependsOn: "前置阶段", blockedReason: "阻塞原因", jobIds: "关联任务",
};
const timestampFields = new Set(["inputUpdatedAt", "actualStart", "actualEnd"]);

export function ProductionRevisionHistory({ events, stages, evidence, statusLabel }: {
  events: ProductionEvent[];
  stages: ProductionStage[];
  evidence: ProductionEvidence[];
  statusLabel: Record<string, string>;
}) {
  const [scope, setScope] = useState("");
  const titles = new Map(stages.map(stage => [stage.id, stage.title]));
  const evidenceById = new Map(evidence.map(item => [item.id, item]));
  const visible = events.filter(event => !scope || event.stageId === scope || event.changes?.some(change => change.stageId === scope)).reverse();

  function value(field: string, input: string | number | string[] | null) {
    if (field === "status" && typeof input === "string") return statusLabel[input] ?? input;
    if (timestampFields.has(field) && typeof input === "string" && Number.isFinite(Date.parse(input))) return formatDateTime(input);
    if (Array.isArray(input)) return input.map(item => field === "dependsOn" ? titles.get(item) ?? item : item).join("、") || "无";
    return input ?? "—";
  }

  return (
    <section className="cn-production-history" aria-label="修订历史">
      <header className="cn-production-panel-header">
        <div><h2>修订历史</h2><p>按阶段筛选，展开查看变更前后与关联证据。</p></div>
        <label>查看阶段
          <UISelect value={scope} onChange={event => setScope(event.target.value)}>
            <option value="">全部阶段及项目操作</option>
            {stages.map(stage => <option key={stage.id} value={stage.id}>{stage.title}</option>)}
          </UISelect>
        </label>
      </header>
      {visible.length === 0 && <p>此范围还没有修订回执。</p>}
      <div className="cn-production-history-list">{visible.map(event => {
        const linked = event.evidenceId ? evidenceById.get(event.evidenceId) : undefined;
        return (
          <Collapsible defaultIsOpen={false} key={event.id} trigger={<span className="cn-disclosure-label">
              <span>
                <strong>{actionLabel[event.action] ?? event.action}</strong>
                <small>{event.stageId ? titles.get(event.stageId) ?? "阶段" : "项目"} · <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time></small>
              </span>
              <span className="cn-production-history-stamp" data-state={event.status === "APPLIED" ? undefined : "BLOCKED"}>
                {event.status === "APPLIED" ? `修订 ${event.revision}` : "待核对"}
              </span>
              
            </span>}>
            <div className="cn-production-history-content">
            {event.message && <p>{event.message}</p>}
            {event.reason && <p>{event.reason}</p>}
            {linked && <p>证据 {linked.caseId} · {linked.result} · <code>{linked.codeRevision}</code></p>}
            {event.changes?.map(change => (
              <div className="cn-production-change" key={change.stageId}>
                <strong>{titles.get(change.stageId) ?? "阶段"}</strong>
                <Table>
                  <TableHeader><TableRow><TableHeaderCell scope="col">字段</TableHeaderCell><TableHeaderCell scope="col">变更前</TableHeaderCell><TableHeaderCell scope="col">变更后</TableHeaderCell></TableRow></TableHeader>
                  <TableBody>
                    {change.fields.map(({ field, before, after }) => (
                      <TableRow key={field}>
                        <TableHeaderCell scope="row">{fieldLabel[field]}</TableHeaderCell>
                        <TableCell>{value(field, before)}</TableCell>
                        <TableCell>{value(field, after)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ))}
            {event.status === "APPLIED" && !event.changes?.length && !linked && (
              <p>{event.changes ? "此次提交没有改动阶段字段。" : "此历史回执仅记录操作和修订号。"}</p>
            )}
            </div>
          </Collapsible>
        );
      })}</div>
    </section>
  );
}
