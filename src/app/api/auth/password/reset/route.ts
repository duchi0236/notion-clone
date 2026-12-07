import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "请填写重置凭据和新密码" }, { status: 400 });
    }
    const { token, newPassword } = body as Record<string, unknown>;
    if (typeof token !== "string" || typeof newPassword !== "string") {
      return NextResponse.json({ error: "参数格式无效" }, { status: 400 });
    }
    const core = await getAuthCore();
    await core.password.reset({ token: token.trim(), newPassword });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "重置密码失败，请稍后重试" }, { status: 500 });
  }
}
