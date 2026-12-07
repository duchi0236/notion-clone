"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
    setToken(q);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !token) return;
    if (newPassword !== confirmPassword) {
      setMessage({ type: "error", text: "两次输入的新密码不一致" });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ type: "error", text: data.error || "重置密码失败，请稍后重试" });
        return;
      }
      setDone(true);
      setMessage({ type: "success", text: "密码已重置，所有旧登录会话已自动失效。" });
    } catch {
      setMessage({ type: "error", text: "连接失败，请检查网络后重试" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="claw-standalone flex min-h-screen items-center justify-center px-4 py-10 text-slate-900">
      <div className="claw-card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white"><KeyRound className="h-5 w-5" /></div>
          <div><h1 className="text-xl font-semibold">重置密码</h1><p className="text-sm text-slate-500">请设置至少 10 位的新密码</p></div>
        </div>
        {!token ? (
          <div className="space-y-4">
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">重置链接缺少有效凭据，请重新发起找回密码。</p>
            <Link href="/login" className="block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white">返回登录页</Link>
          </div>
        ) : done ? (
          <div className="space-y-4">
            {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message.text}</p>}
            <Link href="/login?reset=ok" className="block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white">使用新密码登录</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">新密码（至少 10 位）
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={10} autoComplete="new-password" disabled={loading} className="claw-input mt-1.5 w-full px-4 py-3" />
            </label>
            <label className="block text-sm font-medium">确认新密码
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={10} autoComplete="new-password" disabled={loading} className="claw-input mt-1.5 w-full px-4 py-3" />
            </label>
            {message && <p role={message.type === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ${message.type === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{message.text}</p>}
            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-medium text-white disabled:opacity-60">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}确认重置密码
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
