# TactAI Mobile Architecture Reference

Machine-readable architecture map for AI coding agents and engineers working in `CraLy1245/TactAI`. Keep changes aligned with every invariant below.

## 1. System Overview & Hard Invariants

- **Product**: Cross-border B2B supply chain negotiation trainer mobile app (`TactAI`, Android standalone APK / iOS / Expo Web) with real WeChat screenshot analysis.
- **Standalone Local-Only Mobile Runtime (`v1.1.1`)**:
  - `apps/mobile` runs **100% locally on-device** with **zero dependency on `apps/api` or any external server**.
  - All persistence (scenarios, sessions, messages, review reports, playbook items, seller profile, theme preference, AI config, network proxy settings) lives on-device in `AsyncStorage` under `@tactai/*` (with one-time read fallback from legacy `@dealforge/*`).
  - Gemini API calls execute directly from the mobile app over REST (`POST {root}/v1beta/interactions`) with `x-goog-api-key` and `Api-Revision: 2026-05-20`.
  - When no API Key is configured and `allowDemoFallback` is enabled (`DEFAULT_AI_CONFIG.allowDemoFallback = true`), all 6 capabilities fall back transparently to the on-device `demoEngine.ts`, and headers/banners clearly surface the active mode (`在线 Gemini` vs `本地演示`).
- **Native Android HTTP Proxy (`TactAIHttp`, adapted from `Numa`)**:
  - Injected during Expo CNG prebuild by `apps/mobile/scripts/configure-android-release.mjs` into `android/app/src/main/java/com/tactai/mobile/` (`TactAIHttpModule.java` + `TactAIHttpPackage.java`).
  - Uses `BaseReactPackage` + explicit `ReactModuleInfo(..., isTurboModule = false)` so React Native 0.88 New Architecture interop exposes `NativeModules.TactAIHttp` reliably without codegen.
  - Pure-TCP `java.net.HttpURLConnection` + `java.net.Socket` port probing avoids WebView/QUIC drops, supports `auto` / `custom` / `direct` modes, probes system proxy + Karing (`3066`/`3067` HTTP, `3066` SOCKS5) + Clash (`7890`) + v2rayNG (`10809`/`10808`) + NekoBox (`2080`), caches winning channel per host in `ConcurrentHashMap`, prefers proxy-first for AI hosts (`googleapis.com`, `generativelanguage`, `openai.com`, etc.), never calls `setDoOutput(true)` on `GET`/`HEAD`, detects Google geo-blocks (`user location is not supported`), distinguishes HTTP `401`/`403` reachability from `2xx` success, and returns step-by-step diagnostics + `recommendedProxy`.
  - R8 keep rule `-keep class com.tactai.mobile.** { *; }` is appended to `android/app/proguard-rules.pro`.
  - On Expo Web / Expo Go (where `NativeModules.TactAIHttp` is absent), `nativeHttp.ts` falls back gracefully to standard `fetch`.
- **Monorepo Layout**: Root `package.json` is a script runner only. **No `"workspaces"` field** so `apps/api/node_modules` and `apps/mobile/node_modules` stay isolated. `apps/api` remains in the repository as an optional legacy server reference.
- **Mobile (`apps/mobile`)**: React Native `0.88.2` + **Expo SDK 58** + Expo Router (`apps/mobile/app/`, not `src/app/`).
  - `app.json` uses `"userInterfaceStyle": "automatic"` (adaptive light/dark splash) and `"web": { "bundler": "metro", "output": "single" }`.
  - Styling uses plain React Native `StyleSheet` + reactive `useAppTheme()` / `useThemedStyles()` backed by `DARK_THEME` (Numa-inspired OLED obsidian) and `LIGHT_THEME` (crisp alabaster + white cards) in `apps/mobile/src/theme.ts`. Default preference is `"system"` (`@tactai/theme_mode`), selectable as `跟随系统 / 浅色 / 深色` in `话术设置` -> `我的`. Do not add NativeWind or CSS compiler plugins.
  - Cross-platform rules: guard `expo-haptics` on `Platform.OS !== "web"`; keep `navigator.clipboard.writeText` fallback in `copyText`; use `ConfirmModal` and Toast instead of multi-button `Alert.alert`.
