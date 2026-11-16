2026-11-16 UI-CONSISTENCY-05：完成主页、文档、表格、生产、日历、AI、设置的跨页审查，统一字体层级、32px普通控件、选择器、间距、玻璃参数与关闭/减少透明度降级；保留阅读/数据画布的任务差异。修复文档目录小字、更多菜单圆角、设置标题覆盖、日历手机选中日期对比度，并统一统计卡文字角色。功能布局规范保存到 docs/design/FUNCTIONAL-LAYOUT.md，主规范/摘要/令牌升级v1.3。共享样式集中于 clawnote-workbench.css；未改变业务回调、API、权限或审批。

验证：7页35组视口、3复合视图6组视口、导航保留、Agent宽度、搜索/排序入口、事件选择/焦点、玻璃降级、隔离编辑/事件保存/看板拖动；构建与预览类型检查通过。范围与未运行项见 [一致性验收](evidence/consistency/verification.md)，预览索引 evidence/consistency/index.html。保留既有打包体积警告。仍是4188独立前端，未替换32182原部署。

# ClawNote Astryx 前端状态

2026-11-13 UI-MODULES-04：日历（月/年/时间格及表格日历）、甘特（表格/生产排期）、统计与看板已继续采用 Astryx Grid、Stack、Card、Badge、Button、Table、FormLayout、SegmentedControl、Collapsible 等组合。圆环/折线几何仍使用SVG，计算与API保持原实现。手机月历改为日期格＋所选日期完整列表；看板保留整卡鼠标拖动并分离 Enter 打开/空格拖动；统计增加可展开数值明细。

验证：应用构建与隔离预览类型检查通过（既有大包警告保留）；六子视图×三视口18组无整页横向溢出。隔离数据验证月历跨日拖动、时间格新建/移动/缩放/跨日、看板键盘与鼠标排序/分组、甘特单天/记录打开、图表改类型保存与聚合明细、手机记录日历新增。实际工作区三条记录看板/甘特、日历年/月切换可用；未写入真实业务测试数据。预览入口 /evidence/composites/index.html 明确标注示例数据，刷新复原。详见 [本轮验收](evidence/composites/verification.md) 和 [组件覆盖](docs/design/ASTRYX-COVERAGE.md)。仍为4188独立前端，未替换32182部署。

2026-11-13 UI-MODULES-03：继续迁移五页剩余可对应控件。多维表格采用 Astryx Table、Tab、Selector/MultiSelector、Calendar/Popover、Dialog/Drawer、DropdownMenu、Card 和 FormLayout；生产记录采用 Tab、Collapsible 与 Table；日历事件采用 Dialog、DateInput/TimeInput 与 Collapsible；AI 接入 Chat 消息/输入/工具调用组件；设置采用 Switch、SegmentedControl、Card。共享选择、日期、时间、数字输入同步迁移。保留原业务事件、权限和 API；保持极简玻璃与文件夹式模块侧栏。

验证：TypeScript/Vite 构建通过，主包约3.55MB提示仍在；五页25组视口无整页横向溢出，实际搜索/视图/浮层/标签及设置交互通过。隔离回调验证网格文本/数字/单选/多选/日期编辑、汇总、分组、列宽，以及事件校验/全天/保存/焦点返回。不向真实后台提交测试数据。手机日期时间改分行，AI 输入框和导航、主题选项间距复查修正。

完整事件调度、甘特、统计绘图保留业务实现；看板有官方组合模板但无独立组件，本页以 Astryx Card 结合原拖动引擎。准确范围见 [组件覆盖清单](docs/design/ASTRYX-COVERAGE.md)，测试与未运行项见 [验收记录](evidence/astryx-verification.md)。五页最终截图为 evidence/astryx-v2-*.png。本次仍是4188独立预览，未替换32182部署。

2026-11-13 UI-MODULES-02：文档侧栏改为两层导航，右上角返回功能入口，保留正文和筛选/分组/目录展开状态。该模式扩展到表格与AI：表格目录通过portal复用208px侧栏，AI保留六个子入口；手机采用顶部横滚/原抽屉。多维表格、生产记录、日历、AI、设置五个主页面统一到极简玻璃规范；25个业务组件的基础按钮/输入/选择器接入Astryx适配层，复杂网格/编辑器/甘特业务保留。表格行48px，设置显示真实空间名称，材质滑块16px/58%/8px实时生效并独立持久化，原生required约束补齐。管理页链接明确指向原32182服务。

验证：npm run build（含tsc）通过，保留主包约3.2MB的既有警告；五个页面×1440/1280/1024/768/390宽共25组无整页横向溢出。表格搜索与现有五种视图切换、排序面板、生产阶段/甘特/历史切换、项目必填校验、日历日期范围校验及全天切换、AI全部子入口加载、材质滑块增减后恢复均通过。未提交新生产项目、事件、AI任务或审批，也未变更任何现有文档内容。未做所有业务写入/导入导出端到端回归；外部账户/权限/密钥管理页继续使用原应用，本次未重设计或替换原32182部署。

证据：evidence/module-layout-checks.json、module-component-migration.json，以及 bitable/production/calendar/ai/settings-glass.png 与对应手机截图；导航截图 folder-navigation-docs.png / folder-navigation-root.png。规范已同步到v1.2。

