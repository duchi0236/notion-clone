import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { apply } from "../lib/index.js";

async function startServer(token = "test-token") {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : undefined;
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });

      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ error: "Missing agent bearer token" }));
        return;
      }

      if (req.url === "/api/agent/v1/context/search") {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
          results: [
            { id: "doc_1", type: "document", title: "项目计划", snippet: "本周计划" },
            { id: "row_1", type: "work-item", title: "修复登录", snippet: '{"status":"进行中"}' },
          ],
        }));
        return;
      }
      if (req.url === "/api/agent/v1/documents/doc_1") {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
          document: { id: "doc_1", title: "项目计划", contentText: "第一周：调研", tags: ["计划"] },
        }));
        return;
      }
      if (req.url === "/api/agent/v1/records/query") {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
          table: { id: "tbl_1", name: "任务表" },
          rows: [{ id: "row_1", data: { name: "修复登录", status: "进行中" } }],
          nextCursor: "row_1",
        }));
        return;
      }
      if (req.url === "/api/agent/v1/drafts") {
        res.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({
          draft: { id: "draft_1", title: "周会纪要", properties: { status: "pending" } },
          changeSetId: "cs_1",
        }));
        return;
      }
      res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: "not found" }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { server, requests, baseUrl: `http://127.0.0.1:${port}` };
}

async function registerTools(config) {
  const tools = [];
  await apply(
    {
      tools: {
        register(definition) {
          tools.push(definition);
        },
      },
    },
    config,
  );
  return tools;
}

function byName(tools, name) {
  const tool = tools.find((item) => item.name === name);
  assert.ok(tool, `tool ${name} should be registered`);
  return tool;
}

test("registers the ClawNote tool set", async () => {
  const tools = await registerTools({ token: "test-token" });
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    ["clawnote_create_draft", "clawnote_query_records", "clawnote_read_document", "clawnote_search"],
  );
  for (const tool of tools) {
    assert.equal(typeof tool.description, "string");
    assert.equal(typeof tool.execute, "function");
    assert.equal(typeof tool.output.render, "function");
    assert.equal(tool.parameters.type, "object");
  }
});

test("rejects unauthenticated or untrusted requests to every panel route", async () => {
  const routes = new Map();
  let rejection = 401;
  await apply({
    tools: { register() {} },
    inject(services, mount) {
      assert.ok(services.includes("connection"));
      mount({
        effect(register) { register(); },
        connection: { requestRejection: () => rejection },
        webServer: {
          register(route) {
            routes.set(route.path, route.handler);
            return () => routes.delete(route.path);
          },
        },
      });
    },
  }, {});

  for (const [endpoint, method] of [["status", "GET"], ["search", "POST"], ["document", "GET"], ["workflows", "GET"], ["workflows", "POST"]]) {
    const path = `/clawnote/api/${endpoint}`;
    for (rejection of [401, 403]) {
      let status;
      let ended = false;
      await routes.get(path)({ method, url: `${path}?environment=production` }, {
        writeHead(value) { status = value; },
        end() { ended = true; },
      });
      assert.equal(status, rejection);
      assert.equal(ended, true);
    }
  }
});