- **Copy & Tone Guardrail**: No emojis, decorative Unicode symbols (brackets, arrows, circled numbers, warning icons), `Sparkles` icons, or AI-sounding buzzwords in UI labels, seeded data, native Java messages, demo engine outputs, or Gemini prompt outputs.

## 2. File Index

### Root
| Path | Purpose |
| --- | --- |
| `package.json` | Script runner (`tactai-monorepo`, `1.1.1`, no `workspaces`) |
| `.gitignore` | Ignores `node_modules/`, `.env`, `apps/api/.env`, `apps/api/prisma/*.db*`, `apps/mobile/android/`, `*.jks`, `.expo/`, `dist/` |
| `README.md` | Human-facing usage, local AI/proxy settings, APK build & release guide |
| `ARCHITECTURE.md` | This document (canonical system map) |
| `AGENTS.md` | Concise entry rules for AI coding agents |

### Mobile (`apps/mobile`) — Primary Runtime
| Path | Responsibility & Key Exports |
| --- | --- |
| `apps/mobile/app.json` | App metadata (`TactAI`, `com.tactai.mobile`, `version: "1.1.1"`, `versionCode: 10101`, `scheme: "tactai"`, `userInterfaceStyle: "automatic"`), adaptive light/dark splash, permissions (`READ_MEDIA_IMAGES`), `web.output: "single"` |
| `apps/mobile/scripts/configure-android-release.mjs` | Expo CNG prebuild patcher: injects `TactAIHttpModule.java` + `TactAIHttpPackage.java`, registers package in `MainApplication.kt`, adds R8 keep rules, sets `usesCleartextTraffic="true"`, configures `reactNativeArchitectures` / JVM heap, version, and dual signing |
| `apps/mobile/app/_layout.tsx` | Root `Stack` (`(tabs)`, `chat/[id]`, `report/[sessionId]`, `screenshot-import`, `scenario-builder`), dynamic `StatusBar` & header colors via `useAppTheme()`, `SafeAreaProvider`, `AppSettingsProvider` |
| `apps/mobile/app/+not-found.tsx` | Fallback route linking back to `/(tabs)` |
| `apps/mobile/app/(tabs)/_layout.tsx` | Headerless 4-tab layout mounting `CustomTabBar`: `index` (实战大厅), `chats` (模拟聊天), `reports` (战绩复盘), `playbook` (话术设置) |
| `apps/mobile/app/(tabs)/index.tsx` | Numa-inspired single-row header (brand + AI mode pill), `SegmentedControl` (`快速开局` / `我的场景`), `1x4` KPI strip, hero random scenario card, 2-col quick actions (`对话定制` / `微信截图`), and saved scenarios list |
| `apps/mobile/app/(tabs)/chats.tsx` | Merged single-row header (`全部` / `进行中` / `已复盘` + `+` action), rounded session container with status pills and quick `复盘` links |
| `apps/mobile/app/(tabs)/reports.tsx` | Merged single-row header (`总览` / `历史记录` + best grade pill), `1x4` KPI strip, responsive area `ScoreTrendChart`, 6-dimension average bars, and completed review cards |
| `apps/mobile/app/(tabs)/playbook.tsx` | Merged 4-tab header (`话术` / `模型` / `网络` / `我的`), supports `?tab=ai|network|profile|playbook`, playbook CRUD with KeyboardAvoiding modal, inline AI rows + collapsible advanced settings + live `testGeminiConnection`, proxy presets/diagnostics, seller profile, appearance theme selector (`跟随系统`/`浅色`/`深色`), local counts |
| `apps/mobile/app/chat/[id].tsx` | Full-screen Chat Arena: training/blind toggle, demo badge, `MetricBar`, `DodgeAlertBanner`, split 1-2 opponent bubbles with auto-expanded per-sentence latent intent decode cards for every opponent & user message (plus `全部收起 / 全部展开`), `把关` button opening `CoachSheet`, `结束并复盘` / `查看复盘` |
| `apps/mobile/app/report/[sessionId].tsx` | Segmented (`能力总览` / `重点复盘` / `全句解码`), grade badge, 6-axis SVG `RadarChart`, dimension bars, highlights/mistakes with inner intents & reference rewrites, full chronological per-sentence decode timeline, save to playbook, blind-mode rematch |
| `apps/mobile/app/screenshot-import.tsx` | Multi-image picker (1-5 screenshots) + sample loader, explicit demo-mode warning banner with shortcut to API key settings, analysis output with `逐句意图解码`, copy/save replies, on-demand clone opponent & start |
| `apps/mobile/app/scenario-builder.tsx` | Multi-turn conversational scenario customizer with rollback on send errors, starter prompts, force-generate button, inline draft preview, save & start |
| `apps/mobile/src/types.ts` | Shared mobile types (`AIConfig`, `NetworkProxySettings`, `NetworkDiagnosticReport`, `PROXY_PRESET_OPTIONS`, `MessageIntentDecode`, `ScreenshotSentenceDecode`, `Scenario`, `SessionDetail`, `ChatMessage`, `ReviewReport`, `DraftCheckResult`, `PlaybookItem`, `clamp`, `computeGrade`) |
| `apps/mobile/src/theme.ts` | Dual `DARK_THEME` / `LIGHT_THEME` tokens, `ThemeContext`, `useAppTheme()`, `useThemedStyles()`, `useCompactLayout()`, `PLAYBOOK_TAGS`, `getDifficultyBadgeStyle(difficulty, theme)`, `getStageLabel` |
| `apps/mobile/src/utils/native.ts` | `triggerHaptic`, `copyText`, `pickWeChatScreenshots` (with web blob fallback), `formatShortTime` (with NaN guard) |
| `apps/mobile/src/context/AppSettingsContext.tsx` | Persists `@tactai/ai_config`, `@tactai/network_proxy`, `@tactai/seller_profile`, `@tactai/theme_mode` (migrating `@dealforge/*`), resolves system/light/dark `ThemeContext`, tracks live `storageStats`, renders themed safe-area Toast banner |
| `apps/mobile/src/engine/nativeHttp.ts` | JS bridge to `NativeModules.TactAIHttp` (fallback `DealForgeHttp`), Web/Expo Go `fetch` fallback, Gemini URL normalizers, error mapper |
| `apps/mobile/src/engine/intentDecoder.ts` | Pure deterministic per-sentence latent intent decoder and legacy message hydrator (`inferOpponentSentenceIntent`, `inferUserSentenceIntent`, `alignOpeningIntents`, `getMessageIntentDecode`) |
| `apps/mobile/src/engine/demoEngine.ts` | On-device offline simulator for all 6 AI capabilities with per-sentence `openingIntents`, `user_intent`, distinct `reply_bubbles`, and screenshot `sentenceDecodes` |
| `apps/mobile/src/engine/aiEngine.ts` | Direct Gemini REST client (`POST {root}/v1beta/interactions`), `max_output_tokens: 32768`, `gemini-helium` interactive `thinking_level: "low"`, balanced-brace JSON extraction, `testGeminiConnection`, per-sentence structured decoding (`user_intent`, `reply_bubbles`, `openingIntents`, `sentenceDecodes`), `reasoningModel` to `fastModel` fallback, and `demoEngine` fallback |
| `apps/mobile/src/engine/localStore.ts` | Serialized `AsyncStorage` database (`@tactai/db/*` with `@dealforge/db/*` read fallback), stores per-sentence `intentTag` / `latentIntent` on every opening, user, and opponent bubble and hydrates legacy sessions on read, auto-seeds 5 preset playbook items on first run |
| `apps/mobile/src/api/client.ts` | Local facade (`api.*`) connecting screens to `localStore` and `aiEngine` with zero external backend calls |
| `apps/mobile/src/components/*` | `CustomTabBar`, `SegmentedControl`, `RadarChart`, `ScoreTrendChart`, `MetricBar`, `DodgeAlertBanner`, `CoachSheet`, `ConfirmModal` (all consuming `useAppTheme()` / `useThemedStyles()`) |

