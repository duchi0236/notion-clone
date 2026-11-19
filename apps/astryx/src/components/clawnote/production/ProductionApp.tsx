"use client";
import { UIButton,UIInput,UISelect,UITextarea } from '@/components/clawnote/ui/controls';
import type { ProductionEvent,ProductionEvidence,ProductionProject,ProductionStage } from "@/lib/production-records";
import { formatDateTime } from "@/lib/utils";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { HStack,VStack } from "@astryxdesign/core/Stack";
import { Tab,TabList } from "@astryxdesign/core/TabList";
import { Heading,Text } from "@astryxdesign/core/Text";
import { ArrowUpRight,CalendarDays,Check,FileText,History,ListChecks,Plus,Route } from "lucide-react";
import { useEffect,useRef,useState } from "react";
import { parseLocalDay } from "../bitable/gantt-layout";
import type { Row } from "../bitable/types";
import { DevelopmentTrail } from "./DevelopmentTrail";
import { ProductionGitPanel } from "./ProductionGitPanel";
import { ProductionRevisionHistory } from "./ProductionRevisionHistory";
import { ProductionSchedule } from "./ProductionSchedule";

type Detail = { project:ProductionProject; stages:ProductionStage[]; evidence:ProductionEvidence[]; documents:{id:string;title:string;updatedAt:string}[]; rows:Row[]; events:ProductionEvent[];execution:{message:string} };
const statusLabel:Record<string,string>={NOT_STARTED:"未开始",IN_PROGRESS:"进行中",BLOCKED:"阻塞",AWAITING_REVIEW:"待验收",ACCEPTED:"已验收",FAILED:"失败",CANCELLED:"已取消"};
const evidenceLabel: Record<ProductionEvidence["result"], string> = { PASS: "通过", FAIL: "失败", BLOCKED: "阻塞", NOT_RUN: "未运行" };
const evidenceStates = ["IN_PROGRESS", "AWAITING_REVIEW", "BLOCKED", "FAILED"];
const viewTabs = [
  { id: "trail", label: "开发过程", Icon: Route },
  { id: "stages", label: "阶段与证据", Icon: ListChecks },
  { id: "gantt", label: "计划甘特", Icon: CalendarDays },
  { id: "history", label: "修订历史", Icon: History },
] as const;
const defaultStages=[['requirements','需求与范围'],['research','研究与证据'],['prd','PRD与行为契约'],['design','设计与实现准备'],['development','开发与Agent执行'],['verification','验证与人工验收'],['delivery','交付与回顾']];
async function request<T>(url:string,body?:unknown,key?:string):Promise<T>{const r=await fetch(url,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json",...(key?{"Idempotency-Key":key}:{})}:undefined,body:body?JSON.stringify(body):undefined});const value=await r.json();if(!r.ok)throw Error(value.error||`请求失败(${r.status})`);return value;}
export function ProductionApp({onOpenDocument,onDocumentsChanged}:{onOpenDocument:(id:string)=>void;onDocumentsChanged?:()=>Promise<void>}){
 const [projects,setProjects]=useState<ProductionProject[]>([]),[data,setData]=useState<Detail|null>(null),[selected,setSelected]=useState(""),[stageId,setStageId]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[creating,setCreating]=useState(false),[tab,setTab]=useState<'trail'|'stages'|'gantt'|'history'>('trail');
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
   request<{ projects: ProductionProject[] }>("/api/production/projects").then(async ({ projects }) => {
     if (!active) return;
     setProjects(projects);
     const saved = window.localStorage.getItem("clawnote:production-project");
     const preferred = projects.find(item => item.id === saved) ?? projects.find(item => item.name === "ClawNote") ?? projects[0];
     if (preferred) await load(preferred.id);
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
    <HStack as="header" gap={2} vAlign="center" className="cn-module-topbar">
      <HStack gap={2} vAlign="center" className="cn-module-heading"><ListChecks size={16} /><Text type="label" weight="medium">生产记录</Text></HStack>
    </HStack>
    <div className="cn-production-frame">
      <HStack as="header" gap={4} vAlign="center" justify="between" wrap="wrap" className="cn-production-header">
        <Heading level={1}>{data?.project.name ?? "生产记录"}</Heading>
        <HStack gap={2} vAlign="center" wrap="wrap" className="cn-production-toolbar">
           {projects.length > 1 && <label className="cn-production-picker">
             <span className="sr-only">选择生产项目</span>
             <UISelect aria-label="选择生产项目" value={selected} disabled={busy || loading || !projects.length}
               onChange={event => {
                 setError(""); setNotice(""); retry.current = null; setBusy(true);
                 try { window.localStorage.setItem("clawnote:production-project", event.target.value); } catch { /* 记不住时，下次仍打开 ClawNote。 */ }
                 void load(event.target.value).catch(cause => setError(cause.message)).finally(() => setBusy(false));
               }}>
               {!projects.length && <option value="">{loading ? "加载项目…" : "尚无项目"}</option>}
               {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
             </UISelect>
           </label>}
           <UIButton type="button" className="cn-production-button" aria-expanded={creating} onClick={() => setCreating(!creating)} disabled={busy}>
             <Plus size={15} aria-hidden="true" /> 新建项目
          </UIButton>
        </HStack>
      </HStack>

      {error && (
        <VStack role="alert" gap={2} className="cn-production-error">
          <Text>{error}</Text>
          <HStack gap={2} vAlign="center" wrap="wrap" className="cn-production-toolbar">
            {retry.current && <UIButton className="cn-production-button" disabled={busy} onClick={() => void submit(retry.current!)}>重试同一事件</UIButton>}
            <UIButton className="cn-production-button" disabled={busy} onClick={() => void refresh()}>刷新并核对</UIButton>
          </HStack>
          <Text type="supporting">输入仍保留。发生冲突时会等待核对。</Text>
        </VStack>
      )}
      {notice && <Text className="cn-production-notice" role="status">{notice}</Text>}
       {creating && (
         <form className="cn-production-create cn-production-form" onSubmit={event => { event.preventDefault(); void create(); }}>
           <label>项目名称<UIInput required maxLength={200} value={name} onChange={event => setName(event.target.value)} /></label>
           <label>稳定项目标识<UIInput required maxLength={100} value={projectKey} onChange={event => setProjectKey(event.target.value)} placeholder="例如 clawnote-web" /></label>
           <label>项目根目录<UIInput required maxLength={1000} value={root} onChange={event => setRoot(event.target.value)} placeholder="例如 /repo/apps/web" /></label>
           <Text type="supporting">创建七个未开始的阶段，之后可逐阶段声明用例和排期。</Text>
           <UIButton className="cn-production-button" disabled={busy} type="submit">创建并回读</UIButton>
         </form>
       )}

       {!data ? (
         <>
           {!loading && <DevelopmentTrail project={null} />}
          <VStack gap={2} className="cn-production-empty" aria-busy={loading}>
            <Heading level={2}>{loading ? "正在读取生产记录" : error ? "项目加载失败" : "从一个真实项目开始"}</Heading>
            {!loading && !error && <Text type="large" color="secondary">新建项目后，即可维护阶段、验收证据和计划日期。开发过程按项目分别记录。</Text>}
          </VStack>
         </>
       ) : (
         <>
           {tab !== "trail" && <div className="cn-production-overview">
             <div className="cn-production-progress">
               <p><strong>{accepted}/{data.stages.length}</strong> 阶段已验收 <span>· {waiting} 待验收 · {scheduled} 已排期</span></p>
               <div className="cn-production-progress-track" aria-hidden="true">
                 {data.stages.map(item => <span key={item.id} data-state={item.status} title={`${item.title} · ${statusLabel[item.status]}`} />)}
               </div>
             </div>
             <div className="cn-production-artifacts">
               <span className="cn-production-revision"><History size={14} aria-hidden="true" /> 修订 {data.project.revision}</span>
               {data.documents.map(doc => (
                 <UIButton type="button" className="cn-production-button" key={doc.id} title={doc.title} aria-label={`打开 ${doc.title}`} onClick={() => onOpenDocument(doc.id)}>
                   <FileText size={14} aria-hidden="true" /> {doc.id === data.project.prdId ? "PRD" : "DEV_STATUS"} <ArrowUpRight size={12} aria-hidden="true" />
                 </UIButton>
               ))}
             </div>
           </div>}
           <TabList role="tablist" className="cn-production-tabs" aria-label="生产记录视图" value={tab} onChange={value=>setTab(value as typeof tab)}>
             {viewTabs.map(({id,label,Icon})=><Tab key={id} value={id} id={`production-${id}-tab`} panelId={`production-${id}-panel`} label={label} icon={<Icon size={16}/>} endContent={id === "history" ? <small>{data.events.length}</small> : undefined}/>)}
           </TabList>
           <div id="production-trail-panel" role="tabpanel" aria-labelledby="production-trail-tab" hidden={tab !== "trail"}>
             {tab === "trail" && <DevelopmentTrail key={data.project.id} project={data.project} />}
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
                   <Heading level={2}>项目阶段 <Text type="supporting">{data.stages.length}</Text></Heading>
                   <ol>
                     {data.stages.map((item, index) => (
                       <li key={item.id}>
                         <UIButton type="button" data-state={item.status} aria-current={item.id === stage.id ? "step" : undefined} onClick={() => setStageId(item.id)}>
                           <span className="cn-production-step-index">{item.status === "ACCEPTED" ? <Check size={14} aria-hidden="true" /> : String(index + 1).padStart(2, "0")}</span>
                           <span className="cn-production-step-label"><strong>{item.title}</strong><small>{statusLabel[item.status]}</small></span>
                         </UIButton>
                       </li>
                     ))}
                   </ol>
                 </nav>
                 <label className="cn-production-mobile-stage">项目阶段
                   <UISelect aria-label="选择生产阶段" value={stage.id} onChange={event => setStageId(event.target.value)}>
                     {data.stages.map(item => <option key={item.id} value={item.id}>{item.title} · {statusLabel[item.status]}</option>)}
                   </UISelect>
                 </label>

                 <article className="cn-production-detail">
                   <header className="cn-production-stage-header">
                      <VStack gap={1}>
                       <Text type="supporting" className="cn-production-kicker">阶段 {String(stageNumber).padStart(2, "0")} · 基线轮次 {stage.baselineEpoch}</Text>
                       <Heading level={2} id="production-stage-title" tabIndex={-1}>{stage.title}</Heading>
                     </VStack>
                     <div className="cn-production-stage-state">
                       <span className="cn-production-badge" data-state={stage.status}>{statusLabel[stage.status]}</span>
                       {["NOT_STARTED", "BLOCKED"].includes(stage.status) && <UIButton type="button" className="cn-production-button cn-production-primary" disabled={busy} onClick={() => void send("start")}>开始阶段</UIButton>}
                       {stage.status === "AWAITING_REVIEW" && <UIButton type="button" className="cn-production-button cn-production-primary" disabled={busy} onClick={() => void send("accept")}>验收通过</UIButton>}
                     </div>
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
                   <section className="cn-production-evidence-section" aria-labelledby="production-evidence-title">
                     <header className="cn-production-panel-header">
                       <Heading level={3} id="production-evidence-title">验收证据 <Text type="supporting">{currentEvidence.length}</Text></Heading>
                       {canRecord && <UIButton type="button" className="cn-production-button" disabled={busy} onClick={() => showEvidenceForm("production-case-id")}><Plus size={14} aria-hidden="true" /> 登记证据</UIButton>}
                     </header>
                     {!currentEvidence.length ? <Text type="supporting" className="cn-production-evidence-empty">本阶段尚未登记证据。</Text> : (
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
                             <Collapsible defaultIsOpen={false} trigger={<span className="cn-disclosure-label">查看来源 </span>}>
                               <dl>
                                 <div><dt>基线轮次</dt><dd>{item.baselineEpoch}</dd></div>
                                 <div><dt>证据引用</dt><dd><code>{item.reference}</code></dd></div>
                                 <div><dt>测试环境</dt><dd>{item.environment}</dd></div>
                                 <div><dt>代码版本</dt><dd><code>{item.codeRevision}</code></dd></div>
                               </dl>
                             </Collapsible>
                           </li>
                         ))}
                       </ol>
                     )}
                   </section>
                   <div className="cn-production-stage-tools">
                     <Collapsible defaultIsOpen={false} trigger={<span className="cn-disclosure-label">计划与验收范围 </span>}>
                       <form className="cn-production-form" onSubmit={event => {
                         event.preventDefault();
                         void send("configure", { plannedStart: start || null, plannedEnd: end || null, requiredCases: cases.split(",").map(item => item.trim()).filter(Boolean), dependsOn: stage.dependsOn });
                       }}>
                         <label>用例 ID，以英文逗号分隔<UIInput value={cases} onChange={event => setCases(event.target.value)} /></label>
                         <div className="cn-production-inline">
                           <label>计划开始<UIInput type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
                           <label>计划结束<UIInput type="date" value={end} onChange={event => setEnd(event.target.value)} /></label>
                         </div>
                         <UIButton type="submit" className="cn-production-button" disabled={busy || !["NOT_STARTED", "BLOCKED"].includes(stage.status)}>保存范围与日期</UIButton>
                       </form>
                     </Collapsible>
                     <Collapsible defaultIsOpen={false} isOpen={evidenceOpen} onOpenChange={setEvidenceOpen} trigger="证据登记表">
                       <form className="cn-production-form" onSubmit={event => {
                         event.preventDefault();
                         void send("evidence", { caseId, result, summary, reference, environment, codeRevision: revision });
                       }}>
                         <div className="cn-production-inline">
                           <label>用例 ID<UIInput id="production-case-id" required maxLength={200} value={caseId} onChange={event => setCaseId(event.target.value)} /></label>
                           <label>结果<UISelect aria-label="结果" value={result} onChange={event => setResult(event.target.value)}>{Object.entries(evidenceLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</UISelect></label>
                         </div>
                         <label>验收说明<UITextarea required maxLength={4000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
                         <label>证据引用<UIInput required maxLength={2000} value={reference} onChange={event => setReference(event.target.value)} placeholder="日志、文件 ID 或提交引用" /></label>
                         <div className="cn-production-inline">
                           <label>测试环境<UIInput required maxLength={500} value={environment} onChange={event => setEnvironment(event.target.value)} /></label>
                           <label>代码版本<UIInput id="production-code-revision" required maxLength={200} value={revision} onChange={event => setRevision(event.target.value)} /></label>
                         </div>
                         <UIButton type="submit" className="cn-production-button cn-production-primary" disabled={busy || !canRecord}>登记证据</UIButton>
                         {!canRecord && <p>阶段处于进行中、待验收、阻塞或失败状态时可登记。</p>}
                       </form>
                     </Collapsible>
                     <ProductionGitPanel key={data.project.id} projectId={data.project.id} root={data.project.root} evidence={currentRound.at(-1)}
                       onUseCommit={commit => { setRevision(commit); showEvidenceForm("production-code-revision"); }} />
                     <Collapsible defaultIsOpen={false} trigger={<span className="cn-disclosure-label">阻塞、Job 关联与基线核对 </span>}>
                       <div className="cn-production-form">
                         <label>原因<UIInput value={reason} onChange={event => setReason(event.target.value)} maxLength={2000} /></label>
                         <div className="cn-production-actions">
                           <UIButton className="cn-production-button" disabled={busy || !reason} onClick={() => void send("block", { reason })}>记录阻塞</UIButton>
                           <UIButton className="cn-production-button" disabled={busy || !reason || stage.status !== "ACCEPTED"} onClick={() => void send("reopen", { reason })}>重新打开阶段</UIButton>
                         </div>
                         <label>已存在的授权 AgentJob ID<UIInput value={jobId} onChange={event => setJobId(event.target.value)} /></label>
                         <UIButton className="cn-production-button" disabled={busy || !jobId} onClick={() => void send("linkJob", { jobId })}>关联 Job</UIButton>
                         <p>{data.execution.message}</p>
                         <div className="cn-production-actions">
                           {data.documents.map(doc => <UIButton className="cn-production-button" key={doc.id} disabled={busy || !reason}
                             onClick={() => void send(doc.id === data.project.prdId ? "adoptPrd" : "adoptStatus", { reason, observedUpdatedAt: doc.updatedAt })}>
                             {doc.id === data.project.prdId ? "已核对，采纳 PRD 新基线" : "已核对，更新 DEV_STATUS 受控区"}
                           </UIButton>)}
                         </div>
                       </div>
                     </Collapsible>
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
