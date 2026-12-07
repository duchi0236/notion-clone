import net from "node:net";
import tls from "node:tls";
import { AuthError, type EmailSender } from "../../packages/auth-core/src/index";

export type EmailDeliveryMode = "resend" | "smtp" | "mock" | "disabled";

export interface ResendConfig {
  apiKey: string;
  from: string;
  appOrigin: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  appOrigin: string;
  rejectUnauthorized: boolean;
}

function resolveAppOrigin(env: Readonly<Record<string, string | undefined>>): string {
  const raw = env.NEXTAUTH_URL?.trim() || env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:4190";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://127.0.0.1:4190";
  }
}

export function resendEmailConfig(env: Readonly<Record<string, string | undefined>> = process.env): ResendConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return null;
  return { apiKey, from, appOrigin: resolveAppOrigin(env) };
}

export function smtpEmailConfig(env: Readonly<Record<string, string | undefined>> = process.env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.EMAIL_FROM?.trim() || env.SMTP_USER?.trim();
  if (!host || !from) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const secure = env.SMTP_SECURE === "true" || env.SMTP_SECURE === "1" || port === 465;
  return {
    host,
    port,
    secure,
    user: env.SMTP_USER?.trim() || undefined,
    pass: env.SMTP_PASS || undefined,
    from,
    appOrigin: resolveAppOrigin(env),
    rejectUnauthorized: env.SMTP_TLS_REJECT_UNAUTHORIZED !== "0",
  };
}

export function emailDeliveryMode(env: Readonly<Record<string, string | undefined>> = process.env): EmailDeliveryMode {
  if (resendEmailConfig(env)) return "resend";
  if (smtpEmailConfig(env)) return "smtp";
  const explicitMock = env.CLAWNOTE_EMAIL_MOCK === "1" || env.CLAWNOTE_AUTH_DEV_MOCKS === "1";
  return env.NODE_ENV !== "production" && explicitMock ? "mock" : "disabled";
}

function extractAddress(from: string): string {
  const match = from.match(/<([^<>]+)>/);
  const addr = (match ? match[1] : from).trim();
  if (/[\r\n<>]/.test(addr) || !addr.includes("@")) {
    throw new AuthError("PROVIDER_UNAVAILABLE", "发件人邮箱配置无效", 500);
  }
  return addr;
}

