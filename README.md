# DealForge Mobile

跨境供应链谈判训练手机 App（iOS / Android / Expo Web），接入 Google Gemini API。用来帮助亚马逊跨境卖家在手机上练习 B2B 工厂谈判，并支持上传真实微信截图获取局势分析、回复建议和模拟对练。

面向 AI Agent 或新接入开发者的系统设计索引见 [`ARCHITECTURE.md`](ARCHITECTURE.md) 与 [`AGENTS.md`](AGENTS.md)。

## 功能模块

1. **实战大厅**
   - 顶部支持导入 1 到 5 张微信聊天截图，分析对方真实意图、风险点和跳过的问题，生成可直接复制发送的回复，并可还原对手进聊天室继续练。
   - 内置 3 个难度分级的预置场景（写入 Prisma seed）：
     - 地狱级：深圳私模厂强硬销售（1000 起订、95 元不含税、限价 $45.99、声称最后一个名额实已供 4 家、防抄板、回避美国专利和华氏度切换）。
     - 进阶：1688 源头厂砍价砍 MOQ（淡季压价 12%，谈 300 台试单加第三方验货合格后付尾款）。
     - 高压：大货 12% 退货率质量索赔（追责沟通、争取免费补货或下批货款抵扣）。
   - 支持右上角 `+` 手动新建自定义谈判场景。

2. **模拟聊天室（仿微信深色界面）**
   - 全屏聊天界面（隐藏底部 Tab 栏），支持切换训练模式与盲测模式。
   - 顶部状态条实时显示对方信任、防备、让步、紧迫 4 项指标（0 到 100）及本轮变化值。
   - 当对手回避敏感问题（如专利状态、认证抬头、华氏度切换、真实供货家数）时，顶部弹出漏题预警并触发轻震动反馈，点击即可把追问话术填入输入框。
   - 对手消息按微信习惯拆成 1 到 2 条短句；训练模式下点击或长按对方气泡可查看对方内心想法。
   - 输入框旁提供把关按钮，发出前先检查底牌暴露、防同行戒心和结尾下一步动作，并给出 2 版改写供填入或复制。

3. **战绩复盘**
   - 列表展示已完成复盘的历史场次与总分趋势折线图。
   - 详情页展示总分与评级、纯 `react-native-svg` 6 维能力雷达图（信任建立、节奏把控、锚点保护、追问深度、防套路、推进动作）、做得好的地方与问题点原文、当时对方想法、参考改法及一键保存到话术库。

4. **话术库与设置**
   - 个人话术库按场景标签分类（开场背书、拿样话术、拉回追问、淡季砍 MOQ、体面撤退），支持新增、编辑、删除和一键复制回微信发送。
   - 卖家身份名片（城市、公司、类目、体量），练习和生成建议话术时自动带入。
   - 连接设置支持自定义 `API_BASE_URL` 并测试后端与 Gemini 模型连通性。

## 技术栈

- **手机端 `apps/mobile`**：React Native 0.88 + Expo SDK 58 + Expo Router + TypeScript，原生 `StyleSheet`（深色商务主题），兼容 Expo Go（`expo-image-picker`、`expo-clipboard`、`expo-haptics`、`react-native-svg`、`@react-native-async-storage/async-storage`、`lucide-react-native`）。
- **后端 `apps/api`**：Node.js 22 + Hono 5 + TypeScript + Prisma 6（SQLite）+ 官方 `@google/genai`（>= 3.8.0，Interactions API v1 Structured Outputs）。
- **仓库结构**：根目录 `package.json` 仅做脚本调度，不启用 `workspaces` hoisting，确保 `apps/api` 与 `apps/mobile` 依赖隔离，避免 Metro 冲突。

## 目录结构

