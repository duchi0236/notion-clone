# 统一开发分支回滚说明

本分支是新建的本地 worktree 和本地提交，没有推送，也没有改正在跑的服务。

## 不需要回滚的情况

如果只是不再使用这条统一开发线，停止本目录启动的 `npm run dev` 即可。它负责 4190 和 4188 跳转；32182 服务独立运行。历史运行由 32194 提供。

## 丢掉未采纳的本地改动

只在本目录操作，不要到主仓库或运行副本里执行。不要使用 `git reset --hard` 改写已经存在的历史提交。

- 若提交还没做成，或只想丢掉工作区改动：把需要保留的文件先拷走，再删除本 worktree。
- 从主仓库登记中移除本 worktree（不会删除 3cc7d27 或其他分支）：

```
git -C /Users/duchi/Desktop/code/clawnote-fix-checkpoint-20261116 worktree remove /Users/duchi/Desktop/code/clawnote-unified-20261116
```

如果目录里还有未提交改动，先确认没有要留的文件。移除 worktree 后，如不再需要该分支，可以用 `git branch -D dev/clawnote-unified-20261116` 删除尚未推送的本地分支。

## 不要做的事

- 不要在主仓库 dirty 树、candidate 或 4188 上 reset、checkout 或覆盖。
- 不要改写 `3cc7d27`、`2460258`、`20e5248` 等既有提交。
- 不要把本分支强推到远端。
