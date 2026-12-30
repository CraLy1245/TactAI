# DealForge Mobile

跨境供应链谈判训练手机 App（iOS / Android / Expo Web），接入 Google Gemini API。用来帮助亚马逊跨境卖家在手机上练习 B2B 工厂谈判，并支持上传真实微信截图获取局势分析、回复建议和模拟对练。

面向 AI Agent 或新接入开发者的系统设计索引见 [`ARCHITECTURE.md`](ARCHITECTURE.md) 与 [`AGENTS.md`](AGENTS.md)。

## 功能模块

1. **实战大厅**
   - 不再内置固定预置场景，改为三种更贴近实战的开局方式：
     - **随机场景**：按难度（随机、进阶、高压、地狱级）一键生成不同工厂地区、品类和谈判矛盾，支持换一个或直接开练。
     - **对话定制场景**：像聊天一样描述产品、报价、起订量和对方卡你的点，AI 会在信息不够时追问补充，生成预览卡片后可继续发消息微调难度或条款，确认后再创建开练。
     - **导入微信截图**：选择 1 到 5 张微信聊天截图，分析对方真实意图、风险点和跳过的问题，生成可直接复制发送的回复，并可还原对手进聊天室继续练。
   - 下方 **我的场景** 仅展示你自己生成、定制或还原保存的场景，支持按来源筛选和删除。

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
│   │   ├── prisma/           # schema.prisma 与 seed.ts（仅预置 5 条基础话术，无预置场景）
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
│       │   └── scenario-builder.tsx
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

`db:setup` 会依次执行 `prisma db push`、`prisma generate` 和 `seed.ts`（清除旧预置场景，只写入 5 条基础话术）。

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

# 重新同步数据库并刷新基础话术
npm run db:setup
```

## API 概览

完整请求与响应字段见 [`ARCHITECTURE.md`](ARCHITECTURE.md#4-http-api-contract-httphost3001)。

- `GET /api/health` — 服务、SQLite、密钥与模型状态
- `GET /api/scenarios`、`POST /api/scenarios`、`DELETE /api/scenarios/:id` — 我的场景列表、保存与删除
- `POST /api/scenarios/random` — 按难度随机生成一局全新谈判场景（支持避开历史标题）
- `POST /api/scenarios/customize-chat` — 多轮对话定制场景（信息不足时追问，够用或强制生成时输出草案并支持继续微调）
- `POST /api/scenarios/from-screenshots` — 上传 1 到 5 张 base64 微信截图进行解析，可选自动生成可对练场景
- `POST /api/sessions`、`GET /api/sessions`、`GET /api/sessions/:id`、`PATCH /api/sessions/:id` — 会话创建、查询与训练/盲测模式切换
- `POST /api/sessions/:id/message` — 发送消息，返回拆分回复、对方想法、状态变化、漏题预警和阶段状态
- `POST /api/coach/draft-check` — 发前检查与 2 版改写
- `POST /api/sessions/:id/review` — 生成 6 维复盘报告并落库
- `GET /api/playbook`、`POST /api/playbook`、`PUT /api/playbook/:id`、`DELETE /api/playbook/:id` — 话术库增删改查

## 自动生成 APK 与 GitHub Release

仓库已配置 [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml)，采用 Expo CNG（不在仓库中提交 `android/` 目录，构建时由 `expo prebuild` 和 [`apps/mobile/scripts/configure-android-release.mjs`](apps/mobile/scripts/configure-android-release.mjs) 自动生成并配置）：

- **自动触发**：推送到 `main`（改动 `apps/mobile/**` 或工作流文件），或推送 `v*` 标签（如 `v1.0.1`）。
- **手动触发**：在 GitHub Actions 页面运行 `Build Android APK & Release`，可选 ABI 架构（默认 `arm64-v8a`，可选 `arm64-v8a,armeabi-v7a`）、是否发布 Release 以及是否覆盖同版本附件。
- **版本号规则**：推送 `vX.Y.Z` 标签时以标签为准；否则读取 `apps/mobile/app.json` 中的 `expo.version`（需为 `MAJOR.MINOR.PATCH` 格式），自动换算 `versionCode = MAJOR * 10000 + MINOR * 100 + PATCH`。如果对应标签的 Release 已存在且未勾选覆盖，会跳过重复发布；升版本号或推新标签即可生成新 Release。
- **产物**：每个 Release 会同时附上 `DealForge-Mobile-v<version>.apk` 与 `.sha256` 校验文件。
- **局域网访问**：配置脚本会自动为 `AndroidManifest.xml` 打开 `usesCleartextTraffic="true"`，方便安装包连接局域网 `http://<电脑IP>:3001` 后端。
- **正式签名（可选）**：未配置 Secret 时默认使用 Expo 的调试签名打包，可直接安装与同签名覆盖更新；如需使用正式发布密钥，请在 GitHub 仓库 Settings -> Secrets and variables -> Actions 中配置以下 4 项：
  - `ANDROID_KEYSTORE_BASE64`（`.jks` / `.keystore` 的 base64 字符串）
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`