test("search sends the token, query and limit and renders results", async () => {
  const { server, requests, baseUrl } = await startServer();
  try {
    const tools = await registerTools({ baseUrl, token: "test-token" });
    const search = byName(tools, "clawnote_search");
    const value = await search.execute({ query: "项目", limit: 5 }, {});

    assert.equal(requests[0].method, "POST");
    assert.equal(requests[0].url, "/api/agent/v1/context/search");
    assert.equal(requests[0].headers.authorization, "Bearer test-token");
    assert.deepEqual(requests[0].body, { query: "项目", limit: 5 });
    assert.equal(value.count, 2);
    assert.deepEqual(
      value.results.map((item) => item.id),
      ["doc_1", "row_1"],
    );

    const [part] = search.output.render({}, value);
    assert.equal(part.type, "text");
    assert.match(part.text, /找到 2 条/);
    assert.match(part.text, /项目计划/);
    assert.match(part.text, /doc_1/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("routes environments to separate servers with their own credentials", async () => {
  const development = await startServer("dev-token");
  const production = await startServer("prod-token");
  try {
    const tools = await registerTools({
      baseUrl: development.baseUrl,
      token: "dev-token",
      productionBaseUrl: production.baseUrl,
      productionToken: "prod-token",
    });
    const search = byName(tools, "clawnote_search");
    const read = byName(tools, "clawnote_read_document");

    assert.equal((await search.execute({ query: "*" })).environment, "development");
    assert.equal((await search.execute({ query: "*", environment: "production" })).environment, "production");
    assert.equal((await read.execute({ id: "doc_1", environment: "production" })).document.id, "doc_1");
    await assert.rejects(search.execute({ query: "*", environment: "https://example.com" }), /未知的 ClawNote 环境/);

    assert.deepEqual(development.requests.map((req) => req.headers.authorization), ["Bearer dev-token"]);
    assert.deepEqual(production.requests.map((req) => req.headers.authorization), ["Bearer prod-token", "Bearer prod-token"]);
  } finally {
    await Promise.all([development, production].map(({ server }) => new Promise((resolve) => server.close(resolve))));
  }
});

test("read document returns and renders content", async () => {
  const { server, requests, baseUrl } = await startServer();
  try {
    const tools = await registerTools({ baseUrl, token: "test-token" });
    const read = byName(tools, "clawnote_read_document");
    const value = await read.execute({ id: "doc_1" }, {});

    assert.equal(requests[0].url, "/api/agent/v1/documents/doc_1");
    assert.equal(value.document.title, "项目计划");
    const text = read.output.render({}, value)[0].text;
    assert.match(text, /第一周：调研/);
    assert.match(text, /tags: 计划/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("query records forwards paging and renders rows", async () => {
  const { server, requests, baseUrl } = await startServer();
  try {
    const tools = await registerTools({ baseUrl, token: "test-token" });
    const query = byName(tools, "clawnote_query_records");
    const value = await query.execute({ tableId: "tbl_1", limit: 10 }, {});

    assert.deepEqual(requests[0].body, { tableId: "tbl_1", limit: 10 });
    assert.equal(value.rows.length, 1);
    assert.equal(value.nextCursor, "row_1");
    assert.match(query.output.render({}, value)[0].text, /任务表/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("create draft never writes a formal document and returns the draft id", async () => {
  const { server, requests, baseUrl } = await startServer();
  try {
    const tools = await registerTools({ baseUrl, token: "test-token" });
    const draft = byName(tools, "clawnote_create_draft");
    const value = await draft.execute({ title: "周会纪要", content: "讨论插件接入" }, {});

    assert.equal(requests[0].url, "/api/agent/v1/drafts");
    assert.deepEqual(requests[0].body, {
      content: "讨论插件接入",
      prompt: "dsh-clawnote-plugin",
      title: "周会纪要",
    });
    assert.equal(value.draftId, "draft_1");
    assert.equal(value.changeSetId, "cs_1");
    assert.match(draft.output.render({}, value)[0].text, /AI 草稿页确认/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("missing token produces an actionable error without a request", async () => {
  const { server, requests, baseUrl } = await startServer();
  const previous = process.env.CLAWNOTE_AGENT_TOKEN;
  delete process.env.CLAWNOTE_AGENT_TOKEN;
  try {
    const tools = await registerTools({ baseUrl, tokenFile: "/nonexistent/clawnote-token" });
    const search = byName(tools, "clawnote_search");
    await assert.rejects(() => search.execute({ query: "x" }, {}), /未找到 ClawNote Agent Token/);
    assert.equal(requests.length, 0);
  } finally {
    if (previous !== undefined) process.env.CLAWNOTE_AGENT_TOKEN = previous;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("HTTP failures surface the ClawNote error message", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const tools = await registerTools({ baseUrl, token: "wrong-token" });
    const search = byName(tools, "clawnote_search");
    await assert.rejects(() => search.execute({ query: "x" }, {}), /ClawNote 401/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
