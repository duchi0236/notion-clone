import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { prisma } from "../../src/lib/prisma";
import { createProductionProject, mutateProductionProject } from "../../src/lib/production-records";
import { createRun, getRun, mutateRun, overview, processOneWorkflow, digest } from "../../src/lib/production-workflows/store";

import { createChange } from "../../src/lib/production-workflows/changes";
import { requirementWorkflow } from "../../src/lib/production-workflows/center-contract";
import { hashAgentToken } from "../../src/lib/agent-auth";
import { GET as agentCatalog, POST as agentLaunch } from "../../src/app/api/agent/v1/production/workflows/route";
import { addChangeLinks, readCenter } from "../../src/lib/production-workflows/center";

const database = new URL(process.env.DATABASE_URL!);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/clawnote_workflow_tests", "This test only targets its dedicated test database");
const folder = await mkdtemp(join(tmpdir(), "clawnote-workflow-test-"));
const adapterFile = join(folder, "tools.mjs");
const source = { title: "Apple", kind: "交互规范", observation: "Search has a labeled input", relevance: "Search feedback" };
await writeFile(adapterFile, `
const adapter = (id, value) => ({ id, label: id, async run() { return structuredClone(value); } });
let testAttempts = 0;
export const adapters = {
  research: adapter("fixture-research", {
    brief: { audience: "Mac users", task: "Find a reference", success: "Search and clear", assumptions: [] },
    sources: ["https://developer.apple.com/design/", "https://www.w3.org/WAI/", "https://milanote.com/"].map(url => ({ ...${JSON.stringify(source)}, url })),
    gaps: []
  }),
  directions: adapter("fixture-directions", {
    options: ["list","split"].map(layout => ({ name: layout, layout, promise: "Find references", palette: ["#ffffff","#2269b9","#272b30"], typography: "System", rationale: "Task priority", tradeoff: "Screen space", sourceIds: ["S1"] })),
    recommendation: "list", rationale: "Task is list search"
  }),
  develop: { id:"fixture-develop", label:"Fixture development", async run() {
    return { checkout:${JSON.stringify(folder)}, base:"a".repeat(40), tree:"b".repeat(64),
      patchFile:"fixture.patch", changes:"M index.html", diff:"fixture diff", summary:"Fixture implementation" };
  }},
  test: { id:"fixture-tests", label:"Fixture tests", async run() {
    testAttempts++;
    return { command:["fixture"], exitCode:testAttempts===1?1:0, output:testAttempts===1?"Search assertion failed":"Search passed", tree:"b".repeat(64) };
  }},
  design: adapter("fixture-design", {
    preview: { title: "References", section: "Collected", action: "Search", items: ["Apple", "W3C", "Milanote"] },
    ui: ["Entry", "Layout", "States"].map(title => ({title, specification: "Labeled local search with empty state"})),
    motion: ["Search", "Clear"].map(action => ({action, feedback:"Count", transition:"120ms opacity", reducedMotion:"Immediate"})),
    acceptance: ["Search Apple", "Clear all", "Recover empty state"], gaps: []
  })
};
export const preferred = { research:"fixture-research", directions:"fixture-directions", design:"fixture-design", develop:"fixture-develop", test:"fixture-tests" };
`);
process.env.WORKFLOW_ADAPTERS_FILE = adapterFile;
let fixture: { workspaceId: string; actorId: string; projectId: string; documentId: string };
test.before(async () => {
  await prisma.knowledgeObject.deleteMany({ where: { type: "production.workflow.run.v1" } });
  const user = await prisma.user.create({ data: { email: "workflow-" + Date.now() + "@example.invalid" } });
  const workspace = await prisma.workspace.create({ data: { name: "Workflow isolated test", ownerId: user.id } });
  const { project } = await createProductionProject(workspace.id, user.id, {
    key: "test", name: "Workflow test", root: folder,
    stages: [{ key: "design", title: "Design", dependsOn: [], requiredCases: [] }],
  });
  fixture = { workspaceId: workspace.id, actorId: user.id, projectId: project.id, documentId: project.prdId };
});
const body = () => ({ documentId: fixture.documentId, task: "Search references", style: "Simple Mac", materialTypes: "Official guidelines", manualDirection: true });
const create = (key: string, extra = {}) => createRun(fixture.workspaceId, fixture.projectId, fixture.actorId, { ...body(), ...extra }, key);
const mutate = (run: { id: string; revision: number }, value: object, key: string) => mutateRun(fixture.workspaceId, fixture.projectId, fixture.actorId, run.id, { revision: run.revision, ...value }, key);

