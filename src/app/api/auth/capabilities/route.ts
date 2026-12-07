import { NextResponse } from "next/server";
import { emailDeliveryMode } from "@/lib/email-sender";
import { googleLoginMode } from "@/lib/google-oauth";
import { smsDeliveryMode } from "@/lib/sms-sender";
import { wechatLoginMode } from "@/lib/wechat-web";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      password: true,
      emailDelivery: emailDeliveryMode(),
      phone: smsDeliveryMode(),
      wechat: wechatLoginMode(),
      google: googleLoginMode(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
