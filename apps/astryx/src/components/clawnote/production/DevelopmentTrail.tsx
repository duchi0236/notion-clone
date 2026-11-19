"use client";
import { UIButton, UIInput, UISelect } from "@/components/clawnote/ui/controls";
import type { ProductionProject } from "@/lib/production-records";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Dialog } from "@astryxdesign/core/Dialog";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { clawnoteDevelopment } from "./development-records";

type Verdict = "ACCEPT" | "REVISE";
type RoundSummary = {
  id: string; sequence: number; title: string; summary: string; ask: { text: string; quoted: boolean };
  status: "OPEN" | "CLOSED"; startedAt: string; closedAt: string | null; revision: number;
  backfill: boolean; source: string | null; repoRoot: string | null; pages: string[];
  changed: string[]; remaining: string[];
  checks: { pass: number; fail: number; notRun: number };
  decision: { verdict: Verdict; note: string; actorName: string; createdAt: string } | null;
};
type Check = { id: string; kind: string; result: "PASS" | "FAIL" | "NOT_RUN"; command: string; exitCode: number | null; durationMs: number | null; note: string; origin: "script" | "backfill" | "person"; createdAt: string };
type Region = { x: number; y: number; width: number; height: number; note?: string };
type Shot = { id: string; page: string; side: "before" | "after"; url: string; viewport: string; theme: "light" | "dark"; capturedAt: string; regions: Region[]; imageWidth: number | null; imageHeight: number | null; note: string; view: string | null };
type Decision = { id: string; verdict: Verdict; note: string; actorName: string; createdAt: string };
type Revision = { repo: string; commit: string | null; branch: string | null; dirty: boolean; observedAt: string };
type RoundDetail = { round: RoundSummary & { revisions: Revision[] }; checks: Check[]; shots: Shot[]; decisions: Decision[] };
type LinkState = "connecting" | "live" | "delayed" | "down";

const SEEN_PREFIX = "clawnote:development-rounds:last-seen:";
const kindLabel: Record<string, string> = { typecheck: "类型检查", build: "打包", test: "测试", preview: "看过页面", manual: "人工" };
const resultLabel = { PASS: "通过", FAIL: "失败", NOT_RUN: "未运行" };

