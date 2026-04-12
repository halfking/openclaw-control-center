# LOCAL_API_TOKEN 使用与排查指南

此文档说明如何在本地设置和排查 `LOCAL_API_TOKEN`（本机共享口令），用于解锁控制中心的受保护写操作（保存、导入、审批、hall/task-room 写入等）。

快速步骤

- 在仓库根目录复制示例：

  cp .env.local.example .env

- 编辑 `.env`，把 `LOCAL_API_TOKEN` 设置为一个足够长的随机字符串，例如：

  LOCAL_API_TOKEN=0123abcd...（建议用 32 字节 hex）

- 重启开发服务器：

  npm run dev:ui

- 在浏览器控制台注入 token（替换 <token>）：

```js
localStorage.setItem('openclaw:local-api-token', '<token>');
location.reload();
```

常见问题与排查

- 提示“Missing local token”或 401：确保客户端发送了 header `x-local-token` 或 `Authorization: Bearer <token>`，或已在 localStorage 注入 token。
- 提示“Invalid local token”或 403：检查 `.env` 中 `LOCAL_API_TOKEN` 是否与客户端使用的 token 完全一致，注意不要包含引号、键名前缀或换行。
- 写操作仍被阻止：确认 `.env` 中 `IMPORT_MUTATION_ENABLED=true`（写入路径需启用）且 `READONLY_MODE` 配置符合预期。
- Token 长度或字符问题：系统会拒绝超过 256 字符或包含控制字符的 token，请使用短于 256 且仅包含可见字符的随机串。

自动化/工具

- 已提供脚本 `scripts/set-local-token.sh`：会从本地 `.env` 读取 `LOCAL_API_TOKEN`，并复制到剪贴板，同时打印浏览器注入片段。用法：

  ./scripts/set-local-token.sh

安全注意

- 不要把真实的 `.env` 提交到仓库。已在仓库中添加 `.env.local.example` 作为示例。
- 仅在受信任的本地网络与开发机器上启用写入和 token。生产环境应谨慎管理访问。
