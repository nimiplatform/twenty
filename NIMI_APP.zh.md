# Twenty — 开源现代 CRM

Twenty 是一款本地优先的现代 B2B 客户关系管理工作台，改编自开源（AGPL-3.0）上游项目 [Twenty](https://github.com/twentyhq/twenty)。在简洁高密度的界面中管理联系人、公司账户、商机看板及关联任务与纪要，所有 CRM 数据均保存在本地设备。

## 快速上手

1. **开箱即用的 B2B 销售工作区** — 首次打开即可离线下浏览内置示例工作区，包含 6 家公司、10 位联系人、覆盖各阶段的 8 个商机以及关联任务与跟进纪要。
2. **交互式商机看板与加权预测** — 按 **Incoming → Meeting → Proposal → Negotiation → Won / Lost** 阶段管理商机，支持卡片按钮一键推进或拖拽切换阶段，实时计算活跃管道总额、加权预测营收、已赢单金额与赢单率，并支持看板与表格视图切换。
3. **记录详情抽屉与关联视图** — 点击任意联系人、公司或商机即可在右侧滑出详情面板，直接内联编辑字段、跳转关联记录、记录时间线纪要与跟进任务。
4. **CSV 导入导出与 JSON 备份** — 从左侧栏打开 **Import & Backup**，随时导出联系人/公司/商机 CSV、导入 CSV 数据，或下载与恢复完整 JSON 工作区快照。

## 按需调用的 AI 销售助手（Nimi Runtime）

点击顶部栏的 **AI Assistant** 按钮即可按需通过已连接的 Nimi PC（`crm_analyst` 槽位）使用 AI 能力：

- **会议/邮件纪要提取** — 粘贴原始客户沟通笔记（或一键载入示例笔记），自动解析结构化的公司、联系人、商机与跟进任务，确认后一键 **Save to CRM** 写入工作区。
- **管道健康诊断与跟进邮件起草** — 分析活跃商机与停滞商机，列出优先跟进建议并生成个性化跟进邮件草稿。

若 Nimi 未连接或尚未配置 `crm_analyst` 模型，点击 AI 操作会打开 Nimi Center 引导配置，不会清空或中断本地 CRM 数据。

## 跨应用集成

连接到 Nimi Runtime 后，Twenty 会被动提供 `io.github.nimiplatform.twenty.crm.v1` 只读集成能力，供获授权的 Nimi 应用或智能体查询本地 CRM：

- `crm.list_opportunities` — 查询商机列表及公司、联系人、金额、加权预测与阶段统计。
- `crm.list_contacts` — 查询联系人列表及所属公司、职位、邮箱、标签与关联商机统计。

## 数据与隐私

- 所有公司、联系人、商机、任务与纪要数据均保存在本地浏览器 `localStorage` 中。
- 不依赖外部 CRM 后端，不含遥测或第三方账户登录。
- 仅在您于 **AI CRM Assistant** 抽屉中主动提交时，相关笔记或管道摘要才会发送至您配置的 Nimi Runtime 模型。

## 限制说明

- 本独立版完全在客户端运行，无需 NestJS、PostgreSQL 或 Redis 服务端组件，不包含多用户实时云端同步或企业版服务端功能。
- 本地数据与当前浏览器配置或应用源绑定，清理站点数据前建议先导出 JSON 备份。

## 帮助与上游项目

- Twenty Nimi 适配与问题反馈：https://github.com/nimiplatform/twenty/issues
- 上游 Twenty 仓库（AGPL-3.0）：https://github.com/twentyhq/twenty
- 上游 Twenty 文档：https://docs.twenty.com
