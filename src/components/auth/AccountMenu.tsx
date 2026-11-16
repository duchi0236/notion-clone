"use client";

import { LogOut, Settings, UserRound } from "lucide-react";
import { useSession } from "next-auth/react";
import { signOutToLogin } from "@/lib/sign-out";
import { useEffect, useId, useRef, useState } from "react";

export function AccountMenu() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const label = session?.user?.name || session?.user?.email || "本地工作空间";
  const initial = label.slice(0, 1).toUpperCase();
  useEffect(() => {
    function close(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  return (
    <div ref={root} className="relative" onKeyDown={(event) => {
      if (event.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    }}>
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{initial}</span>
        <span className="max-w-[120px] truncate">{label}</span>
      </button>
      <div id={panelId} hidden={!open} className="absolute right-0 top-10 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900"><UserRound className="h-4 w-4" />{label}</div>
          <div className="mt-1 truncate text-xs text-slate-500">{session?.user?.email || "未登录"}</div>
        </div>
        <a href="/account" className="mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><Settings className="h-4 w-4" />账户设置</a>
        {logoutError && <p role="alert" className="px-3 py-2 text-xs text-red-600">退出失败，请检查网络后重试</p>}
        <button onClick={() => { setLogoutError(false); void signOutToLogin().catch(() => setLogoutError(true)); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
          <LogOut className="h-4 w-4" />退出登录
        </button>
      </div>
    </div>
  );
}
