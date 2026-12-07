import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "请先登录" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "请填写密码信息" }, { status: 400 });
    }
    const { currentPassword, newPassword, email } = body as Record<string, unknown>;
    if (
      typeof newPassword !== "string" ||
      (currentPassword !== undefined && typeof currentPassword !== "string") ||
      (email !== undefined && typeof email !== "string")
    ) {
      return NextResponse.json({ error: "参数格式无效" }, { status: 400 });
    }
    const core = await getAuthCore();
    const { user } = await core.password.change({
      userId,
      currentPassword,
      newPassword,
      email,
    });
    return NextResponse.json(
      { ok: true, email: user.email, reloginRequired: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "修改密码失败，请稍后重试" }, { status: 500 });
  }
}
