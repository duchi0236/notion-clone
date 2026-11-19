"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock, Download, GitBranch, History, Play, RefreshCw, Workflow } from "lucide-react";
import { businessGroups, nodeLink, nodeState, requirementWorkflow, workflowStatusLabels as labels } from "@/lib/production-workflows/center-contract";
import type { CenterData, ChangeIntent, NodeLink } from "@/lib/production-workflows/center-contract";
import { ChangeRow, loadCenter, ProductionCenterHistory } from "./ProductionCenterHistory";
import { formatDateTime } from "@/lib/utils";
import { steps } from "@/lib/production-workflows/contract";
import type { Direction, Step, ToolStep, WorkflowOverview, WorkflowRun } from "@/lib/production-workflows/contract";

async function request<T>(url: string, signal?: AbortSignal, body?: unknown, key?: string): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store", method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json", "Idempotency-Key": key! } : undefined,
    body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败，请稍后重试");
  return data;
}
type Packet = { run: WorkflowRun; specHash: string | null };

function PagePreview({ direction, run, comparison = false }: { direction: Direction; run: WorkflowRun; comparison?: boolean }) {
  const [selected, setSelected] = useState(0);
  const preview = comparison ? {
    title: "参考资料", action: "搜索资料", section: "同一组来源",
    items: run.sources!.slice(0, 3).map(source => source.title),
  } : run.design!.preview;
  return <section className="cn-workflow-preview" data-layout={direction.layout}
    aria-label={comparison ? direction.name + "结构小样" : "待确认的页面结构小样"}
    style={{ backgroundColor: direction.palette[0], color: direction.palette[2], "--workflow-preview-accent": direction.palette[1] } as React.CSSProperties}>
    <header><strong>{preview.title}</strong><span>{preview.action}</span></header>
    <p>{preview.section}</p>
    <div className="cn-workflow-preview-body">
      <ul>{preview.items.map((item, index) => <li key={index}>
        <button type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>{item}</button>
      </li>)}</ul>
      {["split", "focus"].includes(direction.layout) && <article>
        <small>当前选中</small><h3>{preview.items[selected]}</h3><p>{direction.promise}</p>
      </article>}
    </div>
    <small>{comparison ? "方向结构小样" : "页面结构小样"} · {direction.typography}{!comparison && " · 真实功能将在 Codex 开发后验收"}</small>
  </section>;
}

