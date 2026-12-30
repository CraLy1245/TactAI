# DealForge Mobile Architecture Reference

Machine-readable architecture map for AI coding agents and engineers working in `CraLy1245/TactAI`. Keep changes aligned with every invariant below.

## 1. System Overview & Hard Invariants

- **Product**: Cross-border B2B supply chain negotiation trainer mobile app (Android standalone APK / iOS / Expo Web) with real WeChat screenshot analysis.
- **Standalone Local-Only Mobile Runtime (`v1.0.0+`)**:
  - `apps/mobile` runs **100% locally on the phone** with **zero dependency on `apps/api` or any external server**.
  - All persistence (scenarios, sessions, messages, review reports, playbook items, seller profile, AI config, network proxy settings) lives on-device in `AsyncStorage`.
  - Gemini API calls execute directly from the mobile app over REST (`POST {root}/v1beta/interactions`) with `x-goog-api-key` and `Api-Revision: 2026-05-20`.
  - When no API Key is configured and `allowDemoFallback` is enabled, all 6 capabilities fall back transparently to the on-device `demoEngine.ts`.
- **Native Android HTTP Proxy (`DealForgeHttp`, adapted from `Numa`)**:
  - Injected during Expo CNG prebuild by `apps/mobile/scripts/configure-android-release.mjs` into `android/app/src/main/java/com/dealforge/mobile/` (`DealForgeHttpModule.java` + `DealForgeHttpPackage.java`).
  - Uses `BaseReactPackage` + explicit `ReactModuleInfo(..., isTurboModule = false)` so React Native 0.88 New Architecture interop exposes `NativeModules.DealForgeHttp` reliably without codegen.
  - Pure-TCP `java.net.HttpURLConnection` + `java.net.Socket` port probing avoids WebView/QUIC drops, supports `auto` / `custom` / `direct` modes, probes system proxy + Karing (`3066`/`3067` HTTP, `3066` SOCKS5) + Clash (`7890`) + v2rayNG (`10809`/`10808`) + NekoBox (`2080`), caches winning channel per host in `ConcurrentHashMap`, prefers proxy-first for AI hosts (`googleapis.com`, `generativelanguage`, `openai.com`, etc.), never calls `setDoOutput(true)` on `GET`/`HEAD`, detects Google geo-blocks (`user location is not supported`), and returns step-by-step diagnostics + `recommendedProxy`.
  - R8 keep rule `-keep class com.dealforge.mobile.** { *; }` is appended to `android/app/proguard-rules.pro`.
  - On Expo Web / Expo Go (where `NativeModules.DealForgeHttp` is absent), `nativeHttp.ts` falls back gracefully to standard `fetch`.
- **Monorepo Layout**: Root `package.json` is a script runner only. **No `"workspaces"` field** so `apps/api/node_modules` and `apps/mobile/node_modules` stay isolated. `apps/api` remains in the repository as an optional legacy server reference.
- **Mobile (`apps/mobile`)**: React Native `0.88.2` + **Expo SDK 58** + Expo Router (`apps/mobile/app/`, not `src/app/`).
  - `app.json` uses `"web": { "bundler": "metro", "output": "single" }`.
  - Styling uses plain React Native `StyleSheet` + `apps/mobile/src/theme.ts` (WeChat Dark Business palette). Do not add NativeWind or CSS compiler plugins.
  - Cross-platform rules: guard `expo-haptics` on `Platform.OS !== "web"`; keep `navigator.clipboard.writeText` fallback in `copyText`; use `ConfirmModal` and Toast instead of multi-button `Alert.alert`.
- **Copy & Tone Guardrail**: No emojis, decorative Unicode symbols (brackets, arrows, circled numbers, warning icons), `Sparkles` icons, or AI-sounding buzzwords in UI labels, seeded data, native Java messages, demo engine outputs, or Gemini prompt outputs.

## 2. File Index

### Root
| Path | Purpose |
| --- | --- |
| `package.json` | Script runner (`install:all`, `dev:mobile`, `dev:web`, `typecheck`, optional `dev:api` / `db:setup`) |
| `.gitignore` | Ignores `node_modules/`, `.env`, `apps/api/.env`, `apps/api/prisma/*.db*`, `apps/mobile/android/`, `*.jks`, `.expo/`, `dist/` |
| `README.md` | Human-facing usage, local AI/proxy settings, APK build & release guide |
| `ARCHITECTURE.md` | This document (canonical system map) |
| `AGENTS.md` | Concise entry rules for AI coding agents |