test("one content retains multiple real persisted runs and retries are idempotent", async () => {
  const a = await create("round-a");
  const same = await create("round-a");
  const b = await create("round-b");
  assert.equal(a.id, same.id);
  assert.notEqual(a.id, b.id);
  await assert.rejects(create("round-a", { task: "Changed" }), /同一请求/);
  const data = await overview(fixture.workspaceId, fixture.projectId, fixture.documentId);
  assert.equal(data.runs.length, 2);
  assert.equal(data.runs.every(run => run.documentId === fixture.documentId), true);
});

test("rejects cross-workspace, cross-project and AI-disabled content", async () => {
  const run = await create("scopes");
  await assert.rejects(getRun("other-space", fixture.projectId, run.id), /运行不存在/);
  await assert.rejects(getRun(fixture.workspaceId, "other-project", run.id), /运行不存在/);
  await prisma.document.update({ where: { id: fixture.documentId }, data: { agentReadable: false } });
  await assert.rejects(create("blocked"), /尚未允许/);
  await prisma.document.update({ where: { id: fixture.documentId }, data: { agentReadable: true } });
});

test("atomically claims a queued run, preserves sources, waits for explicit direction", async () => {
  const first = (await overview(fixture.workspaceId, fixture.projectId)).runs.at(-1)!;
  await Promise.all([processOneWorkflow(), processOneWorkflow()]);
  const run = await getRun(fixture.workspaceId, fixture.projectId, first.id);
  assert.equal(run.status, "direction");
  assert.equal(run.sources?.length, 3);
  assert.equal(run.events.filter(event => event.text === "正在使用 fixture-research").length, 1);
  assert.equal(Boolean(run.design), false);
  await assert.rejects(mutate(run, { action: "approve", specHash: "wrong" }, "bad-approval"), /没有待确认/);
});

test("chooses a direction with a reason, pins completed tools and validates revisions", async () => {
  const first = (await overview(fixture.workspaceId, fixture.projectId)).runs.at(-1)!;
  let run = await getRun(fixture.workspaceId, fixture.projectId, first.id);
  await assert.rejects(mutate(run, { action: "tool", step: "research", toolId: "fixture-research" }, "completed-tool"), /已完成/);
  await assert.rejects(mutate({ ...run, revision: 0 }, { action: "direction", name: "list", reason: "Task" }, "stale"), /已更新/);
  run = await mutate(run, { action: "direction", name: "list", reason: "List is fastest to scan" }, "select");
  assert.equal(run.status, "queued");
  // Drain earlier queued fixture rounds before resuming this one.
  for (let index = 0; index < 8 && run.status !== "approval"; index++) {
    await processOneWorkflow();
    run = await getRun(fixture.workspaceId, fixture.projectId, first.id);
  }
  assert.equal(run.status, "approval");
  assert.equal(run.selection?.reason, "List is fastest to scan");
  assert.equal(run.design!.motion.every(motion => Boolean(motion.reducedMotion)), true);
  assert.equal(Boolean(run.development), false);
  await assert.rejects(mutate(run, { action: "approve", specHash: "wrong" }, "wrong-spec"), /规格版本/);
  await assert.rejects(mutate(run, { action: "approve", specHash: digest(run.design) }, "unregistered-repo"), /注册仓库/);
  await assert.rejects(mutate(run, { action: "accept", verdict: "pass", environment: "Mac", evidence: "None" }, "early-accept"), /真实测试/);
});

test("automatic direction is recorded and still waits for specification approval", async () => {
  const created = await create("auto", { manualDirection: false, tools: { organize: "visual-references-first" } });
  let run = await getRun(fixture.workspaceId, fixture.projectId, created.id);
  for (let index = 0; index < 10 && run.status === "queued"; index++) {
    await processOneWorkflow();
    run = await getRun(fixture.workspaceId, fixture.projectId, created.id);
  }
  assert.equal(run.status, "approval");
  assert.match(run.selection!.by, /AI/);
  assert.equal(run.toolIds.organize, "visual-references-first");
  const reread = await getRun(fixture.workspaceId, fixture.projectId, run.id);
  assert.equal(reread.sources![0].url.startsWith("https://"), true);
});


test("specification hashes are stable across JSON object key ordering", () => {
  assert.equal(digest({a: 1, b: {x: 2, y: 3}}), digest({b: {y: 3, x: 2}, a: 1}));
});

