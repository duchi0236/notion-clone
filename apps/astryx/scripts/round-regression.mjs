// 只操作名为「【测试】开发过程回归」的项目。不碰正式的 ClawNote 记录。
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";

const api = process.env.CLAWNOTE_API ?? "http://127.0.0.1:32182";
const token = readFileSync(new URL("../.round-token", import.meta.url), "utf8").trim();
const results = [];
function record(name, ok, detail = "") { results.push({ name, ok, detail }); console.log(`${ok ? "通过" : "失败"}  ${name}${detail ? "  " + detail : ""}`); }

async function call(url, { method = "GET", body, key, auth = false } = {}) {
  const response = await fetch(api + url, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(key ? { "Idempotency-Key": key } : {}), ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await response.json().catch(() => ({}));
  return { status: response.status, value };
}

const listed = await call("/api/production/projects", { auth: true });
const project = listed.value.projects?.find(item => item.name === "【测试】开发过程回归");
if (!project) { record("找到测试项目", false); process.exit(1); }
record("找到测试项目", true);
const id = project.id;

const opened = await call(`/api/production/projects/${id}/rounds`, { method: "POST", auth: true, key: "regression-open", body: { title: "回归一轮", ask: { text: "确认记录、表态和失败都留得住。", quoted: true }, repoRoot: "/tmp/clawnote-rounds-regression" } });
record("开一轮", opened.status === 201, String(opened.status));
const roundId = opened.value.round?.id;
const replay = await call(`/api/production/projects/${id}/rounds`, { method: "POST", auth: true, key: "regression-open", body: { title: "回归一轮", ask: { text: "确认记录、表态和失败都留得住。", quoted: true }, repoRoot: "/tmp/clawnote-rounds-regression" } });
record("同一请求重放不写第二次", replay.status === 200 && replay.value.replayed === true);

let revision = opened.value.round.revision;
async function act(action, extra, key) {
  const result = await call(`/api/production/projects/${id}/rounds/${roundId}`, { method: "POST", auth: true, key, body: { action, expectedRevision: revision, ...extra } });
  if (result.value.round) revision = result.value.round.revision;
  return result;
}
const passed = await act("check", { kind: "test", result: "FAIL", command: "node -e process.exit(1)", exitCode: 1, durationMs: 20, origin: "script" }, "regression-fail");
const again = await act("check", { kind: "test", result: "PASS", command: "node -e process.exit(0)", exitCode: 0, durationMs: 15, origin: "script" }, "regression-pass");
record("失败和通过都留下", passed.status === 200 && again.status === 200);

function png(red) {
  const image = new PNG({ width: 32, height: 24 });
  for (let i = 0; i < image.data.length; i += 4) { image.data[i] = red; image.data[i + 1] = 20; image.data[i + 2] = 20; image.data[i + 3] = 255; }
  image.data[0] = red ? 0 : 255;
  return PNG.sync.write(image).toString("base64");
}
const before = await act("shot", { page: "回归", side: "before", viewport: "1440x900", theme: "light", imageBase64: png(0), imageWidth: 32, imageHeight: 24 }, "regression-before");
const after = await act("shot", { page: "回归", side: "after", viewport: "1440x900", theme: "light", imageBase64: png(255), imageWidth: 32, imageHeight: 24, regions: [{ x: 0, y: 0, width: 24, height: 24 }] }, "regression-after");
record("截图写入", before.status === 200 && after.status === 200);
const closed = await act("close", { changed: ["把失败记录留了下来"], remaining: [] }, "regression-close");
record("结束本轮", closed.status === 200 && closed.value.round.status === "CLOSED");

const denied = await call(`/api/production/projects/${id}/rounds/${roundId}/decision`, { method: "POST", auth: true, key: "regression-token-decision", body: { verdict: "ACCEPT", expectedRevision: revision } });
record("令牌不能表态", denied.status === 403, denied.value.code || String(denied.status));
const accepted = await call(`/api/production/projects/${id}/rounds/${roundId}/decision`, { method: "POST", key: "regression-user-decision", body: { verdict: "ACCEPT", note: "回归通过", expectedRevision: revision } });
record("登录用户可以表态", accepted.status === 200, String(accepted.status));
if (accepted.value.round) revision = accepted.value.round.revision;
const conflict = await call(`/api/production/projects/${id}/rounds/${roundId}/decision`, { method: "POST", key: "regression-conflict", body: { verdict: "REVISE", expectedRevision: revision - 1 } });
record("修订号冲突被拒绝", conflict.status === 409, conflict.value.code || "");

const detail = await call(`/api/production/projects/${id}/rounds/${roundId}`, { auth: true });
const checks = detail.value.checks ?? [];
record("失败记录还在", checks.some(item => item.result === "FAIL") && checks.some(item => item.result === "PASS"));
const shotUrl = detail.value.shots?.find(item => item.side === "after")?.url;
const image = shotUrl ? await fetch(api + shotUrl) : null;
record("截图文件能打开", image?.status === 200 && image.headers.get("content-type") === "image/png");

const stream = await fetch(`${api}/api/production/projects/${id}/rounds/stream`);
const reader = stream.body.getReader();
const decoder = new TextDecoder();
let highest = 0;
async function readSequence(deadline) {
  let buffered = "";
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    let timer;
    const chunk = await Promise.race([
      reader.read(),
      new Promise(resolve => { timer = setTimeout(() => resolve({ done: true, value: undefined }), remaining); }),
    ]);
    clearTimeout(timer);
    if (!chunk || chunk.done) break;
    buffered += decoder.decode(chunk.value);
    for (const match of buffered.matchAll(/"sequence":(\d+)/g)) highest = Math.max(highest, Number(match[1]));
  }
}
await readSequence(Date.now() + 1500);
const beforeSequence = highest;
const live = await act("check", { kind: "manual", result: "NOT_RUN", note: "推送", origin: "person" }, "regression-live");
await readSequence(Date.now() + 4000);
reader.cancel().catch(() => undefined);
record("四秒内收到推送", live.status === 200 && highest > beforeSequence, `序号 ${beforeSequence} → ${highest}`);

