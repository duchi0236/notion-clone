import assert from "node:assert/strict";
import test from "node:test";
import { isPrivateRoute, loginDestination } from "../src/lib/auth-navigation.ts";
import { navigationKey, readNavigation } from "../src/components/clawnote/pro/document-navigation.ts";

test("private routes include account, drafts, and checkpoint diagnostic pages", () => {
  for (const path of ["/account", "/ai-drafts/abc", "/clawnote", "/document-audit", "/loading-audit/x", "/calendar"]) {
    assert.equal(isPrivateRoute(path), true, path);
  }
  assert.equal(isPrivateRoute("/login"), false);
  assert.equal(isPrivateRoute("/api/auth/signin"), false);
  assert.equal(isPrivateRoute("/share/pub"), false);
});

test("loginDestination prefers a safe path and rejects open redirects", () => {
  const origin = "http://127.0.0.1:32182";
  assert.equal(loginDestination("/account", origin), "/account");
  assert.equal(loginDestination("/clawnote?doc=1", origin), "/clawnote?doc=1");
  assert.equal(loginDestination("https://evil.example/phish", origin), "/clawnote");
  assert.equal(loginDestination("//evil.example", origin), "/clawnote");
  assert.equal(loginDestination("/login", origin), "/clawnote");
  assert.equal(loginDestination(null, origin), "/clawnote");
});

test("navigation storage keys are isolated by user and workspace", () => {
  const a = navigationKey("user-a", "ws-1");
  const b = navigationKey("user-b", "ws-1");
  const c = navigationKey("user-a", "ws-2");
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  const storage = { getItem: () => JSON.stringify({ recent: ["doc-1", 2, "doc-2"], selected: "doc-1", collapsed: true, expanded: ["doc-1"] }) };
  const parsed = readNavigation(storage, a);
  assert.deepEqual(parsed.recent, ["doc-1", "doc-2"]);
  assert.equal(parsed.selected, "doc-1");
  assert.equal(parsed.collapsed, true);
});
