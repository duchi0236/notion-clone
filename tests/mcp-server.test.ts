import assert from "node:assert/strict";
import test from "node:test";
import {
  getClient,
  isAllowedDcrRedirectUri,
  issueRefreshToken,
  registerDynamicClient,
  verifyRefreshToken,
} from "../src/lib/oidc";
import { renderClawNoteWidgetHtml } from "../src/lib/mcp-widget";

test("DCR validates redirect URIs and verifies signed client_id", () => {
  assert.equal(isAllowedDcrRedirectUri("https://chatgpt.com/connector_platform_oauth_redirect"), true);
  assert.equal(isAllowedDcrRedirectUri("https://chat.openai.com/aip/g-abc/oauth/callback"), true);
  assert.equal(isAllowedDcrRedirectUri("https://evil.example/callback"), false);

  assert.throws(
    () => registerDynamicClient({ redirectUris: ["https://evil.example/callback"], clientName: "Evil" }),
    /invalid_redirect_uri/,
  );

  const client = registerDynamicClient({
    redirectUris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
    clientName: "ChatGPT",
  });
  assert.ok(client.clientId.startsWith("dcr_"));
  const resolved = getClient(client.clientId);
  assert.ok(resolved);
  assert.deepEqual(resolved?.redirectUris, ["https://chatgpt.com/connector_platform_oauth_redirect"]);
  assert.equal(getClient(`${client.clientId}tamper`), null);
});

test("OAuth refresh token verifies signature and client binding", () => {
  const token = issueRefreshToken({
    userId: "user_1",
    tokenVersion: 3,
    clientId: "client_a",
    scope: "openid profile offline_access",
  });
  const ok = verifyRefreshToken(token, "client_a");
  assert.deepEqual(ok, { userId: "user_1", tokenVersion: 3, scope: "openid profile offline_access" });
  assert.equal(verifyRefreshToken(token, "client_b"), null);
  assert.equal(verifyRefreshToken(`${token}x`, "client_a"), null);
});

test("MCP widget HTML is self-contained with Apps SDK hooks", () => {
  const html = renderClawNoteWidgetHtml();
  assert.ok(html.includes("window.openai"));
  assert.ok(html.includes("clawnote_create_page"));
  assert.equal(/<script[^>]+src=/i.test(html), false);
});
