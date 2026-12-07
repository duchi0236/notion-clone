import assert from "node:assert/strict";
import net from "node:net";
import { test } from "node:test";
import {
  createResendEmailSender,
  createSmtpEmailSender,
  emailDeliveryMode,
  peekDevEmailAction,
  createDevEmailSender,
} from "./email-sender";
import {
  createGoogleOAuthClient,
  createPkcePair,
  googleLoginMode,
  googleReturnPath,
  readGoogleTicket,
} from "./google-oauth";
import { createWebhookSmsSender, smsDeliveryMode, smsWebhookConfig } from "./sms-sender";

test("email delivery mode prioritizes resend > smtp > explicit dev mock > disabled", () => {
  assert.equal(emailDeliveryMode({ NODE_ENV: "development" }), "disabled");
  assert.equal(emailDeliveryMode({ NODE_ENV: "development", CLAWNOTE_EMAIL_MOCK: "1" }), "mock");
  assert.equal(emailDeliveryMode({ NODE_ENV: "production", CLAWNOTE_EMAIL_MOCK: "1" }), "disabled");
  assert.equal(
    emailDeliveryMode({ NODE_ENV: "production", SMTP_HOST: "smtp.example.com", EMAIL_FROM: "ClawNote <no-reply@example.com>" }),
    "smtp",
  );
  assert.equal(
    emailDeliveryMode({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test",
      SMTP_HOST: "smtp.example.com",
      EMAIL_FROM: "ClawNote <no-reply@example.com>",
    }),
    "resend",
  );
});

test("Resend email adapter posts valid payload without leaking key in errors", async (t) => {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  let status = 200;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal((init.headers as Record<string, string>).Authorization, "Bearer re_secret_key");
    captured.body = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ id: "em_1" }), { status });
  });

  const sender = createResendEmailSender({
    apiKey: "re_secret_key",
    from: "ClawNote <no-reply@clawnote.ink>",
    appOrigin: "https://clawnote.ink",
  });
  await sender.sendVerification({ email: "alice@example.com", name: "Alice", token: "tok_verify_1", expiresInMinutes: 1440 });
  assert.equal(captured.body?.from, "ClawNote <no-reply@clawnote.ink>");
  assert.deepEqual(captured.body?.to, ["alice@example.com"]);
  assert.ok(String(captured.body?.html).includes("https://clawnote.ink/verify-email?token=tok_verify_1"));

  status = 500;
  await assert.rejects(
    sender.sendPasswordReset({ email: "alice@example.com", token: "tok_reset_1", expiresInMinutes: 30 }),
    (err: unknown) => err instanceof Error && !err.message.includes("re_secret_key"),
  );
});

