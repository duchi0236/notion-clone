import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from "../src/lib/crypto/secrets.ts";
import {
  chatCompletion,
  normalizeBaseUrl,
  parseToolArguments,
  type ChatCompletionResult,
} from "../src/lib/ai/openai-compatible.ts";
import { runToolLoop } from "../src/lib/agent/loop.ts";

test("secret encryption round-trips and never stores plaintext", () => {
  const plain = "sk-deepseek-test-123456";
  const encrypted = encryptSecret(plain);
  assert.ok(isEncryptedSecret(encrypted));
  assert.ok(!encrypted.includes(plain));
  assert.equal(decryptSecret(encrypted), plain);
  // Idempotent: re-encrypting a stored value must not double-wrap it.
  assert.equal(encryptSecret(encrypted), encrypted);
});

test("legacy plaintext keys remain readable", () => {
  assert.equal(decryptSecret("sk-legacy-plaintext"), "sk-legacy-plaintext");
  assert.equal(decryptSecret(""), "");
});

test("tampered ciphertext decrypts to empty instead of throwing", () => {
  const encrypted = encryptSecret("sk-secret");
  const tampered = encrypted.slice(0, -4) + "AAAA";
  assert.equal(decryptSecret(tampered), "");
});

test("base URL normalization accepts /v1 and full endpoint forms", () => {
  assert.equal(normalizeBaseUrl("https://api.deepseek.com/"), "https://api.deepseek.com");
  assert.equal(normalizeBaseUrl("https://api.openai.com/v1/"), "https://api.openai.com/v1");
  assert.equal(
    normalizeBaseUrl("https://api.deepseek.com/chat/completions"),
    "https://api.deepseek.com",
  );
});

test("tool arguments parse strictly", () => {
  assert.deepEqual(parseToolArguments('{"query":"周会"}'), { query: "周会" });
  assert.deepEqual(parseToolArguments(""), {});
  assert.throws(() => parseToolArguments("{not json"), /JSON/);
  assert.throws(() => parseToolArguments("[1,2]"), /JSON 对象/);
});

test("chat completion sends tools and parses tool calls", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedBody: Record<string, unknown> = {};
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(url);
    capturedBody = JSON.parse(String(init?.body ?? "{}"));
    return new Response(
      JSON.stringify({
        model: "deepseek-chat",
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              content: null,
              tool_calls: [
                {
                  id: "call_1",
                  type: "function",
                  function: { name: "search_workspace", arguments: '{"query":"项目"}' },
                },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const result = await chatCompletion(
      {
        id: "deepseek",
        baseUrl: "https://api.deepseek.com/",
        apiKey: "sk-test",
        model: "deepseek-chat",
        temperature: 0.7,
        maxTokens: 512,
      },
      [{ role: "user", content: "搜索项目" }],
      [
        {
          type: "function",
          function: {
            name: "search_workspace",
            description: "search",
            parameters: { type: "object", properties: {} },
          },
        },
      ],
    );

    assert.equal(capturedUrl, "https://api.deepseek.com/chat/completions");
    assert.equal(capturedBody.model, "deepseek-chat");
    assert.equal(capturedBody.tool_choice, "auto");
    assert.ok(Array.isArray(capturedBody.tools));
    assert.equal(result.toolCalls.length, 1);
    assert.equal(result.toolCalls[0].function.name, "search_workspace");
    assert.deepEqual(result.usage, { promptTokens: 10, completionTokens: 5 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("chat completion reports auth failures clearly", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("unauthorized", { status: 401 })) as typeof fetch;
  try {
    await assert.rejects(
      () =>
        chatCompletion(
          {
            id: "deepseek",
            baseUrl: "https://api.deepseek.com",
            apiKey: "bad",
            model: "deepseek-chat",
            temperature: 0,
            maxTokens: 64,
          },
          [{ role: "user", content: "hi" }],
        ),
      /API Key 无效/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

function completion(overrides: Partial<ChatCompletionResult>): ChatCompletionResult {
  return {
    content: null,
    toolCalls: [],
    finishReason: null,
    usage: null,
    model: "deepseek-chat",
    ...overrides,
  };
}

test("tool loop executes a tool then returns the final answer", async () => {
  const calls: string[] = [];
  const events: string[] = [];
  let round = 0;

  const result = await runToolLoop({
    messages: [{ role: "user", content: "总结项目" }],
    callModel: async () => {
      round += 1;
      if (round === 1) {
        return completion({
          toolCalls: [
            {
              id: "call_1",
              type: "function",
              function: { name: "search_workspace", arguments: '{"query":"项目"}' },
            },
          ],
        });
      }
      return completion({ content: "项目进展顺利。" });
    },
    callTool: async (call) => {
      calls.push(call.function.name);
      return { content: '{"results":[{"id":"doc_1"}]}', summary: "找到 1 条" };
    },
    onEvent: (event) => {
      events.push(event.type);
    },
  });

  assert.deepEqual(calls, ["search_workspace"]);
  assert.equal(result.text, "项目进展顺利。");
  assert.equal(result.rounds, 2);
  assert.equal(result.exhausted, false);
  assert.deepEqual(events, ["assistant", "tool-start", "tool-end", "assistant"]);
});

test("tool loop turns tool failures into tool messages and continues", async () => {
  let round = 0;
  const toolContents: string[] = [];

  const result = await runToolLoop({
    messages: [{ role: "user", content: "读文档" }],
    callModel: async (messages) => {
      round += 1;
      if (round === 1) {
        return completion({
          toolCalls: [
            {
              id: "call_1",
              type: "function",
              function: { name: "read_document", arguments: '{"id":"missing"}' },
            },
          ],
        });
      }
      const toolMessage = messages.find((message) => message.role === "tool");
      toolContents.push(toolMessage?.role === "tool" ? toolMessage.content : "");
      return completion({ content: "没有找到这篇文档。" });
    },
    callTool: async () => {
      throw new Error("文档不存在");
    },
    onEvent: () => {},
  });

  assert.equal(result.text, "没有找到这篇文档。");
  assert.match(toolContents[0], /文档不存在/);
});

test("tool loop reports exhaustion at the round limit", async () => {
  const result = await runToolLoop({
    messages: [{ role: "user", content: "循环" }],
    maxRounds: 2,
    callModel: async () =>
      completion({
        toolCalls: [
          {
            id: `call_${Math.random()}`,
            type: "function",
            function: { name: "search_workspace", arguments: '{"query":"x"}' },
          },
        ],
      }),
    callTool: async () => ({ content: "{}", summary: "ok" }),
  });

  assert.equal(result.exhausted, true);
  assert.equal(result.rounds, 2);
});

import { isBuiltinAgentTool, BUILTIN_AGENT_TOOL_NAMES } from "../src/lib/agent/tool-policy.ts";

test("built-in runtime only allows search, read, and draft tools", () => {
  assert.deepEqual([...BUILTIN_AGENT_TOOL_NAMES], [
    "search_workspace",
    "read_document",
    "create_document_draft",
  ]);
  assert.equal(isBuiltinAgentTool("create_document_draft"), true);
  assert.equal(isBuiltinAgentTool("write_document"), false);
  assert.equal(isBuiltinAgentTool("delete_document"), false);
  assert.equal(isBuiltinAgentTool("create_memory"), false);
});
