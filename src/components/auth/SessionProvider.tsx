"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { SessionProvider as NextAuthSessionProvider, useSession } from "next-auth/react";
import { isPrivateRoute } from "@/lib/auth-navigation";
import { isSigningOut } from "@/lib/sign-out";

function SessionBoundary({ children, localMode }: { children: React.ReactNode; localMode: boolean }) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const protectedPage = !localMode && isPrivateRoute(pathname);
  const signedIn = Boolean(session?.user?.id);
  useEffect(() => {
    if (protectedPage && status !== "loading" && !signedIn && !isSigningOut()) {
      window.location.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [protectedPage, status, signedIn]);

  // Hide private content immediately when another tab signs out as well.
  if (protectedPage && !signedIn) return <main className="claw-standalone flex min-h-screen items-center justify-center" role="status">正在确认登录状态…</main>;
  return children;
}

export function SessionProvider({ children, localMode = false }: { children: React.ReactNode; localMode?: boolean }) {
  return <NextAuthSessionProvider refetchInterval={300}>
    <SessionBoundary localMode={localMode}>{children}</SessionBoundary>
  </NextAuthSessionProvider>;
}
