import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getAuthCore } from "@/lib/auth-core";
import { AuthError } from "../../packages/auth-core/src/index";
import { prisma } from "@/lib/prisma";
import { googleOAuthConfig, readGoogleTicket } from "@/lib/google-oauth";
import { readWechatTicket, wechatLoginMode } from "@/lib/wechat-web";

// 四种登录方式统一经 @clawnote/auth-core；NextAuth 负责 Web 会话（JWT cookie）。
// 重校验（OTP / 微信 ticket / Google OAuth ticket）在各自 API 路由完成，这里只消费结果换 user。
export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Email and password",
      credentials: { email: { label: "Email", type: "email" }, password: { label: "Password", type: "password" } },
      async authorize(credentials) {
        try {
          const core = await getAuthCore();
          const { user } = await core.password.login({ email: credentials?.email ?? "", password: credentials?.password ?? "" });
          return { id: user.id, email: user.email ?? undefined, name: user.name ?? user.email ?? undefined, image: user.avatarUrl ?? undefined, tv: user.tokenVersion } as never;
        } catch (error) {
          if (error instanceof AuthError) {
            if (error.code === "RATE_LIMITED") throw new Error("RATE_LIMITED");
            return null;
          }
          console.error("[auth] Password login unavailable");
          throw new Error("AUTH_UNAVAILABLE");
        }
      },
    }),
    CredentialsProvider({
      id: "phone-otp",
      name: "Phone code",
      credentials: { phone: { label: "Phone", type: "text" }, code: { label: "Code", type: "text" } },
      async authorize(credentials) {
        try {
          const core = await getAuthCore();
          const { user } = await core.phone.login({ phone: credentials?.phone ?? "", code: credentials?.code ?? "" });
          return { id: user.id, email: user.email ?? undefined, name: user.name ?? undefined, image: user.avatarUrl ?? undefined, tv: user.tokenVersion } as never;
        } catch {
          return null;
        }
      },
    }),
    CredentialsProvider({
      id: "wechat",
      name: "WeChat",
      credentials: { ticket: { label: "Ticket", type: "text" } },
      async authorize(credentials, request) {
        try {
          const secure = wechatLoginMode() === "website";
          const ticket = readWechatTicket(request.headers?.cookie, secure) || credentials?.ticket || "";
          if (!ticket) return null;
          const core = await getAuthCore();
          const { user } = await core.wechat.exchange(ticket);
          return { id: user.id, email: user.email ?? undefined, name: user.name ?? undefined, image: user.avatarUrl ?? undefined, tv: user.tokenVersion } as never;
        } catch {
          return null;
        }
      },
    }),
    CredentialsProvider({
      id: "google",
      name: "Google",
      credentials: { ticket: { label: "Ticket", type: "text" } },
      async authorize(credentials, request) {
        try {
          const secure = Boolean(googleOAuthConfig()?.origin.startsWith("https://"));
          const ticket = readGoogleTicket(request.headers?.cookie, secure) || credentials?.ticket || "";
          if (!ticket) return null;
          const core = await getAuthCore();
          const { user } = await core.oauthTicket.exchange(ticket);
          return { id: user.id, email: user.email ?? undefined, name: user.name ?? user.email ?? undefined, image: user.avatarUrl ?? undefined, tv: user.tokenVersion } as never;
        } catch {
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as { id: string }).id;
        token.tv = (user as { tv?: number }).tv ?? 0;
      }
      if (!token.id) return {};
      const current = await prisma.user.findUnique({ where: { id: String(token.id) } });
      if (!current || current.tokenVersion !== token.tv) return {};
      token.name = current.name;
      token.email = current.email;
      token.picture = current.avatarUrl;
      return token;
    },
    async session({ session, token }) {
      if (!token.id) {
        session.user = undefined;
      } else if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.image = token.picture;
        (session.user as { tv?: number }).tv = typeof token.tv === "number" ? token.tv : 0;
      }
      return session;
    },
  },
};
