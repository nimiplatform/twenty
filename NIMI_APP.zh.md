# Twenty — 原生 CRM 桌面伴侣

直接连接你的真实 **Twenty Cloud**（`https://api.twenty.com`）或自托管 **Twenty CRM** 服务器，通过官方 **Twenty Core REST API**（`/rest/companies`、`/rest/people`、`/rest/opportunities`、`/rest/notes`、`/rest/tasks`）浏览和搜索公司、联系人、商机与活动记录，显式确认写入真实纪要与任务，并按需调用 **AI 销售简报与跟进助手**。

## 当前支持能力

- **Twenty REST API 安全连接**：输入 Twenty 服务器地址与工作区 Bearer API 密钥。Electron 主进程代理通过 `GET /rest/companies?limit=1` 验证密钥，并仅向白名单源注入 `Authorization: Bearer`。
- **实时浏览与检索客户数据**：实时加载公司、联系人、商机管道、纪要与任务，启动默认未连接，零虚假示例数据。
- **真实写入纪要、任务与商机状态**：通过主进程代理强制的显式用户确认，真实创建纪要/任务并更新任务状态或商机阶段。
- **按需 AI CRM 简报与跟进起草助手**：调用 Nimi `crm_analyst` 槽位总结客户与管道风险或起草跟进文案；默认剔除原始邮箱与手机号，AI 仅提供建议，不自动修改 CRM 数据或发送邮件。

## 轻量化伴侣范围与完整服务端区别

- 本应用是**原生桌面 REST API 伴侣**，不包含内置的 NestJS、PostgreSQL 或 Redis 服务端。自定义对象建模、邮件/日历同步、自动化工作流与团队权限配置仍由你的 Twenty 服务器承担。

## 联系人 PII 与凭据保护

- Bearer API 密钥通过 Electron `safeStorage` 加密存储（`twenty-companion/connection.json`，原子 `0600` 写入），从不明文落盘。
- 联系人与商机数据仅保存在内存中，绝不写入 `localStorage`。在断开连接、退出 Nimi、撤销授权（`snapshot.revoked`）或切换账号（`view.viewKey` 变更）时，立即中止请求并清空全部凭据与内存 PII 数据。

## 限制与帮助

- 伴侣代理默认阻止 `DELETE` 操作，如需删除或合并客户记录请在 Twenty Web 端完成。
- 基于 [twentyhq/twenty](https://github.com/twentyhq/twenty)（AGPL-3.0-only）适配。反馈请前往 [nimiplatform/twenty](https://github.com/nimiplatform/twenty/issues)。
