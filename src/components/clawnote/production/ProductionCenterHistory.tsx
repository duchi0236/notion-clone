"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, History, Link2, Play } from "lucide-react";
import type { CenterData, ChangeIntent, Changeset, NodeLink } from "@/lib/production-workflows/center-contract";
import { requirementWorkflow, workflowStatusLabels } from "@/lib/production-workflows/center-contract";
import type { Step } from "@/lib/production-workflows/contract";
import { formatDate, formatDateTime } from "@/lib/utils";

export async function loadCenter(params: Record<string,string> = {}, signal?: AbortSignal): Promise<CenterData> {
  const query = new URLSearchParams(params);
  const response = await fetch("/api/production/center?" + query, { cache:"no-store", signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "无法读取生产运行");
  return data;
}

function abbreviate(value: string) {
  return value.split(/[。\n]/)[0].slice(0, 65);
}

const historyTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "numeric", day: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function HistoryTime({ at }: { at: string }) {
  return <time dateTime={at} title={at}>{historyTime.format(new Date(at))}</time>;
}

export function ChangeRow({ change, selected, onSelect, showSeconds }: {
  change: Changeset; selected?: boolean; onSelect: () => void; showSeconds?: boolean;
}) {
  return <button type="button" className="cn-runtime-change-row" aria-pressed={selected}
    data-history-record={showSeconds ? change.id : undefined} onClick={onSelect}>
    {showSeconds ? <HistoryTime at={change.at} /> : <time dateTime={change.at}>{formatDateTime(change.at)}</time>}
    <span><strong>{change.title}</strong><small>{change.projectName}{change.description && " · " + abbreviate(change.description)}</small></span>
    <span className="cn-runtime-apps">{[...new Set(change.links.map(link => link.app))].map(app => <small key={app}>{app}</small>)}</span>
  </button>;
}

function groupChanges(changes: Changeset[]) {
  const sorted = changes.map(change => ({ change, timestamp: Date.parse(change.at) }))
    .sort((a, b) => b.timestamp - a.timestamp || b.change.id.localeCompare(a.change.id));
  const groups = new Map<string, Changeset[]>();
  for (const { change } of sorted) {
    const date = formatDate(change.at);
    const group = groups.get(date);
    if (group) group.push(change);
    else groups.set(date, [change]);
  }
  return [...groups];
}

type HistoryScope = "changes" | "activity";
type PageStatus = { kind: "idle" | "loading" } | { kind: "error"; message: string } | { kind: "loaded"; added: number };

export function ProductionCenterHistory({ initialId, onJump, onBack, onLaunch }: {
  initialId: string;
  onJump: (link: NodeLink) => void;
  onBack: () => void;
  onLaunch: (change: ChangeIntent) => void;
}) {
  const [data, setData] = useState<CenterData>();
  const selectedId = useRef(initialId);
  const [id, setId] = useState(initialId);
  const [detailOpen, setDetailOpen] = useState(Boolean(initialId));
  const history = useRef<HTMLDivElement>(null);
  const inspector = useRef<HTMLElement>(null);
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const backToTimeline = useRef<HTMLButtonElement>(null);
  const focusDetail = useRef(Boolean(initialId));
  const timelinePosition = useRef<{ top: number; row: HTMLButtonElement }>();
  const restoreTimeline = useRef(false);
  const [scope, setScope] = useState<HistoryScope>("changes");
  const [query,setQuery] = useState("");
  const [app,setApp] = useState("");
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);
  const [pageStatus, setPageStatus] = useState<PageStatus>({ kind: "idle" });
  const filterRequest = useRef<AbortController | null>(null);
  const pageRequest = useRef<AbortController | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [notice,setNotice] = useState("");
  const [targetRun,setTargetRun] = useState("");
  const [targetNodes,setTargetNodes] = useState<Step[]>([]);
  const [saving,setSaving] = useState(false);
  const groups = useMemo(() => groupChanges(data?.changes ?? []), [data?.changes]);
  const hasFilters = Boolean(query.trim() || app);
  const emptyMessage = !loading && data && !data.changes.length
    ? hasFilters ? "没有符合当前筛选条件的记录" : "没有变更记录"
    : "";
  const change = data?.changes.find(item => item.id === id) ?? groups[0]?.[1][0];
  const changeId = change?.id;
  const status = change?.production?.status ?? data?.runs.find(run => run.id === change?.runId)?.status;
  const target = data?.runs.find(run => run.id === targetRun) ?? data?.runs.find(run => run.id === change?.runId) ?? data?.runs[0];

  useEffect(() => {
    selectedId.current = initialId;
    setId(initialId);
    setDetailOpen(Boolean(initialId));
    focusDetail.current = Boolean(initialId);
    setTargetRun("");
    setTargetNodes([]);
    const url = new URLSearchParams(window.location.search);
    setScope(initialId.includes(":event:") || url.get("workflow-history") === "activity" ? "activity" : "changes");
  }, [initialId]);
  useEffect(() => {
    const controller = new AbortController();
    filterRequest.current = controller;
    setLoading(true);
    setPageStatus({ kind: "idle" });
    const timer = setTimeout(() => {
      const selected = selectedId.current;
      const params = { q:query, app, scope, ...(selected ? { selected } : {}) };
      void loadCenter(params,controller.signal).then(value => {
        if (controller.signal.aborted) return;
        const nextId = value.changes.some(item => item.id === selected)
          ? selected
          : groupChanges(value.changes)[0]?.[1][0]?.id ?? "";
        if (nextId !== selected) {
          setTargetRun("");
          setTargetNodes([]);
          setNotice("");
        }
        if (!nextId) {
          setDetailOpen(false);
          focusDetail.current = false;
        }
        selectedId.current = nextId;
        setId(nextId);
        setData(value);
        setError("");
        const linkedId = new URLSearchParams(window.location.search).get("workflow-change");
        if (linkedId && linkedId !== "all" && linkedId !== nextId) {
          updateSelectionLink(nextId);
        }
      }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    },150);
    return () => {
      clearTimeout(timer);
      controller.abort();
      pageRequest.current?.abort();
      pageRequest.current = null;
    };
  },[query,app,initialId,scope]);

  useEffect(() => {
    const view = history.current?.closest(".cn-runtime-history-view");
    if (!view) return;
    const preference = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const update = () => { view.toggleAttribute("data-reduced-transparency", preference.matches); };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    if (inspector.current) inspector.current.scrollTop = 0;
  }, [changeId]);

  useLayoutEffect(() => {
    const scrollport = history.current?.closest(".cn-production");
    if (restoreTimeline.current) {
      restoreTimeline.current = false;
      const position = timelinePosition.current;
      timelinePosition.current = undefined;
      if (position && scrollport) scrollport.scrollTop = position.top;
      const row = position?.row.isConnected ? position.row
        : history.current?.querySelector<HTMLButtonElement>('[data-history-record][aria-pressed="true"]');
      if (row) {
        row.focus({ preventScroll: Boolean(position?.row.isConnected) });
      } else searchInput.current?.focus();
    }
    if (detailOpen && focusDetail.current && detailTitle.current && backToTimeline.current) {
      focusDetail.current = false;
      if (getComputedStyle(backToTimeline.current).display !== "none") {
        if (scrollport && inspector.current) {
          scrollport.scrollTop += inspector.current.getBoundingClientRect().top - scrollport.getBoundingClientRect().top - 12;
        }
        detailTitle.current.focus({ preventScroll: true });
      }
    }
  }, [changeId, detailOpen]);

  function updateSelectionLink(value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("workflow-change", value || "all");
    window.history.replaceState(null, "", url);
  }

  function selectChange(value: string) {
    if (loading) return;
    const back = backToTimeline.current;
    if (back && getComputedStyle(back).display !== "none") {
      const scrollport = history.current?.closest(".cn-production");
      const row = history.current?.querySelector<HTMLButtonElement>(`[data-history-record="${CSS.escape(value)}"]`);
      if (scrollport && row) timelinePosition.current = { top: scrollport.scrollTop, row };
      focusDetail.current = true;
    }
    selectedId.current = value;
    setId(value);
    setDetailOpen(true);
    setTargetRun("");
    setTargetNodes([]);
    setNotice("");
    updateSelectionLink(value);
  }

  const canLoadMore = Boolean(data?.nextCursor && !loading && !saving && pageStatus.kind !== "loading");

  async function more() {
    if (!canLoadMore || !data?.nextCursor || pageRequest.current) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setPageStatus({ kind: "loading" });
    try {
      const next = await loadCenter({ q: query, app, scope, cursor: data.nextCursor }, controller.signal);
      if (controller.signal.aborted) return;
      const changes = new Map(data.changes.map(item => [item.id, item]));
      for (const item of next.changes) {
        if (!changes.has(item.id)) changes.set(item.id, item);
      }
      setData(current => {
        if (!current) return current;
        const existing = new Map(current.changes.map(item => [item.id, item]));
        return { ...next, changes: [...changes.values()].map(item => existing.get(item.id) ?? item) };
      });
      setPageStatus({ kind: "loaded", added: changes.size - data.changes.length });
    } catch (cause) {
      if (!controller.signal.aborted) setPageStatus({ kind: "error", message: (cause as Error).message });
    } finally {
      if (pageRequest.current === controller) pageRequest.current = null;
    }
  }
  async function save() {
    const filter = filterRequest.current;
    if (!change || !target || !targetNodes.length || !filter || loading || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/production/center", { method:"POST",headers:{ "Content-Type":"application/json" },
        body:JSON.stringify({ changeId:change.id, links:targetNodes.map(step => ({runId:target.id,step})) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (filter.signal.aborted) {
        setNotice("关联已保存");
        return;
      }
      const refreshed = await loadCenter({ q:query,app,scope,selected:change.id }, filter.signal);
      if (filter.signal.aborted) return;
      const saved = refreshed.changes.find(item => item.id === change.id);
      setData(current => current && {
        ...current,
        runs: refreshed.runs,
        apps: refreshed.apps,
        changes: current.changes.map(item => saved && item.id === saved.id ? saved : item),
      });
      if (selectedId.current === change.id) setTargetNodes([]);
      setNotice("关联已保存");
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === "AbortError")) setError((cause as Error).message);
    } finally { setSaving(false); }
  }

  function chooseScope(value: HistoryScope) {
    if (value === scope) return;
    setScope(value);
    if (value === "changes" && selectedId.current.includes(":event:")) selectedId.current = "";
    setTargetRun("");
    setTargetNodes([]);
    setNotice("");
    const url = new URL(window.location.href);
    if (value === "activity") url.searchParams.set("workflow-history","activity");
    else {
      url.searchParams.delete("workflow-history");
      if (url.searchParams.get("workflow-change")?.includes(":event:")) url.searchParams.set("workflow-change","all");
    }
    window.history.replaceState(null,"",url);
  }

  return <section className="cn-runtime-history-view" aria-label="全部变更">
    <header className="cn-runtime-heading"><div><h2>全部变更</h2><p>跨生产运行查看历史、版本及关联的应用工作流。</p></div>
      <button type="button" className="cn-production-button" onClick={onBack}>返回运行中心</button></header>
    {error && <p className="cn-production-error" role="alert">{error}</p>}
    {notice && <p className="cn-production-notice" role="status">{notice}</p>}
    <div className="cn-runtime-history" ref={history} data-detail-open={detailOpen && Boolean(change)}>
      <div className="cn-runtime-history-controls">
        <div className="cn-production-actions cn-runtime-history-scope" role="group" aria-label="时间线范围">
          <button type="button" className="cn-production-button" aria-pressed={scope === "changes"}
            onClick={() => chooseScope("changes")}>生产变更</button>
          <button type="button" className="cn-production-button" aria-pressed={scope === "activity"}
            onClick={() => chooseScope("activity")}>全部活动</button>
        </div>
        <div className="cn-runtime-filters">
          <label>搜索变更<input ref={searchInput} value={query} onChange={event => setQuery(event.target.value)} placeholder="按项目、内容、原因或应用查找" /></label>
          <label>关联应用<select value={app} onChange={event => setApp(event.target.value)}><option value="">全部应用</option>
            {data?.apps.map(item => <option key={item}>{item}</option>)}</select></label>
        </div>
        <header className="cn-runtime-section-title"><h3>变更时间线</h3><small role="status">
          {loading ? "正在读取记录…" : data ? `${data.changes.length} / ${data.total} 条记录已加载` : ""}
        </small></header>
      </div>
      <div className="cn-runtime-history-list" aria-busy={loading}>
        {groups.map(([date, changes]) => <div key={date}>
          <h4 className="cn-runtime-history-date">{date}<small>{changes.length} 条</small></h4>
          {changes.map(item => <ChangeRow key={item.id} change={item} showSeconds selected={item.id === change?.id}
            onSelect={() => selectChange(item.id)} />)}
        </div>)}
        <div role="status">{emptyMessage && <p>{emptyMessage}</p>}</div>
        {emptyMessage && hasFilters && <button type="button" className="cn-production-button" onClick={() => {
          setQuery("");
          setApp("");
          searchInput.current?.focus();
        }}>清除筛选</button>}
        <div role="status">
          {pageStatus.kind === "loading" && <p>正在加载更早记录…</p>}
          {pageStatus.kind === "loaded" && <p>已新增 {pageStatus.added} 条记录</p>}
          {pageStatus.kind === "error" && <p className="cn-production-error">
            更早记录加载失败{pageStatus.message && ` · ${pageStatus.message}`}
          </p>}
        </div>
        {(data?.nextCursor || pageStatus.kind === "loaded") && <button type="button" className="cn-production-button"
          aria-disabled={!canLoadMore} onClick={() => void more()}>
          {pageStatus.kind === "error" ? "重试" : data?.nextCursor ? "加载更早记录" : "已加载全部记录"}
        </button>}
      </div>
      <aside className="cn-runtime-inspector" ref={inspector} aria-label="变更详情" tabIndex={0}>
        <button type="button" className="cn-production-button cn-runtime-history-back" ref={backToTimeline}
          onClick={() => { restoreTimeline.current = true; setDetailOpen(false); }}>返回时间线</button>
        {change ? <div className="cn-runtime-history-detail" key={change.id}>
          <small className="cn-runtime-kicker"><History size={14} aria-hidden="true" />变更详情</small>
          <h3 ref={detailTitle} tabIndex={-1}>{change.title}</h3>
          <p className="cn-runtime-meta"><HistoryTime at={change.at} /> · {change.projectName}
            {status && ` · ${workflowStatusLabels[status] ?? status}`}</p>
          {change.intent && <section>
            <h4>工作流运行</h4>
            <button type="button" className="cn-production-button cn-production-primary" onClick={() => onLaunch(change.intent!)}>
              <Play size={14} /> 运行{requirementWorkflow.label} · v{requirementWorkflow.version}
            </button>
            {change.executions?.map(execution => {
              const destination = execution.nodes.find(node => node.step === execution.step);
              if (!destination) return null;
              return <button key={execution.id} type="button" className="cn-runtime-linked" onClick={() => onJump(destination)}>
                <Link2 size={15} aria-hidden="true" /><span><strong>{destination.app} · {destination.label}{execution.workflow && ` · ${execution.workflow.label} v${execution.workflow.version}`}</strong>
                <small>{workflowStatusLabels[execution.status]} · {execution.completed}/{execution.nodes.length} 节点完成<br />
                <HistoryTime at={execution.createdAt} /></small></span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>;
            })}
          </section>}
          {change.description && <section><h4>{change.intent || change.before ? "变更原因" : "变更内容"}</h4><p>{change.description}</p></section>}
          {change.intent && <section>
            <h4>变更基线</h4><p>{change.intent.documentTitle} · {formatDateTime(change.intent.documentVersion)}</p>
            {change.intent.parentId && <button type="button" className="cn-production-button" onClick={() => {
              const url = new URL(window.location.href);
              url.searchParams.set("workflow-change", change.intent!.parentId!);
              window.location.assign(url);
            }}>查看上一条变更</button>}
            <details><summary>目标与验收标准</summary><p>{change.intent.goal}</p></details>
          </section>}
          {change.actor && <small title={change.actor}>操作者 · {change.actor}</small>}
          {(change.before || change.after) && <section><h4>版本对照</h4><details><summary>变更前</summary><pre>{change.before}</pre></details>
            <details><summary>变更后</summary><pre>{change.after}</pre></details></section>}
          {change.production && <section><h4>生产阶段回执</h4><p>{change.production.revision ? `修订 ${change.production.revision}` : change.production.status}</p>
            {change.production.changes?.map(item => <details key={item.stageId}><summary>阶段字段变更 · {item.fields.length}</summary>
              {item.fields.map(field => <p key={field.field}>{field.field} · {JSON.stringify(field.before)} → {JSON.stringify(field.after)}</p>)}
            </details>)}
            {change.production.evidenceId && <p>证据编号 <code>{change.production.evidenceId}</code></p>}
          </section>}
          <section><h4>关联应用工作流</h4>
            {change.links.map(link => <button className="cn-runtime-linked" key={link.runId + ":" + link.step} type="button" onClick={() => onJump(link)}>
              <Link2 size={15} aria-hidden="true" /><span><strong>{link.app} · {link.label}</strong><small title={link.runTitle}>{abbreviate(link.runTitle)}</small></span><ArrowUpRight size={14} aria-hidden="true" />
            </button>)}
            {!change.links.length && <small>此历史记录还未关联应用节点。</small>}
            {target && <details className="cn-runtime-link-editor"><summary>添加工作流关联</summary>
              <label>目标运行<select value={target.id} onChange={event => { setTargetRun(event.target.value); setTargetNodes([]); }}>
                {data?.runs.map(run => <option value={run.id} key={run.id}>{abbreviate(run.task)} · {formatDateTime(run.createdAt)}</option>)}</select></label>
              <fieldset><legend>关联节点</legend>{target.nodes.map(node => {
                const linked = change.links.some(link => link.runId === node.runId && link.step === node.step);
                return <label key={node.step}><input type="checkbox" disabled={linked} checked={linked || targetNodes.includes(node.step)}
                  onChange={event => setTargetNodes(selected => event.target.checked ? [...selected,node.step] : selected.filter(step => step !== node.step))} />
                  {node.app} · {node.label}{linked && " · 已关联"}</label>;
              })}</fieldset>
              <button type="button" className="cn-production-button cn-production-primary" disabled={loading || saving || !targetNodes.length} onClick={() => void save()}>保存关联</button>
            </details>}
          </section>
        </div> : <p className="cn-runtime-meta">{loading ? "正在读取记录…" : emptyMessage || "暂无可查看的记录"}</p>}
      </aside>
    </div>
  </section>;
}