### Optional Legacy Backend (`apps/api`)
Kept intact for reference/optional desktop web backend development (`Hono 5` + `Prisma 6 SQLite` + `@google/genai`). **Not required by the mobile app or Android APK.**

## 3. On-Device Data Storage (`AsyncStorage`)

- `@tactai/ai_config`: `{ apiKey, baseUrl, fastModel, reasoningModel, allowDemoFallback }` (reads `@dealforge/ai_config` fallback)
- `@tactai/network_proxy`: `{ mode: "auto" | "custom" | "direct", host, port, protocol: "http" | "socks" }` (reads `@dealforge/network_proxy` fallback)
- `@tactai/seller_profile`: `{ name, city, company, category, monthlyVolume }` (reads `@dealforge/seller_profile` fallback)
- `@tactai/theme_mode`: `"system" | "light" | "dark"` (defaults to `"system"`)
- `@tactai/db/scenarios`: User-created / random / chat-customized / screenshot-cloned scenarios with `openingIntents` (0 presets)
- `@tactai/db/sessions`: Active & completed sessions with live `metrics`, `lastDelta`, `lastDodgedQuestions`, `stageStatus`, `turnCount`
- `@tactai/db/messages`: Full message history including `intentTag`, `latentIntent`, `innerMonologue`, `stateDelta`, `dodgedQuestions`
- `@tactai/db/reviews`: 6-dimension post-match `ReviewReport` records
- `@tactai/db/playbook`: Preserved playbook items (seeded once with 5 preset entries when `@tactai/db/seeded_v2` is absent and no legacy data exists)