### Mobile (`apps/mobile`) — Primary Runtime
| Path | Responsibility & Key Exports |
| --- | --- |
| `apps/mobile/app.json` | App metadata (`com.dealforge.mobile`, `version: "1.0.0"`, `versionCode: 10000`), permissions (`READ_MEDIA_IMAGES`), `web.output: "single"` |
| `apps/mobile/scripts/configure-android-release.mjs` | Expo CNG prebuild patcher: injects `DealForgeHttpModule.java` + `DealForgeHttpPackage.java`, registers package in `MainApplication.kt`, adds R8 keep rules, sets `usesCleartextTraffic="true"`, configures `reactNativeArchitectures` / JVM heap, version, and dual signing |
| `apps/mobile/app/_layout.tsx` | Root `Stack` (`(tabs)`, `chat/[id]`, `report/[sessionId]`, `screenshot-import`, `scenario-builder`), `SafeAreaProvider`, `AppSettingsProvider` |
| `apps/mobile/app/+not-found.tsx` | Fallback route linking back to `/(tabs)` |
| `apps/mobile/app/(tabs)/_layout.tsx` | 4-tab bottom bar: `index` (实战大厅), `chats` (模拟聊天), `reports` (战绩复盘), `playbook` (话术设置) |
| `apps/mobile/app/(tabs)/index.tsx` | Random scenario generator card (difficulty chips + reroll + start), conversational builder entry, screenshot import entry, and saved scenarios list (no preset scenarios) |
| `apps/mobile/app/(tabs)/chats.tsx` | WeChat-style list of local active and completed sessions |
| `apps/mobile/app/(tabs)/reports.tsx` | KPI summary, SVG `ScoreTrendChart`, completed review cards |
| `apps/mobile/app/(tabs)/playbook.tsx` | Segmented Playbook CRUD (5 tag filters, modal editor, delete confirm, 1-tap copy) and Settings (`SellerProfile`, local Gemini API Key / Base URL / models / demo fallback switch, Numa-style proxy mode + presets + live network diagnostics + recommended proxy auto-apply, local storage counts & clear) |
| `apps/mobile/app/chat/[id].tsx` | Full-screen Chat Arena: training/blind toggle, `MetricBar`, `DodgeAlertBanner`, split 1-2 opponent bubbles with expandable inner thoughts, `把关` button opening `CoachSheet`, `结束并复盘` |
| `apps/mobile/app/report/[sessionId].tsx` | Grade badge, 6-axis SVG `RadarChart`, dimension bars, highlights/mistakes with inner thoughts & reference rewrites, save to playbook, blind-mode rematch |
| `apps/mobile/app/screenshot-import.tsx` | Multi-image picker (1-5 screenshots) + sample loader, analysis output, copy/save replies, clone opponent & start |
| `apps/mobile/app/scenario-builder.tsx` | Multi-turn conversational scenario customizer with starter prompts, force-generate button, inline draft preview, save & start |
| `apps/mobile/src/types.ts` | Shared mobile types (`AIConfig`, `NetworkProxySettings`, `NetworkDiagnosticReport`, `PROXY_PRESET_OPTIONS`, `Scenario`, `SessionDetail`, `ChatMessage`, `ReviewReport`, `DraftCheckResult`, `PlaybookItem`, `clamp`, `computeGrade`) |
| `apps/mobile/src/theme.ts` | Dark business color tokens, spacing, radii, `PLAYBOOK_TAGS`, `getDifficultyBadgeStyle`, `getStageLabel` |
| `apps/mobile/src/utils/native.ts` | `triggerHaptic`, `copyText`, `pickWeChatScreenshots`, `formatShortTime` |
| `apps/mobile/src/context/AppSettingsContext.tsx` | Persists `@dealforge/ai_config`, `@dealforge/network_proxy`, `@dealforge/seller_profile` via `AsyncStorage`, syncs live values into `aiEngine` and `nativeHttp`, renders Toast banner |
| `apps/mobile/src/engine/nativeHttp.ts` | JS bridge to `NativeModules.DealForgeHttp` (`request`, `diagnose`) with Web/Expo Go `fetch` fallback, Gemini URL normalizers, error mapper |
| `apps/mobile/src/engine/demoEngine.ts` | On-device offline simulator for all 6 AI capabilities (`demoRandomScenario`, `demoCustomizeScenarioChat`, `demoOpponentTurn`, `demoDraftCheck`, `demoReviewReport`, `demoScreenshotAnalysis`) |
| `apps/mobile/src/engine/aiEngine.ts` | Direct Gemini REST client (`POST {root}/v1beta/interactions` via `nativeHttp.resilientHttpRequest`) with JSON Schema structured outputs, `STYLE_GUARDRAIL`, `steps`/`outputs`/`output_text` response extractor, `reasoningModel -> fastModel` fallback, and `demoEngine` fallback |
| `apps/mobile/src/engine/localStore.ts` | Serialized `AsyncStorage` database (`@dealforge/db/*`), auto-seeds 5 preset playbook items on first run (0 preset scenarios), full CRUD and cascade deletes |
| `apps/mobile/src/api/client.ts` | Local facade (`api.*`) connecting screens to `localStore` and `aiEngine` with zero external backend calls |
| `apps/mobile/src/components/*` | `RadarChart`, `ScoreTrendChart`, `MetricBar`, `DodgeAlertBanner`, `CoachSheet`, `ConfirmModal` |