2026-11-13 两侧真实玻璃：主页/文档左栏与文档 Agent 面板覆盖同一真实页面，白色 58% + blur16px / saturate125%；清除 Agent 内层不透明底色。已有封面延伸到面板后方，正文在桌面可用区域维持最大640px，未增加任何渐变背景或改写文档数据。侧栏支持收起/展开及 Escape，Agent 关闭/Escape/输入草稿后清空通过（未发送模型任务）。1440/1280/1024/390 宽无整页横向溢出，减少透明度时两面板 blur none；主页960px正常。npm run build（含类型检查）通过，保留既有主包大小警告。证据：evidence/glass-panes-desktop.png、glass-panes-scrolled.png、glass-agent-mobile.png、glass-panes-checks.json。

2026-11-13 真实内容玻璃：取消灰色渐变与模拟反射。去除根外壳 blur，文档 sticky 顶栏使用白色 42% + backdrop-filter blur12px；主页改由外层滚动，顶栏固定在真实列表上方；Astryx 目录 Dialog 使用白色 56% + blur12px，并去除内部不透明底色。实际封面滚到顶栏下面后可见模糊的图片颜色，截图 content-glass-before.png / content-glass-after.png；移动目录截图 content-glass-mobile-drawer.png。实测正文640、主页滚动152.5时顶栏y0、搜索可打开、无横向溢出；减少透明度后blur none且底色rgb(240,240,240)。未改写任何文档数据。

2026-11-13 玻璃材质修订：纯灰底缺少可见的透光参照，改为无彩色的静止灰白光照渐变，降低外壳白色遮盖至 8%，侧栏增加斜向反射、顶栏增加纵向高光和细边缘。实测全窗口 1440×900、正文 640px、根层 blur28px；减少透明度模式为无模糊/无反射渐变。截图 home-glass-refined.png、document-glass-refined.png，数据 glass-refined-measurements.json；此次只调整材质令牌，未修改业务行为。

2026-11-13 背景修订：按用户要求将浅色底色改为 #EFEFEF，玻璃侧栏改为中性白色 22%，窄屏及透明度降级底色同步改为中性灰白。主页/文档浏览器实测底色 rgb(239,239,239)，无彩色背景图；blur(28px) 与正文 640px 保留。截图：evidence/home-neutral-glass.png、document-neutral-glass.png。

2026-11-13 布局修订：主页及文档外壳改为铺满窗口，所有断点外围留白/外壳圆角为 0，无外围投影；侧栏与顶栏玻璃保留，正文最大 640px。1440×900 实测外壳 (0,0,1440,900)、顶栏 56px；768 和 390 宽检查无整页横向溢出，底部导航保留 56px。CSS 热更新验证与截图通过，未变更业务逻辑。本次覆盖旧记录中的 24px 外围留白。证据：evidence/home-full-window.png、document-full-window.png、full-window-measurements.json。

更新：2026-11-13。阶段 UI-HOME-DOC-01。范围：独立前端中的主页、文档编辑页及共享导航/控件。

实现完成，可本机交互预览；未替换 32182 现有部署。原应用、数据库、凭据和后台权限流程未迁移。

| 需求 | 实现 | 验证 |
|---|---|---|
| HOME-01 最近/列表/收藏/搜索/创建/导入 | Astryx 组件 + 原 API | passed，UI 创建、模板、MD 导入、搜索、收藏筛选 |
| DOC-01 编辑与保存 | Astryx 控件 + 原 Tiptap | passed，正文/标题更新、刷新保留、中文插入菜单、表格插入并刷新 |
| DOC-02 页面管理 | 原文档树/父子关系/历史/评论/分享 | passed，复制、子页面、回收/恢复、评论、快照/恢复；分享/素材读取 |
| DOC-03 Agent 上下文 | 320px 面板，真实 AgentChat | passed，加载现有会话、可访问原输入；未执行模型任务 |
| UI-01 规范与适配 | 极简玻璃、字体/尺寸、响应式、Astryx 主题 | passed，桌面测量、窄屏截图、主工具栏触屏目标、减少动态/透明度 |
| BUILD-01 | React 19 / Astryx 0.7.14 / Vite | passed，类型检查与构建；主包约 3.2MB，后续可拆分非本轮页面 |

证据：[verification.md](evidence/verification.md)、[layout-measurements.json](evidence/layout-measurements.json)、evidence 下五张最终截图。

修复：中文/IME 输入时同步插入菜单查询；菜单删除回调避免把点击事件当文档 ID；回收恢复先等待服务器写入再选择，避免加载到仍归档的旧版本；恢复成功提示等待真实结果；深浅色同步 Astryx Theme；窄屏列表/Agent 操作布局修正。

边界：未做其他模块的全量业务回归、真实 AI 执行、多人同步、全量对比度/屏幕阅读器测试或生产发布。浮层退出过渡沿用组件卸载行为，未宣称所有原有复杂节点完全满足规范退出动效。详细 not_run 项见验收记录。

project-plan-sync 能力清单无需更新：本项目是独立前端，包名 clawnote-astryx-workspace，没有新增后端接口/权限，也不是该 Skill 已绑定的 clawnote 源目录；未把它重新绑定或当作 32182 已部署能力。
