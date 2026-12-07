import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { peekDevEmailAction } from "@/lib/email-sender";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "请填写邮箱地址" }, { status: 400 });
    }
    const { email } = body as Record<string, unknown>;
    if (typeof email !== "string") {
      return NextResponse.json({ error: "请填写有效的邮箱地址" }, { status: 400 });
    }
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
    const core = await getAuthCore();
    await core.password.requestReset({ email, ip });
    const dev = peekDevEmailAction(email, "reset");
    const res: Record<string, unknown> = { accepted: true };
    if (dev) res.devActionUrl = dev.url;
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "发送重置邮件失败，请稍后重试" }, { status: 500 });
  }
}
