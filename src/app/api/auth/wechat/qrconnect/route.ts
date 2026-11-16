import { NextResponse } from "next/server";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../../../../../packages/auth-core/src/index";

export const runtime = "nodejs";

// 发起微信扫码：返回 state + 授权 URL（前端据此展二维码，再轮询 /poll）
export async function GET() {
  try {
    const core = await getAuthCore();
    const { state, authUrl } = await core.wechat.start();
    return NextResponse.json({ state, authUrl });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "微信登录暂不可用" }, { status: 503 });
  }
}
