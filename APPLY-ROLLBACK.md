# 如何审阅、应用与回滚

本线只是本地隔离副本，**没有**应用到 32182 / 4188，也没有推送远端。

## 路径

- 本整合线：`/Users/duchi/Desktop/code/clawnote-fix-checkpoint-20261116`
- 分支：`fix/checkpoint-integrate-20261116`（基于 55950e2，无 upstream）
- 第一批修复线（仍保留）：`/Users/duchi/Desktop/code/clawnote-fix-20261116` @ 2460258
- Astryx 拆包隔离副本：`/Users/duchi/Desktop/application/clawnote-astryx-fix-20261116`

## 还缺什么才能用于当前运行版本

1. 明确确认要把本整合线作为产品入口，而不是继续只用 candidate。
2. 决定协作失败是「只读」还是「本地编辑」。
3. 在隔离环境做一次不写真实业务库的完整预览（可另开端口，不替换 32182）。
4. 单独确认后，才可把本线同步到 candidate、替换或重启服务、或推送远端。
5. 若要让 4188 使用拆包结果，需单独确认后才写回 Astryx 运行目录。
6. 生产相关：微信资质、付费模型、对象存储、prisma migrate deploy、HTTPS / 备份，仍需另授权。

## 回滚

- 丢弃本隔离线：不要改其他副本；删除本 worktree / 分支即可。原检查点 worktree、candidate、主仓库 dirty 树、4188 不受影响。
- 不要在本线上对已推送历史做 reset hard 或 rebase（本分支尚未推送）。
- 不要把 `.env`、密钥、真实业务库拷进任何副本。
