// Run against a local server: node scripts/test-auth.mjs
// Creates isolated fixtures in the configured database and removes them in finally.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const base = process.env.AUTH_TEST_BASE_URL || "http://localhost:3001";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Only run this test against a local server");
const prisma = new PrismaClient();
const prefix = `auth-smoke-${randomUUID()}-`;
const email = `${prefix}a@example.invalid`;
const secondEmail = `${prefix}b@example.invalid`;
const raceEmail = `${prefix}race@example.invalid`;
const password = `Test-${randomUUID()}`;
let checks = 0;
function checked(label, condition) { assert.ok(condition, label); checks++; console.log(`✓ ${label}`); }
function client() {
  const cookies = new Map();
  return async (path, init = {}) => {
    const response = await fetch(`${base}${path}`, {
      ...init, redirect: "manual", signal: AbortSignal.timeout(60000),
      headers: { Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "), ...init.headers },
    });
    for (const entry of response.headers.getSetCookie()) {
      const pair = entry.split(";", 1)[0];
      const separator = pair.indexOf("=");
      cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return response;
  };
}
const json = (body) => ({ method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) });
async function login(request, account, secret) {
  const { csrfToken } = await (await request("/api/auth/csrf")).json();
  return request("/api/auth/callback/credentials", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: base },
    body: new URLSearchParams({ csrfToken, email: account, password: secret, json: "true", callbackUrl: `${base}/clawnote` }),
  });
}
async function signout(request) {
  const { csrfToken } = await (await request("/api/auth/csrf")).json();
  return request("/api/auth/signout", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: base },
    body: new URLSearchParams({ csrfToken, json: "true", callbackUrl: `${base}/login` }),
  });
}
try {
  const anonymous = client();
  for (const path of ["/clawnote?check=return", "/account", "/docs"]) {
    const response = await anonymous(path);
    const location = new URL(response.headers.get("location"), base);
    checked(`Unauthenticated ${path} redirects to login with return path`, response.status === 307 && location.pathname === "/login" && location.searchParams.get("callbackUrl") === path);
  }
  checked("Unauthenticated document API returns 401", (await anonymous("/api/documents")).status === 401);
  for (const body of [null, {}, { email: "invalid", password }, { email, password: "short" }, { email, password: "界".repeat(25) }, { email, password, name: {} }]) {
    checked("Invalid registration is rejected", (await anonymous("/api/auth/register", json(body))).status === 400);
  }
  checked("Cross-origin registration is rejected", (await anonymous("/api/auth/register", { ...json({ email, password }), headers: { "Content-Type": "application/json", Origin: "https://foreign.example" } })).status === 403);
  const registration = await anonymous("/api/auth/register", json({ email: ` ${email.toUpperCase()} `, password, name: "Login Test" }));
  const account = (await registration.json()).user;
  checked("Email registration succeeds and normalizes address", registration.status === 201 && account?.email === email);
  const stored = await prisma.user.findUnique({ where: { email }, include: { authIdentities: true, ownedWorkspaces: { include: { members: true } } } });
  checked("Password is hashed and the identity is persisted", stored?.password !== password && await bcrypt.compare(password, stored.password) && stored.authIdentities[0].secretHash === stored.password);
  checked("Registration creates a private workspace and OWNER membership", stored.ownedWorkspaces.length === 1 && stored.ownedWorkspaces[0].members[0].userId === stored.id && stored.ownedWorkspaces[0].members[0].role === "OWNER");
  checked("Duplicate registration returns 409", (await anonymous("/api/auth/register", json({ email, password }))).status === 409);
  checked("Legacy registration endpoint uses the same validation", (await anonymous("/api/register", json({ email: secondEmail, password: "short" }))).status === 400);
  checked("Legacy registration endpoint creates an account", (await anonymous("/api/register", json({ email: secondEmail, password }))).status === 201);
  checked("Wrong password is rejected", (await login(anonymous, email, "wrong-password")).status === 401);
  checked("Wrong password does not create a session", !(await (await anonymous("/api/auth/session")).json()).user);
  const first = client();
  checked("Correct password signs in", (await login(first, email.toUpperCase(), password)).status === 200);
  const session = await (await first("/api/auth/session")).json();
  checked("Session survives a new HTTP request and contains the correct identity", session.user?.id === account.id && session.user?.email === email);
  checked("Session has a seven day lifetime", Date.parse(session.expires) > Date.now() + 6 * 86400000);
  const created = await first("/api/documents", json({ title: "Private fixture", contentHtml: "<p>Account A only</p>" }));
  const doc = (await created.json()).document;
  checked("Signed-in user can create a document", created.status === 201 && !!doc.id);
  checked("Signed-in user can read their document", (await first(`/api/documents/${doc.id}`)).status === 200);
  const second = client();
  await login(second, secondEmail, password);
  const list = await (await second("/api/documents")).json();
  checked("Second account does not see the first account's documents", Array.isArray(list.documents) && !list.documents.some((item) => item.id === doc.id));
  checked("Second account cannot read another account's document", (await second(`/api/documents/${doc.id}`)).status === 403);
  checked("Second account cannot overwrite another account's document", (await second(`/api/documents/${doc.id}`, { ...json({ title: "Not allowed" }), method: "PUT" })).status === 403);
  const workspace = await (await first("/api/workspace")).json();
  checked("Workspace response does not expose password hashes", workspace.user.id === account.id && !Object.hasOwn(workspace.user, "password"));
  const race = await Promise.all([password, `${password}x`].map((secret) => anonymous("/api/auth/register", json({ email: raceEmail, password: secret }))));
  checked("Concurrent registrations have exactly one winner", race.filter((response) => response.status === 201).length === 1 && race.filter((response) => response.status === 409).length === 1);
  checked("Signout succeeds", (await signout(first)).status === 200);
  checked("Signout removes the session", !(await (await first("/api/auth/session")).json()).user);
  checked("Signout blocks subsequent document requests", (await first("/api/documents")).status === 401);
  await prisma.user.update({ where: { email: secondEmail }, data: { tokenVersion: { increment: 1 } } });
  checked("Revoked sessions lose their user identity", !(await (await second("/api/auth/session")).json()).user);
  checked("Unconfigured SMS does not issue a code", (await anonymous("/api/auth/otp/send", json({ phone: "13800138000" }))).status === 503);
  checked("Unconfigured WeChat does not issue mock login tickets", (await anonymous("/api/auth/wechat/qrconnect")).status === 503);
  console.log(`\n${checks} authentication checks passed.`);
} finally {
  const users = await prisma.user.findMany({ where: { email: { startsWith: prefix } }, select: { id: true } });
  const ids = users.map((user) => user.id);
  await prisma.workspace.deleteMany({ where: { ownerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
  console.log("Test fixtures removed.");
}
