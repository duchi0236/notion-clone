# Astryx 组件覆盖与保留实现

## 2026-11-20 · 五个独立页面对齐生产记录材质

登录、账户、成员与权限、独立数据库和公开分享使用生产记录同款工作区底色与标题层级。导航、表单、成员与分享面板共用侧栏的玻璃令牌，支持关闭玻璃与系统减少透明度。数据库表格与整页 HTML 分享保留各自的内容画布，背景模糊只作用于外部工作区面板。

## 2026-11-19 · 4190 独立页面

| 入口 | Astryx 界面 | 数据与权限 |
| --- | --- | --- |
| `/login` | TabList、SegmentedControl、Card、TextInput、Button | NextAuth 与原注册、验证码、微信入口 |
| `/account` | Card、Badge、TextInput、Button | 读取当前会话，展示账号资料 |
| `/settings` | Card、Selector、TextInput、TextArea、Button | 原工作区和成员 API 校验权限，保留最后一位所有者保护 |
| `/database`、`/database/rows/:id` | TabList、Collapsible、Table、Card、共用表单组件 | 原集合、字段、视图和记录接口 |
| `/share/:id`、`/public/docs/:id` | 玻璃顶栏、Badge、阅读布局和状态 Card | 只返回仍公开且未归档的文档。保留富文本、扩展块和整页 HTML 的沙箱交互 |

登录把主操作集中在表单，账户保留栏目导航，成员页在宽屏并列显示设置与成员，在窄屏堆叠。数据库横向滚动限定在表格容器。公开分享使用稳定的纸面承载长文，工作台材质用于顶栏和导航。

## 2026-11-19 · 4190 全站复查

- 工作台的主页、文档、多维表格、生产记录、日历、AI 助手和空间设置都使用真实 Astryx 组件。开发过程的步骤展开统一使用 Astryx `Collapsible`，窄字段汇总采用 `DropdownMenu` 的图标入口。
- 文件管理与访问密钥在 4190 内使用 Astryx Button、Card、Stack、TextInput 和 Heading。两页分别调用原有的 `/api/files` 和 `/api/tokens`，沿用服务端的身份和权限校验。
- 本次复查后，账户、登录、成员管理、独立数据库和公开分享继续迁入 4190，见上方独立页面记录。
- 富文本继续使用 Tiptap。系统文件选择、日历排程、甘特、图表几何和拖放由浏览器或既有业务逻辑承担。可见界面仍复用 Astryx 组件组合。

复查调整了手机文档的分享与标签、表格目录与窄列汇总、生产记录筛选与当前轮次、日历当天高亮、AI 当前栏目，以及文件和密钥列表的窄屏排版。由 Web 入口可达的 112 个源码文件引用 39 个 Astryx 模块入口（含主题和样式）。可达源码中的原生表单控件是共享输入适配器中的 file／hidden 分支。

## 2026-11-17 桌面复查补充

七个主页面沿用实际Astryx组件及统一适配器。本次修复Button封装与旧CSS层级假设的冲突，并将主页最近/模板/回收列表、甘特条、截图入口、编辑器颜色控件继续使用Astryx List/Button，截图放大采用Dialog。Card与Table按各自padding语义组合，避免表头被裁切。

实际入口可达112个本地源码文件、39个Astryx模块路径（含样式/主题）、389处适配器引用；原生表单控件只保留适配器内file/hidden输入分支。TipTap编辑、SVG绘图、日期与甘特计算、拖动引擎仍为原业务实现；外部账户/权限/Token页面尚未迁移。不能把上述统计解释为所有DOM或全部应用页面100%迁移。

2026-11-19 起，视觉基线固定为极简玻璃工作台。v1.4 白色立体工作台已由用户撤回，不要重新打开。组件仍是当时接入的 Astryx。[当时的桌面检查](../../evidence/layout-audit-20261117/verification.md)只说明组件迁移，不代表继续使用白色面板。以下为此前各轮记录。

更新：2026-11-13，UI-MODULES-03。范围为本独立前端的多维表格、生产记录、日历、AI 助手与设置。基于安装的 `@astryxdesign/core@0.7.14`、Astryx MCP 组件文档及官方模板核查；本轮未替换原 32182 部署。

## 最新进展：UI-MODULES-04

2026-11-13：根据用户后续要求，下面四类复合视图已继续用 Astryx 基础组件组合实现。下文“没有完整组件”描述的是库的能力边界，不再意味着相应界面结构尚未迁移。

| 复合视图 | 当前组合 | 保留的业务实现 |
| --- | --- | --- |
| 日历 | Grid 日期格、Card 日期/事件、HStack/VStack 布局、Button 事件操作；手机 DayAgenda 由 Card/Stack/Button 组成 | 月历跨日拖动，时间格拖选/移动/缩放，15分钟吸附，重叠事件布局，日周月年与原 EventEditor |
| 甘特图 | Grid 行列与日期轨道、Stack 月份/字段栏、Button 任务条和记录入口；生产排期 Table + Grid + Badge + Selector | 起止日期映射、单天与跨月、未排期、反向日期回退、时间段切换、打开记录/阶段 |
| 统计图表 | Grid 响应式面板、Card、Stack 条形/图例、Button/Tooltip 数值交互、DropdownMenu、FormLayout、SegmentedControl；Collapsible + Table 展开明细 | 原分组/聚合/公式计算、四类图表、配置保存与删除确认。圆环与折线的几何绘制仍为 SVG；SVG 是组合中的绘图层，不冒称 Astryx 原生图表 |
| 看板 | HStack 画布、Card 列/记录、Badge 状态、VStack 落点与字段、Button 新增 | 原拖动引擎、同列排序、跨列分组写入、整卡鼠标拖动。Enter 打开记录，空格启动/完成键盘拖动，方向键移动 |