export function ProductionWorkflows({ projectId, primaryDocumentId }: { projectId: string; primaryDocumentId: string }) {
  const base = "/api/production/projects/" + projectId + "/workflows";
  const [overview, setOverview] = useState<WorkflowOverview>();
  const [packet, setPacket] = useState<Packet>();
  const [runId, setRunId] = useState("");
  const [node, setNode] = useState<Step>("research");
  const [documentId, setDocumentId] = useState(primaryDocumentId);
  const [task, setTask] = useState("");
  const [style, setStyle] = useState("简约、易用、克制的玻璃质感；信息和任务优先，反馈克制");
  const [materialTypes, setMaterialTypes] = useState("官方交互规范、同类产品界面、视觉风格参考");
  const [manualDirection, setManualDirection] = useState(true);
  const [tools, setTools] = useState<Partial<Record<ToolStep, string>>>({});
  const [center, setCenter] = useState<CenterData>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [boundChange, setBoundChange] = useState<ChangeIntent>();
  const changeRequest = useRef<{ fingerprint: string; key: string }>();
  const [changeId, setChangeId] = useState("");
  const [nodeTab, setNodeTab] = useState<"details" | "apps" | "changes">("details");
  const [specDraft, setSpecDraft] = useState("");
  const [specReason, setSpecReason] = useState("");
  const [reason, setReason] = useState("");
  const [reviewMethod, setReviewMethod] = useState("manual");
  const [environment, setEnvironment] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const initializedNodeRun = useRef("");
  const followCurrentNode = useRef(true);
  const retry = useRef<{ body: Record<string, unknown>; key: string }>();
  const run = packet?.run;
  const projectRuns = center?.runs.filter(item => item.projectId === projectId) ?? [];
  const recent = center?.changes.slice(0, 3) ?? [];
  const displayState = (step: Step) => run && nodeState(run, step);
  const displayStatus = (step: Step) => {
    const state = displayState(step);
    return state === "done" ? "已完成" : state === "pending" ? "待开始" : labels[state ?? ""] ?? "待开始";
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("production-project") !== projectId) return;
    if (params.get("workflow-content")) setDocumentId(params.get("workflow-content")!);
    if (params.get("workflow-run")) setRunId(params.get("workflow-run")!);
    if (params.get("workflow-mode") === requirementWorkflow.id && !params.get("workflow-run")) {
      setManualDirection(params.get("workflow-direction") !== "automatic");
      initializedNodeRun.current = "-";
      setRecording(!params.has("workflow-change"));
    }
    if (params.get("workflow-change")) { setChangeId(params.get("workflow-change")!); setHistoryOpen(true); }
  }, [projectId]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const [overview, packet] = await Promise.all([
          request<WorkflowOverview>(base + "?document=" + encodeURIComponent(documentId), controller.signal),
          runId ? request<Packet>(base + "?run=" + encodeURIComponent(runId), controller.signal) : Promise.resolve(undefined),
        ]);
        if (controller.signal.aborted) return;
        setOverview(overview);
        if (packet && initializedNodeRun.current !== packet.run.id) {
          initializedNodeRun.current = packet.run.id;
          const requested = steps.find(item => item.id === new URLSearchParams(window.location.search).get("workflow-node"))?.id;
          followCurrentNode.current = !requested;
          setNode(requested ?? packet.run.step);
        } else if (packet && followCurrentNode.current) setNode(packet.run.step);
        setPacket(packet);
        if (packet && ["queued", "running"].includes(packet.run.status)) timer = setTimeout(poll, 2500);
        else timer = setTimeout(poll, 10000);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError((cause as Error).message);
          timer = setTimeout(poll, 8000);
        }
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [base, runId, documentId]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function pollCenter() {
      try {
        const result = await loadCenter({ scope:"changes", ...(runId ? { run:runId } : {}) }, controller.signal);
        if (!controller.signal.aborted) setCenter(result);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(pollCenter, 5000);
      }
    }
    void pollCenter();
    return () => { controller.abort(); clearTimeout(timer); };
  },[runId,run?.revision]);

  useEffect(() => {
    if (!center || runId || initializedNodeRun.current || historyOpen) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("production-project") === projectId && (params.has("workflow-run") || params.has("workflow-change"))) return;
    const first = center.runs.find(item => item.projectId === projectId && item.status !== "completed")
      ?? center.runs.find(item => item.projectId === projectId);
    if (first) {
      initializedNodeRun.current = first.id;
      setRunId(first.id);
      setDocumentId(first.documentId);
      setNode(first.step);
    }
  },[center,projectId,runId,historyOpen]);

  async function submit(body: Record<string, unknown>, key = crypto.randomUUID()) {
    retry.current = { body, key };
    setBusy(true);
    setError("");
    try {
      const packet = await request<Packet>(base, undefined, body, key);
      setPacket(packet);
      setRunId(packet.run.id);
      const url = new URL(window.location.href);
      url.searchParams.set("view", "production");
      url.searchParams.set("production-tab", "workflows");
      url.searchParams.set("production-project", projectId);
      url.searchParams.set("workflow-content", packet.run.documentId);
      url.searchParams.set("workflow-run", packet.run.id);
      if (!("runId" in body)) url.searchParams.delete("workflow-node");
      window.history.replaceState(null, "", url);
      if (!("runId" in body)) setNode(packet.run.step);
      setOverview(await request<WorkflowOverview>(base + "?document=" + encodeURIComponent(documentId)));
      retry.current = undefined;
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function action(body: Record<string, unknown>) {
    if (run) void submit({ runId: run.id, revision: run.revision, ...body });
  }
  function pickRun(id: string, contentId = documentId, target?: Step) {
    const url = new URL(window.location.href);
    url.searchParams.set("view", "production");
    url.searchParams.set("production-tab", "workflows");
    url.searchParams.set("production-project", projectId);
    url.searchParams.set("workflow-content", contentId);
    if (id) url.searchParams.set("workflow-run", id);
    else url.searchParams.delete("workflow-run");
    if (target) url.searchParams.set("workflow-node", target);
    else url.searchParams.delete("workflow-node");
    url.searchParams.delete("workflow-change");
    window.history.replaceState(null, "", url);
    initializedNodeRun.current = target ? id : "-";
    followCurrentNode.current = !target;
    if (target) setNode(target);
    setHistoryOpen(false);
    setRecording(false);
    setBoundChange(undefined);
    setNodeTab("details");
    setRunId(id);
    setDocumentId(contentId);
    if (id !== runId) setPacket(undefined);
    setSpecDraft("");
    setSpecReason("");
    setReason("");
    setEnvironment("");
    setEvidence("");
    retry.current = undefined;
    setError("");
  }
  function configureChange(change: ChangeIntent) {
    if (change.projectId !== projectId) {
      const url = new URL(window.location.href);
      url.searchParams.set("production-project", change.projectId);
      url.searchParams.set("workflow-change", change.id);
      url.searchParams.delete("workflow-run");
      url.searchParams.delete("workflow-node");
      window.location.assign(url);
      return;
    }
    const preference = new URLSearchParams(window.location.search).get("workflow-direction");
    pickRun("", change.documentId);
    setBoundChange(change);
    setTask(change.goal);
    setManualDirection(preference !== "automatic");
    setTools({});
  }
  async function recordChange(form: HTMLFormElement) {
    const input = Object.fromEntries(new FormData(form));
    const fingerprint = JSON.stringify(input);
    if (changeRequest.current?.fingerprint !== fingerprint) changeRequest.current = { fingerprint, key:crypto.randomUUID() };
    const { key } = changeRequest.current;
    setBusy(true);
    setError("");
    try {
      const { change } = await request<{ change: ChangeIntent }>("/api/production/center", undefined,
        { action:"create-change", projectId, ...input }, key);
      changeRequest.current = undefined;
      setRecording(false);
      showHistory(change.id);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function chooseNode(id: Step) {
    followCurrentNode.current = false;
    setNode(id);
    setNodeTab("details");
    const url = new URL(window.location.href);
    url.searchParams.set("production-project", projectId);
    url.searchParams.set("production-tab","workflows");
    url.searchParams.set("workflow-run",runId);
    url.searchParams.set("workflow-content",documentId);
    url.searchParams.set("workflow-node",id);
    window.history.replaceState(null,"",url);
  }
  function showHistory(id = "") {
    setChangeId(id);
    setHistoryOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.set("production-project", projectId);
    url.searchParams.set("production-tab","workflows");
    url.searchParams.set("workflow-change",id || "all");
    window.history.replaceState(null,"",url);
  }
  function closeHistory() {
    setHistoryOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("workflow-change");
    window.history.replaceState(null,"",url);
  }
  function jump(link: NodeLink) {
    if (link.projectId === projectId) {
      pickRun(link.runId,link.documentId,link.step);
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-runtime-node="' + link.step + '"]')?.focus());
      return;
    }
    const url = new URL(window.location.href);
    for (const [key,value] of Object.entries({ "production-project":link.projectId, "production-tab":"workflows",
      "workflow-run":link.runId, "workflow-content":link.documentId, "workflow-node":link.step })) url.searchParams.set(key,value);
    url.searchParams.delete("workflow-change");
    window.location.assign(url);
  }
  function download() {
    if (!run) return;
    const blob = new Blob([JSON.stringify(run, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "workflow-" + run.id + ".json";
    link.click();
    URL.revokeObjectURL(url);
  }
  const shortTask = run?.task.split(/[。\n]/)[0].slice(0,60);
  const direction = run?.directions?.options.find(item => item.name === run.selection?.name);
  const nodeIndex = steps.findIndex(item => item.id === node);

  const waiting = run && !["queued", "running"].includes(run.status);

  if (historyOpen) return <ProductionCenterHistory initialId={changeId === "all" ? "" : changeId} onJump={jump} onBack={closeHistory} onLaunch={configureChange} />;
  return <section className="cn-workflows cn-runtime" aria-label="生产运行中心">
    <header className="cn-runtime-heading">
      <div><h2>生产运行中心</h2><p>记录每次调整，追踪它关联的工作流和交付结果</p></div>
      <div className="cn-production-actions">
        {center && <small>{projectRuns.filter(item => item.status === "running").length} 运行中 · {projectRuns.filter(item => ["direction","approval","acceptance"].includes(item.status)).length} 待处理</small>}
        <button className="cn-production-button" type="button" onClick={() => showHistory()}><History size={15} /> 全部变更</button>
        <button className="cn-production-button" type="button" onClick={() => pickRun("")}><Play size={15} /> 独立运行</button>
        <button className="cn-production-button cn-production-primary" type="button" onClick={() => { pickRun("", overview?.documents[0]?.id ?? primaryDocumentId); setRecording(true); }}><GitBranch size={15} /> 记录变更</button>
      </div>
    </header>

    {error && <div className="cn-production-error" role="alert">
      <p>{error}</p>{retry.current && <button className="cn-production-button" disabled={busy}
        onClick={() => void submit(retry.current!.body, retry.current!.key)}>重试同一请求</button>}
    </div>}
    {!overview ? <p role="status">正在读取内容与运行记录…</p> : <>
      <div className="cn-runtime-shell">
      <aside className="cn-runtime-sidebar" aria-label="生产运行">
        <h3>生产运行</h3>
        {projectRuns.map(item => <button key={item.id} type="button" className="cn-runtime-run" aria-pressed={runId === item.id}
          data-status={item.status} onClick={() => pickRun(item.id,item.documentId)}>
          <span className="cn-runtime-dot" /><span><strong title={item.task}>{item.task.split(/[。\n]/)[0]}</strong>
          <small>{labels[item.status]} · {item.completed}/{steps.length} 节点</small><small>{formatDateTime(item.createdAt)}</small></span>
        </button>)}
        {center && !projectRuns.length && <p>此项目还没有运行记录。</p>}
      </aside>
      <div className="cn-runtime-main">
      {recording && <form className="cn-production-form cn-workflow-new" onSubmit={event => {
        event.preventDefault();
        void recordChange(event.currentTarget);
      }}>
        <h3>记录生产变更</h3>
        <label>关联内容<select required name="documentId" defaultValue={documentId}>
          {overview.documents.map(doc => <option key={doc.id} value={doc.id}>{doc.title}</option>)}</select></label>
        <label>变更名称<input required name="title" maxLength={120} placeholder="用一句话描述要改什么" /></label>
        <label>变更原因<textarea required name="reason" rows={2} maxLength={2000} placeholder="谁遇到了什么问题" /></label>
        <label>目标与验收标准<textarea required name="goal" rows={4} maxLength={6000} placeholder="要交付什么，怎样判断完成" /></label>
        <div className="cn-production-actions">
          <button type="submit" className="cn-production-button cn-production-primary" disabled={busy || !overview.documents.length}>保存变更</button>
          <button type="button" className="cn-production-button" onClick={() => setRecording(false)}>取消</button>
        </div>
      </form>}
      {!runId && !recording && <form className="cn-production-form cn-workflow-new" onSubmit={event => {
        event.preventDefault();
        void submit({ documentId, task, style, materialTypes, manualDirection, tools,
          ...(boundChange ? { changeId:boundChange.id, workflowId:requirementWorkflow.id } : {}) });
      }}>
        {boundChange && <section><h3>{requirementWorkflow.label} · v{requirementWorkflow.version}</h3>
          <button type="button" className="cn-production-button" onClick={() => showHistory(boundChange.id)}><GitBranch size={14} /> {boundChange.title}</button></section>}
        <label>内容<select disabled={Boolean(boundChange)} aria-label="选择工作流内容" value={documentId} onChange={event => setDocumentId(event.target.value)}>
          {overview.documents.map(doc => <option key={doc.id} value={doc.id}>{doc.title}</option>)}</select></label>
        <label>本轮目标<textarea required maxLength={6000} rows={3} value={task} onChange={event => setTask(event.target.value)}
          placeholder="为谁解决什么任务，本轮开发到什么程度，以及怎样判断完成" /></label>
        <div className="cn-production-inline">
          <label>风格与体验要求<textarea required maxLength={1000} rows={2} value={style} onChange={event => setStyle(event.target.value)} /></label>
          <label>资料搜集范围<textarea required maxLength={1000} rows={2} value={materialTypes} onChange={event => setMaterialTypes(event.target.value)} /></label>
        </div>
        <details><summary>按步骤选择工具</summary><div className="cn-workflow-tool-grid">
          {steps.filter(item => item.id !== "accept").map(item => <label key={item.id}>{item.label}
            <select aria-label={item.label + "工具"} value={tools[item.id as ToolStep] ?? overview.defaults[item.id as ToolStep]}
              onChange={event => setTools({ ...tools, [item.id]: event.target.value })}>
              {overview.tools[item.id as ToolStep].map(tool => <option key={tool.id} value={tool.id}>{tool.label}</option>)}
            </select>
          </label>)}
        </div></details>
        <label className="cn-workflow-check"><input type="checkbox" checked={manualDirection} onChange={event => setManualDirection(event.target.checked)} /> 由我比较并选择风格方向</label>
        {!overview.developmentConfigured && <p>当前项目可先运行设计流程。进入开发前需在本机注册项目仓库和测试命令。</p>}
        <button className="cn-production-button cn-production-primary" disabled={busy || !documentId} type="submit"><Play size={14} /> {boundChange ? "启动需求开发" : "发起运行"}</button>
      </form>}

      {runId && !run && <p role="status">正在读取本轮记录…</p>}
      {run && <>
        <header className="cn-workflow-run-header">
          <div>{run.task !== shortTask ? <details className="cn-workflow-task"><summary><h3>{shortTask}</h3></summary><p>{run.task}</p></details> : <h3>{run.task}</h3>}<p>{run.documentTitle} · {new Date(run.createdAt).toLocaleString("zh-CN")} · 内容版本 {new Date(run.documentUpdatedAt).toLocaleString("zh-CN")}</p></div>
          <div className="cn-runtime-run-meta"><span role="status" className="cn-runtime-status" data-status={run.status}>{labels[run.status]}</span>
            <small>{steps.filter(item => displayState(item.id) === "done").length}/{steps.length} 节点完成</small></div>
        </header>
        {run.productionChange && <button type="button" className="cn-production-button" onClick={() => showHistory(run.productionChange!.id)}>
          <GitBranch size={14} /> {run.productionChange.title} · {run.productionChange.workflow.label} v{run.productionChange.workflow.version}
        </button>}
        {run.error && <div className="cn-production-error" role="alert"><p>{run.error}</p>
          {run.status === "failed" && !run.acceptance && <button className="cn-production-button" disabled={busy} onClick={() => action({ action: "retry" })}><RefreshCw size={14} /> 重试当前节点</button>}
        </div>}
        <div className="cn-runtime-grid">
          <div className="cn-runtime-canvas-column">
            <section className="cn-runtime-canvas" aria-label="生产流程画布">
              <header className="cn-runtime-section-title"><h3><Workflow size={16} aria-hidden="true" /> 生产流程</h3>
                <small>{new Set(steps.map(item => nodeLink(run,item.id).app)).size} 个执行应用与服务</small></header>
              {businessGroups.map((group, index) => <div key={group.title} className="cn-runtime-lane">
                <div className="cn-runtime-lane-title"><strong>{group.title}</strong><small>{["目标、来源、取舍", "页面、反馈、确认", "实现、测试、交付"][index]}</small></div>
                <div className="cn-runtime-lane-nodes">{group.nodes.map((id, order) => <div className="cn-runtime-node-wrap" key={id}>
                  {order > 0 && <ArrowRight size={14} className="cn-runtime-edge" aria-hidden="true" />}
                  <button type="button" className="cn-runtime-node" data-runtime-node={id} data-status={displayState(id)}
                    aria-pressed={node === id} onClick={() => chooseNode(id)}>
                    <strong>{displayState(id) === "done" ? <Check size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
                      {steps.find(item => item.id === id)!.label}</strong>
                    <small>{nodeLink(run,id).app} · {displayStatus(id)}</small>
                  </button></div>)}</div>
              </div>)}
            </section>
            <section className="cn-runtime-recent">
              <header className="cn-runtime-section-title"><h3>本轮最近变更</h3><button className="cn-production-button" type="button" onClick={() => showHistory()}>查看全部</button></header>
              {recent.map(change => <ChangeRow key={change.id} change={change} onSelect={() => showHistory(change.id)} />)}
              {!recent.length && <p>此轮还没有变更记录。</p>}
            </section>
          </div>
          <article className="cn-runtime-inspector" aria-label={steps[nodeIndex].label + "详情"}>
            <small className="cn-runtime-kicker"><GitBranch size={14} aria-hidden="true" /> 节点详情</small>
            <header><h3>{steps[nodeIndex].label}</h3><span className="cn-runtime-status" data-status={displayState(node)}>{displayStatus(node)}</span></header>
            <p className="cn-runtime-meta">{nodeLink(run,node).app} · {run.documentTitle}</p>
            {run.step !== node && <button className="cn-runtime-current" type="button" onClick={() => {
              const url = new URL(window.location.href);
              url.searchParams.delete("workflow-node");
              window.history.replaceState(null,"",url);
              followCurrentNode.current = true;
              setNode(run.step);
              setNodeTab("details");
            }}>定位当前节点</button>}
            <nav className="cn-runtime-inspect-tabs" aria-label="节点信息">
              {([["details","详情"],["apps","应用工作流"],["changes","关联变更"]] as const).map(([id,label]) =>
                <button type="button" key={id} aria-pressed={nodeTab === id} onClick={() => setNodeTab(id)}>{label}</button>)}
            </nav>
            {nodeTab === "changes" && <section>
              <h4>此节点的变更记录</h4>
              {center?.changes.filter(change => change.links.some(link => link.runId === runId && link.step === node)).slice(0,5)
                .map(change => <ChangeRow key={change.id} change={change} onSelect={() => showHistory(change.id)} />)}
              <button type="button" className="cn-production-button" onClick={() => showHistory()}>打开全部变更</button>
            </section>}
            {nodeTab === "apps" && <section>
              <h4>{nodeLink(run,node).app} · {steps[nodeIndex].label}</h4>
              <p>{node === "accept" ? run.acceptance?.reviewMethod === "browser-automation" ? "浏览器代理走查" : "走查与验收" : run.toolLabels[node]}</p>
              {run.startTimes[node] && <small>开始于 {new Date(run.startTimes[node]!).toLocaleString("zh-CN")}</small>}
            </section>}
            {nodeTab !== "changes" && <>
            {node !== "accept" && waiting && !run.endTimes[node] && <label className="cn-workflow-swap">节点工具
              <select aria-label="替换当前节点工具" disabled={busy} value={run.toolIds[node as ToolStep]}
                onChange={event => action({ action: "tool", step: node, toolId: event.target.value })}>
                {overview.tools[node as ToolStep].map(tool => <option key={tool.id} value={tool.id}>{tool.label}</option>)}
              </select>
            </label>}

            {nodeTab === "details" && <>
            {node === "research" && run.research && <div className="cn-workflow-prose">
              <h4>目标用户与任务</h4><p>{run.research.brief.audience}</p><p>{run.research.brief.task}</p><h4>完成条件</h4><p>{run.research.brief.success}</p>
              {run.research.brief.assumptions.length > 0 && <><h4>待验证假设</h4><ul>{run.research.brief.assumptions.map((text, index) => <li key={index}>{text}</li>)}</ul></>}
            </div>}

            {node === "directions" && run.directions && <div className="cn-workflow-directions">
              {run.directions.options.map(option => <section key={option.name} data-selected={run.selection?.name === option.name}>
                <h4>{option.name}</h4><div className="cn-workflow-swatches">{option.palette.map(color => <span key={color} style={{ background: color }} title={color} />)}</div>
                <PagePreview direction={option} run={run} comparison />
                <p>{option.promise}</p><p>{option.rationale}</p><small>取舍 · {option.tradeoff}</small><small>来源 · {option.sourceIds.join("、")}</small>
                {run.status === "direction" && <button className="cn-production-button" disabled={busy || !reason.trim()} onClick={() => action({ action: "direction", name: option.name, reason })}>选择此方向</button>}
              </section>)}
              <p className="cn-workflow-recommendation">AI 推荐「{run.directions.recommendation}」。{run.directions.rationale}</p>
              {run.status === "direction" && <label className="cn-workflow-reason">本次选择理由<textarea value={reason} maxLength={1000} rows={2} onChange={event => setReason(event.target.value)} /></label>}
              {run.selection && <p>已选「{run.selection.name}」· {run.selection.by} · {run.selection.reason}</p>}
            </div>}

            {["design", "verify"].includes(node) && run.design && <>
              {direction && <PagePreview direction={direction} run={run} />}
              <div className="cn-workflow-prose"><h4>UI 规格</h4>{run.design.ui.map((item, index) => <p key={index}><strong>{item.title}</strong><br />{item.specification}</p>)}
                <h4>交互与动效规格</h4>{run.design.motion.map((item, index) => <section key={index}><h5>{item.action}</h5><p>响应 · {item.feedback}</p><p>动效 · {item.transition}</p><p>减少动态效果 · {item.reducedMotion}</p></section>)}
                <h4>验收条件</h4><ol>{run.design.acceptance.map((text, index) => <li key={index}>{text}</li>)}</ol>
                {run.design.gaps.length > 0 && <><h4>后续验证事项</h4><ul>{run.design.gaps.map((text, index) => <li key={index}>{text}</li>)}</ul></>}
              </div>
            </>}

            {node === "develop" && run.development && <div className="cn-workflow-prose">
              <h4>Codex 开发产物</h4><p>基线 <code>{run.development.base}</code></p><p>工作目录 <code>{run.development.checkout}</code></p>
              <p>改动文件</p><pre>{run.development.changes}</pre><details><summary>查看代码差异</summary><pre>{run.development.diff}</pre></details><details><summary>查看 Codex 交付说明</summary><pre>{run.development.summary}</pre></details>
            </div>}
            {["develop", "test"].includes(node) && Boolean(run.deliveryAttempts?.length) && <details className="cn-workflow-prose"><summary>之前的修复尝试</summary>{run.deliveryAttempts!.map((attempt, index) => <section key={index}><p>第 {index + 1} 次 · {attempt.at}</p><p><code>{attempt.development.checkout}</code></p><pre>{attempt.test?.output}</pre></section>)}</details>}
            {node === "test" && run.test && <div className="cn-workflow-prose"><h4>真实测试结果</h4><p>退出码 {run.test.exitCode}</p><pre>{run.test.command.join("\n")}</pre><pre>{run.test.output}</pre></div>}
            {node === "accept" && <div className="cn-workflow-prose">
              {run.acceptance ? <><p>{run.acceptance.reviewMethod === "browser-automation" ? "浏览器代理走查" : "人工走查"}</p><h4>{run.acceptance.verdict === "pass" ? "验收通过" : "验收未通过"}</h4><p>{run.acceptance.environment}</p><p>{run.acceptance.evidence}</p><small>{run.acceptance.by} · {run.acceptance.at}</small></> :
                <p>开发和独立测试通过后，在 Mac 上按已确认的验收条件走查，登记环境、操作结果与证据。</p>}
            </div>}

            <section className="cn-workflow-events"><h4>节点运行记录</h4>
              {!run.events.some(event => event.step === node) && <p>此节点尚未运行。</p>}
              <ol>{run.events.filter(event => event.step === node).map((event, index) => <li key={index}>
                <time dateTime={event.at}>{new Date(event.at).toLocaleTimeString("zh-CN")}</time><p>{event.text}</p>
              </li>)}</ol>
            </section>
            {(run.sources?.length ?? 0) > 0 && <details className="cn-workflow-sources" open={node === "organize"}>
              <summary>素材来源 · {run.sources!.length}</summary><ol>{run.sources!.map(source => <li key={source.id}>
                <h4>{source.id} · {source.title}</h4><small>{source.kind}</small><p>{source.observation}</p><p>用于 · {source.relevance}</p>
                <a href={source.url} target="_blank" rel="noreferrer">查看原始来源</a>
              </li>)}</ol>
            </details>}
            </>}
            </>}
          </article>
        </div>

        {run.status === "approval" && <section className="cn-workflow-gate">
          <div><h3>确认页面与规格</h3><p>确认后，Codex 将在项目隔离 worktree 中读取现有代码并实施，随后运行注册的测试。</p></div>
          <button type="button" className="cn-production-button" onClick={() => chooseNode("verify")}>查看页面和规格</button>
          <button type="button" className="cn-production-button cn-production-primary" disabled={busy || !overview.developmentConfigured}
            onClick={() => action({ action: "approve", specHash: packet!.specHash })}>确认并交给 Codex</button>
          {!overview.developmentConfigured && <p>此项目尚需注册开发仓库和测试命令。</p>}
          <details className="cn-workflow-spec-editor" onToggle={event => {
            if (event.currentTarget.open && !specDraft) setSpecDraft(JSON.stringify(run.design, null, 2));
          }}><summary>修订页面和规格</summary>
            <label>规格 JSON<textarea aria-label="规格 JSON" rows={14} value={specDraft} onChange={event => setSpecDraft(event.target.value)} /></label>
            <label>修订理由<input aria-label="规格修订理由" maxLength={1000} value={specReason} onChange={event => setSpecReason(event.target.value)} /></label>
            <button type="button" className="cn-production-button" disabled={busy || !specReason.trim()} onClick={() => {
              try { action({ action: "spec", design: JSON.parse(specDraft), reason: specReason }); }
              catch { setError("规格必须为有效 JSON，已保留编辑内容。"); }
            }}>保存修订并重新核对</button>
          </details>
        </section>}
        <button className="cn-production-button cn-runtime-export" type="button" onClick={download}><Download size={14} /> 导出本轮记录</button>
        {run.status === "acceptance" && <form className="cn-production-form cn-workflow-gate" onSubmit={event => {
          event.preventDefault(); action({ action: "accept", environment, evidence, reviewMethod, verdict: "pass" });
        }}>
          <h3>Mac 走查与验收</h3><label>走查方式<select aria-label="走查方式" value={reviewMethod} onChange={event => setReviewMethod(event.target.value)}><option value="manual">人工走查</option><option value="browser-automation">浏览器代理走查</option></select></label><label>走查环境<input required maxLength={1000} value={environment} onChange={event => setEnvironment(event.target.value)} placeholder="macOS、应用或浏览器版本、窗口尺寸" /></label>
          <label>操作结果和证据<textarea required rows={4} maxLength={6000} value={evidence} onChange={event => setEvidence(event.target.value)} placeholder="按验收条件记录结果、截图路径或评审地址" /></label>
          <div className="cn-production-actions"><button className="cn-production-button cn-production-primary" disabled={busy} type="submit">验收通过并完成本轮</button>
            <button className="cn-production-button" disabled={busy || !environment.trim() || !evidence.trim()} type="button"
              onClick={() => action({ action: "accept", environment, evidence, reviewMethod, verdict: "fail" })}>记录未通过</button></div>
        </form>}
      </>}
      </div>
      </div>
    </>}
  </section>;
}
