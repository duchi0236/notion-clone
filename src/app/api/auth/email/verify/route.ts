import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "缺少验证凭据" }, { status: 400 });
    }
    const { token } = body as Record<string, unknown>;
    if (typeof token !== "string" || !token.trim()) {
      return NextResponse.json({ error: "缺少验证凭据" }, { status: 400 });
    }
    const core = await getAuthCore();
    const { user } = await core.emailVerification.verify({ token: token.trim() });
    return NextResponse.json(
      { ok: true, email: user.email, emailVerifiedAt: user.emailVerifiedAt ? new Date(user.emailVerifiedAt).toISOString() : null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "邮箱验证失败，请稍后重试" }, { status: 500 });
  }
}
