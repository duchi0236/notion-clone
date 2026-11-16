# UI-MODULES-02 验证记录

日期：2026-11-13。独立 Astryx 前端 http://127.0.0.1:4188，真实后端32182。

## Passed

- 文档两层侧栏：进入只显示文档内容，返回功能入口；再次进入保留筛选与最近分组。正文标题、URL和滚动位置123px前后不变。返回后焦点归还文档入口；Escape返回。
- 多维表格：工作簿/数据表合并进主侧栏，已有表格、看板、画册、表单、甘特可切换。搜索“单天”从3条筛到1条，清空恢复；排序面板可打开关闭。
- 生产记录：真实项目载入、阶段/甘特/修订历史切换；新建表单3个必填输入均required=true，空值checkValidity=false；关闭表单未提交。
- 日历：事件弹窗在390px宽下366px宽，内部无横溢出；全天切换后时间字段隐藏，再次切换恢复；用键盘将结束时间改到开始之前，出现时间范围错误。未保存事件。
- AI：对话、能力与权限、模型与媒体、接入概览、Memory审核、活动日志均可加载；未发送任务或执行审批。
- 设置：模糊滑块键盘增1后侧栏computed blur17px，减1恢复16px；实际工作空间名称可见。
- 五页×1440/1280/1024/768/390宽共25组：documentElement无横溢出。表格保留内部横滚。
- npm run build（tsc --noEmit + vite build）成功。既有约3.2MB主包警告保留。

## Not run / 边界

未执行数据库写入端到端回归、文件导入导出、AI模型调用/审批、所有字段类型的提交验证、跨用户协作或全量对比度审计。原复杂表格、甘特、编辑器保留业务实现；本轮迁移基础交互控件和页面布局。账户/权限/密钥/旧附件页面链接回原服务，未重新设计这些外部管理页。未部署或替换32182。

## 证据

- folder-navigation-checks.json
- module-layout-checks.json
- module-component-migration.json
- folder-navigation-docs.png / folder-navigation-root.png
- bitable-glass.png / production-glass.png / calendar-glass.png / ai-glass.png / settings-glass.png
- 对应 glass-mobile.png 与 calendar-editor-glass-mobile.png