All writes inside `localStore.ts` pass through an in-memory promise queue (`runExclusive`) to prevent read-modify-write races.

## 4. Direct Gemini REST & Proxy Flow

```text
Screen -> api.* (src/api/client.ts)
  -> localStore.ts (AsyncStorage read/write)
  -> aiEngine.ts
       if (!aiConfig.apiKey)
         if (allowDemoFallback) -> demoEngine.ts (aiMode: "demo")
         else -> throw Error
       else -> nativeHttp.resilientHttpRequest({ url: "{root}/v1beta/interactions", method: "POST", ... })
         -> Android APK: NativeModules.TactAIHttp (TactAIHttpModule.java)
              1. auto mode: cached channel -> open local proxy ports (system, Karing 3066/3067, Clash 7890, v2rayNG 10809/10808, NekoBox 2080) -> direct TCP (proxy-first for AI hosts)
              2. custom mode: configured host:port (HTTP or SOCKS5) -> direct TCP fallback
              3. direct mode: pure TCP only (VPN TUN)
         -> Web / Expo Go: fetch() fallback
```

Response parsing in `aiEngine.ts`:
- `extractInteractionText` checks `output_text`, then `steps[].content[]` (`type === "model_output"`), then legacy `outputs[].text`.
- `parseJsonResponse` strips optional markdown fences and falls back to extracting the outermost balanced `{ ... }` object before `JSON.parse`.
- `generateReviewReport` automatically falls back from `reasoningModel` (`gemini-4-neon`) to `fastModel` (`gemini-helium`) on quota/429/403/404/5xx errors.

## 5. Android APK Build & GitHub Release Pipeline

- Workflow: `.github/workflows/build-apk.yml` (`contents: write`, Node 22, Temurin Java 21, Gradle 9.4.1 via `setup-gradle@v4`).
- Runs `npx expo prebuild --platform android --clean --no-install`, then `node scripts/configure-android-release.mjs` (injects `TactAIHttpModule` + `TactAIHttpPackage` + R8 rule + signing/version config), then `./gradlew assembleRelease --no-daemon --max-workers=2`.
- Version resolution: `refs/tags/vX.Y.Z` or `apps/mobile/app.json` `expo.version` (`1.1.1` -> `versionCode=10101`). Bump patch (`1.1.x`) or minor (`1.x.0`) versions by default; only bump major (`X.0.0`) for major releases.
- Outputs: `TactAI-v<version>.apk` and `.sha256` uploaded as Actions artifact and GitHub Release asset.
- Never commit `apps/mobile/android/` or `*.jks`.
