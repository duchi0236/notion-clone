import { NextRequest, NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../../../../packages/auth-core/src/index";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";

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
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return NextResponse.json({ error: "该邮箱已注册，请直接登录", code: "IDENTITY_TAKEN" }, { status: 409 });
    return NextResponse.json({ error: "注册失败" }, { status: 500 });
  }
}