const full = await call(`/api/production/projects/${id}`);
let stageRevision = full.value.project.revision;
const stage = full.value.stages[0];
async function stageAct(action, extra, key) {
  const result = await call(`/api/production/projects/${id}`, { method: "POST", key, body: { action, stageId: stage.id, expectedRevision: stageRevision, ...extra } });
  if (result.value.receipt?.revision) stageRevision = result.value.receipt.revision;
  return result;
}
const configured = await stageAct("configure", { plannedStart: "2026-11-17", plannedEnd: "2026-11-18", requiredCases: ["smoke"], dependsOn: [] }, "regression-configure");
const started = await stageAct("start", {}, "regression-start");
const failedEvidence = await stageAct("evidence", { caseId: "smoke", result: "FAIL", summary: "先失败一次", reference: "回归", environment: "本机", codeRevision: "无" }, "regression-evidence-fail");
const passedEvidence = await stageAct("evidence", { caseId: "smoke", result: "PASS", summary: "随后通过", reference: "回归", environment: "本机", codeRevision: "无" }, "regression-evidence-pass");
const acceptedStage = await stageAct("accept", {}, "regression-accept");
const reopened = await stageAct("reopen", { reason: "回归重新打开" }, "regression-reopen");
const blocked = await stageAct("block", { reason: "回归阻塞" }, "regression-block");
const linked = await stageAct("linkJob", { jobId: "missing-job" }, "regression-link");
record("阶段配置、开始、证据、验收、重开、阻塞", [configured, started, failedEvidence, passedEvidence, acceptedStage, reopened, blocked].every(item => item.status === 200), [configured, started, failedEvidence, passedEvidence, acceptedStage, reopened, blocked].map(item => item.status).join("/"));
record("没有真实任务时拒绝关联", linked.status === 409, linked.value.code || "");

const prd = await call(`/api/documents/${full.value.project.prdId}`);
const prdHtml = `${prd.value.document.contentHtml}<p>回归补了一句。</p>`;
const saved = await call(`/api/documents/${full.value.project.prdId}`, { method: "PUT", body: { contentHtml: prdHtml, expectedUpdatedAt: prd.value.document.updatedAt } });
const adopted = await call(`/api/production/projects/${id}`, { method: "POST", key: "regression-adopt-prd", body: { action: "adoptPrd", expectedRevision: stageRevision, reason: "回归采纳", observedUpdatedAt: saved.value.document?.updatedAt } });
if (adopted.value.receipt?.revision) stageRevision = adopted.value.receipt.revision;
record("采纳 PRD 基线", adopted.status === 200, adopted.value.error || "");
const statusDoc = await call(`/api/documents/${full.value.project.statusId}`);
const statusSaved = await call(`/api/documents/${full.value.project.statusId}`, { method: "PUT", body: { contentHtml: `${statusDoc.value.document.contentHtml}<p>回归。</p>`, expectedUpdatedAt: statusDoc.value.document.updatedAt } });
const adoptedStatus = await call(`/api/production/projects/${id}`, { method: "POST", key: "regression-adopt-status", body: { action: "adoptStatus", expectedRevision: stageRevision, reason: "回归更新受控区", observedUpdatedAt: statusSaved.value.document?.updatedAt } });
record("更新 DEV_STATUS 受控区", adoptedStatus.status === 200, adoptedStatus.value.error || "");

const failed = results.filter(item => !item.ok);
console.log(failed.length ? `失败 ${failed.length} 项` : "全部通过");
process.exit(failed.length ? 1 : 0);
