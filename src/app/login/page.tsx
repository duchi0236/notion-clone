"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { BookOpen, Eye, EyeOff, Loader2, QrCode } from "lucide-react";
import { loginDestination } from "@/lib/auth-navigation";
import { beginWechatLogin, useWechatLoginMode } from "@/lib/wechat-login-client";

type Notice = { type: "error" | "success"; text: string } | null;

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<Notice>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const wechatReturnHandled = useRef(false);
  const registering = mode === "register";
  const wechatMode = useWechatLoginMode();

  useEffect(() => { emailRef.current?.focus(); }, []);

  useEffect(() => {
    if (wechatReturnHandled.current) return;
    const url = new URL(window.location.href);
    const result = url.searchParams.get("wechat");
    if (!result) return;
    wechatReturnHandled.current = true;
    url.searchParams.delete("wechat");
    window.history.replaceState(window.history.state, "", url);
    if (result !== "confirmed") {
      setMessage({ type: "error", text: result === "taken" ? "此微信已绑定其他账号，请改用邮箱登录" : "微信授权未完成或已过期，请重试" });
      return;
    }
    setLoading(true);
    void signIn("wechat", { redirect: false }).then((response) => {
      if (!response?.ok || response.error) throw new Error("微信登录失败");
      const search = url.searchParams;
      window.location.assign(loginDestination(search.get("callbackUrl") || search.get("from"), window.location.origin));
    }).catch(() => {
      setLoading(false);
      setMessage({ type: "error", text: "微信登录失败，请重新授权" });
    });
  }, []);

  function switchMode() {
    if (loading) return;
    setMode(registering ? "login" : "register");
    setConfirmation("");
    setMessage(null);
    emailRef.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setMessage(null);
    if (registering && password !== confirmation) {
      setMessage({ type: "error", text: "两次输入的密码不一致" });
      return;
    }
    if (registering && new TextEncoder().encode(password).length > 72) {
      setMessage({ type: "error", text: "密码最多 72 个字节，请适当缩短（中文字符会占用多个字节）" });
      return;
    }
    submitting.current = true;
    setLoading(true);
    let created = false;
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (registering) {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail, name: name.trim(), password }),
          signal: AbortSignal.timeout(20000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setMessage({ type: "error", text: data.error || "注册失败，请稍后重试" });
          return;
        }
        created = true;
      }
      const result = await signIn("credentials", { email: normalizedEmail, password, redirect: false });
      if (!result?.ok || result.error) {
        const error = result?.error === "RATE_LIMITED" ? "尝试次数过多，请 15 分钟后重试"
          : result?.error === "AUTH_UNAVAILABLE" ? "登录服务暂不可用，请稍后重试"
          : "邮箱或密码不正确";
        setMessage({ type: "error", text: created ? "账号已创建，自动登录未完成，请切换到登录后重试" : error });
        if (created) setMode("login");
        return;
      }
      setMessage({ type: "success", text: "登录成功，正在进入工作台…" });
      const search = new URLSearchParams(window.location.search);
      window.location.assign(loginDestination(search.get("callbackUrl") || search.get("from"), window.location.origin));
    } catch {
      setMessage({ type: "error", text: created ? "账号已创建，请使用刚才的邮箱和密码登录" : "连接失败，请检查网络后重试" });
      if (created) setMode("login");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  async function startWechat() {
    setLoading(true);
    setMessage(null);
    try {
      const search = new URLSearchParams(window.location.search);
      await beginWechatLogin({ next: search.get("callbackUrl") || search.get("from") || "/clawnote" });
    } catch (error) {
      setLoading(false);
      setMessage({ type: "error", text: error instanceof Error ? error.message : "无法打开微信授权，请重试" });
    }
  }

  const inputClass = "claw-input w-full px-4 py-3 transition-colors duration-150 disabled:opacity-60";
  return (
    <main className="claw-standalone flex min-h-screen items-center justify-center px-4 py-10 text-slate-900">
      <div className="claw-card w-full max-w-md p-6 sm:p-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white"><BookOpen className="h-6 w-6" aria-hidden="true" /></div>
          <div><div className="text-xl font-semibold">ClawNote</div><p className="text-sm text-slate-500">你的个人知识工作台</p></div>
        </div>
        <h1 className="text-2xl font-semibold">{registering ? "创建账号" : "欢迎回来"}</h1>
        <p className="mb-6 mt-2 text-sm text-slate-500">{registering ? "使用邮箱注册，拥有独立的工作空间。" : "使用邮箱和密码登录你的工作空间。"}</p>
        <form onSubmit={submit} className="space-y-4" aria-busy={loading}>
          {registering && <label className="block text-sm font-medium" htmlFor="name">名称<span className="ml-1 font-normal text-slate-400">（可选）</span>
            <input id="name" name="name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} disabled={loading} className={`${inputClass} mt-1.5`} />
          </label>}
          <label className="block text-sm font-medium" htmlFor="email">邮箱
            <input ref={emailRef} id="email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required maxLength={254} disabled={loading} className={`${inputClass} mt-1.5`} />
          </label>
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="password">密码</label>
            <div className="relative">
              <input id="password" name="password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={registering ? "new-password" : "current-password"} required minLength={registering ? 10 : undefined} disabled={loading} aria-describedby={registering ? "password-hint" : undefined} className={`${inputClass} pr-12`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "隐藏密码" : "显示密码"} aria-pressed={showPassword} className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {registering && <p id="password-hint" className="mt-1.5 text-xs text-slate-500">至少 10 位，最多 72 字节，不能与邮箱相同。</p>}
          </div>
          {registering && <label className="block text-sm font-medium" htmlFor="confirmation">确认密码
            <input id="confirmation" name="confirmation" type={showPassword ? "text" : "password"} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" required minLength={10} disabled={loading} className={`${inputClass} mt-1.5`} />
          </label>}
          {message && <p role={message.type === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm ${message.type === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{message.text}</p>}
          <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60">
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{loading ? "正在处理…" : registering ? "创建账号并登录" : "登录"}
          </button>
        </form>
        {wechatMode && !registering && (
          <div className="mt-6">
            <div className="mb-3 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />或<span className="h-px flex-1 bg-slate-200" /></div>
            <button type="button" disabled={loading} onClick={startWechat} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60">
              <QrCode size={16} />{wechatMode === "website" ? "使用微信登录" : "使用微信登录（本地模拟）"}
            </button>
            <p className="mt-2 text-center text-xs text-slate-400">入口仅在已配置或显式打开模拟时显示，不代表真实扫码已验收。</p>
          </div>
        )}
        <p className="mt-6 text-center text-sm text-slate-500">{registering ? "已有账号？" : "还没有账号？"}<button type="button" onClick={switchMode} disabled={loading} className="ml-1 rounded text-blue-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50">{registering ? "立即登录" : "创建账号"}</button></p>
      </div>
    </main>
  );
}
