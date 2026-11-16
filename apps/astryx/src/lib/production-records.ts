import { createHash, randomUUID } from "node:crypto";
import type { KnowledgeObject, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appendDocumentVersion, lockDocument, syncDocumentIndex, writeDocumentInTransaction } from "@/lib/document-history";

type Tx = Prisma.TransactionClient;
export type StageStatus = "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "AWAITING_REVIEW" | "ACCEPTED" | "FAILED" | "CANCELLED";
export type EvidenceResult = "PASS" | "FAIL" | "BLOCKED" | "NOT_RUN";
export type ProductionStage = {
  id: string; projectId: string; key: string; title: string; status: StageStatus; dependsOn: string[];
  plannedStart: string | null; plannedEnd: string | null; actualStart: string | null; actualEnd: string | null;
  requiredCases: string[]; baselineEpoch: number; inputDocumentId: string; inputUpdatedAt: string; inputVersion: number;
  blockedReason: string | null; jobIds: string[]; rowId: string; projectionHash: string;
};
export type ProductionProject = {
  id: string; key: string; root: string; name: string; revision: number; stageIds: string[];
  prdId: string; statusId: string; prdUpdatedAt: string; statusUpdatedAt: string; baseId: string; tableId: string;
};
export type ProductionEvidence = {
  id: string; projectId: string; stageId: string; caseId: string; result: EvidenceResult; summary: string; reference: string;
  environment: string; codeRevision: string; baselineEpoch: number; actor: string; createdAt: string;
};
const reviewedStageFields = [
  "status", "baselineEpoch", "inputVersion", "inputUpdatedAt", "plannedStart", "plannedEnd",
  "actualStart", "actualEnd", "requiredCases", "dependsOn", "blockedReason", "jobIds",
] as const;
type ReviewedStageField = typeof reviewedStageFields[number];
type StageChange = {
  stageId: string;
  fields: { field: ReviewedStageField; before: ProductionStage[ReviewedStageField]; after: ProductionStage[ReviewedStageField] }[];
};
export type ProductionEvent = {
  id: string;
  action: string;
  status: string;
  stageId?: string | null;
  revision?: number;
  createdAt: string;
  message?: string;
  changes?: StageChange[];
  reason?: string;
  evidenceId?: string;
};
const PROJECT = "PRODUCTION_PROJECT", STAGE = "PRODUCTION_STAGE", EVIDENCE = "PRODUCTION_EVIDENCE", EVENT = "PRODUCTION_EVENT", ATTEMPT = "PRODUCTION_ATTEMPT";
const START = "<!-- CLAWNOTE_PRODUCTION_START -->", END = "<!-- CLAWNOTE_PRODUCTION_END -->";
export class ProductionError extends Error { constructor(message: string, public status = 400, public code = "INVALID_PRODUCTION_INPUT") { super(message); } }
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canonical((v as Record<string, unknown>)[k])).join(",")}}` : JSON.stringify(v);
const hash = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex");
const stable = (kind: string, ...parts: string[]) => `prod_${kind}_${hash(parts).slice(0, 40)}`;
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
function text(v: unknown, name: string, max = 200) { if (typeof v !== "string" || !v.trim() || v.length > max) throw new ProductionError(`${name}不能为空且最多${max}字符`); return v.trim(); }
function list(v: unknown, name: string, max = 100): string[] { if (!Array.isArray(v) || v.length > max) throw new ProductionError(`${name}无效`); const a = v.map(x => text(x, name)); if (new Set(a).size !== a.length) throw new ProductionError(`${name}含重复值`); return a; }
function date(v: unknown): string | null { if (v === null || v === "" || v === undefined) return null; if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(new Date(v + "T00:00:00Z").getTime()) || new Date(v + "T00:00:00Z").toISOString().slice(0,10) !== v) throw new ProductionError("日期必须为真实YYYY-MM-DD"); return v; }
function dates(a: unknown, b: unknown) { const start = date(a), end = date(b); if (end && (!start || end < start)) throw new ProductionError("结束日期不能早于开始日期，且需要开始日期"); return { plannedStart: start, plannedEnd: end }; }
function props<T>(row: KnowledgeObject): T { return row.properties as T; }
async function object<T>(tx: Tx, workspaceId: string, id: string, type: string) { const row = await tx.knowledgeObject.findFirst({ where: { id, workspaceId, type } }); if (!row) throw new ProductionError("生产资源不存在或不属于此工作空间", 404, "RESOURCE_NOT_FOUND"); return props<T>(row); }
async function put(tx: Tx, workspaceId: string, type: string, id: string, title: string, value: unknown) { return tx.knowledgeObject.upsert({ where: { id }, create: { id, type, workspaceId, title, properties: json(value) }, update: { title, properties: json(value) } }); }
async function locked<T>(id: string, work: (tx: Tx) => Promise<T>) { return prisma.$transaction(async tx => { await lockDocument(tx, `production:${id}`); return work(tx); }, { maxWait: 10000, timeout: 20000 }); }
function checkGraph(stages: ProductionStage[]) { const map = new Map(stages.map(s => [s.id,s])); const visiting = new Set<string>(), done = new Set<string>(); function visit(id: string) { if (visiting.has(id)) throw new ProductionError("阶段依赖不能成环"); if (done.has(id)) return; const s = map.get(id); if (!s) throw new ProductionError("前置阶段不存在"); visiting.add(id); s.dependsOn.forEach(visit); visiting.delete(id); done.add(id); } stages.forEach(s => visit(s.id)); }
function latestEvidence(stage: ProductionStage, evidence: ProductionEvidence[]) { const latest = new Map<string,ProductionEvidence>(); for (const e of evidence) if (e.stageId === stage.id && e.baselineEpoch === stage.baselineEpoch) latest.set(e.caseId,e); return latest; }
export function evidenceGate(stage: ProductionStage, evidence: ProductionEvidence[]) { const latest = latestEvidence(stage,evidence); return { passed: stage.requiredCases.filter(id => latest.get(id)?.result === "PASS").length, total: stage.requiredCases.length, satisfied: stage.requiredCases.length > 0 && stage.requiredCases.every(id => latest.get(id)?.result === "PASS") && !Array.from(latest.values()).some(e => e.result === "FAIL" || e.result === "BLOCKED") }; }
function projection(s: ProductionStage, evidence: ProductionEvidence[]) { const gate = evidenceGate(s,evidence); return { title:s.title, project_id:s.projectId, stage_id:s.id, status:s.status, planned_start:s.plannedStart, planned_end:s.plannedEnd, actual_start:s.actualStart, actual_end:s.actualEnd, dependencies:s.dependsOn.join(", "), evidence:`${gate.passed}/${gate.total}`, blocked_reason:s.blockedReason || "" }; }
function managed(stages: ProductionStage[], evidence: ProductionEvidence[]) { return `${START}<h1>DEV_STATUS</h1><p>阶段与验收记录；证据为人工登记，外部来源未自动核验。</p><ul>${stages.map(s => { const g = evidenceGate(s,evidence); return `<li><strong>${escape(s.title)}</strong> · ${s.status} · 验收 ${g.passed}/${g.total} · 计划 ${s.plannedStart ?? "待确认"} → ${s.plannedEnd ?? "待确认"}${s.blockedReason ? " · 阻塞：" + escape(s.blockedReason) : ""}</li>`; }).join("")}</ul>${END}`; }
function replaceManaged(html: string, content: string) { const a = html.indexOf(START), b = html.indexOf(END); if (a < 0 || b < a || html.indexOf(START,a+1) >= 0 || html.indexOf(END,b+1) >= 0) throw new ProductionError("DEV_STATUS受控区标记缺失或重复，请先人工核对",409,"STATUS_REGION_CONFLICT"); return html.slice(0,a) + content + html.slice(b+END.length); }
const field = (id: string, name: string, type = "text", primary = false) => ({id,name,type,primary});
const schema = [field("title","阶段","text",true),field("status","状态"),field("planned_start","计划开始","date"),field("planned_end","计划结束","date"),field("actual_start","实际开始","date"),field("actual_end","实际完成","date"),field("dependencies","前置阶段"),field("evidence","本轮验收"),field("blocked_reason","阻塞原因"),field("project_id","项目ID"),field("stage_id","阶段ID")];
export async function createProductionProject(workspaceId: string, actor: string, body: Record<string,unknown>) {
  const key = text(body.key,"项目标识",100), root = text(body.root,"项目根目录",1000), name = text(body.name,"项目名称",200);
  const id = stable("project",workspaceId,key);
  if (!Array.isArray(body.stages) || !body.stages.length || body.stages.length > 50) throw new ProductionError("需要1至50个真实阶段");
  const rawStages = body.stages;
  if (rawStages.some(v => !v || typeof v !== "object" || Array.isArray(v))) throw new ProductionError("阶段必须为对象");
  const keys = rawStages.map(v => text((v as Record<string,unknown>).key,"阶段标识",100)); if (new Set(keys).size !== keys.length) throw new ProductionError("阶段标识重复");
  return locked(id, async tx => {
    const existing = await tx.knowledgeObject.findFirst({where:{id,workspaceId,type:PROJECT}});
    if (existing) { const p = props<ProductionProject>(existing); if (p.root !== root) throw new ProductionError("同项目标识已绑定其他根目录；请使用独立项目标识",409,"PROJECT_ROOT_CONFLICT"); return {project:p,replayed:true}; }
    const prdId = stable("prd",id), statusId = stable("status",id), baseId = stable("base",id), tableId = stable("table",id);
    const stages: ProductionStage[] = rawStages.map((v,i) => { const raw = v as Record<string,unknown>; return {id:stable("stage",id,keys[i]),projectId:id,key:keys[i],title:text(raw.title,"阶段名称"),status:"NOT_STARTED",dependsOn:list(raw.dependsOn ?? [],"前置阶段",50).map(k => { if (!keys.includes(k)) throw new ProductionError("前置阶段不存在"); return stable("stage",id,k); }), ...dates(raw.plannedStart,raw.plannedEnd), actualStart:null,actualEnd:null,requiredCases:list(raw.requiredCases ?? [],"验收用例"),baselineEpoch:1,inputDocumentId:prdId,inputUpdatedAt:"",inputVersion:1,blockedReason:null,jobIds:[],rowId:stable("row",id,keys[i]),projectionHash:""}; });
    checkGraph(stages);
    const html = typeof body.prdHtml === "string" && body.prdHtml.length <= 100000 ? body.prdHtml : `<h1>${escape(name)} · PRD</h1><p>请在此维护已确认需求、边界与验收。当前没有自动生成的需求或AI结果。</p>`;
    const prd = await tx.document.create({data:{id:prdId,workspaceId,createdById:actor,title:`${name} · PRD`,contentHtml:html,contentText:html.replace(/<[^>]*>/g," "),contentJson:{type:"doc",content:[{type:"html",html}]},agentWritable:false}});
    await appendDocumentVersion(tx,prd,actor,"production-project-create"); await syncDocumentIndex(tx,prd);
    stages.forEach(s => {s.inputUpdatedAt=prd.updatedAt.toISOString();});
    const statusHtml = managed(stages,[]);
    const statusDoc = await tx.document.create({data:{id:statusId,workspaceId,createdById:actor,title:`${name} · DEV_STATUS`,contentHtml:statusHtml,contentText:statusHtml.replace(/<[^>]*>/g," "),contentJson:{type:"doc",content:[{type:"html",html:statusHtml}]},agentWritable:false}});
    await appendDocumentVersion(tx,statusDoc,actor,"production-project-create"); await syncDocumentIndex(tx,statusDoc);
    await tx.bitableBase.create({data:{id:baseId,workspaceId,name:`${name} · 生产记录`}});
    await tx.collection.create({data:{id:tableId,workspaceId,baseId,name:"生产阶段",schema:json(schema),views:[{id:"production-grid",name:"阶段记录",type:"grid"},{id:"production-gantt",name:"计划甘特",type:"gantt",ganttStartFieldId:"planned_start",ganttEndFieldId:"planned_end"}]}});
    for (const s of stages) {const data=projection(s,[]);await tx.collectionRow.create({data:{id:s.rowId,collectionId:tableId,data:json(data),sortIndex:stages.indexOf(s),createdBy:actor}});s.projectionHash=hash(data);await put(tx,workspaceId,STAGE,s.id,s.title,s);}
    const project:ProductionProject={id,key,root,name,revision:1,stageIds:stages.map(s=>s.id),prdId,statusId,prdUpdatedAt:prd.updatedAt.toISOString(),statusUpdatedAt:statusDoc.updatedAt.toISOString(),baseId,tableId};
    await put(tx,workspaceId,PROJECT,id,name,project);return {project,replayed:false};
  });
}
export async function listProductionProjects(workspaceId:string) {return (await prisma.knowledgeObject.findMany({where:{workspaceId,type:PROJECT},orderBy:{createdAt:"desc"}})).map(props<ProductionProject>);}
export function getProductionProjectMetadata(workspaceId: string, id: string) {
  return object<ProductionProject>(prisma, workspaceId, id, PROJECT);
}
async function detail(tx:Tx,workspaceId:string,id:string) {const project=await object<ProductionProject>(tx,workspaceId,id,PROJECT);const stages=await Promise.all(project.stageIds.map(s=>object<ProductionStage>(tx,workspaceId,s,STAGE)));const objects=await tx.knowledgeObject.findMany({where:{workspaceId,type:{in:[EVIDENCE,EVENT,ATTEMPT]}},orderBy:[{createdAt:"asc"},{id:"asc"}]});const evidence=objects.filter(o=>o.type===EVIDENCE).map(props<ProductionEvidence>).filter(e=>e.projectId===id);const events=objects.filter(o=>o.type!==EVIDENCE).map(o=>({id:o.id,createdAt:o.createdAt,...o.properties as object})).filter(e=>(e as {projectId?:string}).projectId===id);const documents=await tx.document.findMany({where:{workspaceId,id:{in:[project.prdId,project.statusId]}},select:{id:true,title:true,updatedAt:true}});const rows=await tx.collectionRow.findMany({where:{collectionId:project.tableId},orderBy:{sortIndex:"asc"}});return {project,stages,evidence,events,documents,rows,schema,execution:{enabled:false,message:"此入口仅记录阶段和证据；未配置Gateway/Worker/模型，不会执行AI任务。"}};}
export function getProductionProject(workspaceId:string,id:string) {return prisma.$transaction(tx=>detail(tx,workspaceId,id),{isolationLevel:"RepeatableRead"});}
export async function mutateProductionProject(workspaceId:string,actor:string,id:string,body:Record<string,unknown>,requestKey:string) {
  const key=text(requestKey,"事件幂等标识",200),eventId=stable("event",workspaceId,id,key),payloadHash=hash(body);
  try {return await locked(id,async tx=>{
    const project=await object<ProductionProject>(tx,workspaceId,id,PROJECT);
    const old=await tx.knowledgeObject.findFirst({where:{id:eventId,workspaceId,type:EVENT}});if(old){const receipt=old.properties as {payloadHash:string};if(receipt.payloadHash!==payloadHash)throw new ProductionError("幂等标识已用于其他内容",409,"IDEMPOTENCY_CONFLICT");return {replayed:true,receipt:old.properties};}
    if(body.expectedRevision!==project.revision)throw new ProductionError("项目已更新，请刷新后核对再提交；本地输入保留",409,"PROJECT_CONFLICT");
    const loaded=await detail(tx,workspaceId,id),stages=loaded.stages,evidence=loaded.evidence;
    for(const docId of [project.prdId,project.statusId].sort())await lockDocument(tx,docId);
    const prd=await tx.document.findFirst({where:{id:project.prdId,workspaceId}}),statusDoc=await tx.document.findFirst({where:{id:project.statusId,workspaceId}});if(!prd||!statusDoc||prd.isArchived||statusDoc.isArchived)throw new ProductionError("固定文档缺失，请人工核对",409,"ARTIFACT_MISSING");
    const action=text(body.action,"操作");
    if(prd.updatedAt.toISOString()!==project.prdUpdatedAt&&action!=="adoptPrd")throw new ProductionError("PRD已人工修改；请核对并采纳新基线",409,"PRD_CONFLICT");
    if(statusDoc.updatedAt.toISOString()!==project.statusUpdatedAt&&action!=="adoptStatus")throw new ProductionError("DEV_STATUS已人工修改；请核对后更新受控区",409,"STATUS_CONFLICT");
    const projectAction = action === "adoptPrd" || action === "adoptStatus";
    const stage = projectAction ? undefined : stages.find(s => s.id === body.stageId);
    if (!projectAction && !stage) throw new ProductionError("阶段不存在",404,"STAGE_NOT_FOUND");
    const beforeStages = new Map(stages.map(item => [item.id, structuredClone(item)]));
    let evidenceId: string | undefined;
    if(stage){
      if(action==="configure"){
        if(stage.status!=="NOT_STARTED"&&stage.status!=="BLOCKED")throw new ProductionError("只能调整未开始或阻塞阶段；先明确重新打开",409,"STAGE_STATE_CONFLICT");
        Object.assign(stage,dates(body.plannedStart,body.plannedEnd));stage.requiredCases=list(body.requiredCases,"验收用例");stage.dependsOn=list(body.dependsOn,"前置阶段",50);stage.baselineEpoch++;checkGraph(stages);
      }else if(action==="start"){
        if(!["NOT_STARTED","BLOCKED"].includes(stage.status))throw new ProductionError("阶段当前不能开始",409,"STAGE_STATE_CONFLICT");
        if(stage.dependsOn.some(dep=>stages.find(s=>s.id===dep)?.status!=="ACCEPTED"))throw new ProductionError("前置阶段尚未验收通过",409,"DEPENDENCY_BLOCKED");
        stage.status="IN_PROGRESS";stage.actualStart??=new Date().toISOString();stage.blockedReason=null;
      }else if(action==="block"){
        if(stage.status==="ACCEPTED")throw new ProductionError("已验收阶段需先明确重新打开",409,"STAGE_STATE_CONFLICT");stage.status="BLOCKED";stage.blockedReason=text(body.reason,"阻塞原因",2000);
      }else if(action==="evidence"){
        if(!["IN_PROGRESS","AWAITING_REVIEW","BLOCKED","FAILED"].includes(stage.status))throw new ProductionError("先开始阶段再登记证据",409,"STAGE_STATE_CONFLICT");
        const result=text(body.result,"验收结果") as EvidenceResult;if(!["PASS","FAIL","BLOCKED","NOT_RUN"].includes(result))throw new ProductionError("验收结果无效");
        const e:ProductionEvidence={id:stable("evidence",eventId),projectId:id,stageId:stage.id,caseId:text(body.caseId,"用例ID"),result,summary:text(body.summary,"验收说明",4000),reference:text(body.reference,"证据引用",2000),environment:text(body.environment,"环境",500),codeRevision:text(body.codeRevision,"代码版本",200),baselineEpoch:stage.baselineEpoch,actor,createdAt:new Date().toISOString()};
        evidenceId = e.id;
        evidence.push(e);await put(tx,workspaceId,EVIDENCE,e.id,`${e.caseId} ${result}`,e);
        stage.status=result==="FAIL"?"FAILED":result==="BLOCKED"?"BLOCKED":"AWAITING_REVIEW";stage.blockedReason=result==="FAIL"||result==="BLOCKED"?e.summary:null;
      }else if(action==="linkJob"){
        const jobId=text(body.jobId,"AgentJob ID"),job=await tx.agentJob.findFirst({where:{id:jobId,workspaceId}});const auth=job?.authorization as Record<string,unknown>|undefined;
        if(!job||auth?.productionProjectId!==id||auth?.productionStageId!==stage.id)throw new ProductionError("Job不存在或没有匹配的项目/阶段授权标记",409,"JOB_LINK_CONFLICT");
        if(!stage.jobIds.includes(jobId))stage.jobIds.push(jobId);
      }else if(action==="accept"){
        if(stage.status!=="AWAITING_REVIEW"||stage.blockedReason||!evidenceGate(stage,evidence).satisfied)throw new ProductionError("本轮声明用例未全部通过，或仍有失败/阻塞",409,"EVIDENCE_GATE_BLOCKED");
        if(stage.dependsOn.some(dep=>stages.find(s=>s.id===dep)?.status!=="ACCEPTED"))throw new ProductionError("前置阶段尚未通过",409,"DEPENDENCY_BLOCKED");
        if(stage.inputUpdatedAt!==project.prdUpdatedAt)throw new ProductionError("阶段输入基线已过期，请重新采纳",409,"INPUT_BASELINE_CONFLICT");
        const jobs=await tx.agentJob.findMany({where:{id:{in:stage.jobIds},workspaceId}});if(jobs.some(j=>{const auth=j.authorization as Record<string,unknown>;return auth.productionProjectId!==id||auth.productionStageId!==stage.id;}))throw new ProductionError("关联Job的项目/阶段授权标记已改变",409,"JOB_LINK_CONFLICT");if(jobs.length!==stage.jobIds.length||jobs.some(j=>j.status!=="COMPLETED"))throw new ProductionError("关联Job尚未真实完成",409,"JOB_NOT_COMPLETED");
        stage.status="ACCEPTED";stage.actualEnd=new Date().toISOString();
      }else if(action==="reopen"){
        if(stage.status!=="ACCEPTED")throw new ProductionError("仅已验收阶段需要重新打开",409,"STAGE_STATE_CONFLICT");text(body.reason,"重新打开原因",2000);
        if(stages.some(s=>s.dependsOn.includes(stage.id)&&s.status!=="NOT_STARTED"))throw new ProductionError("下游阶段已开始，请先人工裁决依赖影响",409,"DOWNSTREAM_ACTIVE");
        stage.status="IN_PROGRESS";stage.actualEnd=null;stage.baselineEpoch++;stage.blockedReason=null;
      }else throw new ProductionError("不支持的阶段操作");
    }else if(action==="adoptPrd"){
      text(body.reason,"采纳基线原因",2000);if(body.observedUpdatedAt!==prd.updatedAt.toISOString())throw new ProductionError("PRD再次变化，请重新核对",409,"PRD_CONFLICT");
      const version=await appendDocumentVersion(tx,prd,actor,"production-adopt-prd");project.prdUpdatedAt=prd.updatedAt.toISOString();
      for(const s of stages){s.inputUpdatedAt=project.prdUpdatedAt;s.inputVersion=version.version;s.baselineEpoch++;if(s.status==="ACCEPTED")s.status="AWAITING_REVIEW";s.actualEnd=null;}
    }else if(action==="adoptStatus"){
      text(body.reason,"更新受控区原因",2000);if(body.observedUpdatedAt!==statusDoc.updatedAt.toISOString())throw new ProductionError("DEV_STATUS再次变化，请重新核对",409,"STATUS_CONFLICT");
      await appendDocumentVersion(tx,statusDoc,actor,"production-before-status-reconcile");project.statusUpdatedAt=statusDoc.updatedAt.toISOString();
    }else throw new ProductionError("不支持的项目操作");
    for(const s of stages){
      await tx.$queryRawUnsafe('SELECT id FROM "CollectionRow" WHERE id=$1 FOR UPDATE',s.rowId);
      const row=await tx.collectionRow.findFirst({where:{id:s.rowId,collectionId:project.tableId}});if(!row||hash(row.data)!==s.projectionHash)throw new ProductionError("甘特投影行已人工修改或缺失；保留修改，等待人工裁决",409,"PROJECTION_CONFLICT");
      const data=projection(s,evidence);if(hash(data)!==s.projectionHash){await tx.collectionRow.update({where:{id:s.rowId},data:{data:json(data),version:{increment:1},updatedBy:actor}});await tx.rowRevision.create({data:{rowId:s.rowId,author:actor,diff:json({production:{from:row.data,to:data}})}});s.projectionHash=hash(data);}
      await put(tx,workspaceId,STAGE,s.id,s.title,s);
    }
    const updated=await writeDocumentInTransaction(tx,project.statusId,workspaceId,actor,{contentHtml:replaceManaged(statusDoc.contentHtml,managed(stages,evidence)),expectedUpdatedAt:project.statusUpdatedAt,reason:`production-${action}`});project.statusUpdatedAt=updated.document.updatedAt.toISOString();project.revision++;
    await put(tx,workspaceId,PROJECT,id,project.name,project);
    const changes: StageChange[] = [];
    for (const item of stages) {
      const before = beforeStages.get(item.id)!;
      const fields = reviewedStageFields
        .filter(field => canonical(before[field]) !== canonical(item[field]))
        .map(field => ({ field, before: before[field], after: item[field] }));
      if (fields.length) changes.push({ stageId: item.id, fields });
    }
    const reason = action === "adoptPrd" || action === "adoptStatus" || action === "reopen"
      ? (body.reason as string).trim()
      : undefined;
    const receipt={projectId:id,action,stageId:stage?.id??null,payloadHash,actor,status:"APPLIED",revision:project.revision,prdId:project.prdId,statusId:project.statusId,rowId:stage?.rowId??null,createdAt:new Date().toISOString(),changes,evidenceId,reason};
    await put(tx,workspaceId,EVENT,eventId,action,receipt);return {replayed:false,receipt};
  });}catch(error){
    // A lost commit acknowledgement must be resolved from its durable receipt before reporting failure.
    const applied=await prisma.knowledgeObject.findFirst({where:{id:eventId,workspaceId,type:EVENT}}).catch(()=>null);
    if(applied&&(applied.properties as {payloadHash:string}).payloadHash===payloadHash)return {replayed:true,receipt:applied.properties};
    if(error instanceof ProductionError){const exists=await prisma.knowledgeObject.findFirst({where:{id,workspaceId,type:PROJECT}});if(exists)await prisma.knowledgeObject.create({data:{id:stable("attempt",randomUUID()),workspaceId,type:ATTEMPT,title:error.code,properties:json({projectId:id,eventId,action:body.action,stageId:body.stageId??null,status:"PENDING_REVIEW",code:error.code,message:error.message,actor,createdAt:new Date().toISOString()})}});throw error;}
    throw new ProductionError("操作未确认提交，请使用同一事件标识重试并回读；不要创建替代项目",503,"COMMIT_UNCONFIRMED");
  }
}
