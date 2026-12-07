import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { emailDeliveryMode, peekDevEmailAction } from "@/lib/email-sender";
import { AuthError } from "../../../../../packages/auth-core/src/index";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "请填写邮箱和密码" }, { status: 400 });
    const { email, password, name } = body as Record<string, unknown>;
    if (typeof email !== "string" || typeof password !== "string" || (name !== undefined && typeof name !== "string")) {
      return NextResponse.json({ error: "请填写有效的邮箱、密码和名称" }, { status: 400 });
    }
    const core = await getAuthCore();
    const { user } = await core.password.register({ email, password, name });

    let verificationSent = false;
    let devVerificationUrl: string | undefined;
    if (emailDeliveryMode() !== "disabled") {
      try {
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;
        const sent = await core.emailVerification.send({ userId: user.id, ip });
        verificationSent = sent.sent;
        if (user.email) {
          devVerificationUrl = peekDevEmailAction(user.email, "verify")?.url;
        }
      } catch {
        // 邮件投递失败不阻断注册，用户可在账户页重新发送验证邮件
      }
    }

    return NextResponse.json(
      {
        user: { id: user.id, email: user.email, name: user.name, emailVerifiedAt: null },
        verificationSent,
        ...(devVerificationUrl ? { devVerificationUrl } : {}),
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return NextResponse.json({ error: "该邮箱已注册，请直接登录", code: "IDENTITY_TAKEN" }, { status: 409 });
    return NextResponse.json({ error: "注册失败" }, { status: 500 });
  }
}