test("revision history is retained and testing repairs once before awaiting acceptance", async () => {
  const created = await create("delivery", { manualDirection: false });
  await processOneWorkflow();
  let run = await getRun(fixture.workspaceId, fixture.projectId, created.id);
  const config = join(folder, "projects.json");
  await writeFile(config, JSON.stringify({ [fixture.projectId]: { repo: folder, tests: [["node", "--test"]] } }));
  process.env.WORKFLOW_PROJECTS_FILE = config;
  const updatedDesign = { ...run.design!, gaps: ["Confirm with user"] };
  run = await mutate(run, { action: "spec", design: updatedDesign, reason: "Clarify evidence" }, "revise");
  assert.equal(run.specHistory!.length, 1);
  assert.deepEqual(run.design!.gaps, ["Confirm with user"]);
  run = await mutate(run, { action: "approve", specHash: digest(run.design) }, "approve");
  assert.equal(run.approved!.hashVersion, 2);
  await processOneWorkflow();
  run = await getRun(fixture.workspaceId, fixture.projectId, created.id);
  assert.equal(run.status, "acceptance");
  assert.equal(run.test!.exitCode, 0);
  assert.equal(run.deliveryAttempts!.length, 1);
  assert.equal(run.deliveryAttempts![0].test!.exitCode, 1);
  assert.match(run.deliveryAttempts![0].test!.output, /failed/);
  assert.equal(run.acceptance, undefined);
  assert.equal(run.events.filter(event => event.text.includes("Codex 将依据反馈修复一次")).length, 1);
  delete process.env.WORKFLOW_PROJECTS_FILE;
});

test("an expired worker lease becomes recoverable failure without replaying a code write", async () => {
  const run = await create("expired");
  await prisma.knowledgeObject.update({ where: { id: run.id }, data: { properties: {
    ...run, status: "running", leaseUntil: "2020-01-01T00:00:00.000Z", step: "develop",
  }}});
  await processOneWorkflow();
  const after = await getRun(fixture.workspaceId, fixture.projectId, run.id);
  assert.equal(after.status, "failed");
  assert.match(after.error!, /中断/);
  assert.equal(after.development, undefined);
});

test("center preserves legacy receipts and spec revisions while adding links across runs", async () => {
  const first = (await readCenter(fixture.workspaceId, {})).changes.find(item => item.before && item.after)!;
  assert.ok(first.after?.includes("Confirm with user"));
  const project = await createProductionProject(fixture.workspaceId, fixture.actorId, {
    key:"related", name:"Related workflow", root:folder,
    stages:[{ key:"research",title:"Research",dependsOn:[],requiredCases:[] }],
  });
  const { receipt } = await mutateProductionProject(fixture.workspaceId, fixture.actorId, project.project.id, {
    action:"start",stageId:project.project.stageIds[0],expectedRevision:1,
  },"center-legacy");
  const related = await createRun(fixture.workspaceId, project.project.id, fixture.actorId, {
    ...body(),documentId:project.project.prdId,tools:{develop:"codex-worktree"},
  },"center-target");
  const links = [{runId:related.id,step:"develop"},{runId:first.runId!,step:"accept"}];
  await Promise.all([
    addChangeLinks(fixture.workspaceId, fixture.actorId, first.id, [links[0]]),
    addChangeLinks(fixture.workspaceId, fixture.actorId, first.id, [links[1]]),
  ]);
  await addChangeLinks(fixture.workspaceId, fixture.actorId, first.id, links);
  const data = await readCenter(fixture.workspaceId,{ selected:first.id });
  const change = data.changes.find(item => item.id === first.id)!;
  assert.equal(change.before,first.before);
  assert.equal(change.after,first.after);
  assert.equal(change.links.length,3);
  assert.ok(change.links.some(link => link.app === "Codex" && link.projectId === project.project.id && link.step === "develop"));
  assert.ok(data.changes.some(item => item.production?.revision === receipt.revision));
  assert.ok((await readCenter(fixture.workspaceId,{ app:"Codex",query:"Clarify evidence" })).changes.some(item => item.id === first.id));
  await assert.rejects(addChangeLinks("foreign-workspace",fixture.actorId,first.id,links),/运行不存在/);
  await assert.rejects(addChangeLinks(fixture.workspaceId,fixture.actorId,first.id,[{runId:related.id,step:"fake"}]),/有效/);
});

