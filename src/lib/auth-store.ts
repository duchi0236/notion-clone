// Prisma 版 AuthStore：把 @clawnote/auth-core 接到 ClawNote 现有库。
// 兼容点：findIdentity(PASSWORD) 在无 AuthIdentity 行时回落读 User.password（存量用户免回填即可登录）。
// 首登隐式建号时同步建默认 Workspace + OWNER 成员（与 ensureWorkspace 行为一致）。
import { prisma } from "@/lib/prisma";
import type { ActionTokenPurpose, ActionTokenRecord, AuthIdentity, AuthProvider, AuthStore, AuthUser } from "../../packages/auth-core/src/index";

type PUser = {
  id: string;
  email: string | null;
  emailVerifiedAt: Date | null;
  phone: string | null;
  name: string | null;
  avatarUrl: string | null;
  tokenVersion: number;
};

function toAuthUser(u: PUser): AuthUser {
  return {
    id: u.id,
    email: u.email,
    emailVerifiedAt: u.emailVerifiedAt?.getTime() ?? null,
    phone: u.phone,
    name: u.name,
    avatarUrl: u.avatarUrl,
    tokenVersion: u.tokenVersion,
  };
}

export const prismaAuthStore: AuthStore = {
  async findIdentity(provider, providerAccountId) {
    const row = await prisma.authIdentity.findUnique({
      where: { provider_providerAccountId: { provider: provider as never, providerAccountId } },
      include: { user: true },
    });
    if (row) {
      const identity: AuthIdentity = {
        id: row.id,
        userId: row.userId,
        provider: row.provider as AuthProvider,
        providerAccountId: row.providerAccountId,
        secretHash: row.secretHash,
        unionid: row.unionid,
        openid: row.openid,
        isPrimary: row.isPrimary,
        createdAt: row.createdAt.getTime(),
        lastUsedAt: row.lastUsedAt?.getTime() ?? null,
      };
      return { identity, user: toAuthUser(row.user) };
    }
    // 存量密码用户回落（User.password）
    if (provider === "PASSWORD") {
      const u = await prisma.user.findUnique({ where: { email: providerAccountId } });
      if (u?.password) {
        return {
          identity: {
            id: `legacy_${u.id}`,
            userId: u.id,
            provider: "PASSWORD",
            providerAccountId,
            secretHash: u.password,
            unionid: null,
            openid: null,
            isPrimary: true,
            createdAt: u.createdAt.getTime(),
            lastUsedAt: u.lastLoginAt?.getTime() ?? null,
          },
          user: toAuthUser(u),
        };
      }
    }
    return null;
  },

  async listIdentitiesByUser(userId) {
    const rows = await prisma.authIdentity.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
    const list: AuthIdentity[] = rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      provider: row.provider as AuthProvider,
      providerAccountId: row.providerAccountId,
      secretHash: row.secretHash,
      unionid: row.unionid,
      openid: row.openid,
      isPrimary: row.isPrimary,
      createdAt: row.createdAt.getTime(),
      lastUsedAt: row.lastUsedAt?.getTime() ?? null,
    }));
    // 兼容存量仅在 User.password 存哈希的账号
    if (!list.some((item) => item.provider === "PASSWORD")) {
      const u = await prisma.user.findUnique({ where: { id: userId } });
      if (u?.password && u.email) {
        list.unshift({
          id: `legacy_${u.id}`,
          userId: u.id,
          provider: "PASSWORD",
          providerAccountId: u.email,
          secretHash: u.password,
          unionid: null,
          openid: null,
          isPrimary: true,
          createdAt: u.createdAt.getTime(),
          lastUsedAt: u.lastLoginAt?.getTime() ?? null,
        });
      }
    }
    return list;
  },

  async findUserById(id) {
    const u = await prisma.user.findUnique({ where: { id } });
    return u ? toAuthUser(u) : null;
  },

  async findUserByEmail(email) {
    const u = await prisma.user.findUnique({ where: { email } });
    return u ? toAuthUser(u) : null;
  },

  async createUserWithIdentity({ user, identity }) {
    const created = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          email: user.email ?? null,
          emailVerifiedAt: user.emailVerifiedAt ? new Date(user.emailVerifiedAt) : null,
          phone: user.phone ?? null,
          name: user.name ?? (user.email ? user.email.split("@")[0] : "用户"),
          avatarUrl: user.avatarUrl ?? null,
          password: identity.provider === "PASSWORD" ? identity.secretHash ?? null : null, // 双写，迁移期兼容
        },
      });
      await tx.authIdentity.create({
        data: {
          userId: u.id,
          provider: identity.provider as never,
          providerAccountId: identity.providerAccountId,
          secretHash: identity.secretHash ?? null,
          unionid: identity.unionid ?? null,
          openid: identity.openid ?? null,
          isPrimary: identity.isPrimary,
        },
      });
      const ws = await tx.workspace.create({
        data: { name: `${u.name ?? "我"} 的知识库`, icon: "🧠", description: "Personal ClawNote workspace", ownerId: u.id },
      });
      await tx.workspaceMember.create({ data: { userId: u.id, workspaceId: ws.id, role: "OWNER" } });
      return u;
    });
    const idn: AuthIdentity = { id: `idn_${created.id}`, userId: created.id, ...identity };
    return { user: toAuthUser(created), identity: idn };
  },

  async addIdentity(userId, identity) {
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.authIdentity.create({
        data: {
          userId,
          provider: identity.provider as never,
          providerAccountId: identity.providerAccountId,
          secretHash: identity.secretHash ?? null,
          unionid: identity.unionid ?? null,
          openid: identity.openid ?? null,
          isPrimary: identity.isPrimary,
        },
      });
      if (identity.provider === "PHONE") {
        await tx.user.updateMany({
          where: { id: userId, phone: null },
          data: { phone: identity.providerAccountId },
        });
      }
      return created;
    });
    return {
      id: row.id,
      userId,
      provider: row.provider as AuthProvider,
      providerAccountId: row.providerAccountId,
      secretHash: row.secretHash,
      unionid: row.unionid,
      openid: row.openid,
      isPrimary: row.isPrimary,
      createdAt: row.createdAt.getTime(),
      lastUsedAt: row.lastUsedAt?.getTime() ?? null,
    };
  },

  async upsertPasswordIdentity(userId, email, secretHash) {
    const row = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { password: secretHash },
      });
      await tx.user.updateMany({
        where: { id: userId, email: null },
        data: { email },
      });
      const existing = await tx.authIdentity.findFirst({
        where: { userId, provider: "PASSWORD" },
      });
      if (existing) {
        return tx.authIdentity.update({
          where: { id: existing.id },
          data: { providerAccountId: email, secretHash, lastUsedAt: new Date() },
        });
      }
      return tx.authIdentity.create({
        data: {
          userId,
          provider: "PASSWORD",
          providerAccountId: email,
          secretHash,
          isPrimary: false,
        },
      });
    });
    return {
      id: row.id,
      userId,
      provider: "PASSWORD",
      providerAccountId: row.providerAccountId,
      secretHash: row.secretHash,
      unionid: row.unionid,
      openid: row.openid,
      isPrimary: row.isPrimary,
      createdAt: row.createdAt.getTime(),
      lastUsedAt: row.lastUsedAt?.getTime() ?? null,
    };
  },

  async markEmailVerified(userId, email, verifiedAt) {
    await prisma.user.updateMany({
      where: { id: userId, email },
      data: { emailVerifiedAt: new Date(verifiedAt) },
    });
  },

  async bumpTokenVersion(userId) {
    await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
  },
  async touchLogin(userId) {
    await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } }).catch(() => {});
  },

  async saveActionToken(rec) {
    const r = await prisma.authActionToken.create({
      data: {
        userId: rec.userId,
        email: rec.email,
        purpose: rec.purpose,
        tokenHash: rec.tokenHash,
        expiresAt: new Date(rec.expiresAt),
        consumedAt: rec.consumedAt ? new Date(rec.consumedAt) : null,
      },
    });
    return {
      id: r.id,
      userId: r.userId,
      email: r.email,
      purpose: r.purpose as ActionTokenPurpose,
      tokenHash: r.tokenHash,
      expiresAt: r.expiresAt.getTime(),
      consumedAt: r.consumedAt?.getTime() ?? null,
    };
  },
  async findActionTokenByHash(tokenHash) {
    const r = await prisma.authActionToken.findUnique({ where: { tokenHash } });
    return r ? {
      id: r.id,
      userId: r.userId,
      email: r.email,
      purpose: r.purpose as ActionTokenPurpose,
      tokenHash: r.tokenHash,
      expiresAt: r.expiresAt.getTime(),
      consumedAt: r.consumedAt?.getTime() ?? null,
    } satisfies ActionTokenRecord : null;
  },
  async consumeActionToken(id) {
    const now = new Date();
    const result = await prisma.authActionToken.updateMany({
      where: { id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    return result.count === 1;
  },
  async invalidateActionTokens(userId, purpose) {
    await prisma.authActionToken.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  },

  async saveOtp(rec) {
    const r = await prisma.phoneOtp.create({ data: { phone: rec.phone, codeHash: rec.codeHash, purpose: rec.purpose, expiresAt: new Date(rec.expiresAt), attempts: rec.attempts, consumedAt: rec.consumedAt ? new Date(rec.consumedAt) : null } });
    return { id: r.id, phone: r.phone, codeHash: r.codeHash, purpose: r.purpose, expiresAt: r.expiresAt.getTime(), attempts: r.attempts, consumedAt: r.consumedAt?.getTime() ?? null };
  },
  async latestOtp(phone, purpose) {
    const r = await prisma.phoneOtp.findFirst({ where: { phone, purpose }, orderBy: { createdAt: "desc" } });
    return r ? { id: r.id, phone: r.phone, codeHash: r.codeHash, purpose: r.purpose, expiresAt: r.expiresAt.getTime(), attempts: r.attempts, consumedAt: r.consumedAt?.getTime() ?? null } : null;
  },
  async incOtpAttempts(id) {
    await prisma.phoneOtp.update({ where: { id }, data: { attempts: { increment: 1 } } });
  },
  async consumeOtp(id) {
    await prisma.phoneOtp.update({ where: { id }, data: { consumedAt: new Date() } });
  },

  async saveTicket(rec) {
    await prisma.wechatTicket.create({ data: { ticket: rec.ticket, state: rec.state, status: rec.status, userId: rec.userId ?? null, unionid: rec.unionid ?? null, openid: rec.openid ?? null, expiresAt: new Date(rec.expiresAt), consumedAt: rec.consumedAt ? new Date(rec.consumedAt) : null } });
  },
  async getTicketByState(state) {
    const r = await prisma.wechatTicket.findUnique({ where: { state } });
    return r ? { ticket: r.ticket, state: r.state, status: r.status as never, userId: r.userId, unionid: r.unionid, openid: r.openid, expiresAt: r.expiresAt.getTime(), consumedAt: r.consumedAt?.getTime() ?? null } : null;
  },
  async getTicket(ticket) {
    const r = await prisma.wechatTicket.findUnique({ where: { ticket } });
    return r ? { ticket: r.ticket, state: r.state, status: r.status as never, userId: r.userId, unionid: r.unionid, openid: r.openid, expiresAt: r.expiresAt.getTime(), consumedAt: r.consumedAt?.getTime() ?? null } : null;
  },
  async updateTicketByState(state, expected, patch) {
    const result = await prisma.wechatTicket.updateMany({
      where: { state, status: expected, ...(expected === "PENDING" ? { expiresAt: { gt: new Date() } } : {}) },
      data: {
        status: patch.status, userId: patch.userId, unionid: patch.unionid, openid: patch.openid,
        expiresAt: patch.expiresAt === undefined ? undefined : new Date(patch.expiresAt),
        consumedAt: typeof patch.consumedAt === "number" ? new Date(patch.consumedAt) : patch.consumedAt,
      },
    });
    return result.count === 1;
  },
  async consumeTicket(ticket) {
    const now = new Date();
    const result = await prisma.wechatTicket.updateMany({
      where: { ticket, status: "CONFIRMED", consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now, status: "CONSUMED" },
    });
    return result.count === 1;
  },
};
