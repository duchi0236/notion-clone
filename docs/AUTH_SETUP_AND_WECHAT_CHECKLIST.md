# ClawNote 账号安全与多方式登录配置 & 微信真实扫码验收清单

本文档说明邮箱验证、找回/修改密码、手机验证码（Webhook）、Google OAuth 和微信网站扫码登录的配置方式，以及微信开放平台过审后的真实扫码验收步骤。

## 1. 数据库变更

新增字段与表定义见 `prisma/schema.prisma`，幂等 PostgreSQL DDL 位于 `prisma/sql/auth-enhancements.sql`：

- `AuthProvider` 枚举新增 `GOOGLE`
- `User` 新增 `emailVerifiedAt TIMESTAMP(3)`
- 新增 `AuthActionToken` 表（仅保存一次性令牌的 HMAC-SHA256 哈希，覆盖 `EMAIL_VERIFY`、`PASSWORD_RESET`、`OAUTH_LOGIN_TICKET`）

请在隔离库先执行验证后再应用到正式库：

```bash
psql "$DATABASE_URL" -f prisma/sql/auth-enhancements.sql
```

## 2. 环境变量配置

所有外部登录与投递方式在**未配置时默认隐藏或返回 503**；非生产环境可显式打开 `CLAWNOTE_AUTH_DEV_MOCKS=1`（或单项 `CLAWNOTE_*_MOCK=1`）进行本地全链路联调。

### 2.1 邮件通道（邮箱验证 / 找回密码）

支持 **Resend HTTP API**（优先）和 **通用 SMTP**（支持 SMTPS 465 与 STARTTLS 587，兼容 QQ/163/Gmail/飞书/Resend SMTP）：

```env
EMAIL_FROM="ClawNote <no-reply@your-domain.com>"

# 方式 A：Resend HTTP API
RESEND_API_KEY="re_..."

# 方式 B：通用 SMTP（未设 RESEND_API_KEY 时生效）
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="no-reply@your-domain.com"
SMTP_PASS="your-smtp-password"
```

### 2.2 手机验证码（通用 HTTP Webhook）

```env
SMS_WEBHOOK_URL="https://your-sms-gateway.example.com/send"
SMS_WEBHOOK_TOKEN="optional-bearer-token"
```

发送请求体为 `POST application/json`：

```json
{
  "phone": "+8613800138000",
  "code": "123456",
  "purpose": "LOGIN",
  "template": "clawnote_otp",
  "expiresInSec": 300
}
```

### 2.3 Google OAuth 2.0（含 PKCE `S256`）

在 Google Cloud Console 创建 Web OAuth Client，授权回调地址填写 `${NEXTAUTH_URL}/api/auth/google/callback`：

```env
GOOGLE_CLIENT_ID="xxx.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="GOCSPX-..."
```

安全策略：防账号接管，若 Google 邮箱与现有账号重复，不会静默合并，而是提示先用邮箱登录后在 `/account` 绑定 Google。

## 3. 微信开放平台过审后的真实扫码验收清单

当前 4190 前端（`LoginPage` / `AccountPage`）与后端（`/api/auth/wechat/qrconnect`、`/api/auth/wechat/callback`、NextAuth `wechat` provider）已完成协议对齐并通过单测。待非个人主体网站应用过审并取得凭据后，按以下步骤完成真机扫码验收：

1. **环境变量配置**（必须为公网 HTTPS）：
   ```env
   NEXTAUTH_URL="https://clawnote.ink"
   WECHAT_APP_ID="wx..."
   WECHAT_APP_SECRET="..."
   CLAWNOTE_WECHAT_MOCK=0
   ```
2. **入口探测**：访问 `GET https://clawnote.ink/api/auth/capabilities`，确认返回 `"wechat": "website"`；打开 `/login` 出现「微信」标签且文案为「微信扫码登录」。
3. **新用户真机扫码建号**：点击「微信扫码登录」→ 跳转 `open.weixin.qq.com/connect/qrconnect` → 使用微信真机扫码确认 → 自动回跳 `/login?wechat=confirmed` 并进入 `/clawnote` 工作台；确认数据库生成 `AuthIdentity(provider='WECHAT')` 且 `__Host-clawnote.wechat.ticket` 一次性消费。
4. **已有邮箱账号绑定微信**：使用邮箱登录 → 进入 `/account` → 点击「绑定微信」→ 扫码确认 → 回跳 `/account?wechat=linked`，页面显示微信「已绑定」。
5. **防接管核对**：使用另一个邮箱账号尝试绑定同一微信号 → 必须回跳 `/account?wechat=taken` 并拒绝覆盖。
6. **回放与取消检查**：在微信扫码页点击取消或重放旧 `state` → 必须回跳 `/login?wechat=error`，且不创建会话。