```text
TactAI/
├── package.json              # 根目录统一脚本入口
├── ARCHITECTURE.md           # 完整架构文档（便于 AI 快速读取）
├── AGENTS.md                 # AI 协作规则入口
├── apps/
│   ├── api/
│   │   ├── prisma/           # schema.prisma 与 seed.ts
│   │   ├── src/
│   │   │   ├── routes/       # health / scenarios / sessions / coach / playbook
│   │   │   ├── services/     # geminiService.ts 与 demoEngine.ts
│   │   │   ├── config.ts
│   │   │   ├── db.ts
│   │   │   ├── serializers.ts
│   │   │   ├── types.ts
│   │   │   └── index.ts
│   │   └── .env.example
│   └── mobile/
│       ├── app/
│       │   ├── (tabs)/       # index / chats / reports / playbook
│       │   ├── chat/[id].tsx
│       │   ├── report/[sessionId].tsx
│       │   ├── screenshot-import.tsx
│       │   └── scenario-create.tsx
│       └── src/
│           ├── api/client.ts
│           ├── components/   # RadarChart / ScoreTrendChart / MetricBar / CoachSheet / DodgeAlertBanner / ConfirmModal
│           ├── context/AppSettingsContext.tsx
│           ├── utils/native.ts
│           ├── theme.ts
│           └── types.ts
```

## 快速开始

### 环境要求

- Node.js >= 20（当前验证环境为 Node.js 22）
- npm >= 10
- 真机调试需要手机安装 Expo Go，并与电脑处于同一局域网

### 1. 安装依赖与初始化数据库

```bash
npm run install:all
npm run db:setup
```

`db:setup` 会依次执行 `prisma db push`、`prisma generate` 和 `seed.ts`（写入 3 个预置场景和 5 条预置话术）。

### 2. 配置环境变量

复制 `apps/api/.env.example` 为 `apps/api/.env`：

```env
PORT=3001
HOST=0.0.0.0
DATABASE_URL="file:./dev.db"
GEMINI_API_KEY=""
GEMINI_FAST_MODEL="gemini-helium"
GEMINI_REASONING_MODEL="gemini-4-neon"
ALLOW_DEMO_FALLBACK="true"
```

说明：
- `GEMINI_API_KEY` 留空且 `ALLOW_DEMO_FALLBACK="true"` 时，后端自动走 `demoEngine.ts` 本地演示模式，方便先跑通界面与流程；`/api/health` 会返回 `aiMode: "demo"`。
- 配置有效 `GEMINI_API_KEY` 后，自动切换为真实 Gemini API（`aiMode: "gemini"`）。密钥只在后端读取，不会进入手机端代码。
- 复盘报告默认调用 `GEMINI_REASONING_MODEL`（`gemini-4-neon`），遇到配额受限、429、403 或 5xx 异常时自动降级到 `GEMINI_FAST_MODEL`（`gemini-helium`）。

### 3. 启动开发服务

终端 1（后端监听 `0.0.0.0:3001`）：

```bash
npm run dev:api
```

终端 2（手机端）：

```bash
# Expo Go 扫码调试（iOS / Android）
npm run dev:mobile

# 浏览器预览（建议切换到 390x844 手机视口）
npm run dev:web
```

### 4. 真机联调设置

手机打开 App 后，进入底部 话术设置，切换到 名片与设置，将 `API_BASE_URL` 改为 `http://<电脑局域网IP>:3001`（例如 `http://192.168.1.8:3001`），然后点击 测试后端与 Gemini 连通性 确认状态。

## 常用命令

```bash
# 全仓 TypeScript 类型检查（api + mobile）
npm run typecheck

# 仅构建后端 TypeScript
npm run build:api

# 重新同步数据库并写入预置数据（保留自定义记录）
npm run db:setup
```

## API 概览

完整请求与响应字段见 [`ARCHITECTURE.md`](ARCHITECTURE.md#4-http-api-contract-httphost3001)。

- `GET /api/health` — 服务、SQLite、密钥与模型状态
- `GET /api/scenarios`、`POST /api/scenarios` — 场景列表与新建
- `POST /api/scenarios/from-screenshots` — 上传 1 到 5 张 base64 微信截图进行解析，可选自动生成可对练场景
- `POST /api/sessions`、`GET /api/sessions`、`GET /api/sessions/:id`、`PATCH /api/sessions/:id` — 会话创建、查询与训练/盲测模式切换
- `POST /api/sessions/:id/message` — 发送消息，返回拆分回复、对方想法、状态变化、漏题预警和阶段状态
- `POST /api/coach/draft-check` — 发前检查与 2 版改写
- `POST /api/sessions/:id/review` — 生成 6 维复盘报告并落库
- `GET /api/playbook`、`POST /api/playbook`、`PUT /api/playbook/:id`、`DELETE /api/playbook/:id` — 话术库增删改查