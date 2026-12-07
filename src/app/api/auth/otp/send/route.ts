import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAuthCore, peekDevCode } from "@/lib/auth-core";
import { AuthError, normalizePhone } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_PURPOSES = new Set(["LOGIN", "BIND"]);

// 发送手机验证码。生产通过 SMS_WEBHOOK_URL 发送；dev mock 下回显验证码便于本地体验。
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = String(body.phone ?? "");
  const rawPurpose = typeof body.purpose === "string" ? body.purpose.toUpperCase() : "LOGIN";
  const purpose = ALLOWED_PURPOSES.has(rawPurpose) ? rawPurpose : "LOGIN";
  const captchaToken = body.captchaToken ? String(body.captchaToken) : undefined;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;

  if (purpose === "BIND") {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "请先登录再绑定手机号" }, { status: 401 });
    }
  }

  try {
    const core = await getAuthCore();
    await core.phone.sendOtp({ phone, ip, captchaToken, purpose });
    const res: Record<string, unknown> = { sent: true };
    const dev = peekDevCode(normalizePhone(phone));
    if (dev) res.devCode = dev; // 仅开发模拟：方便本地无短信网关时测试
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    return NextResponse.json({ error: "发送失败" }, { status: 500 });
  }
}