function encodeHeaderUtf8(text: string): string {
  return `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
}

function formatFromHeader(from: string): string {
  const clean = from.replace(/[\r\n]/g, "").trim();
  const match = clean.match(/^(.*)<([^<>]+)>$/);
  if (!match) return clean;
  const display = match[1].trim().replace(/^"|"$/g, "");
  const addr = match[2].trim();
  return display ? `${encodeHeaderUtf8(display)} <${addr}>` : `<${addr}>`;
}

function buildMimeMessage(input: { from: string; to: string; subject: string; text: string; html: string }): string {
  const boundary = `cn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const date = new Date().toUTCString();
  const textB64 = Buffer.from(input.text, "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
  const htmlB64 = Buffer.from(input.html, "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
  const headers = [
    `From: ${formatFromHeader(input.from)}`,
    `To: <${extractAddress(input.to)}>`,
    `Subject: ${encodeHeaderUtf8(input.subject)}`,
    `Date: ${date}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    textB64,
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    htmlB64,
    `--${boundary}--`,
  ];
  return `${headers.join("\r\n")}\r\n\r\n${body.join("\r\n")}\r\n`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderEmailContent(
  kind: "verify" | "reset",
  appOrigin: string,
  input: { email: string; name?: string | null; token: string; expiresInMinutes: number },
) {
  const path = kind === "verify" ? "/verify-email" : "/reset-password";
  const url = `${appOrigin}${path}?token=${encodeURIComponent(input.token)}`;
  const greeting = input.name ? `你好，${input.name}：` : "你好：";
  if (kind === "verify") {
    const hours = Math.max(1, Math.round(input.expiresInMinutes / 60));
    const subject = "验证你的 ClawNote 邮箱";
    const text = `${greeting}\n\n请打开以下链接验证你的 ClawNote 邮箱（${hours} 小时内有效）：\n${url}\n\n如果这不是你本人操作，请忽略此邮件。`;
    const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;line-height:1.6;color:#111827;max-width:520px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 12px;font-size:20px;">验证你的 ClawNote 邮箱</h2>
  <p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
  <p style="margin:0 0 20px;">请点击下方按钮完成邮箱验证，链接在 ${hours} 小时内有效。</p>
  <p style="margin:0 0 20px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#111827;color:#ffffff;text-decoration:none;font-weight:500;">验证邮箱</a></p>
  <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">如果按钮无法点击，请复制链接到浏览器打开：</p>
  <p style="margin:0;font-size:12px;color:#4b5563;word-break:break-all;">${escapeHtml(url)}</p>
</div>`;
    return { subject, text, html, url };
  }
  const subject = "重置你的 ClawNote 密码";
  const text = `${greeting}\n\n我们收到了你的密码重置请求。请在 ${input.expiresInMinutes} 分钟内打开以下链接设置新密码：\n${url}\n\n如果这不是你本人操作，请忽略此邮件，你的密码不会被修改。`;
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;line-height:1.6;color:#111827;max-width:520px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 12px;font-size:20px;">重置你的 ClawNote 密码</h2>
  <p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
  <p style="margin:0 0 20px;">请点击下方按钮设置新密码，链接在 ${input.expiresInMinutes} 分钟内有效。</p>
  <p style="margin:0 0 20px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#111827;color:#ffffff;text-decoration:none;font-weight:500;">重置密码</a></p>
  <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">如果这不是你本人操作，请忽略此邮件。备用链接：</p>
  <p style="margin:0;font-size:12px;color:#4b5563;word-break:break-all;">${escapeHtml(url)}</p>
</div>`;
  return { subject, text, html, url };
}

export function createResendEmailSender(config: ResendConfig): EmailSender {
  async function sendMail(to: string, subject: string, text: string, html: string) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: config.from, to: [to], subject, text, html }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        throw new AuthError("PROVIDER_UNAVAILABLE", "邮件发送失败，请稍后重试", 502);
      }
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError("PROVIDER_UNAVAILABLE", "邮件服务暂不可用，请稍后重试", 502);
    }
  }
  return {
    async sendVerification(input) {
      const content = renderEmailContent("verify", config.appOrigin, input);
      await sendMail(input.email, content.subject, content.text, content.html);
    },
    async sendPasswordReset(input) {
      const content = renderEmailContent("reset", config.appOrigin, input);
      await sendMail(input.email, content.subject, content.text, content.html);
    },
  };
}

// 轻量原生 SMTP 客户端（支持 SMTPS 465 与 STARTTLS 587/25，兼容 QQ/163/Gmail/飞书/Resend SMTP）
export async function sendViaSmtp(
  config: SmtpConfig,
  message: { to: string; subject: string; text: string; html: string },
): Promise<void> {
  const fromAddr = extractAddress(config.from);
  const toAddr = extractAddress(message.to);
  const rawMime = buildMimeMessage({ from: config.from, to: toAddr, subject: message.subject, text: message.text, html: message.html });
  // RFC 5321 dot-stuffing
  const stuffed = rawMime.replace(/(^|\r\n)\./g, "$1..");

  let socket: net.Socket | tls.TLSSocket = config.secure
    ? tls.connect({ host: config.host, port: config.port, servername: config.host, rejectUnauthorized: config.rejectUnauthorized })
    : net.connect({ host: config.host, port: config.port });

  const timeoutMs = 12000;
  socket.setTimeout(timeoutMs);

  let buffer = "";
  let collected: string[] = [];
  let waiting: { resolve: (res: { code: number; lines: string[] }) => void; reject: (err: Error) => void } | null = null;

  function attachListeners(sock: net.Socket | tls.TLSSocket) {
    sock.setEncoding("utf8");
    sock.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\r\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        collected.push(line);
        if (/^\d{3} /.test(line) && waiting) {
          const code = Number(line.slice(0, 3));
          const pending = waiting;
          const replyLines = collected;
          waiting = null;
          collected = [];
          pending.resolve({ code, lines: replyLines });
          return;
        }
      }
    });
    sock.on("error", (err) => {
      if (waiting) {
        const pending = waiting;
        waiting = null;
        pending.reject(err);
      }
    });
    sock.on("timeout", () => {
      sock.destroy(new Error("SMTP timeout"));
    });
  }

  function readReply(): Promise<{ code: number; lines: string[] }> {
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject };
    });
  }

  async function command(cmd: string, expectedCodes: number[]) {
    const replyPromise = readReply();
    socket.write(`${cmd}\r\n`);
    const reply = await replyPromise;
    if (!expectedCodes.includes(reply.code)) {
      throw new Error(`SMTP error ${reply.code}`);
    }
    return reply;
  }

  try {
    attachListeners(socket);
    const greeting = await readReply();
    if (greeting.code !== 220) throw new Error(`SMTP greeting ${greeting.code}`);

    let ehlo = await command("EHLO clawnote.local", [250]);
    const capabilities = ehlo.lines.join("\n").toUpperCase();

    if (!config.secure && capabilities.includes("STARTTLS")) {
      await command("STARTTLS", [220]);
      socket.removeAllListeners("data");
      socket.removeAllListeners("error");
      socket.removeAllListeners("timeout");
      buffer = "";
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const upgraded = tls.connect(
          { socket, servername: config.host, rejectUnauthorized: config.rejectUnauthorized },
          () => resolve(upgraded),
        );
        upgraded.once("error", reject);
      });
      socket.setTimeout(timeoutMs);
      attachListeners(socket);
      ehlo = await command("EHLO clawnote.local", [250]);
    }

    if (config.user && config.pass) {
      const caps = ehlo.lines.join("\n").toUpperCase();
      if (caps.includes("AUTH") && caps.includes("PLAIN")) {
        const token = Buffer.from(`\u0000${config.user}\u0000${config.pass}`, "utf8").toString("base64");
        await command(`AUTH PLAIN ${token}`, [235]);
      } else {
        await command("AUTH LOGIN", [334]);
        await command(Buffer.from(config.user, "utf8").toString("base64"), [334]);
        await command(Buffer.from(config.pass, "utf8").toString("base64"), [235]);
      }
    }

    await command(`MAIL FROM:<${fromAddr}>`, [250]);
    await command(`RCPT TO:<${toAddr}>`, [250, 251]);
    await command("DATA", [354]);
    const dataReply = readReply();
    socket.write(`${stuffed}\r\n.\r\n`);
    const done = await dataReply;
    if (done.code !== 250) throw new Error(`SMTP DATA ${done.code}`);
    await command("QUIT", [221]).catch(() => {});
  } catch {
    throw new AuthError("PROVIDER_UNAVAILABLE", "邮件发送失败，请检查 SMTP 配置或稍后重试", 502);
  } finally {
    socket.destroy();
  }
}

export function createSmtpEmailSender(config: SmtpConfig): EmailSender {
  return {
    async sendVerification(input) {
      const content = renderEmailContent("verify", config.appOrigin, input);
      await sendViaSmtp(config, { to: input.email, subject: content.subject, text: content.text, html: content.html });
    },
    async sendPasswordReset(input) {
      const content = renderEmailContent("reset", config.appOrigin, input);
      await sendViaSmtp(config, { to: input.email, subject: content.subject, text: content.text, html: content.html });
    },
  };
}

// 显式开启的开发模拟：日志输出链接并缓存最新操作 URL，便于本地调试
const devEmailActions = new Map<string, { url: string; token: string; at: number }>();

export function peekDevEmailAction(
  email: string,
  kind: "verify" | "reset",
  env: Readonly<Record<string, string | undefined>> = process.env,
): { url: string; token: string } | undefined {
  if (emailDeliveryMode(env) !== "mock") return undefined;
  const rec = devEmailActions.get(`${kind}:${email.trim().toLowerCase()}`);
  return rec ? { url: rec.url, token: rec.token } : undefined;
}

export function createDevEmailSender(env: Readonly<Record<string, string | undefined>> = process.env): EmailSender {
  const origin = resolveAppOrigin(env);
  return {
    async sendVerification(input) {
      const { url } = renderEmailContent("verify", origin, input);
      devEmailActions.set(`verify:${input.email.toLowerCase()}`, { url, token: input.token, at: Date.now() });
      console.log(`[DEV EMAIL VERIFY] ${input.email} -> ${url}`);
    },
    async sendPasswordReset(input) {
      const { url } = renderEmailContent("reset", origin, input);
      devEmailActions.set(`reset:${input.email.toLowerCase()}`, { url, token: input.token, at: Date.now() });
      console.log(`[DEV EMAIL RESET] ${input.email} -> ${url}`);
    },
  };
}

export function createConfiguredEmailSender(env: Readonly<Record<string, string | undefined>> = process.env): EmailSender | undefined {
  const resend = resendEmailConfig(env);
  if (resend) return createResendEmailSender(resend);
  const smtp = smtpEmailConfig(env);
  if (smtp) return createSmtpEmailSender(smtp);
  if (emailDeliveryMode(env) === "mock") return createDevEmailSender(env);
  return undefined;
}
