"use client";
import { useEffect, useRef, useState } from "react";
import type { ProductionProject, ProductionStage, ProductionEvidence, ProductionEvent } from "@/lib/production-records";
import { Droplets, ArrowUpRight, CalendarDays, Check, ChevronDown, FileText, History, ListChecks, Plus } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { parseLocalDay } from "../bitable/gantt-layout";
import { ProductionSchedule } from "./ProductionSchedule";
import type { Row } from "../bitable/types";
import { ProductionWorkflows } from "./ProductionWorkflows";
import { ProductionGitPanel } from "./ProductionGitPanel";
import { ProductionRevisionHistory } from "./ProductionRevisionHistory";

type Detail = { project:ProductionProject; stages:ProductionStage[]; evidence:ProductionEvidence[]; documents:{id:string;title:string;updatedAt:string}[]; rows:Row[]; events:ProductionEvent[];execution:{message:string} };
const statusLabel:Record<string,string>={NOT_STARTED:"未开始",IN_PROGRESS:"进行中",BLOCKED:"阻塞",AWAITING_REVIEW:"待验收",ACCEPTED:"已验收",FAILED:"失败",CANCELLED:"已取消"};
const evidenceLabel: Record<ProductionEvidence["result"], string> = { PASS: "通过", FAIL: "失败", BLOCKED: "阻塞", NOT_RUN: "未运行" };
const evidenceStates = ["IN_PROGRESS", "AWAITING_REVIEW", "BLOCKED", "FAILED"];
const viewTabs = [
  { id: "workflows", label: "运行中心", Icon: ListChecks },
  { id: "stages", label: "阶段与证据", Icon: ListChecks },
  { id: "gantt", label: "计划甘特", Icon: CalendarDays },
  { id: "history", label: "修订历史", Icon: History },
] as const;
const defaultStages=[['requirements','需求与范围'],['research','研究与证据'],['prd','PRD与行为契约'],['design','设计与实现准备'],['development','开发与Agent执行'],['verification','验证与人工验收'],['delivery','交付与回顾']];
async function request<T>(url:string,body?:unknown,key?:string):Promise<T>{const r=await fetch(url,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json",...(key?{"Idempotency-Key":key}:{})}:undefined,body:body?JSON.stringify(body):undefined});const value=await r.json();if(!r.ok)throw Error(value.error||`请求失败(${r.status})`);return value;}
export function ProductionApp({ onOpenDocument, onDocumentsChanged, glassAppearance }: {
  onOpenDocument: (id: string) => void;
  onDocumentsChanged?: () => Promise<void>;
  glassAppearance?: { enabled: boolean; toggle: () => void };
}) {
 const [projects,setProjects]=useState<ProductionProject[]>([]),[data,setData]=useState<Detail|null>(null),[selected,setSelected]=useState(""),[stageId,setStageId]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[creating,setCreating]=useState(false),[tab,setTab]=useState<'stages'|'gantt'|'history'|'workflows'>('workflows');
 const [name,setName]=useState(""),[projectKey,setProjectKey]=useState(""),[root,setRoot]=useState("");
 const [cases,setCases]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState(""),[caseId,setCaseId]=useState(""),[result,setResult]=useState("NOT_RUN"),[summary,setSummary]=useState(""),[reference,setReference]=useState(""),[environment,setEnvironment]=useState(""),[revision,setRevision]=useState(""),[reason,setReason]=useState(""),[jobId,setJobId]=useState("");
 const [loading, setLoading] = useState(true);
 const [evidenceOpen, setEvidenceOpen] = useState(false);
 const loadSequence = useRef(0);
 const retry=useRef<{projectId:string;body:Record<string,unknown>;key:string}|null>(null);const stage=data?.stages.find(s=>s.id===stageId)??data?.stages[0];
 async function list(){const v=await request<{projects:ProductionProject[]}>('/api/production/projects');setProjects(v.projects);return v.projects;}
 async function load(id:string) {
   const sequence = ++loadSequence.current;
   const v = await request<Detail>('/api/production/projects/' + id);
   if (sequence !== loadSequence.current) return;
   setData(v);
   setSelected(id);
   setStageId(old => v.stages.some(s => s.id === old) ? old : v.stages[0]?.id ?? "");
 }
 useEffect(() => {
   let active = true;
   const params = new URLSearchParams(window.location.search);
   const initialTab = viewTabs.find(view => view.id === params.get("production-tab"));
   if (initialTab) setTab(initialTab.id);
   request<{ projects: ProductionProject[] }>("/api/production/projects").then(async ({ projects }) => {
     if (!active) return;
     setProjects(projects);
     const initial = projects.find(project => project.id === params.get("production-project")) ?? projects[0];
     if (initial) await load(initial.id);
   }).catch(cause => { if (active) setError(cause.message); })
     .finally(() => { if (active) setLoading(false); });
   return () => { active = false; loadSequence.current++; };
 }, []);
 useEffect(()=>{setEvidenceOpen(false);setCaseId("");setResult("NOT_RUN");setSummary("");setReference("");setEnvironment("");setRevision("");setReason("");setJobId("");setCases(stage?.requiredCases.join(', ')??"");setStart(stage?.plannedStart??"");setEnd(stage?.plannedEnd??"");},[stage?.id,stage?.baselineEpoch]);
 async function create(){setBusy(true);setError("");try{const v=await request<{project:ProductionProject}>('/api/production/projects',{name,key:projectKey,root,stages:defaultStages.map(([key,title],i)=>({key,title,dependsOn:i?[defaultStages[i-1][0]]:[],requiredCases:[]}))});await list();await load(v.project.id);await onDocumentsChanged?.();setCreating(false);setNotice("项目已写入真实数据库；阶段未开始，日期待确认。");}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function send(action:string,extra:Record<string,unknown>={}){if(!data)return;const stageId = action === "adoptPrd" || action === "adoptStatus" ? undefined : stage?.id;const payload={action,stageId,expectedRevision:data.project.revision,...extra};const packet={projectId:data.project.id,body:payload,key:crypto.randomUUID()};retry.current=packet;await submit(packet);}
 async function submit(packet:NonNullable<typeof retry.current>){setBusy(true);setError("");setNotice("");try{await request('/api/production/projects/'+packet.projectId,packet.body,packet.key);retry.current=null;setNotice("事件已提交，正在回读固定文档和甘特记录。");await load(packet.projectId);await list();await onDocumentsChanged?.();setNotice("已回读：阶段、文档版本和原甘特行已同步。");}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const currentEvidence = data?.evidence.filter(item => item.stageId === stage?.id) ?? [];
 const currentRound = currentEvidence.filter(item => item.baselineEpoch === stage?.baselineEpoch);
 const latest = new Map(currentRound.map(item => [item.caseId, item]));
 const passed = stage?.requiredCases.filter(id => latest.get(id)?.result === "PASS").length ?? 0;
 const accepted = data?.stages.filter(item => item.status === "ACCEPTED").length ?? 0;
 const waiting = data?.stages.filter(item => item.status === "AWAITING_REVIEW").length ?? 0;
 const scheduled = data?.rows.filter(row => parseLocalDay(row.data.planned_start)).length ?? 0;
 const canRecord = stage && evidenceStates.includes(stage.status);
 const stageNumber = data && stage ? data.stages.indexOf(stage) + 1 : 0;
 const actualDate = stage?.actualEnd ?? stage?.actualStart;

 function showEvidenceForm(fieldId: string) {
   setEvidenceOpen(true);
   setTab("stages");
   requestAnimationFrame(() => document.getElementById(fieldId)?.focus());
 }

 async function refresh() {
   setError("");
   try {
     const id = selected || (await list())[0]?.id;
     if (id) await load(id);
   } catch (cause) {
     setError((cause as Error).message);
   }
 }

 return (
   <section className="cn-production" aria-label="生产记录中心">
     <header className="cn-production-topbar">
       <ListChecks size={16} aria-hidden="true" />
       <span>生产记录</span>
     </header>
     <div className="cn-production-frame">
       <header className="cn-production-header">
         <h1>{data?.project.name ?? "生产记录"}</h1>
         <div className="cn-production-toolbar">
           {glassAppearance && <button type="button" className="cn-production-button cn-production-glass-toggle"
             aria-label="玻璃质感" aria-pressed={glassAppearance.enabled} title={glassAppearance.enabled ? "关闭玻璃质感" : "开启玻璃质感"}
             onClick={glassAppearance.toggle}><Droplets size={15} aria-hidden="true" /></button>}
           <label className="cn-production-picker">
             <span className="sr-only">选择生产项目</span>
             <select aria-label="选择生产项目" value={selected} disabled={busy || loading || !projects.length}
               onChange={event => {
                 setError(""); setNotice(""); retry.current = null; setBusy(true);
                 void load(event.target.value).catch(cause => setError(cause.message)).finally(() => setBusy(false));
               }}>
               {!projects.length && <option value="">{loading ? "加载项目…" : "尚无项目"}</option>}
               {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
             </select>
           </label>
           <button type="button" className="cn-production-button" aria-expanded={creating} onClick={() => setCreating(!creating)} disabled={busy}>
             <Plus size={15} aria-hidden="true" /> 新建项目
           </button>
         </div>
       </header>

       {error && (
         <div role="alert" className="cn-production-error">
           <p>{error}</p>
           <div className="cn-production-toolbar">
             {retry.current && <button className="cn-production-button" disabled={busy} onClick={() => void submit(retry.current!)}>重试同一事件</button>}
             <button className="cn-production-button" disabled={busy} onClick={() => void refresh()}>刷新并核对</button>
           </div>
           <small>输入仍保留。发生冲突时会等待核对。</small>
         </div>
       )}
       {notice && <p className="cn-production-notice" role="status">{notice}</p>}
       {creating && (
         <form className="cn-production-create cn-production-form" onSubmit={event => { event.preventDefault(); void create(); }}>
           <label>项目名称<input required maxLength={200} value={name} onChange={event => setName(event.target.value)} /></label>
           <label>稳定项目标识<input required maxLength={100} value={projectKey} onChange={event => setProjectKey(event.target.value)} placeholder="例如 clawnote-web" /></label>
           <label>项目根目录<input required maxLength={1000} value={root} onChange={event => setRoot(event.target.value)} placeholder="例如 /repo/apps/web" /></label>
           <p>创建七个未开始的阶段，之后可逐阶段声明用例和排期。</p>
           <button className="cn-production-button" disabled={busy} type="submit">创建并回读</button>
         </form>
       )}

       {!data ? (
         <div className="cn-production-empty" aria-busy={loading}>
           <h2>{loading ? "正在读取生产记录" : error ? "项目加载失败" : "从一个真实项目开始"}</h2>
           {!loading && !error && <p>新建项目后，即可维护阶段、验收证据和计划日期。</p>}
         </div>
       ) : (
         <>
           <div className="cn-production-overview" hidden={tab === "workflows"}>
             <div className="cn-production-progress">
               <p><strong>{accepted}<span>/{data.stages.length}</span></strong> 阶段已验收</p>
               <div className="cn-production-progress-track" aria-hidden="true">
                 {data.stages.map(item => <span key={item.id} data-state={item.status} title={`${item.title} · ${statusLabel[item.status]}`} />)}
               </div>
               <small>{waiting} 待验收 <span>·</span> {scheduled} 已排期</small>
             </div>
             <div className="cn-production-artifacts">
               <span className="cn-production-revision"><History size={14} aria-hidden="true" /> 修订 {data.project.revision}</span>
               {data.documents.map(doc => (
                 <button type="button" className="cn-production-button" key={doc.id} title={doc.title} aria-label={`打开 ${doc.title}`} onClick={() => onOpenDocument(doc.id)}>
                   <FileText size={14} aria-hidden="true" /> {doc.id === data.project.prdId ? "PRD" : "DEV_STATUS"} <ArrowUpRight size={12} aria-hidden="true" />
                 </button>
               ))}
             </div>
           </div>
           {tab !== "workflows" && <ProductionGitPanel key={data.project.id} projectId={data.project.id} root={data.project.root} evidence={currentRound.at(-1)}
             onUseCommit={commit => { setRevision(commit); showEvidenceForm("production-code-revision"); }} />}

           <div className="cn-production-tabs" role="tablist" aria-label="生产记录视图" onKeyDown={event => {
             const index = viewTabs.findIndex(item => item.id === tab);
             const nextIndex = {
               ArrowLeft: (index + viewTabs.length - 1) % viewTabs.length,
               ArrowRight: (index + 1) % viewTabs.length,
               Home: 0,
               End: viewTabs.length - 1,
             }[event.key];
             if (nextIndex === undefined) return;
             event.preventDefault();
             const next = viewTabs[nextIndex].id;
             setTab(next);
             document.getElementById(`production-${next}-tab`)?.focus();
           }}>
             {viewTabs.map(({ id, label, Icon }) => (
               <button type="button" role="tab" key={id} id={`production-${id}-tab`} aria-controls={`production-${id}-panel`}
                 aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => {
                   setTab(id);
                   const url = new URL(window.location.href);
                   url.searchParams.set("production-tab", id);
                   window.history.replaceState(null, "", url);
                 }}>
                 <Icon size={16} aria-hidden="true" />{label} {id === "history" && <small>{data.events.length}</small>}
               </button>
             ))}
           </div>
           <div id="production-workflows-panel" role="tabpanel" aria-labelledby="production-workflows-tab" hidden={tab !== "workflows"}>
             {tab === "workflows" && <ProductionWorkflows key={data.project.id} projectId={data.project.id} primaryDocumentId={data.project.prdId} />}
           </div>
           <div id="production-history-panel" role="tabpanel" aria-labelledby="production-history-tab" hidden={tab !== "history"}>
             {tab === "history" && <ProductionRevisionHistory key={data.project.id} events={data.events} stages={data.stages} evidence={data.evidence} statusLabel={statusLabel} />}
           </div>
           <div id="production-gantt-panel" role="tabpanel" aria-labelledby="production-gantt-tab" hidden={tab !== "gantt"}>
             {tab === "gantt" && <ProductionSchedule key={data.project.id} rows={data.rows} statusLabel={statusLabel} onOpenStage={id => {
               const target = data.stages.find(item => item.rowId === id);
               if (target) {
                 setStageId(target.id);
                 setTab("stages");
                 requestAnimationFrame(() => document.getElementById("production-stage-title")?.focus());
               }
             }} />}
           </div>
           <div id="production-stages-panel" role="tabpanel" aria-labelledby="production-stages-tab" hidden={tab !== "stages"}>
             {tab === "stages" && stage && (
               <div className="cn-production-columns">
                 <nav className="cn-production-stage-nav" aria-label="生产阶段">
                   <h2>项目阶段 <small>{data.stages.length}</small></h2>
                   <ol>
                     {data.stages.map((item, index) => (
                       <li key={item.id}>
                         <button type="button" data-state={item.status} aria-current={item.id === stage.id ? "step" : undefined} onClick={() => setStageId(item.id)}>
                           <span className="cn-production-step-index">{item.status === "ACCEPTED" ? <Check size={14} aria-hidden="true" /> : String(index + 1).padStart(2, "0")}</span>
                           <span className="cn-production-step-label"><strong>{item.title}</strong><small>{statusLabel[item.status]}</small></span>
                         </button>
                       </li>
                     ))}
                   </ol>
                 </nav>
                 <label className="cn-production-mobile-stage">项目阶段
                   <select aria-label="选择生产阶段" value={stage.id} onChange={event => setStageId(event.target.value)}>
                     {data.stages.map(item => <option key={item.id} value={item.id}>{item.title} · {statusLabel[item.status]}</option>)}
                   </select>
                 </label>

                 <article className="cn-production-detail">
                   <header className="cn-production-stage-header">
                     <div>
                       <p className="cn-production-kicker">阶段 {String(stageNumber).padStart(2, "0")} <span>·</span> 基线轮次 {stage.baselineEpoch}</p>
                       <h2 id="production-stage-title" tabIndex={-1}>{stage.title}</h2>
                     </div>
                     <span className="cn-production-badge" data-state={stage.status}>{statusLabel[stage.status]}</span>
                   </header>
                   <dl className="cn-production-stage-facts">
                     <div><dt>本轮验收</dt><dd>{stage.requiredCases.length ? `${passed}/${stage.requiredCases.length} 通过` : "未声明用例"}</dd></div>
                     <div><dt>计划</dt><dd>{stage.plannedStart ? `${stage.plannedStart}${stage.plannedEnd && stage.plannedEnd !== stage.plannedStart ? ` 至 ${stage.plannedEnd}` : ""}` : "未排期"}</dd></div>
                     <div><dt>{stage.actualEnd ? "实际完成" : "实际开始"}</dt><dd>{actualDate ? <time dateTime={actualDate} title={actualDate}>{formatDateTime(actualDate)}</time> : "未开始"}</dd></div>
                   </dl>
                   <div className="cn-production-stage-meta">
                     <span>前置阶段 <strong>{stage.dependsOn.map(id => data.stages.find(item => item.id === id)?.title ?? id).join("、") || "无"}</strong></span>
                     <span title={stage.inputUpdatedAt ? `PRD 更新时间 ${formatDateTime(stage.inputUpdatedAt)}` : undefined}>输入基线 <strong>PRD v{stage.inputVersion}</strong></span>
                     {stage.actualStart && stage.actualEnd && <span>实际开始 <strong>{formatDateTime(stage.actualStart)}</strong></span>}
                   </div>
                   {stage.blockedReason && <p role="status" className="cn-production-error">{stage.blockedReason}</p>}
                   {(["NOT_STARTED", "BLOCKED", "AWAITING_REVIEW"].includes(stage.status)) && (
                     <div className="cn-production-actions">
                       {["NOT_STARTED", "BLOCKED"].includes(stage.status) && <button type="button" className="cn-production-button cn-production-primary" disabled={busy} onClick={() => void send("start")}>开始阶段</button>}
                       {stage.status === "AWAITING_REVIEW" && <button type="button" className="cn-production-button cn-production-primary" disabled={busy} onClick={() => void send("accept")}>验收通过</button>}
                     </div>
                   )}
                   <section className="cn-production-evidence-section" aria-labelledby="production-evidence-title">
                     <header className="cn-production-panel-header">
                       <h3 id="production-evidence-title">验收证据 <small>{currentEvidence.length}</small></h3>
                       {canRecord && <button type="button" className="cn-production-button" disabled={busy} onClick={() => showEvidenceForm("production-case-id")}><Plus size={14} aria-hidden="true" /> 登记证据</button>}
                     </header>
                     {!currentEvidence.length ? <p className="cn-production-evidence-empty">本阶段尚未登记证据。</p> : (
                       <ol className="cn-production-evidence">
                         {currentEvidence.slice().reverse().map(item => (
                           <li key={item.id}>
                             <div className="cn-production-evidence-heading">
                               <strong>{item.caseId}</strong>
                               <span className="cn-production-badge" data-state={item.result}>{evidenceLabel[item.result]}</span>
                               {item.baselineEpoch !== stage.baselineEpoch && <small>历史轮次 {item.baselineEpoch}</small>}
                               <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                             </div>
                             <p>{item.summary}</p>
                             <details>
                               <summary>查看来源 <ChevronDown className="cn-production-chevron" size={13} aria-hidden="true" /></summary>
                               <dl>
                                 <div><dt>基线轮次</dt><dd>{item.baselineEpoch}</dd></div>
                                 <div><dt>证据引用</dt><dd><code>{item.reference}</code></dd></div>
                                 <div><dt>测试环境</dt><dd>{item.environment}</dd></div>
                                 <div><dt>代码版本</dt><dd><code>{item.codeRevision}</code></dd></div>
                               </dl>
                             </details>
                           </li>
                         ))}
                       </ol>
                     )}
                   </section>
                   <div className="cn-production-stage-tools">
                     <details>
                       <summary>计划与验收范围 <ChevronDown className="cn-production-chevron" size={15} aria-hidden="true" /></summary>
                       <form className="cn-production-form" onSubmit={event => {
                         event.preventDefault();
                         void send("configure", { plannedStart: start || null, plannedEnd: end || null, requiredCases: cases.split(",").map(item => item.trim()).filter(Boolean), dependsOn: stage.dependsOn });
                       }}>
                         <label>用例 ID，以英文逗号分隔<input value={cases} onChange={event => setCases(event.target.value)} /></label>
                         <div className="cn-production-inline">
                           <label>计划开始<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
                           <label>计划结束<input type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
                         </div>
                         <button className="cn-production-button" disabled={busy || !["NOT_STARTED", "BLOCKED"].includes(stage.status)}>保存范围与日期</button>
                       </form>
                     </details>
                     <details open={evidenceOpen} onToggle={event => setEvidenceOpen(event.currentTarget.open)}>
                       <summary>证据登记表 <ChevronDown className="cn-production-chevron" size={15} aria-hidden="true" /></summary>
                       <form className="cn-production-form" onSubmit={event => {
                         event.preventDefault();
                         void send("evidence", { caseId, result, summary, reference, environment, codeRevision: revision });
                       }}>
                         <div className="cn-production-inline">
                           <label>用例 ID<input id="production-case-id" required maxLength={200} value={caseId} onChange={event => setCaseId(event.target.value)} /></label>
                           <label>结果<select aria-label="结果" value={result} onChange={event => setResult(event.target.value)}>{Object.entries(evidenceLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                         </div>
                         <label>验收说明<textarea required maxLength={4000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
                         <label>证据引用<input required maxLength={2000} value={reference} onChange={event => setReference(event.target.value)} placeholder="日志、文件 ID 或提交引用" /></label>
                         <div className="cn-production-inline">
                           <label>测试环境<input required maxLength={500} value={environment} onChange={event => setEnvironment(event.target.value)} /></label>
                           <label>代码版本<input id="production-code-revision" required maxLength={200} value={revision} onChange={event => setRevision(event.target.value)} /></label>
                         </div>
                         <button className="cn-production-button cn-production-primary" disabled={busy || !canRecord}>登记证据</button>
                         {!canRecord && <p>阶段处于进行中、待验收、阻塞或失败状态时可登记。</p>}
                       </form>
                     </details>
                     <details>
                       <summary>阻塞、Job 关联与基线核对 <ChevronDown className="cn-production-chevron" size={15} aria-hidden="true" /></summary>
                       <div className="cn-production-form">
                         <label>原因<input value={reason} onChange={event => setReason(event.target.value)} maxLength={2000} /></label>
                         <div className="cn-production-actions">
                           <button className="cn-production-button" disabled={busy || !reason} onClick={() => void send("block", { reason })}>记录阻塞</button>
                           <button className="cn-production-button" disabled={busy || !reason || stage.status !== "ACCEPTED"} onClick={() => void send("reopen", { reason })}>重新打开阶段</button>
                         </div>
                         <label>已存在的授权 AgentJob ID<input value={jobId} onChange={event => setJobId(event.target.value)} /></label>
                         <button className="cn-production-button" disabled={busy || !jobId} onClick={() => void send("linkJob", { jobId })}>关联 Job</button>
                         <p>{data.execution.message}</p>
                         <div className="cn-production-actions">
                           {data.documents.map(doc => <button className="cn-production-button" key={doc.id} disabled={busy || !reason}
                             onClick={() => void send(doc.id === data.project.prdId ? "adoptPrd" : "adoptStatus", { reason, observedUpdatedAt: doc.updatedAt })}>
                             {doc.id === data.project.prdId ? "已核对，采纳 PRD 新基线" : "已核对，更新 DEV_STATUS 受控区"}
                           </button>)}
                         </div>
                       </div>
                     </details>
                   </div>
                 </article>
               </div>
             )}
           </div>
         </>
       )}
     </div>
   </section>
 );
}
