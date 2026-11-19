# 统一开发分支启动说明

目录：`/Users/duchi/Desktop/code/clawnote-unified-20261116`  
分支：`dev/clawnote-unified-20261116`

此页用于独立启动 Next 服务。日常 Web 预览由根目录 `npm run dev` 启动在 4190，4188 跳转到 4190。独立服务使用自己的环境配置和端口。

## 主应用（Next.js）

1. 在本目录安装依赖（不要改原运行副本）：`npm ci` 或 `npm install`。
2. 如需本地预览，复制 `.env.example` 为仅本目录使用的环境文件，填入隔离数据库连接；不要指向真实业务库。
3. 默认需要登录。只有显式设置 `CLAWNOTE_LOCAL_MODE=1` 才允许匿名本地演示。
4. 微信入口默认隐藏。只有配置了 `WECHAT_APP_ID`、`WECHAT_APP_SECRET` 和 HTTPS 的 `NEXTAUTH_URL`，或在非生产环境显式设置 `CLAWNOTE_WECHAT_MOCK=1` 时才会显示。即使入口出现，也不等于真实扫码已经验收。
5. 建议用新端口启动，例如 `PORT=32190 npm run dev:next`。隔离生产构建可用 `CLAWNOTE_DIST_DIR=.next-unified npx next build`（`.next-*` 已被忽略）。

## Astryx 预览前端（独立）

目录：`apps/astryx`。不要把它和主应用做成同一个前端。

```
cd apps/astryx
npm install --legacy-peer-deps
npm run typecheck
npm run dev:next
```

它仍应代理到你指定的 API，而不是假定自己就是 32182 的替代界面。拆包后的 `vite.config.ts` 已包含在这个子工程里。

## DSH 插件（独立）

目录：`plugins/dsh-clawnote`。安装包在 `releases/`。在插件目录运行已有测试：

```
cd plugins/dsh-clawnote
node --test tests/client.test.mjs tests/plugin.test.mjs
```

`scripts/verify-live.mjs` 会访问外部/在线环境，本轮不跑。

## 开发轮次存储（本分支新代码，未部署）

结构化数据契约、接口和说明见 `docs/DEV-CYCLE-STORAGE.md`。不要对真实业务库执行 `prisma/sql/dev-cycle-storage.sql` 或 `prisma db push`。

本地只应在隔离库验证：

```bash
npm run test:dev-cycle
./scripts/run-dev-cycle-isolated-db.sh --example
```

接口为 `/api/dev-cycles`，需要登录，且只能访问当前工作空间。没有全套 UI，也没有实时 Git 采集。

## 建议的验证命令

在本目录、使用临时环境变量、不写真实业务库、不调付费模型：

- `npm run test:auth`
- `npm run test:unit`
- `npx tsx --test src/lib/wechat-web.test.ts`
- `npx tsc --noEmit --incremental false`
- `CLAWNOTE_DIST_DIR=.next-unified npx next build`
- `apps/astryx` 下的 `npm run typecheck` 与 `npm run build`
- `plugins/dsh-clawnote` 下的 `node --test tests/*.test.mjs`

回滚见 `UNIFIED-ROLLBACK.md`。
