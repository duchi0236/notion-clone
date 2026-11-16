# Mermaid 大 chunk 审查（隔离构建，未写回 4188）

结论：现有动态加载已经把成本从首屏主包挪到「第一次渲染 Mermaid 块」；再按文件拆 mermaid 内部模块收益很小，也不应只靠提高 warning 阈值来掩盖体积。

证据：

- `RenderedBlocks.tsx` 中 `MermaidPreview` 使用 `await import("mermaid")`，注释写明普通文稿不应下载图表引擎。
- 隔离 `vite.config.ts` 把 `mermaid` / `cytoscape` / `dagre` / `khroma` 打进独立 `mermaid` chunk。
- 隔离构建结果：主包约 1,370 kB；`mermaid-*.js` 约 3.0–3.16 MB。警告来自此异步 chunk，不是主包回潮。

为什么不再继续拆：

- Mermaid 运行时会拉齐自己的布局依赖（cytoscape、dagre 等），拆成更多同步碎片通常不会减少首次图表渲染的下载总量，还容易造成循环依赖或重复模块。
- 没有 Mermaid 块的文档路径不会加载该 chunk。
- 把 `chunkSizeWarningLimit` 抬到 3 MB 以上只会让警告消失，不会让用户少下任何字节。本副本保持 2000 kB 阈值，以便体积回潮时仍能看见警告。

若以后要再降成本，应考虑可选插件/按需语言包或替换更轻的图表方案，而不是在本轮继续切包。该分析只写在隔离副本，未改运行中的 4188。