### Optional Legacy Backend (`apps/api`)
Kept intact for reference/optional desktop web backend development (`Hono 5` + `Prisma 6 SQLite` + `@google/genai`). **Not required by the mobile app or Android APK.**

## 3. On-Device Data Storage (`AsyncStorage`)

- `@dealforge/ai_config`: `{ apiKey, baseUrl, fastModel, reasoningModel, allowDemoFallback }`
- `@dealforge/network_proxy`: `{ mode: "auto" | "custom" | "direct", host, port, protocol: "http" | "socks" }`
- `@dealforge/seller_profile`: `{ name, city, company, category, monthlyVolume }`
- `@dealforge/db/scenarios`: User-created / random / chat-customized / screenshot-cloned scenarios (0 presets)
- `@dealforge/db/sessions`: Active & completed sessions with live `metrics`, `lastDelta`, `lastDodgedQuestions`, `stageStatus`, `turnCount`
- `@dealforge/db/messages`: Full message history including `innerMonologue`, `stateDelta`, `dodgedQuestions`
- `@dealforge/db/reviews`: 6-dimension post-match `ReviewReport` records
- `@dealforge/db/playbook`: Preserved playbook items (seeded once with 5 preset entries when `@dealforge/db/seeded_v2` is absent)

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
         -> Android APK: NativeModules.DealForgeHttp (DealForgeHttpModule.java)
              1. auto mode: cached channel -> open local proxy ports (system, Karing 3066/3067, Clash 7890, v2rayNG 10809/10808, NekoBox 2080) -> direct TCP (proxy-first for AI hosts)
              2. custom mode: configured host:port (HTTP or SOCKS5) -> direct TCP fallback
              3. direct mode: pure TCP only (VPN TUN)
         -> Web / Expo Go: fetch() fallback
```

Response parsing in `aiEngine.ts`:
- `extractInteractionText` checks `output_text`, then `steps[].content[]` (`type === "model_output"`), then legacy `outputs[].text`.
- `parseJsonResponse` strips optional markdown fences before `JSON.parse`.
- `generateReviewReport` automatically falls back from `reasoningModel` (`gemini-4-neon`) to `fastModel` (`gemini-helium`) on quota/429/403/404/5xx errors.

## 5. Android APK Build & GitHub Release Pipeline

- Workflow: `.github/workflows/build-apk.yml` (`contents: write`, Node 22, Temurin Java 21, Gradle 9.4.1 via `setup-gradle@v4`).
- Runs `npx expo prebuild --platform android --clean --no-install`, then `node scripts/configure-android-release.mjs` (injects `DealForgeHttpModule` + `DealForgeHttpPackage` + R8 rule + signing/version config), then `./gradlew assembleRelease --no-daemon --max-workers=2`.
- Version resolution: `refs/tags/vX.Y.Z` or `apps/mobile/app.json` `expo.version` (`1.0.0` -> `versionCode=10000`). Bump patch (`1.0.x`) or minor (`1.x.0`) versions by default; only bump major (`X.0.0`) for major releases.
- Outputs: `DealForge-Mobile-v<version>.apk` and `.sha256` uploaded as Actions artifact and GitHub Release asset.
- Never commit `apps/mobile/android/` or `*.jks`.
