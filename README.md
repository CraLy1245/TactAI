# TactAI

跨境供应链谈判训练手机 App（Android 独立安装包 / iOS / Expo Web），全部功能直接在手机本地运行，不依赖电脑或外部后端服务。安装即可使用离线演示模式，也可填入自己的 Google Gemini API Key 并通过内置网络代理探测直连官方接口。

面向 AI Agent 或新接入开发者的系统设计索引见 [`ARCHITECTURE.md`](ARCHITECTURE.md) 与 [`AGENTS.md`](AGENTS.md)。

## 核心特性

1. **完全本地运行，零外部依赖**
   - 所有场景、聊天记录、对方内心想法、复盘报告、话术库、卖家名片和模型/代理配置均保存在手机本地（`AsyncStorage`，已兼容读取旧版 `@dealforge/*` 存储键）。
   - 无需启动 `apps/api` 或配置局域网 IP；卸载前可在设置页查看本机数据统计并清理练习记录。

2. **内置 Android 原生网络代理通道（借鉴 Numa）**
   - Android Release APK 内置纯 TCP `TactAIHttpModule` 原生模块，避免 WebView/QUIC 漏流，并自动适配常见本机代理软件：
     - **自动探测（默认）**：自动检查系统代理、Karing（3066/3067 HTTP，3066 SOCKS5）、Clash / Mihomo（7890）、v2rayNG（10809 HTTP / 10808 SOCKS5）、NekoBox（2080）以及 VPN TUN 直连；对 Gemini 等海外接口优先走可用代理端口并按域名缓存通道。
     - **手动代理**：内置一键预设芯片，支持自定义 host、port 和 HTTP / SOCKS5 协议。
     - **纯直连**：适合已确认 VPN 全局 TUN 接管的环境。
   - **一键网络诊断与模型连通测试**：逐项探测直连与常见本机端口，区分网络已通但鉴权未过（401/403），自动识别 Google 地区限制（`user location is not supported`）并支持一键应用推荐代理；模型页提供真实的 `POST /v1beta/interactions` 端到端连通测试。

3. **实战大厅（借鉴 Numa 单行页头与分页布局）**
   - 不再内置固定预置场景，顶部提供 **快速开局** 与 **我的场景** 分段切换，并展示 `1x4` 紧凑数据条：
     - **随机场景**：按难度（随机、进阶、高压、地狱级）生成不同地区、品类与冲突的谈判对手，支持换一个或直接开练。
     - **对话定制**：多轮对话描述产品、报价、起订量和难谈的点，生成草案预览后可继续微调再开始。
     - **导入微信截图**：从相册选择 1 到 5 张真实微信聊天截图，分析对方意图、风险点和跳过的问题，生成可直接复制发送的回复，并可还原对手继续对练。

4. **模拟聊天室（自适应白天与黑夜界面）**
   - 全屏聊天界面，默认跟随系统浅色 / 深色外观（也可在 **话术设置 / 我的** 中手动切换），支持训练模式与盲测模式。
   - 顶部实时显示信任、防备、让步、紧迫 4 项指标及变化值。
   - 对手回避敏感问题时弹出漏题预警并触发轻震动，点击可直接将追问话术填入输入框。
   - 对手回复自动拆成 1 到 2 条短句；训练模式下**每一句话**（含开场白、每条对手气泡、每条我方消息）默认自动解码潜在意图与信号标签，支持单句收起展开及一键全部收起/展开。
   - 发送前点把关按钮检查底牌暴露、防同行戒心与结尾下一步动作，并给出 2 版口语化改写。

5. **战绩复盘与话术设置**
   - 复盘页分为 **总览**（`1x4` KPI、自适应宽度面积趋势图、6 维平均能力条）和 **历史记录**。
   - 复盘详情页分为 **能力总览**（纯 `react-native-svg` 6 维能力雷达图与维度条）、**重点复盘**（原文、对方意图、参考改法与一键收藏）和 **全句解码**（按时间顺序回看整场每一句话的意图解码）。
   - 话术设置页采用 Numa 式 4 分段布局：**话术**、**模型**、**网络**、**我的**（含外观主题切换：跟随系统 / 浅色 / 深色）。首次启动自动写入 5 条基础话术，不预置固定场景。

## 安装与使用

1. 前往仓库 [Releases](https://github.com/CraLy1245/TactAI/releases) 下载最新 `TactAI-v1.1.1.apk` 并安装到 Android 手机。
2. 安装后即可直接离线练习全部流程（默认开启本地演示引擎，界面顶部会明确标注当前为演示模式还是在线 Gemini）。
3. 如需接入在线 Gemini 模型：
   - 打开底部 **话术设置**，切换到 **模型**。
   - 填写你的 Gemini API Key（密钥仅保存在手机本地，可随时切换显示或清空），点击 **测试连通** 验证。
   - 在 **网络** 页保持 **自动探测**（或手动选择 Karing/Clash/v2rayNG 端口），点击 **一键网络诊断** 确认连通正常。

## 本地开发

```bash
# 安装手机端依赖
npm --prefix apps/mobile install

# 类型检查
npm --prefix apps/mobile run typecheck

# 浏览器预览（建议切换到 390x844 手机视口）
npm run dev:web
```

说明：
- 网页预览和 Expo Go 环境中没有打包 `TactAIHttpModule`，请求会自动走浏览器或系统 `fetch`；安装本仓库构建的 Android APK 后自动启用原生纯 TCP 与代理端口探测通道。
- `apps/api` 保留为可选的历史后端目录，手机端和 APK 不再依赖它。

## 自动生成 APK 与 GitHub Release

仓库已配置 [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml)，采用 Expo CNG：

- 不在仓库提交 `android/` 目录，构建时执行 `expo prebuild --platform android --clean --no-install` 后由 [`apps/mobile/scripts/configure-android-release.mjs`](apps/mobile/scripts/configure-android-release.mjs) 自动注入 `TactAIHttpModule.java`、`TactAIHttpPackage.java`、注册 `MainApplication.kt`、添加 R8 keep 规则并配置版本号与签名。
- 推送到 `main` 或推送 `vX.Y.Z` 标签会自动构建 `TactAI-v<version>.apk` 与 `.sha256` 校验文件并发布到 GitHub Release。
- 未配置签名 Secrets 时使用 Expo 默认调试签名；如需正式发布签名，可在仓库 Settings / Secrets and variables / Actions 配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。