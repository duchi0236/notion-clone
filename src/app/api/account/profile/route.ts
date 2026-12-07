import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prismaAuthStore } from "@/lib/auth-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskAccountId(provider: string, accountId: string): string {
  if (provider === "PHONE" && accountId.length >= 7) {
    return `${accountId.slice(0, 4)}****${accountId.slice(-4)}`;
  }
  if (provider === "WECHAT") return "已绑定微信";
  if (provider === "GOOGLE") return "已绑定 Google";
  return accountId;
}

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "请先登录" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const user = await prismaAuthStore.findUserById(userId);
  if (!user) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const identities = await prismaAuthStore.listIdentitiesByUser(userId);
  const hasPassword = identities.some((item) => item.provider === "PASSWORD" && Boolean(item.secretHash));
  return NextResponse.json(
    {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerifiedAt: user.emailVerifiedAt ? new Date(user.emailVerifiedAt).toISOString() : null,
        phone: user.phone,
        avatarUrl: user.avatarUrl ?? null,
        hasPassword,
      },
      identities: identities.map((item) => ({
        provider: item.provider,
        label: maskAccountId(item.provider, item.providerAccountId),
        isPrimary: item.isPrimary,
        createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : null,
        lastUsedAt: item.lastUsedAt ? new Date(item.lastUsedAt).toISOString() : null,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
