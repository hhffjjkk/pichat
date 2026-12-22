# Pi Chat

基于 [pi-coding-agent](https://github.com/earendil-works/pi-coding-agent) 的本地优先 AI 对话与 Coding Agent 应用。后端使用 Hono + TypeScript，前端使用 React + Vite + Tailwind CSS，支持流式对话、工具调用、技能（Skills）、MCP 扩展、附件上传、会话明细面板，以及 Langfuse 全链路可观测性。

![Pi Chat 对话界面](./docs/images/chat.png)

## 功能特性

- **流式对话体验**：SSE 实时推送思考过程、文本增量、工具调用与运行状态；支持 Markdown / GFM 渲染、代码块、消息复制。
- **多模型与思考强度**：通过环境变量配置 OpenAI 兼容模型提供方，支持在 Composer 中切换模型和思考强度。
- **会话明细面板**：展示模型、思考强度、运行状态、上下文用量、token 与费用统计；支持手动压缩上下文、导出 JSONL / HTML、查看运行时时间线，以及按会话配置自动压缩、自动重试、队列消费模式和工具开关。
- **Skills 技能系统**：从 `skills/<name>/SKILL.md` 加载技能，按会话勾选启用；技能说明会注入系统提示词，模型可按需读取并遵循技能规范。仓库内置 `baoxiao` 差旅报销技能示例。
- **附件与多模态输入**：支持上传图片（作为多模态内容传给模型）和普通文件（保存到当前会话工作区的 `uploads/` 目录，并在提示词中告知模型路径）。
- **Steer / Follow-up 队列投递**：运行中可继续发送消息，选择 `steer` 插队或 `followUp` 等待当前回复完成；可配合 `all` / `one-at-a-time` 队列消费模式使用。
- **MCP 扩展**：通过 `pi-mcp-adapter` 加载 `PI_CHAT_ROOT_DIR/.mcp.json` 中的 MCP Server，按需连接远程或本地工具服务。
- **联网与自定义工具**：内置 `pi-web-access` 扩展与 `utc_time` 自定义工具，并默认提供 `read` / `bash` / `edit` / `write` 工作区工具。
- **Langfuse 可观测性**：通过 `@langfuse/pi-observability-plugin` 上报每轮对话的 Trace、LLM 调用、工具调用、Token 用量与耗时。

## 界面预览

### 对话与技能

在 Composer 中勾选技能后发送消息，模型会加载对应 `SKILL.md` 并按技能规范完成任务：

![技能选择](./docs/images/skills.png)

### 会话明细

右侧面板实时展示上下文用量、会话统计、压缩上下文与导出操作：

![会话明细 - 上下文](./docs/images/session-detail-context.png)

「本会话配置」支持会话级自动压缩、自动重试、Steer / Follow-up 消费模式以及工具覆盖开关，不会修改全局设置：

![会话明细 - 本会话配置](./docs/images/session-config.png)

### Langfuse 观测

每轮对话会上报为一个 `Pi Turn` Trace，在 Langfuse 的 Tracing 页面可以按时间查看所有对话记录：

![Langfuse Traces](./docs/images/langfuse-traces.png)

点击任意 Trace 可查看完整调用链，包含 `Conversational Turn`、多次 `LLM Call`、`Tool: read` 等 Span，以及 `session_id`、`turn_number`、模型、Token 用量和耗时等元数据：

![Langfuse Trace](./docs/images/langfuse-trace.png)

## 技术栈

| 层级 | 技术 |
| --- | --- |
| Agent 运行时 | `@earendil-works/pi-coding-agent`、`@earendil-works/pi-agent-core`、`@earendil-works/pi-ai` |
| 后端 | Node.js、TypeScript、Hono、`@hono/node-server`、pino |
| 前端 | React 19、React Router、Vite、Tailwind CSS、Radix UI、lucide-react、react-markdown |
| 扩展与观测 | `pi-mcp-adapter`、`pi-web-access`、`@langfuse/pi-observability-plugin` |
| 工程化 | pnpm workspace、tsx、oxlint、oxfmt |

## 快速开始

### 环境要求

- Node.js 22+（推荐 24）
- pnpm 10+

### 安装与启动

```bash
cd apps/pi-chat
pnpm install
cp .env.example .env
```

编辑 `.env`，至少配置模型提供方：

```dotenv
PI_CHAT_BASE_URL=https://your-openai-compatible-endpoint/v1
PI_CHAT_MODEL_ID=your-default-model
PI_CHAT_MODEL_IDS=model-a,model-b
PI_CHAT_API_KEY=your-api-key
```

启动前后端开发服务：

```bash
pnpm dev
```

- 前端：`http://127.0.0.1:5173`
- 后端 API：`http://127.0.0.1:4328`（Vite 已配置 `/api` 代理）

> `.env` 已加入 `.gitignore`，请勿提交 API Key、Langfuse 密钥或本地会话数据。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `LOG_LEVEL` | 后端日志级别，默认 `info` |
| `PI_CHAT_HOST` | 后端监听地址，默认 `127.0.0.1` |
| `PI_CHAT_PORT` | 后端监听端口，默认 `4328` |
| `PI_CHAT_ROOT_DIR` | 会话数据、`.mcp.json`、`skills/` 的根目录；默认 `~/.pi/agent/pi-chat` |
| `PI_CHAT_BASE_URL` | OpenAI 兼容模型接口 Base URL |
| `PI_CHAT_MODEL_ID` | 默认模型 ID |
| `PI_CHAT_MODEL_IDS` | 可选模型列表，逗号分隔，与默认模型共用 Base URL 和 API Key |
| `PI_CHAT_API_KEY` | 模型提供方 API Key |
| `LANGFUSE_PUBLIC_KEY` | Langfuse Public Key（不配置则不上报） |
| `LANGFUSE_SECRET_KEY` | Langfuse Secret Key |
| `LANGFUSE_BASE_URL` | Langfuse 地址，例如 `http://localhost:3000` |
| `LANGFUSE_TRACING_ENVIRONMENT` | Trace 环境标识，例如 `development` |
| `LANGFUSE_TRACING_ENABLED` | 设为 `false` 可临时关闭上报 |
| `PI_LANGFUSE_DEBUG` | 设为 `true` 输出 Langfuse 插件调试日志 |

`.mcp.json` 中的 `${VAR}` 占位符会从环境变量（包括 `.env`）展开，例如 `DIDA_API_KEY`、`VARIFLIGHT_API_KEY`。

## Skills 技能

技能目录位于 `PI_CHAT_ROOT_DIR/skills/<name>/SKILL.md`，使用 YAML Frontmatter 描述名称与触发说明：

```markdown
---
name: baoxiao
description: 根据差旅行程与费用生成合规报销清单。用于差旅报销、费用核验和自付金额计算。
---

# 报销技能（baoxiao）
...
```

使用方式：

1. 在 Composer 点击「技能」按钮，勾选本次会话要启用的技能。
2. 选中的技能会保存到会话记录，刷新页面后仍会恢复；切换会话时会按该会话的 `activeSkillNames` 恢复选择。
3. 后端只把选中的技能注入系统提示词，模型在需要时会通过 `read` 工具读取对应的 `SKILL.md`。
4. 新增或修改技能文件后，新建会话或重启服务即可生效。

仓库自带示例技能：[skills/baoxiao/SKILL.md](./skills/baoxiao/SKILL.md)。

## MCP 配置

MCP Server 配置位于 `PI_CHAT_ROOT_DIR/.mcp.json`，支持远程 HTTP Server 和本地 stdio Server。`pi-mcp-adapter` 采用按需连接方式，只有模型实际调用 `mcp` 工具时才会连接对应 Server。

Windows 下推荐使用 `npx -y <package>` 启动 stdio Server，避免使用 Linux 路径 `/tmp`：

```json
{
  "mcpServers": {
    "dida": {
      "url": "https://mcp.dida365.com",
      "headers": {
        "Authorization": "Bearer ${DIDA_API_KEY}"
      }
    },
    "12306": {
      "command": "npx",
      "args": ["-y", "12306-mcp"]
    },
    "variflight": {
      "command": "npx",
      "args": ["-y", "@variflight-ai/variflight-mcp"],
      "env": {
        "VARIFLIGHT_API_KEY": "${VARIFLIGHT_API_KEY}"
      }
    }
  }
}
```

## Langfuse 可观测性

项目在 Agent Runtime 中加载 `@langfuse/pi-observability-plugin` 扩展，上报内容包括：

- 每轮对话的根 Trace：`Pi Turn`
- 会话回合与模型调用 Span：`Conversational Turn`、`LLM Call`
- 工具调用 Span：例如 `Tool: read`
- 元数据：`session_id`、`turn_number`、`model`、`provider`、输入/输出 Token、耗时、环境等

启用步骤：

1. 部署并启动 Langfuse（本地默认地址 `http://localhost:3000`）。
2. 在 `.env` 中配置：

```dotenv
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=http://localhost:3000
LANGFUSE_TRACING_ENVIRONMENT=development
```

3. 启动 Pi Chat 并发起对话，在 Langfuse 的 Tracing 页面即可查看对应 Trace。

## 项目结构

```text
apps/pi-chat
├── server/                 # Hono 后端
│   ├── config.ts           # 全局配置、模型环境变量解析
│   ├── index.ts            # 服务入口、模型提供方注册
│   ├── routes/             # system / conversation 路由
│   └── conversation/       # 会话服务、Runtime、SSE 通道、仓储
├── shared/                 # 前后端共享类型
├── src/                    # React 前端
│   ├── components/         # Composer、SessionDetailPanel、消息与工具卡片等
│   ├── hooks/              # SSE 会话流、状态管理
│   └── api.ts              # 前端 API 封装
├── skills/                 # 项目自带技能
├── docs/images/            # README 截图资源
└── .env.example            # 环境变量示例
```

## 数据存储

默认根目录为 `~/.pi/agent/pi-chat`（可通过 `PI_CHAT_ROOT_DIR` 修改）：

```text
<PI_CHAT_ROOT_DIR>
├── records/                # 会话元数据（JSON）
├── sessions/               # pi session JSONL 文件
├── workspaces/             # 每个会话的独立工作区
│   └── <conversationId>/
│       └── uploads/        # 会话上传的普通文件
├── exports/                # 导出的 JSONL / HTML 文件
├── skills/                 # 技能目录
└── .mcp.json               # MCP Server 配置
```

## API 概览

后端基础路径为 `/api`，主要接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/system/bootstrap` | 获取可用模型与技能列表 |
| `GET` | `/api/conversation` | 会话列表 |
| `POST` | `/api/conversation` | 新建会话 |
| `GET` | `/api/conversation/:id` | 会话快照（消息、状态、`activeSkillNames` 等） |
| `PATCH` | `/api/conversation/:id` | 重命名会话 |
| `DELETE` | `/api/conversation/:id` | 删除会话及其工作区 |
| `GET` | `/api/conversation/:id/config` | 读取本会话配置 |
| `PATCH` | `/api/conversation/:id/config` | 更新模型、思考强度、会话策略、队列模式、工具开关 |
| `GET` | `/api/conversation/:id/detail` | 会话明细（上下文用量、统计信息等） |
| `POST` | `/api/conversation/:id/compact` | 手动压缩上下文 |
| `GET` | `/api/conversation/:id/export?format=jsonl\|html` | 导出会话文件 |
| `GET` | `/api/conversation/:id/events?limit=100` | 运行时事件时间线 |
| `POST` | `/api/conversation/:id/messages` | 发送消息（multipart：`text`、`behavior`、`attachments`、`skills`） |
| `POST` | `/api/conversation/:id/abort` | 中止当前运行 |
| `GET` | `/api/conversation/:id/stream` | SSE 事件流 |

## 常用脚本

在 `apps/pi-chat` 目录下执行：

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 同时启动后端与前端开发服务 |
| `pnpm server:dev` | 仅启动后端（tsx watch） |
| `pnpm web:dev` | 仅启动前端（Vite） |
| `pnpm build` | 类型检查并构建前端 |
| `pnpm lint` | 运行 oxlint |
| `pnpm format` | 运行 oxfmt 格式化 |
| `pnpm format:check` | 检查格式 |

## 注意事项

- 工作区是方便管理的目录边界，不是操作系统级沙箱；请勿在会话中暴露密钥或敏感凭据。
- Composer 中的「完整权限」当前仅为占位控件，完整权限功能尚未实现。
- 会话数据、导出文件、上传文件和 MCP 配置均保存在本地，请自行做好备份与访问控制。