test("a change retains its original input and previous change across multiple workflow runs", async () => {
  const input = { projectId:fixture.projectId, documentId:fixture.documentId, title:"Change title", reason:"Why", goal:"What and how to verify" };
  const original = await prisma.document.findUniqueOrThrow({where:{id:fixture.documentId}});
  const first = await createChange(fixture.workspaceId,fixture.actorId,input,"change-one");
  assert.equal((await createChange(fixture.workspaceId,fixture.actorId,input,"change-one")).id, first.id);
  await assert.rejects(createChange(fixture.workspaceId,fixture.actorId,{...input,reason:"different"},"change-one"), /另一条变更/);
  await prisma.document.update({where:{id:fixture.documentId},data:{contentText:"Updated after the change"}});
  try {
    const second = await createChange(fixture.workspaceId,fixture.actorId,{...input,title:"Follow-up"},"change-two");
    assert.equal(second.parentId, first.id);
    const scope = { changeId:first.id, workflowId:requirementWorkflow.id, tools:{develop:"codex-worktree"} };
    await assert.rejects(create("wrong-mode",{...scope,workflowId:"unknown"}), /已注册/);
    const runA = await create("bound-a",scope);
    const runB = await create("bound-b",{...scope,manualDirection:false});
    assert.equal(runA.documentUpdatedAt, first.documentVersion);
    assert.equal(runB.inputContent, original.contentText);
    assert.deepEqual(runB.productionChange?.workflow,requirementWorkflow);
    const entry = (await readCenter(fixture.workspaceId,{selected:first.id})).changes.find(change => change.id === first.id)!;
    assert.deepEqual(new Set(entry.executions?.map(run => run.id)),new Set([runA.id,runB.id]));
    assert.ok(entry.links.some(link => link.step === "develop" && link.app === "Codex"));
    assert.equal(Object.hasOwn(entry.intent!,"baseline"),false);
  const onlyChanges = await readCenter(fixture.workspaceId,{changesOnly:true,selected:first.id});
  assert.ok(onlyChanges.changes.some(change => change.id === first.id));
  assert.ok(onlyChanges.changes.some(change => change.production));
  assert.ok(onlyChanges.changes.every(change => !change.id.includes(":event:")));
  } finally {
    await prisma.document.update({where:{id:fixture.documentId},data:{contentText:original.contentText}});
  }
});

test("DSH workflow launch requires a dedicated project grant and remains an idempotent, queued start", async () => {
  const { workspaceId, actorId, projectId, documentId } = fixture;
  await prisma.workspaceMember.create({data:{workspaceId,userId:actorId,role:"OWNER"}});
  const change = await createChange(workspaceId,actorId,{projectId,documentId,title:"DSH test change",reason:"Open a workflow",goal:"Use a scoped token"},"agent-test");
  const token = "dsh-fixture-" + workspaceId;
  await prisma.apiToken.create({data:{name:"DSH fixture",workspaceId,userId:actorId,delegatedByUserId:actorId,
    scopes:["production:run"],projectIds:[projectId],agentId:"dsh-clawnote",tokenHash:hashAgentToken(token)}});
  const route = "http://localhost/api/agent/v1/production/workflows";
  const headers = { "Content-Type":"application/json", authorization:"Bearer " + token };
  const launch = (params:object, auth = headers) => agentLaunch(new Request(route,{
    method:"POST",headers:auth,body:JSON.stringify({projectId,changeId:change.id,mode:"manual",requestId:"fixture-request",...params}),
  }));
  assert.equal((await launch({},{"Content-Type":"application/json",authorization:""})).status,401);
  assert.equal((await launch({projectId:"different-project"})).status,403);
  assert.equal((await launch({mode:"unknown"})).status,400);
  const catalog = await agentCatalog(new Request(route,{headers}));
  assert.equal(catalog.status,200);
  const catalogData = await catalog.json();
  assert.deepEqual(catalogData.projects.map((project: {id:string}) => project.id),[projectId]);
  assert.ok(catalogData.changes.some((item: {id:string}) => item.id === change.id));
  const first = await launch({});
  assert.equal(first.status,202);
  const { run } = await first.json();
  const replay = await launch({});
  assert.equal((await replay.json()).run.id,run.id);
  assert.equal((await launch({mode:"automatic"})).status,409);
  assert.equal(run.status,"queued");
  assert.equal(run.changeId,change.id);
  assert.equal((await getRun(workspaceId,projectId,run.id)).manualDirection,true);
  assert.equal(Object.hasOwn(run,"inputContent"),false);
});

test.after(async () => {
  await prisma.$disconnect();
  await rm(folder, { recursive: true, force: true });
});
