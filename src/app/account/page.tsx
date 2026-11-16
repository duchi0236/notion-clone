"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, LogOut, UserRound } from "lucide-react";
import { useSession } from "next-auth/react";
import { signOutToLogin } from "@/lib/sign-out";

export default function AccountPage() {
  const { data: session } = useSession();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const name = session?.user?.name || session?.user?.email || "本地工作空间";

  async function logout() {
    if (leaving) return;
    setLeaving(true);
    setError("");
    try {
      await signOutToLogin();
    } catch {
      setError("退出失败，请检查网络后重试");
      setLeaving(false);
    }
  }

  return (
    <main className="claw-standalone min-h-screen px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-xl">
        <Link href="/clawnote" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft size={16} />返回工作台</Link>
        <section className="claw-card p-6 sm:p-8">
          <div className="mb-7 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><UserRound size={24} /></span>
            <div><h1 className="text-2xl font-semibold">我的账号</h1><p className="mt-1 text-sm text-slate-500">查看当前登录身份</p></div>
          </div>
          <dl className="space-y-5">
            <div><dt className="mb-1 text-sm text-slate-500">名称</dt><dd className="break-words font-medium">{name}</dd></div>
            <div><dt className="mb-1 text-sm text-slate-500">邮箱</dt><dd className="break-words font-medium">{session?.user?.email || "本地模式，无登录账号"}</dd></div>
          </dl>
          {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          {session?.user?.id ? <button onClick={logout} disabled={leaving} className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 px-4 py-3 text-sm font-medium text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-60">
            {leaving ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}{leaving ? "正在退出…" : "退出登录"}
          </button> : <Link href="/login" className="mt-8 block rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-medium text-white">登录 / 注册</Link>}
        </section>
      </div>
    </main>
  );
}