test("SMTP email adapter speaks EHLO, AUTH PLAIN, MAIL FROM, RCPT TO, DATA, QUIT over TCP", async () => {
  const receivedCommands: string[] = [];
  let rawData = "";
  const server = net.createServer((socket) => {
    let inData = false;
    let buf = "";
    socket.write("220 mock.smtp.local ESMTP\r\n");
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      if (inData) {
        if (buf.includes("\r\n.\r\n")) {
          const [msg, rest] = buf.split("\r\n.\r\n");
          rawData = msg;
          buf = rest ?? "";
          inData = false;
          socket.write("250 2.0.0 OK queued\r\n");
        }
        return;
      }
      const lines = buf.split("\r\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        receivedCommands.push(line);
        if (line.startsWith("EHLO")) {
          socket.write("250-mock.smtp.local\r\n250 AUTH PLAIN LOGIN\r\n");
        } else if (line.startsWith("AUTH PLAIN")) {
          socket.write("235 2.7.0 Authentication successful\r\n");
        } else if (line.startsWith("MAIL FROM:") || line.startsWith("RCPT TO:")) {
          socket.write("250 2.1.0 OK\r\n");
        } else if (line === "DATA") {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (line === "QUIT") {
          socket.write("221 Bye\r\n");
          socket.end();
        }
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address() as net.AddressInfo;

  try {
    const sender = createSmtpEmailSender({
      host: "127.0.0.1",
      port: address.port,
      secure: false,
      user: "sender@example.com",
      pass: "smtp_secret",
      from: "ClawNote <sender@example.com>",
      appOrigin: "https://clawnote.ink",
      rejectUnauthorized: true,
    });
    await sender.sendPasswordReset({ email: "bob@example.com", name: "Bob", token: "reset_tok_abc", expiresInMinutes: 30 });

    assert.ok(receivedCommands.some((c) => c.startsWith("AUTH PLAIN ")));
    assert.ok(receivedCommands.includes("MAIL FROM:<sender@example.com>"));
    assert.ok(receivedCommands.includes("RCPT TO:<bob@example.com>"));
    assert.ok(rawData.includes("Content-Type: multipart/alternative;"));
    assert.ok(rawData.includes("To: <bob@example.com>"));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("dev email mock caches action link only when mock mode is active", async () => {
  const env = { NODE_ENV: "development", CLAWNOTE_EMAIL_MOCK: "1", NEXTAUTH_URL: "http://127.0.0.1:4190" };
  const devSender = createDevEmailSender(env);
  await devSender.sendVerification({ email: "dev@example.com", token: "dev_tok_1", expiresInMinutes: 1440 });
  const peeked = peekDevEmailAction("dev@example.com", "verify", env);
  assert.equal(peeked?.url, "http://127.0.0.1:4190/verify-email?token=dev_tok_1");
  assert.equal(peekDevEmailAction("dev@example.com", "verify", { NODE_ENV: "production", CLAWNOTE_EMAIL_MOCK: "1" }), undefined);
});

test("SMS webhook enforces HTTPS in production and sends expected JSON payload", async (t) => {
  assert.equal(smsDeliveryMode({ NODE_ENV: "development" }), "disabled");
  assert.equal(smsDeliveryMode({ NODE_ENV: "development", CLAWNOTE_SMS_MOCK: "1" }), "mock");
  assert.equal(smsDeliveryMode({ NODE_ENV: "production", CLAWNOTE_SMS_MOCK: "1" }), "disabled");
  assert.equal(smsWebhookConfig({ NODE_ENV: "production", SMS_WEBHOOK_URL: "http://sms.internal/send" }), null);
  assert.ok(smsWebhookConfig({ NODE_ENV: "production", SMS_WEBHOOK_URL: "https://sms.example.com/send" }));

  let payload: Record<string, unknown> | null = null;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://sms.example.com/send");
    assert.equal((init.headers as Record<string, string>).Authorization, "Bearer sms_tok");
    payload = JSON.parse(String(init.body));
    return Response.json({ ok: true });
  });

  const sender = createWebhookSmsSender({ url: "https://sms.example.com/send", token: "sms_tok" });
  await sender.send("+8613800138000", "654321", "BIND");
  assert.deepEqual(payload, {
    phone: "+8613800138000",
    code: "654321",
    purpose: "BIND",
    template: "clawnote_otp",
    expiresInSec: 300,
  });
});

test("Google OAuth client builds PKCE auth URL, exchanges code, and protects redirects/cookies", async (t) => {
  assert.equal(googleLoginMode({ NODE_ENV: "development" }), "disabled");
  assert.equal(googleLoginMode({ NODE_ENV: "development", CLAWNOTE_GOOGLE_MOCK: "1" }), "mock");
  assert.equal(googleLoginMode({ NODE_ENV: "production", CLAWNOTE_GOOGLE_MOCK: "1" }), "disabled");
  assert.equal(
    googleLoginMode({
      NODE_ENV: "production",
      GOOGLE_CLIENT_ID: "cid",
      GOOGLE_CLIENT_SECRET: "csec",
      NEXTAUTH_URL: "https://clawnote.ink",
    }),
    "oauth",
  );

  const client = createGoogleOAuthClient({
    clientId: "cid_123",
    clientSecret: "csec_secret",
    origin: "https://clawnote.ink",
  });
  const pkce = createPkcePair();
  const authUrl = new URL(client.authUrl("st_123", pkce.codeChallenge));
  assert.equal(authUrl.origin + authUrl.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(authUrl.searchParams.get("client_id"), "cid_123");
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(authUrl.searchParams.get("redirect_uri"), "https://clawnote.ink/api/auth/google/callback");
  assert.ok(!authUrl.href.includes("csec_secret"));

  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "g_at_1" });
    }
    if (url === "https://openidconnect.googleapis.com/v1/userinfo") {
      return Response.json({ sub: "sub_999", email: "user@gmail.com", email_verified: true, name: "G User" });
    }
    throw new Error(`Unexpected fetch ${url}`);
  });
  const profile = await client.exchangeCode("auth_code_1", pkce.codeVerifier);
  assert.deepEqual(profile, {
    sub: "sub_999",
    email: "user@gmail.com",
    emailVerified: true,
    name: "G User",
    avatarUrl: undefined,
  });

  assert.equal(googleReturnPath("/clawnote?doc=1"), "/clawnote?doc=1");
  assert.equal(googleReturnPath("https://evil.example"), "/clawnote");
  assert.equal(googleReturnPath("//evil.example"), "/clawnote");
  const tok = "b".repeat(32);
  assert.equal(readGoogleTicket(`clawnote.google.ticket=${tok}`, true), "");
  assert.equal(readGoogleTicket(`__Host-clawnote.google.ticket=${tok}`, true), tok);
});
