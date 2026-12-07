import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAuthCore } from "@/lib/auth-core";
import { prismaAuthStore } from "@/lib/auth-store";
import { peekDevEmailAction } from "@/lib/email-sender";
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
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
    const core = await getAuthCore();
    const result = await core.emailVerification.send({ userId, ip });
    const res: Record<string, unknown> = { ...result };
    if (result.sent) {
      const user = await prismaAuthStore.findUserById(userId);
      if (user?.email) {
        const dev = peekDevEmailAction(user.email, "verify");
        if (dev) res.devActionUrl = dev.url;
      }
    }
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "发送验证邮件失败，请稍后重试" }, { status: 500 });
  }
}