实际页面已使用上述组件；独立交互预览位于 `/evidence/composites/index.html`，使用明确标注的内存示例数据，刷新复原、不写入工作区。正式页面的 API、数据契约与权限逻辑保持原样。验收见 [composites/verification.md](../../evidence/composites/verification.md)。

## 已接入的真实组件

| 页面 | 本轮组件替换 | 保留行为 |
| --- | --- | --- |
| 多维表格 | Table 及表头/行/单元格/页脚；TabList/Tab；Selector/MultiSelector；Calendar + Popover；DropdownMenu；Dialog；Drawer；Card/ClickableCard；FormLayout | 搜索、筛选、排序、分组、汇总、公式、键盘编辑、列宽拖动、记录详情/评论/历史、原有视图与 API |
| 生产记录 | TabList/Tab；Collapsible；历史与排期表格的 Table；共享日期、数字与选择控件 | 阶段状态、范围与日期表单、证据登记、审批、修订历史、Git 记录、排期与依赖 |
| 日历 | TabList/Tab；事件/搜索 Dialog；DateInput/TimeInput；Selector；Collapsible；CheckboxInput | 日/周/月/年视图、事件时间校验、全天、重复、提醒、参与人、导入导出、原有拖动和事件存储逻辑 |
| AI 助手 | ChatMessageList/ChatMessage/ChatMessageBubble；ChatComposer；ChatToolCalls；Card；共享表单控件 | 原会话、流式响应、中文输入法、任务进度、审批、取消/继续/接受/撤回及六个配置入口 |
| 设置 | Switch；SegmentedControl/SegmentedControlItem；Card；Slider | 深浅色、玻璃开关、透明度/模糊/圆角偏好、真实空间身份与原管理入口 |

共享适配层使用 Astryx Button、TextInput、TextArea、CheckboxInput、DateInput、TimeInput、NumberInput、Selector、Slider。适配层保持原调用方的事件和值格式；它不是仿制的同名控件。另一个共享 Select/Switch 入口也已替换为 Astryx Selector/Switch。

## 没有可直接替换的完整组件

- **完整事件日历**：Astryx Calendar 是日期/范围选择器，并非含跨日事件、日周月年调度、重复规则和拖放的业务日历。日期选择已用 Astryx，事件画布与调度引擎保留 ClawNote 实现。
- **甘特图**：本次组件检索未找到对应组件。保留时间轴、依赖线与排期计算；生产排期的表格结构改用 Astryx Table。
- **统计图表**：检索提供分析仪表盘模板与主题用法，没有可直接承接现有统计视图的完整图表组件。保留 SVG 绘图和聚合计算，卡片及菜单用 Astryx。
- **看板**：Astryx **有官方 Kanban Board 模板**，但没有独立 Kanban 组件。官方模板也由 Card/Button/Selector/Badge/Layout 与自定义拖动逻辑组成。本页使用 Astryx Card 和控件，保留原有分组、拖动排序及保存逻辑。

因此不能宣称这五页“全部由现成 Astryx 业务组件直接拼成”。可以对应的 UI 控件已继续迁移；上述复合业务交互以 Astryx 基础组件组合实现。

## 必须保留的集成语义

- 原生 form 承担提交、浏览器必填校验；提交按钮显式指定 `type="submit"`。
- Table 内保留 colgroup/col 控制精确列宽；生产排期保留跨列/跨行表头，因为当前 TableHeaderCell 的公开属性未提供对应跨度。
- 隐藏文件选择节点与原导入/上传处理器保留，入口使用 Astryx 按钮。Astryx 存在 FileInput；这里保留原节点是为兼容既有上传协议，并非库中没有文件组件。
- 业务状态、公式、权限、审批和后台 API 不属于 UI 组件职责，保持原有实现。生产阶段可独立完成、重开，因此没有用顺序 Stepper 强行改写状态含义。
- 外部成员、权限、Token 等管理入口仍指向原应用；这些外部页面不属于本轮五页替换范围。

## 视觉与验收

沿用 [UI-SYSTEM.md](UI-SYSTEM.md)：全窗口、208px 侧栏、56px 顶栏、系统字体、数据行48px，玻璃仅覆盖真实后方内容，无蓝色或渐变背景。表格编辑抽屉移除 Astryx 内层不透明底色以保留玻璃采样。AI 输入框保留单层细边框，设置主题选项保持明确点击区域。手机事件日期和时间分行显示，防止截断。

验收记录见 [astryx-verification.md](../../evidence/astryx-verification.md)。浏览器交互与隔离数据测试已通过；未声称所有后台写入、真实 AI 执行或所有导入导出均完成端到端回归。
