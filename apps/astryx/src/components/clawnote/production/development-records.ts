/** 一张验收截图。`after` 是这一轮做完时的画面；`before` 只在同一页有上一版截图时才填。 */
export type RoundShot = {
  page: string;
  after: string;
  before?: string;
  capturedOn: string;
  /** 现在这一页的入口。本页（生产记录）不填。 */
  view?: "home" | "docs" | "bitable" | "calendar";
  note?: string;
};

export type DevelopmentRound = {
  id: string;
  date: string;
  title: string;
  summary: string;
  /** `quoted` 为真时是提需求的原话；否则是从报告里整理出的目标。 */
  ask: { text: string; quoted: boolean };
  changed: string[];
  checked: string[];
  remaining: string[];
  shots: RoundShot[];
  /** 这一轮在 DEV_STATUS 和验收报告里的出处。 */
  source: string;
};

export type FeatureProgress = {
  name: string;
  build: string;
  verify: string;
  next: string;
};

/**
 * 只描述本仓库的 ClawNote Astryx 前端。按时间从早到晚排列。
 * 内容整理自 DEV_STATUS 与验收报告，不是 Git 图，也没有写入生产数据库。
 */
export const clawnoteDevelopment = {
  subject: "ClawNote 新界面",
  compiledOn: "2026-11-17",
  rounds: [
    {
      id: "home-doc-20261113",
      date: "2026-11-13",
      title: "主页和文档搬进新界面",
      summary: "新界面先做好主页和文档两页。原来的 ClawNote 和数据照常保留。",
      ask: { text: "先把主页、文档和共用的导航搬到新界面，数据继续用原来的。", quoted: false },
      changed: [
        "主页可以看最近打开的文档，可以搜索、新建和导入",
        "文档可以编辑保存，可以管理页面",
        "文档旁边可以打开 AI 助手面板",
      ],
      checked: [
        "新建、用模板、导入、搜索、收藏试过，能用",
        "正文保存、复制、评论和快照试过，能用",
        "代码检查和打包通过",
      ],
      remaining: ["其他页面当时还没有全面回归", "真正让 AI 执行任务、多人同时编辑没有测"],
      shots: [
        { page: "主页", after: "01-home", capturedOn: "2026-11-13", view: "home" },
        { page: "文档", after: "01-docs", capturedOn: "2026-11-12", view: "docs" },
      ],
      source: "DEV_STATUS.md 中 2026-11-13 的主页与文档记录；evidence/verification.md。",
    },
    {
      id: "glass-layout-20261113",
      date: "2026-11-13",
      title: "界面铺满窗口，侧栏改成玻璃",
      summary: "同一天的几次外观调整合成一轮：去掉四周留白，侧栏和顶栏能透出后面的内容。",
      ask: { text: "让界面铺满整个窗口；玻璃效果要真的透出后面的内容，不用渐变色假装。", quoted: false },
      changed: [
        "四周留白和外框圆角去掉，界面铺满窗口",
        "底色改成中性灰",
        "侧栏和顶栏用真实的背景模糊，不再用灰色渐变模拟反光",
      ],
      checked: [
        "1440、768、390 三种宽度有测量或截图",
        "系统开启「减少透明度」时，模糊会关闭",
        "没有改动文档内容",
      ],
      remaining: [],
      shots: [
        { page: "主页", before: "01-home", after: "02-home", capturedOn: "2026-11-13", view: "home" },
        { page: "文档", after: "02-docs", capturedOn: "2026-11-13", view: "docs", note: "打开了右侧的 AI 助手面板。" },
      ],
      source: "DEV_STATUS.md 中 2026-11-13 的玻璃与布局修订。当天的几次小修订合在这一轮，细节在 DEV_STATUS 里分条记录。",
    },
    {
      id: "modules-02-20261113",
      date: "2026-11-13",
      title: "五个页面换成同一套外观",
      summary: "表格、生产记录、日历、AI、设置五页用上同一套玻璃风格；文档、表格和 AI 的侧栏改成两层。",
      ask: { text: "把其余五个页面也统一到新界面的风格，导航方式保持一致。", quoted: false },
      changed: [
        "文档、表格、AI 的侧栏分成两层，右上角可以回到功能入口，回来时正文和筛选不丢",
        "表格行高统一为 48px",
        "设置里显示真实的空间名称",
        "管理页的链接指向原来的 ClawNote",
      ],
      checked: [
        "打包通过",
        "五个页面在五种宽度下都没有整页横向滚动，共 25 组",
        "表格搜索和视图切换、生产阶段切换、日历校验、AI 子入口、材质滑块在本机操作过",
      ],
      remaining: ["没有提交新的生产项目、日历事件或 AI 任务", "账户和权限页面没有重做"],
      shots: [
        { page: "多维表格", before: "03-bitable-before", after: "03-bitable", capturedOn: "2026-11-13", view: "bitable" },
        { page: "日历", before: "03-calendar-before", after: "03-calendar", capturedOn: "2026-11-13", view: "calendar" },
        { page: "生产记录", after: "03-production", capturedOn: "2026-11-13" },
      ],
      source: "DEV_STATUS.md · UI-MODULES-02；evidence/module-layout-checks.json、module-component-migration.json。",
    },
    {
      id: "modules-03-20261113",
      date: "2026-11-13",
      title: "页面里的控件换成同一套",
      summary: "五个页面里的表格、选择器、日期、弹窗和开关换成统一的 Astryx 组件，功能和权限不变。",
      ask: { text: "把能对应上的控件都换成 Astryx 组件，原有功能、权限和接口保持不变。", quoted: false },
      changed: [
        "表格页用上统一的表格、选择器、日期选择和抽屉",
        "生产记录用上标签页和折叠",
        "日历事件用上对话框和日期时间输入",
        "AI 助手用上对话组件，设置用上开关",
      ],
      checked: [
        "代码检查和打包通过",
        "五个页面 25 组宽度没有整页横向滚动",
        "在隔离环境里试过表格编辑和事件校验",
        "没有往真实后台提交测试数据",
      ],
      remaining: ["事件调度、甘特图形和看板拖动还是原来的实现", "写入、导入导出没有全部从头到尾测一遍"],
      shots: [
        { page: "多维表格", before: "03-bitable", after: "04-bitable", capturedOn: "2026-11-13", view: "bitable" },
        { page: "生产记录", before: "03-production", after: "04-production", capturedOn: "2026-11-13" },
        { page: "日历", before: "03-calendar", after: "04-calendar", capturedOn: "2026-11-13", view: "calendar" },
      ],
      source: "DEV_STATUS.md · UI-MODULES-03；evidence/astryx-verification.md。",
    },
    {
      id: "modules-04-20261113",
      date: "2026-11-13",
      title: "日历、甘特、统计和看板重新搭好",
      summary: "几个复杂视图改用 Astryx 基础组件拼起来，计算方式和接口不变。",
      ask: { text: "让日历、甘特、统计、看板这些复杂视图也用同一套组件，计算和接口不动。", quoted: false },
      changed: [
        "手机上的月历改成日期格，下面列出所选日期的安排",
        "看板保留整卡拖动；Enter 打开，空格拖动",
        "统计图可以展开看具体数值",
      ],
      checked: [
        "打包和隔离预览的代码检查通过",
        "六个子视图在三种宽度下没有整页横向滚动，共 18 组",
        "用隔离的示例数据试过月历拖动、时间格和看板排序",
        "没有往真实工作区写测试数据",
      ],
      remaining: ["预览入口用的是示例数据，刷新后复原", "不能据此说真实工作区的全部业务已经验收"],
      shots: [
        { page: "看板", after: "05-kanban", capturedOn: "2026-11-13", view: "bitable", note: "真实工作区里的三条试用记录。" },
        { page: "甘特", after: "05-gantt", capturedOn: "2026-11-13", view: "bitable", note: "真实工作区里的三条试用记录。" },
        { page: "日历", after: "05-calendar", capturedOn: "2026-11-13", view: "calendar" },
      ],
      source: "DEV_STATUS.md · UI-MODULES-04；evidence/composites/verification.md。",
    },
    {
      id: "consistency-20261116",
      date: "2026-11-16",
      title: "七个页面对齐字号、间距和控件",
      summary: "主页、文档、表格、生产、日历、AI、设置逐页检查了一遍，字体、控件、间距和玻璃效果统一。",
      ask: { text: "跨页面检查一遍，把不一致的字号、控件高度和间距统一起来。", quoted: false },
      changed: [
        "七个页面用同一套字号层级和 32px 高的控件",
        "共用样式集中到一个文件，以后可以一起改",
        "每个功能放在哪里，写进了布局规范",
        "业务功能、接口、权限和审批没有改",
      ],
      checked: [
        "7 个页面 35 组宽度、3 类复合视图 6 组宽度",
        "导航保留、搜索和排序入口、事件焦点、玻璃降级",
        "隔离环境里的编辑和看板拖动",
        "打包和代码检查通过",
      ],
      remaining: ["真实写入、导入导出、AI 执行和审批的完整流程没有跑", "深色外观、放大到 200%、全部动效不在这一轮"],
      shots: [
        { page: "主页", before: "06-home-before", after: "06-home", capturedOn: "2026-11-16", view: "home" },
        { page: "文档", before: "06-docs-before", after: "06-docs", capturedOn: "2026-11-16", view: "docs" },
        { page: "多维表格", before: "06-bitable-before", after: "06-bitable", capturedOn: "2026-11-16", view: "bitable" },
      ],
      source: "DEV_STATUS.md · UI-CONSISTENCY-05；evidence/consistency/verification.md。",
    },
    {
      id: "trail-20261116",
      date: "2026-11-16",
      title: "生产记录里能看到每一轮开发",
      summary: "生产记录多了「开发轨迹」，列出新界面每一轮改了什么。",
      ask: { text: "做一下 clawNote现在这个项目最新的开发记录这个的这个功能。", quoted: true },
      changed: [
        "生产记录新增「开发轨迹」标签，默认停在最新一轮",
        "标出哪一版在预览、有没有上线",
        "阶段、证据、甘特、修订历史和 Git 读取都保留",
      ],
      checked: [
        "1440×900 下默认停在最新一轮",
        "阶段页仍然列出 8 个阶段",
        "390 宽没有整页横向滚动",
        "没有写入生产数据库",
      ],
      remaining: ["还不能自动记录：开发工具、Git 和测试的结果要手工整理进来", "不能从这里恢复代码或数据"],
      shots: [
        { page: "生产记录", before: "06-production", after: "07-production", capturedOn: "2026-11-16" },
      ],
      source: "DEV_STATUS.md · DEV-TRAIL-01；evidence/production-design/PROPOSAL.md 的第一落地步骤。",
    },
    {
      id: "production-simplify-20261116",
      date: "2026-11-16",
      title: "生产记录页精简",
      summary: "标签上方只留项目名、一行进度和文档入口；阶段的下一步操作放到标题旁边。",
      ask: { text: "从产品设计的视角优化一下这个生产页面页面样式、交互、符合简约设计功能易用", quoted: true },
      changed: [
        "去掉重复的小标题和灰底进度块；只有一个项目时不显示项目选择",
        "「开始阶段」「验收通过」放到阶段状态旁边",
        "代码基线移到阶段的工具区",
        "开发轨迹改成左边轮次、右边详情",
        "功能、权限和回调没有删改",
      ],
      checked: [
        "1440×900 看过四个标签，标签栏从距顶 354px 上移到 211px",
        "1280、1024、768 宽没有整页横向滚动",
        "390 宽看过展开收起、阶段选择和代码基线",
        "代码检查和打包通过",
      ],
      remaining: [
        "没有真的点「开始阶段」「验收通过」，也没有保存证据或新建项目，避免写进真实数据库",
        "360 宽时标签栏要横向滑动",
        "深色外观和放大到 200% 没有看",
      ],
      shots: [
        { page: "开发轨迹", before: "07-production", after: "08-trail", capturedOn: "2026-11-16" },
        { page: "阶段与证据", before: "08-stages-before", after: "08-stages", capturedOn: "2026-11-16" },
      ],
      source: "DEV_STATUS.md · PRODUCTION-UX-01。",
    },
    {
      id: "process-view-20261116",
      date: "2026-11-16",
      title: "开发过程配上截图和步骤",
      summary: "「开发轨迹」改成「开发过程」：一条线看全程，每一轮有截图，按同样的五步讲清楚。",
      ask: { text: "过程中不太让人可以理解，能不能通过一种产品形态的方式进行表达，好好帮我设计一款这样的产品。", quoted: true },
      changed: [
        "顶部一条线列出每一轮，从早到晚；线的尽头是还没到的「上线」",
        "每一轮配上当时的验收截图；有上一版的，可以切换「改之前 / 改之后」",
        "每一轮按同样五步写：起因、改了什么、检查过什么、还差什么、上线了吗",
        "标题和说明换成不带术语的说法",
        "再次打开时，提示上次看到第几轮、之后新增几轮",
        "原来的内容都保留：出处收进「这些说法的依据」，预览和发布的说明收进「这些记录从哪来」",
      ],
      checked: [
        "1440×900：点每一站、左右方向键、上一轮 / 下一轮都能切换",
        "前 8 轮的 26 张截图都能打开；改之前 / 改之后和多页切换正常",
        "1280、1024、768、390 宽没有整页横向滚动",
        "代码检查和打包通过",
      ],
      remaining: [
        "记录还是手工整理的，不会自动更新",
        "前 6 轮的「起因」是从报告里整理的目标，不是当时的原话",
        "截图只有电脑宽度的；想看细节要打开原图",
        "深色外观和放大到 200% 没有看",
      ],
      shots: [
        { page: "开发过程", before: "08-trail", after: "09-process", capturedOn: "2026-11-16", note: "画面里选中的是第 6 轮。" },
      ],
      source: "DEV_STATUS.md · PROCESS-VIEW-01。",
    },
  ] satisfies DevelopmentRound[] as DevelopmentRound[],
  features: [
    { name: "主页", build: "主要功能做好了", verify: "查过一部分", next: "统一入口后再回归一遍" },
    { name: "文档编辑", build: "主要功能做好了", verify: "查过一部分", next: "多人协作和异常恢复" },
    { name: "多维表格", build: "各个视图做好了", verify: "在隔离数据上查过一部分", next: "完整的写入和导入导出" },
    { name: "生产记录", build: "阶段、轮次、表态和脚本记录做好了", verify: "测试项目上查过写入、脚本和页面；ClawNote 的 9 轮是补录", next: "系统读屏没有跑；补录的轮次没有手机截图" },
    { name: "日历", build: "操作做好了", verify: "在隔离数据上查过一部分", next: "真实事件的完整回归" },
    { name: "AI 助手", build: "做了一部分", verify: "完整流程还没验证", next: "从真实模型到验收和撤回" },
    { name: "设置与账户", build: "做了一部分", verify: "外观查过一部分", next: "账户操作仍在原来的 ClawNote" },
  ] satisfies FeatureProgress[],
};

export function developmentRecordApplies(project: { name: string; key: string; root: string } | null) {
  if (!project) return false;
  return project.root.includes("clawnote-astryx");
}
