"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, MailCheck } from "lucide-react";

export default function VerifyEmailPage() {
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
    setToken(q);
  }, []);

  async function confirmVerify() {
    if (loading || !token) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "邮箱验证失败，请重新发送验证邮件");
        return;
      }
      setVerifiedEmail(data.email || "你的邮箱");
    } catch {
      setError("连接失败，请检查网络后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="claw-standalone flex min-h-screen items-center justify-center px-4 py-10 text-slate-900">
      <div className="claw-card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white"><MailCheck className="h-5 w-5" /></div>
          <div><h1 className="text-xl font-semibold">验证邮箱</h1><p className="text-sm text-slate-500">确认此邮箱归你本人使用</p></div>
        </div>
        {!token ? (
          <div className="space-y-4">
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">验证链接无效或缺少凭据，请在账户设置中重新发送。</p>
            <Link href="/account" className="block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white">前往账户设置</Link>
          </div>
        ) : verifiedEmail ? (
          <div className="space-y-4">
            <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">邮箱验证成功：{verifiedEmail}</p>
            <Link href="/clawnote" className="block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white">进入工作台</Link>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">点击下方按钮完成邮箱验证。</p>
            {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
            <button type="button" onClick={confirmVerify} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-medium text-white disabled:opacity-60">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}确认验证邮箱
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