function dayLabel(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso.slice(0, 10);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}
function clockLabel(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return `${dayLabel(iso)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
async function request<T>(url: string, body?: unknown, key?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    signal,
    headers: body ? { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error || `请求失败（${response.status}）`);
  return value;
}
function flagOf(round: RoundSummary) {
  if (round.status === "OPEN") return "进行中";
  if (round.checks.fail > 0) return "有失败";
  if (round.decision?.verdict === "REVISE") return "要再改";
  if (!round.decision) return "待表态";
  return "";
}
function checkLine(checks: Check[]) {
  const live = checks.filter(item => item.origin !== "backfill");
  if (!live.length && checks.length) return "这些是补录时整理的说法，不是脚本跑出来的。";
  if (!live.length) return "还没有检查记录。";
  const pass = live.filter(item => item.result === "PASS").length;
  const fail = live.filter(item => item.result === "FAIL").length;
  const skipped = live.filter(item => item.result === "NOT_RUN").length;
  return `${pass} 项通过${fail ? `，${fail} 项失败` : ""}${skipped ? `，${skipped} 项未运行` : ""}。`;
}

function Regions({ shot }: { shot: Shot }) {
  if (!shot.regions.length || !shot.imageWidth || !shot.imageHeight) return null;
  return (
    <>
      {shot.regions.map((region, index) => (
        <span key={`${region.x}-${region.y}-${index}`} className="cn-devtrail-region" title={region.note} style={{
          left: `${(region.x / shot.imageWidth!) * 100}%`,
          top: `${(region.y / shot.imageHeight!) * 100}%`,
          width: `${(region.width / shot.imageWidth!) * 100}%`,
          height: `${(region.height / shot.imageHeight!) * 100}%`,
        }} />
      ))}
    </>
  );
}

function Frame({ shot, alt, onZoom }: { shot: Shot; alt: string; onZoom: (shot: Shot, alt: string) => void }) {
  return (
    <UIButton type="button" className="cn-devtrail-frame" onClick={() => onZoom(shot, alt)} aria-label={`${alt}，放大查看`}>
      <span className="cn-devtrail-canvas" data-viewport={shot.viewport}>
        <img src={shot.url} alt={alt} />
        {shot.side === "after" && <Regions shot={shot} />}
      </span>
    </UIButton>
  );
}

function Shots({ shots, other, otherTitle, later }: { shots: Shot[]; other: Shot[] | null; otherTitle: string; later: boolean }) {
  const pages = [...new Set(shots.map(shot => shot.page))];
  const [page, setPage] = useState(pages[0] ?? "");
  const [side, setSide] = useState<"before" | "after">("after");
  const [viewport, setViewport] = useState("1440x900");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [zoom, setZoom] = useState<{ shot: Shot; alt: string } | null>(null);
  const current = shots.filter(shot => shot.page === page);
  const viewports = [...new Set(current.map(shot => shot.viewport))];
  const themes = [...new Set(current.map(shot => shot.theme))];
  const activeViewport = viewports.includes(viewport) ? viewport : viewports[0];
  const activeTheme = themes.includes(theme) ? theme : themes[0];
  const latest = (list: Shot[], wanted: (shot: Shot) => boolean) => [...list].reverse().find(wanted);
  const match = latest(current, shot => shot.side === side && shot.viewport === activeViewport && shot.theme === activeTheme)
    ?? latest(current, shot => shot.side === "after" && shot.viewport === activeViewport)
    ?? current.at(-1);
  const pool = other ?? [];
  const samePage = pool.filter(shot => shot.page === page);
  const otherMatch = latest(samePage, shot => shot.side === "after" && shot.viewport === activeViewport && shot.theme === (match?.theme ?? activeTheme))
    ?? latest(samePage, shot => shot.side === "after")
    ?? latest(pool, shot => shot.side === "after" && shot.viewport === activeViewport)
    ?? latest(pool, shot => shot.side === "after");

  if (!match) return <div className="cn-devtrail-shot"><p className="cn-devtrail-noshot">这一轮没有留下截图。</p></div>;
  const hasBefore = current.some(shot => shot.side === "before" && shot.viewport === match.viewport && shot.theme === match.theme);
  return (
    <figure className="cn-devtrail-shot">
      <div className="cn-devtrail-shotbar">
        {pages.length > 1 ? (
          <div className="cn-devtrail-pages" role="group" aria-label="截图里的页面">
            {pages.map(item => (
              <UIButton type="button" key={item} className="cn-devtrail-page" aria-pressed={item === page} onClick={() => { setPage(item); setSide("after"); }}>
                {item}
              </UIButton>
            ))}
          </div>
        ) : <span className="cn-devtrail-pagename">{match.page}</span>}
        <div className="cn-devtrail-shottools">
          {hasBefore && (
            <SegmentedControl label="对比改动前后" value={match.side} onChange={value => setSide(value as "before" | "after")} className="cn-devtrail-compare">
              <SegmentedControlItem value="before" label="改之前" />
              <SegmentedControlItem value="after" label="改之后" />
            </SegmentedControl>
          )}
          {viewports.length > 1 && (
            <SegmentedControl label="截图宽度" value={match.viewport} onChange={setViewport} className="cn-devtrail-compare">
              {viewports.map(item => <SegmentedControlItem key={item} value={item} label={item === "390x844" ? "手机" : "电脑"} />)}
            </SegmentedControl>
          )}
          {themes.length > 1 && (
            <SegmentedControl label="截图外观" value={match.theme} onChange={value => setTheme(value as "light" | "dark")} className="cn-devtrail-compare">
              <SegmentedControlItem value="light" label="浅色" />
              <SegmentedControlItem value="dark" label="深色" />
            </SegmentedControl>
          )}
        </div>
      </div>
      <div className={otherMatch ? "cn-devtrail-pair" : undefined}>
        <Frame shot={match} alt={`${match.page}，${match.side === "before" ? "改之前" : "改之后"}`} onZoom={(shot, alt) => setZoom({ shot, alt })} />
        {otherMatch && <Frame shot={otherMatch} alt={`${otherTitle}的${otherMatch.page}`} onZoom={(shot, alt) => setZoom({ shot, alt })} />}
      </div>
      <figcaption>
        {match.side === "before" ? "这一轮动手之前的画面。" : <>这一轮做完时的画面，截于 <time dateTime={match.capturedAt}>{dayLabel(match.capturedAt)}</time>。</>}
        {match.side === "after" && match.regions.length > 0 && ` 标出 ${match.regions.length} 处改动。`}
        {match.note && ` ${match.note}`}
        {later && " 后面几轮又改过，现在的页面可能不一样。"}
        {match.view && <a href={`/clawnote?view=${match.view}`}>打开现在的页面 <ArrowUpRight size={12} aria-hidden="true" /></a>}
        {otherMatch && <span> 右侧是{otherTitle}{otherMatch.page === match.page ? "的同一页" : `的${otherMatch.page}`}。</span>}
      </figcaption>
      {zoom && (
        <Dialog isOpen onOpenChange={open => { if (!open) setZoom(null); }} width={1100} padding={4} className="cn-devtrail-zoom-dialog" aria-label={zoom.alt}>
          <VStack gap={3} className="cn-devtrail-zoom">
          <HStack justify="between" align="center"><strong>{zoom.alt}</strong><UIButton type="button" className="cn-production-button cn-devtrail-zoom-close" onClick={() => setZoom(null)}>
            <X size={14} aria-hidden="true" /> 关闭
          </UIButton></HStack>
          <div className="cn-devtrail-canvas" data-viewport="zoom">
            <img src={zoom.shot.url} alt={zoom.alt} />
            {zoom.shot.side === "after" && <Regions shot={zoom.shot} />}
          </div>
          <a href={zoom.shot.url} target="_blank" rel="noreferrer">打开原图 <ArrowUpRight size={12} aria-hidden="true" /></a>
          </VStack>
        </Dialog>
      )}
    </figure>
  );
}

function Step({ done, title, line, children }: { done: boolean; title: string; line: string; children?: ReactNode }) {
  return (
    <li data-done={done || undefined}>
      <span className="cn-devtrail-mark" aria-hidden="true">{done && <Check size={11} strokeWidth={2.5} />}</span>
      <h3>{title}<span className="cn-devtrail-sr">{done ? "，已完成" : "，未完成"}</span></h3>
      <p>{line}</p>
      {children && (
        <Collapsible defaultIsOpen={false} className="cn-devtrail-more cn-devtrail-fold"
          trigger={<span className="cn-disclosure-label">展开{title}</span>}>
          {children}
        </Collapsible>
      )}
    </li>
  );
}

export function DevelopmentTrail({ project }: { project: Pick<ProductionProject, "id" | "name" | "key" | "root"> | null }) {
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [serverTime, setServerTime] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RoundDetail | null>(null);
  const [compareId, setCompareId] = useState("");
  const [compareShots, setCompareShots] = useState<Shot[] | null>(null);
  const [pageFilter, setPageFilter] = useState("全部");
  const [expanded, setExpanded] = useState(false);
  const [link, setLink] = useState<LinkState>("connecting");
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(null);
  const route = useRef<HTMLElement>(null);
  const stops = useRef(new Map<string, HTMLButtonElement>());
  const knownLatest = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const detailLoader = useRef<(roundId: string) => Promise<void>>(async () => undefined);
  const projectId = project?.id ?? "";
  selectedRef.current = selectedId;

  const loadList = useCallback(async (signal?: AbortSignal) => {
    if (!projectId) return [];
    const value = await request<{ rounds: RoundSummary[]; serverTime: string }>(`/api/production/projects/${projectId}/rounds`, undefined, undefined, signal);
    setRounds(value.rounds);
    setServerTime(value.serverTime);
    return value.rounds;
  }, [projectId]);

  const loadDetail = useCallback(async (roundId: string, signal?: AbortSignal) => {
    if (!projectId) return;
    const value = await request<RoundDetail>(`/api/production/projects/${projectId}/rounds/${roundId}`, undefined, undefined, signal);
    setDetail(value);
  }, [projectId]);
  detailLoader.current = loadDetail;

  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    setError("");
    setReady(false);
    setSelectedId(null);
    setDetail(null);
    knownLatest.current = null;
    try { setSeenId(window.localStorage.getItem(SEEN_PREFIX + projectId)); } catch { setSeenId(null); }
    loadList(controller.signal).then(list => {
      const latest = list[list.length - 1];
      if (latest) setSelectedId(latest.id);
      knownLatest.current = latest?.id ?? null;
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setReady(true); });
    return () => controller.abort();
  }, [projectId, loadList]);

  useEffect(() => {
    if (!projectId || !selectedId) return;
    const controller = new AbortController();
    loadDetail(selectedId, controller.signal).catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [projectId, selectedId, loadDetail]);

  useEffect(() => {
    if (!projectId) return;
    let source: EventSource | null = null;
    let poll = 0;
    let closed = false;
    let refreshTimer = 0;
    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        const current = selectedRef.current;
        loadList().then(() => current ? detailLoader.current(current) : undefined).then(() => {
          setLink(source?.readyState === EventSource.OPEN ? "live" : "delayed");
        }).catch(() => setLink("down"));
      }, 250);
    };
    const startPoll = () => {
      if (poll || closed) return;
      setLink("delayed");
      poll = window.setInterval(refresh, 15000);
    };
    try {
      source = new EventSource(`/api/production/projects/${projectId}/rounds/stream`);
      source.onopen = () => { setLink("live"); if (poll) { window.clearInterval(poll); poll = 0; } };
      source.onmessage = () => { setLink("live"); refresh(); };
      source.onerror = () => {
        if (closed) return;
        window.setTimeout(() => {
          if (closed || source?.readyState === EventSource.OPEN) return;
          setLink("delayed");
          startPoll();
        }, 4000);
      };
    } catch {
      startPoll();
    }
    return () => { closed = true; source?.close(); if (poll) window.clearInterval(poll); };
  }, [projectId, loadList]);

  useEffect(() => {
    const latest = rounds[rounds.length - 1]?.id ?? null;
    if (knownLatest.current && latest && latest !== knownLatest.current && latest !== selectedId) setBanner(latest);
    if (latest) knownLatest.current = latest;
  }, [rounds, selectedId]);

  useEffect(() => {
    const latest = rounds[rounds.length - 1];
    if (!latest) return;
    try { window.localStorage.setItem(SEEN_PREFIX + projectId, latest.id); } catch { /* 浏览器不允许保存时，只是不提示新增。 */ }
  }, [rounds, projectId]);

  useEffect(() => {
    if (!compareId || !projectId) { setCompareShots(null); return; }
    const controller = new AbortController();
    request<RoundDetail>(`/api/production/projects/${projectId}/rounds/${compareId}`, undefined, undefined, controller.signal)
      .then(value => setCompareShots(value.shots))
      .catch(() => setCompareShots(null));
    return () => controller.abort();
  }, [compareId, projectId]);

  const pages = ["全部", ...new Set(rounds.flatMap(round => round.pages))];
  const filtered = pageFilter === "全部" ? rounds : rounds.filter(round => round.pages.includes(pageFilter));
  const hidden = !expanded && filtered.length > 12 ? filtered.length - 12 : 0;
  const visible = hidden ? filtered.slice(-12) : filtered;
  const index = Math.max(0, visible.findIndex(round => round.id === selectedId));
  const selected = visible.find(round => round.id === selectedId) ?? visible[visible.length - 1];
  const selectedRoundId = selected?.id;
  const visibleRoundCount = visible.length;
  const round = detail && detail.round.id === selected?.id ? detail : null;

  useEffect(() => {
    if (!selectedId) return;
    const next = pageFilter === "全部" ? rounds : rounds.filter(item => item.pages.includes(pageFilter));
    if (!next.length || next.some(item => item.id === selectedId)) return;
    setSelectedId(next[next.length - 1].id);
  }, [pageFilter, rounds, selectedId]);

  useEffect(() => {
    const strip = route.current;
    const stop = selectedRoundId ? stops.current.get(selectedRoundId)?.closest("li") : null;
    if (!strip || !stop) return;
    const revealSelected = () => {
      const viewport = strip.getBoundingClientRect();
      const item = stop.getBoundingClientRect();
      if (item.left < viewport.left) strip.scrollLeft += item.left - viewport.left;
      else if (item.right > viewport.right) strip.scrollLeft += item.right - viewport.right;
    };
    revealSelected();
    const observer = new ResizeObserver(revealSelected);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [selectedRoundId, visibleRoundCount]);

  function onRouteKey(event: KeyboardEvent<HTMLElement>) {
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 : -1;
    const target = visible[next];
    if (!target || target.id === selected?.id) return;
    event.preventDefault();
    setSelectedId(target.id);
    stops.current.get(target.id)?.focus();
  }

  async function decide(verdict: Verdict) {
    if (!round) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/production/projects/${projectId}/rounds/${round.round.id}/decision`, {
        verdict, note, expectedRevision: round.round.revision,
      }, crypto.randomUUID());
      setNote("");
      await loadList();
      await loadDetail(round.round.id);
    } catch (cause) {
      setError((cause as Error).message);
      await loadDetail(round.round.id).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  if (!project) return <section className="cn-devtrail" aria-label="开发过程"><p className="cn-devtrail-now">先选择一个生产项目，才能看它的开发过程。</p></section>;

  const linkText = link === "live" ? "连接实时" : link === "delayed" ? "更新有延迟" : link === "down" ? "连接已断开" : "正在连接";
  const seenIndex = seenId ? rounds.findIndex(item => item.id === seenId) : -1;
  const added = seenIndex >= 0 ? rounds.length - 1 - seenIndex : 0;
  const latestDecision = round?.decisions.at(-1);
  const showMap = project.name === "ClawNote" || project.root.includes("clawnote-astryx");

  return (
    <section className="cn-devtrail" aria-label="开发过程">
      <div className="cn-devtrail-top">
        <p className="cn-devtrail-now">
          {ready ? <>{project.name} 到现在有 <strong>{rounds.length} 轮</strong>，都还只在本机预览，没有上线。</> : <>正在读取 {project.name} 的开发过程。</>}
          {serverTime && <> 最近更新于 <time dateTime={serverTime}>{clockLabel(serverTime)}</time>，{linkText}。</>}
          {added > 0 && <> 你上次看到第 {seenIndex + 1} 轮，之后新增 <strong>{added} 轮</strong>。</>}
        </p>
        <div className="cn-devtrail-pager">
          <UIButton type="button" className="cn-production-button" disabled={!selected || index <= 0} onClick={() => visible[index - 1] && setSelectedId(visible[index - 1].id)}>
            <ChevronLeft size={14} aria-hidden="true" /> 上一轮
          </UIButton>
          <UIButton type="button" className="cn-production-button" disabled={!selected || index >= visible.length - 1} onClick={() => visible[index + 1] && setSelectedId(visible[index + 1].id)}>
            下一轮 <ChevronRight size={14} aria-hidden="true" />
          </UIButton>
        </div>
      </div>
      {banner && <p className="cn-devtrail-banner" role="status">有新的一轮。<UIButton type="button" className="cn-production-button" onClick={() => { setSelectedId(banner); setBanner(null); }}>去看</UIButton></p>}
      {error && <p className="cn-production-error" role="alert">{error}</p>}
      {pages.length > 2 && (
        <div className="cn-devtrail-filters" role="group" aria-label="按页面筛选">
          {pages.map(item => <UIButton type="button" key={item} className="cn-devtrail-page" aria-pressed={item === pageFilter} onClick={() => setPageFilter(item)}>{item}</UIButton>)}
        </div>
      )}
      <nav className="cn-devtrail-route" aria-label="开发轮次，从早到晚" ref={route} onKeyDown={onRouteKey}>
        <ol>
          {hidden > 0 && (
            <li className="cn-devtrail-stop">
              <span className="cn-devtrail-day" />
              <UIButton type="button" className="cn-devtrail-stopbutton" onClick={() => setExpanded(true)}>
                <span className="cn-devtrail-dot">…</span>
                <span className="cn-devtrail-name">更早的 {hidden} 轮</span>
              </UIButton>
            </li>
          )}
          {visible.map(item => {
            const position = rounds.findIndex(round => round.id === item.id);
            const fresh = seenIndex >= 0 && position > seenIndex;
            const mark = flagOf(item);
            return (
              <li key={item.id} className="cn-devtrail-stop" data-selected={item.id === selected?.id || undefined}>
                <span className="cn-devtrail-day">{(position <= 0 || dayLabel(rounds[position - 1].startedAt) !== dayLabel(item.startedAt)) && <time dateTime={item.startedAt}>{dayLabel(item.startedAt)}</time>}</span>
                <UIButton type="button" className="cn-devtrail-stopbutton" aria-current={item.id === selected?.id ? "step" : undefined}
                  aria-label={`第 ${position + 1} 轮：${item.title}${fresh ? "，新" : ""}${mark ? `，${mark}` : ""}`}
                  ref={element => { if (element) stops.current.set(item.id, element); else stops.current.delete(item.id); }}
                  onClick={() => setSelectedId(item.id)}>
                  <span className="cn-devtrail-dot">{position + 1}</span>
                  <span className="cn-devtrail-name">{item.title}{fresh && <em>新</em>}{mark && <small>{mark}</small>}</span>
                </UIButton>
              </li>
            );
          })}
          <li className="cn-devtrail-stop cn-devtrail-end">
            <span className="cn-devtrail-day" />
            <span className="cn-devtrail-endmark"><span className="cn-devtrail-dot" aria-hidden="true" /><span className="cn-devtrail-name">上线<small>还没到这一步</small></span></span>
          </li>
        </ol>
      </nav>
      {ready && !rounds.length && !error && <p className="cn-devtrail-now">这个项目还没有开发轮次。</p>}
      {selected && (
        <article className="cn-devtrail-round" aria-labelledby="devtrail-round-title">
          <header className="cn-devtrail-head" aria-live="polite">
            <p className="cn-devtrail-meta">
              第 {rounds.findIndex(item => item.id === selected.id) + 1} 轮，共 {rounds.length} 轮 · <time dateTime={selected.startedAt}>{dayLabel(selected.startedAt)}</time>
              {selected.id === rounds[rounds.length - 1]?.id && <span className="cn-production-badge" data-state="IN_PROGRESS">最新</span>}
              {selected.backfill && <span className="cn-production-badge">补录</span>}
            </p>
            <h2 id="devtrail-round-title">{selected.title}</h2>
            <p className="cn-devtrail-lead">{selected.summary || selected.ask.text}</p>
            {selected.status === "CLOSED" ? (
              <form className="cn-devtrail-decide" onSubmit={event => { event.preventDefault(); void decide("ACCEPT"); }}>
                <UIButton type="submit" className="cn-production-button" aria-pressed={latestDecision?.verdict === "ACCEPT"} disabled={busy || !round}>可以</UIButton>
                <UIButton type="button" className="cn-production-button" aria-pressed={latestDecision?.verdict === "REVISE"} disabled={busy || !round} onClick={() => void decide("REVISE")}>还要改</UIButton>
                <UIInput aria-label="表态说明" placeholder="补一句说明，可以不填" maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
              </form>
            ) : <p className="cn-devtrail-lead">这一轮还没结束，结束后可以表态。</p>}
            {latestDecision && <p className="cn-devtrail-lead">{latestDecision.actorName} 在 {clockLabel(latestDecision.createdAt)} 说{latestDecision.verdict === "ACCEPT" ? "可以" : "还要改"}。{latestDecision.note}</p>}
          </header>
          {round ? (
            <Shots key={round.round.id + compareId} shots={round.shots} other={compareShots} otherTitle={rounds.find(item => item.id === compareId)?.title ?? "另一轮"} later={selected.id !== rounds[rounds.length - 1]?.id} />
          ) : <div className="cn-devtrail-shot"><p className="cn-devtrail-noshot">正在读取这一轮。</p></div>}
          <div className="cn-devtrail-story">
            {rounds.length > 1 && (
              <label className="cn-devtrail-comparewith">和另一轮并排
                <UISelect aria-label="选择要对比的轮次" value={compareId} onChange={event => setCompareId(event.target.value)}>
                  <option value="">不对比</option>
                  {rounds.filter(item => item.id !== selected.id).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                </UISelect>
              </label>
            )}
            <ol className="cn-devtrail-steps">
              <Step done title="起因" line={selected.ask.quoted ? `你说：「${selected.ask.text}」` : `${selected.ask.text}（整理的目标，不是原话）`} />
              <Step done={selected.changed.length > 0} title="改了什么" line={selected.changed[0] ?? "还没有写改了什么。"}>
                {selected.changed.length > 1 && <ul>{selected.changed.slice(1).map(item => <li key={item}>{item}</li>)}</ul>}
              </Step>
              <Step done={!!round && round.checks.some(item => item.result === "PASS")} title="检查过什么" line={round ? checkLine(round.checks) : "正在读取。"}>
                {round && round.checks.length > 0 && (
                  <ul>
                    {round.checks.map(item => (
                      <li key={item.id}>{kindLabel[item.kind] ?? item.kind}：{resultLabel[item.result]}{item.command ? `，${item.command}` : ""}{item.note ? `。${item.note}` : ""}{item.origin === "backfill" ? "（补录）" : ""}</li>
                    ))}
                  </ul>
                )}
              </Step>
              {selected.remaining.length > 0 && (
                <Step done={false} title="还差什么" line={selected.remaining[0]}>
                  {selected.remaining.length > 1 && <ul>{selected.remaining.slice(1).map(item => <li key={item}>{item}</li>)}</ul>}
                </Step>
              )}
              <Step done={false} title="上线了吗" line="还没有。" />
            </ol>
            <Collapsible key={selected.id} defaultIsOpen={false} className="cn-devtrail-more" trigger={<span className="cn-disclosure-label">这些说法的依据</span>}>
              <div className="cn-devtrail-more-body">
                {selected.source && <p>{selected.source}</p>}
                {selected.repoRoot && <p>改的目录：{selected.repoRoot}</p>}
                {round?.round.revisions.map(item => <p key={item.observedAt}>{item.repo} · {item.commit ?? "没有提交"}{item.branch ? ` · ${item.branch}` : ""}{item.dirty ? " · 还有未提交的改动" : ""}</p>)}
                {selected.backfill && <p>这一轮是事后补录的，补录时间晚于它实际发生的时间。</p>}
                {(round?.decisions.length ?? 0) > 1 && round!.decisions.slice(0, -1).map(item => <p key={item.id}>更早的表态：{item.actorName} 在 {clockLabel(item.createdAt)} 说{item.verdict === "ACCEPT" ? "可以" : "还要改"}。{item.note}</p>)}
              </div>
            </Collapsible>
          </div>
        </article>
      )}
      {showMap && (
        <section className="cn-devtrail-map" aria-labelledby="devtrail-features">
          <h2 id="devtrail-features">各功能现在怎样</h2>
          <p>这张表仍是整理到 {dayLabel(clawnoteDevelopment.compiledOn)} 的盘点。做出来、查过、上线是三件事。</p>
          <div className="cn-devtrail-table">
            <table>
              <thead><tr><th>功能</th><th>做到哪</th><th>查到哪</th><th>下一步</th></tr></thead>
              <tbody>
                {clawnoteDevelopment.features.map(feature => (
                  <tr key={feature.name}><td>{feature.name}</td><td>{feature.build}</td><td>{feature.verify}</td><td>{feature.next}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <Collapsible defaultIsOpen={false} className="cn-devtrail-more cn-devtrail-about" trigger={<span className="cn-disclosure-label">这些记录从哪来</span>}>
        <div className="cn-devtrail-more-body">
          <p>每一轮存在数据库里。开发助手用脚本写入检查结果和截图；「可以 / 还要改」只由页面上的人提交，脚本用的令牌写不了表态。</p>
          <p>标着「补录」的轮次是从以前的报告整理进来的，不是当时自动记下的。本机预览没有单独登录时，表态记在当前本地用户名下。</p>
          <p>当前工作台使用 4190，开发记录由原有的 32182 服务提供。之前在 4188 运行的独立工作流可在 <a href="http://localhost:32194/clawnote?view=production&amp;production-tab=workflows" target="_blank" rel="noreferrer">历史运行中心</a> 查看。</p>
          <p>翻看以前的轮次不会改代码。「新增几轮」的提示只记在这个浏览器里。</p>
        </div>
      </Collapsible>
    </section>
  );
}
