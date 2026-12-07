-- ClawNote Auth Enhancements: email verification, password reset, Google OAuth
-- Safe idempotent PostgreSQL DDL. Apply on an isolated database before production.

ALTER TYPE "AuthProvider" ADD VALUE IF NOT EXISTS 'GOOGLE';

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "AuthActionToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AuthActionToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuthActionToken_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AuthActionToken_tokenHash_key"
  ON "AuthActionToken"("tokenHash");

CREATE INDEX IF NOT EXISTS "AuthActionToken_userId_purpose_idx"
  ON "AuthActionToken"("userId", "purpose");

CREATE INDEX IF NOT EXISTS "AuthActionToken_email_purpose_idx"
  ON "AuthActionToken"("email", "purpose");
