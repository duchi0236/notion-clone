# ClawNote Feature Completion Matrix

This document tracks the functional completion status by product layer.

本文件当前对应隔离整合线 `fix/checkpoint-integrate-20261116`（基线 55950e2 + 认证 / DeepSeek / 文档与测试修复）。未写回运行中的 candidate 或主仓库 dirty 树。

## Phase 1: Yuque-level document experience

| Feature | Status | Notes |
|---|---|---|
| Document-only mode | Done | `/clawnote` defaults to minimal document UI |
| Document tree | Done | nested tree, collapse/expand |
| Document search | Done | client search wired to tree |
| Document drag move | Done | drag to parent/root, API backed |
| Rich text editing | Done | TipTap editor |
| File upload in editor | Done | image insert and attachment link |
| Markdown export | Done | `/api/documents/:id/export/markdown` |
| Markdown import | Done | `/api/documents/import/markdown` |
| Comments API | Done | UI drawer available |
| Version history API | Done | snapshot and restore available |
| Version/comment drawer | Done | optional right side panel |
| Publish/share API | Done | public read page `/public/docs/:id` |
| Share dialog | Done | publish/unpublish and copy link |
| Archive/restore | Done | archive page and restore API |
| Permanent delete | Done | purge API |
| Permission dialog | Done | publish, AI-readable, AI-writable switches |
| Folder-level permissions | Planned | not required for personal MVP |
| Realtime collaboration | Partial | 代码存在（y-websocket、`/api/collab/token`、编辑器接入）。需 `NEXT_PUBLIC_COLLAB=1` 且票据签发成功才会连接。配置或服务缺失时，本整合线按检查点基线进入已保存内容的只读副本；第一批 auth 线曾改为本地编辑，产品方向仍待决定。真实双客户端协作仍待验证。 |

## Phase 2: Notion-level structured workspace

| Feature | Status | Notes |
|---|---|---|
| Collection model | Done | Prisma Collection / CollectionRow |
| Collection CRUD | Done | `/api/collections` |
| Row CRUD | Partial | standalone row update endpoint added; nested endpoint still being completed |
| Table view | Done | `/database` MVP |
| Board view | Done | `/database` MVP |
| Calendar view | Done | `/database` MVP |
| Gallery view | Done | 本整合线包含 `/database` 与 bitable 的 `GalleryView`，以及检查点中的素材库、素材画廊与文档内嵌数据库画廊。 |
| Field schema editor | Next | next implementation target |
| Filter/sort UI | Next | next implementation target |
| Page-as-record | Planned | documentId on row exists |
| Relation/Rollup | Planned | future advanced database phase |
| Formula | Planned | future advanced database phase |
| Embedded database block | Planned | block type exists |

## Phase 3: ClawNote AI-native differentiation

| Feature | Status | Notes |
|---|---|---|
| AI decoupling design | Done | `docs/AI_DECOUPLING_ARCHITECTURE.md` |
| Domain contracts | Done | `src/lib/domain.ts` |
| Knowledge sync | Done | `/api/knowledge/sync` |
| Knowledge search | Done | `/api/knowledge/search` |
| Knowledge status | Done | `/api/knowledge/status` |
| AI Draft service | Done | draft stored as KnowledgeObject currently |
| AI Draft API | Done | list/create/status/merge |
| AI Draft UI | Done | `/ai-drafts` |
| Agent create draft | Done | `/api/agent/create-draft` |
| Agent direct write | Done | high-permission route retained |
| Built-in DeepSeek runtime | Done | `src/lib/agent/builtin-runtime.ts`; search/read/draft tools, 8 rounds |
| Runtime provider switch | Done | DeepSeek/custom -> builtin; others -> OpenClaw |
| Encrypted workspace AI key | Done | AES-256-GCM in `src/lib/crypto/secrets.ts` |
| Streamed DeepSeek replies | Planned | non-stream MVP |
| Agent task/calendar write tools | Planned | preview/apply tools remain OpenClaw-only |
| Memory review | Done | `/memory` |
| pgvector SQL | Done | `prisma/sql/pgvector.sql` |
| Real embedding worker | Planned | provider not wired yet |
| Rerank | Planned | future enhancement |
| Citation UI | Planned | search returns citation data |

## Mobile

| Feature | Status | Notes |
|---|---|---|
| Expo project | Done | 存在两套工程：`apps/mobile` 与仓库根 `mobile/`。本轮未做真机验收。 |
| Root layout | Done | tabs based（代码存在） |
| Documents home | Done | API backed MVP（代码存在；端到端待验证） |
| Database mobile | In progress | 文件创建部分被安全检查挡住；完整写入待验证 |
| AI mobile | Planned | next target |
| Inbox mobile | Planned | next target |
| Offline cache | Planned | SQLite/MMKV stack declared；未验收 |

## Production

| Feature | Status | Notes |
|---|---|---|
| Docker Compose | Done | dev and prod variants |
| Nginx config | Done | HTTPS reverse proxy template |
| Env validation | Done | `src/lib/env.ts` |
| Health check | Done | env + DB health |
| Backup scripts | Done | backup and restore shell scripts |
| CI build workflow | Done | GitHub Actions；本隔离线已把触发范围扩到 feat/fix/codex/refactor 分支，并加入不连业务库的 `test:auth` / `test:agent`。尚未推送，远端 CI 未因此改变。 |
| Migrations | Planned | still using db push in some docs |
| Object storage | Planned | env prepared, code not wired |
| Rate limiting | Partial | 登录限流已实现（`src/lib/redis-rate-limiter.ts`，可走 Redis 或内存回退）。不是全站限流。 |
| Observability | Planned | monitoring docs exist, runtime missing |
