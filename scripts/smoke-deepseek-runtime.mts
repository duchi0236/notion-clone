// End-to-end smoke test for the built-in DeepSeek runtime.
//
//   node --env-file=.env --import tsx scripts/smoke-deepseek-runtime.mts
//
// Creates an isolated user/workspace, points the workspace at a local mock
// OpenAI-compatible server, runs one AgentJob, asserts the resulting audit
// trail + draft, then deletes the user (cascading the workspace).
import assert from "node:assert/strict";
import http from "node:http";
import { prisma } from "@/lib/prisma";
import { executeAgentJob } from "@/lib/openclaw/execute-job";

type ChatBody = {
  model?: string;
  messages?: Array<{ role: string }>;
  tools?: unknown[];
};

function completion(message: Record<string, unknown>, finishReason: string) {
  return {
    id: "chatcmpl-smoke",
    object: "chat.completion",
    model: "mock-chat",
    choices: [{ index: 0, finish_reason: finishReason, message }],
    usage: { prompt_tokens: 10, completion_tokens: 5 },
  };
}

async function startMockServer() {
  const requests: ChatBody[] = [];
  const server = http.createServer((req, res) => {
    if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
      res.writeHead(404).end("not found");
      return;
    }
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      const body = JSON.parse(raw) as ChatBody;
      requests.push(body);
      const toolMessages = (body.messages ?? []).filter((m) => m.role === "tool").length;
      let payload;
      if (toolMessages === 0) {
        payload = completion(
          {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "call_search",
                type: "function",
                function: {
                  name: "search_workspace",
                  arguments: JSON.stringify({ query: "测试项目" }),
                },
              },
            ],
          },
          "tool_calls",
        );
      } else if (toolMessages === 1) {
        payload = completion(
          {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "call_draft",
                type: "function",
                function: {
                  name: "create_document_draft",
                  arguments: JSON.stringify({
                    title: "测试项目草稿",
                    content: "这是由内建 DeepSeek 运行时生成的草稿内容。",
                  }),
                },
              },
            ],
          },
          "tool_calls",
        );
      } else {
        payload = completion(
          { role: "assistant", content: "已搜索工作区，并创建了待确认的文档草稿。" },
          "stop",
        );
      }
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(payload));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, requests, baseUrl: `http://127.0.0.1:${port}` };
}

async function main() {
  const suffix = Date.now();
  const { server, requests, baseUrl } = await startMockServer();
  let userId: string | null = null;

  try {
    const user = await prisma.user.create({
      data: {
        email: `deepseek-smoke-${suffix}@example.local`,
        name: "DeepSeek Runtime Smoke",
      },
    });
    userId = user.id;

    const workspace = await prisma.workspace.create({
      data: {
        name: "DeepSeek Runtime Smoke",
        ownerId: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });

    await prisma.aiConfig.create({
      data: {
        workspaceId: workspace.id,
        provider: "custom",
        model: "mock-chat",
        baseUrl,
        apiKey: "smoke-key",
        temperature: 0,
        maxTokens: 512,
        enabledSkills: ["search", "create", "summarize"],
      },
    });

    const conversation = await prisma.agentConversation.create({
      data: { workspaceId: workspace.id, createdById: user.id, title: "smoke" },
    });

    const job = await prisma.agentJob.create({
      data: {
        workspaceId: workspace.id,
        conversationId: conversation.id,
        requestedById: user.id,
        title: "smoke",
        goal: "找一下测试项目，并写一份草稿。",
        status: "PLANNING",
        authorization: { mode: "tiered", externalTools: false, permanentDelete: false },
      },
    });

    await executeAgentJob(job.id);

    const finished = await prisma.agentJob.findUnique({
      where: { id: job.id },
      include: {
        steps: { orderBy: { sequence: "asc" } },
        messages: { where: { role: "ASSISTANT" } },
      },
    });
    assert.ok(finished, "job should exist");
    // Creating a draft produces a ChangeSet, so the executor parks the job in
    // WAITING_REVIEW instead of COMPLETED (same contract as OpenClaw writes).
    assert.equal(finished.status, "WAITING_REVIEW", `job failed: ${JSON.stringify(finished.error)}`);
    assert.match(String((finished.result as { text?: string } | null)?.text), /草稿/);

    const toolSteps = finished.steps.filter((step) =>
      ["clawnote.search_workspace", "clawnote.create_document_draft"].includes(step.toolName ?? ""),
    );
    assert.deepEqual(
      toolSteps.map((step) => step.toolName),
      ["clawnote.search_workspace", "clawnote.create_document_draft"],
      "expected two audited tool steps",
    );
    assert.ok(toolSteps.every((step) => step.status === "COMPLETED"));

    const draft = await prisma.knowledgeObject.findFirst({
      where: { workspaceId: workspace.id, type: "AI_DRAFT" },
    });
    assert.ok(draft, "draft should be created");
    assert.equal(draft.title, "测试项目草稿");

    const changeSet = await prisma.changeSet.findFirst({
      where: { workspaceId: workspace.id, jobId: job.id },
    });
    assert.ok(changeSet, "draft creation should produce a change set for undo/verification");

    assert.ok(finished.messages.length >= 1, "assistant reply should be stored");
    assert.ok(requests.length >= 3, "model should be called at least three times");
    assert.ok(requests[0].tools?.length, "model should receive tool definitions");

    // Resume path: re-running the same job must not duplicate the draft.
    await prisma.agentJob.update({ where: { id: job.id }, data: { status: "PLANNING" } });
    await executeAgentJob(job.id);
    const draftsAfterResume = await prisma.knowledgeObject.count({
      where: { workspaceId: workspace.id, type: "AI_DRAFT" },
    });
    assert.equal(draftsAfterResume, 1, "resume must reuse the existing draft");

    // Missing-key path: DeepSeek is selected but no key exists. The job must
    // fail once with an actionable message instead of retrying three times.
    const missingKeyWorkspace = await prisma.workspace.create({
      data: {
        name: "DeepSeek Runtime Missing Key",
        ownerId: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    await prisma.aiConfig.create({
      data: {
        workspaceId: missingKeyWorkspace.id,
        provider: "deepseek",
        model: "deepseek-chat",
        apiKey: "",
      },
    });
    const missingKeyJob = await prisma.agentJob.create({
      data: {
        workspaceId: missingKeyWorkspace.id,
        requestedById: user.id,
        title: "missing key",
        goal: "测试缺少 Key",
        status: "PLANNING",
      },
    });
    await executeAgentJob(missingKeyJob.id);
    const failedJob = await prisma.agentJob.findUnique({ where: { id: missingKeyJob.id } });
    assert.ok(failedJob);
    assert.equal(failedJob.status, "FAILED");
    assert.match(
      JSON.stringify(failedJob.error),
      /未配置 deepseek API Key/,
      "missing key should produce an actionable configuration error",
    );

    console.log("PASS deepseek built-in runtime");
    console.log(`  job: ${job.id}`);
    console.log(`  steps: ${finished.steps.length}`);
    console.log(`  model calls: ${requests.length}`);
    console.log(`  draft: ${draft.id}`);
  } finally {
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch((error) => {
        console.error("cleanup failed:", error instanceof Error ? error.message : error);
      });
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main()
  .catch((error) => {
    console.error("FAIL", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
