# 7 月 design-tokens 审查

来源：`/Users/duchi/Desktop/code/notion-clone-design-tokens` @ `383652e`（2026-07-22），分支 `refactor/design-tokens`。相对后来的功能分支有 16 个仅本地提交，内容主要是把当时的界面迁到 `--claw-*` 令牌，并修对比度、深色模式边框和命令面板样式。

与统一分支起点 `3cc7d27` 比较时，这个 worktree 几乎没有独有源文件（排除 `.env` 和 TypeScript 构建缓存后为零）。也就是说，7 月的成果已经以当时文件为载体进入过主线，但随后主线、检查点、`docs/design/ui-tokens.css`、`docs/design/UI-SYSTEM.md`、`AGENTS.md` 以及 Astryx 预览又继续改过同一批样式和规范。

因此本轮没有把 7 月的 CSS 或组件样式覆盖到当前主界面，也没有覆盖 Astryx。若以后要回收某条对比度经验，应按现行令牌逐项对照，而不是整树覆盖。

被取代的主要是：当时的全局玻璃规则、document-mode 主色迁移、以及针对 2026-07 界面结构的深色模式修补。这些不能直接当成 2026-11 界面的补丁。
