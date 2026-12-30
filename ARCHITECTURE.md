# DealForge Mobile Architecture Reference

Machine-readable architecture map for AI coding agents and engineers working in `CraLy1245/TactAI`. Keep changes aligned with every invariant below.

## 1. System Overview & Hard Invariants

- **Product**: Cross-border B2B supply chain negotiation trainer mobile app (iOS / Android / Expo Web) with real WeChat screenshot analysis.
- **Monorepo Layout**: Root `package.json` is a script runner only (`npm --prefix apps/api ...`, `npm --prefix apps/mobile ...`). **No `"workspaces"` field** so `apps/api/node_modules` and `apps/mobile/node_modules` stay isolated and Expo Metro never hits hoisting conflicts.
- **Backend (`apps/api`)**: Node.js 22 + TypeScript + Hono (`^5.0.6`) + `@hono/node-server` (`^2.2.0`), ESM (`"type": "module"`), listening on `0.0.0.0:3001` with wildcard CORS and 35 MB JSON body limit for base64 screenshots.
- **ORM / DB**: **Prisma 6** (`prisma@^6.19.3`, `@prisma/client@^6.19.3`) with SQLite (`file:./dev.db`). Do not upgrade to Prisma 7/8 without explicitly redesigning driver adapters.
- **Gemini SDK**: Official **`@google/genai`** (`^3.12.0`, must remain `>= 3.8.0`). **Never use `@google/generative-ai`**.
  - Always use the **Interactions API v1** (`ai.interactions.create(...)`) with `store: false` and `response_format: { type: "text", mime_type: "application/json", schema }`.
  - Never pass legacy top-level `response_mime_type`.
  - Keep JSON schemas shallow (no `minLength`/`maxLength` or large nested `maxItems`, which can trigger HTTP 400); validate and clamp numeric ranges in TypeScript after `JSON.parse`.
  - Load `dotenv/config` without `override: true` so runtime-injected `GEMINI_API_KEY` takes precedence over empty `.env`. Never log or hardcode the key or check key prefixes.
- **Mobile (`apps/mobile`)**: React Native `0.88.2` + **Expo SDK 58** + Expo Router (`apps/mobile/app/`, not `src/app/`).
  - `app.json` uses `"web": { "bundler": "metro", "output": "single" }` (SPA mode, required for `AsyncStorage` and Expo Router Web).
  - Styling uses plain React Native `StyleSheet` + `apps/mobile/src/theme.ts` (WeChat Dark Business palette). Do not add NativeWind or complex CSS compiler plugins.
  - Expo Go compatible native modules only: `expo-image-picker`, `expo-clipboard`, `expo-haptics`, `react-native-svg`, `@react-native-async-storage/async-storage`, `lucide-react-native`.
  - Cross-platform rules: guard `expo-haptics` on `Platform.OS !== "web"`; keep `navigator.clipboard.writeText` fallback in `copyText`; never rely on multi-button `Alert.alert` (use `ConfirmModal` and context Toast).
- **Copy & Tone Guardrail**: No emojis, decorative Unicode symbols (brackets, arrows, circled numbers, warning icons), `Sparkles` icons, or AI-sounding buzzwords in UI labels, seeded data, demo engine outputs, or Gemini prompt outputs.

## 2. File Index

### Root
| Path | Purpose |
| --- | --- |
| `package.json` | Script runner (`install:all`, `db:setup`, `dev:api`, `dev:mobile`, `dev:web`, `typecheck`, `build:api`) |
| `.gitignore` | Ignores `node_modules/`, `.env`, `apps/api/.env`, `apps/api/prisma/*.db*`, `.expo/`, `dist/`, `web-build/` |
| `README.md` | Human-facing setup, Expo Go LAN guide, model config, and usage guide |
| `ARCHITECTURE.md` | This document (canonical system map) |
| `AGENTS.md` | Concise entry rules for AI coding agents |

### Backend (`apps/api`)
| Path | Responsibility & Key Exports |
| --- | --- |
| `apps/api/.env.example` | Env template: `PORT`, `HOST`, `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_FAST_MODEL`, `GEMINI_REASONING_MODEL`, `ALLOW_DEMO_FALLBACK` |
| `apps/api/prisma/schema.prisma` | SQLite schema with 5 models (`Scenario`, `Session`, `Message`, `ReviewReport`, `PlaybookItem`) |
| `apps/api/prisma/seed.ts` | Idempotent seed: deletes legacy `isPreset: true` scenarios and refreshes 5 `source: "preset"` playbook items without deleting user-created items |
| `apps/api/src/config.ts` | Loads `dotenv/config`; exports `config`, `getGeminiApiKey()`, `isGeminiConfigured()`, `getActiveAiMode()` |
| `apps/api/src/db.ts` | Singleton `prisma` (`PrismaClient`) |
| `apps/api/src/types.ts` | Shared interfaces (`SellerProfile`, `StateMetrics`, `StateDelta`, `DodgedQuestion`, `OpponentTurnResult`, `DraftCheckResult`, `DimensionScore`, `ReviewMoment`, `ReviewResult`, `ScreenshotAnalysisResult`, `BuilderChatMessage`, `RandomScenarioResult`, `CustomizeChatResult`) and helpers (`clamp`, `safeJsonParse`, `computeGrade`) |
| `apps/api/src/serializers.ts` | `serializeScenario(s)` (parses JSON columns), `toScenarioSnapshot(s)` |
| `apps/api/src/services/geminiService.ts` | Live `@google/genai` Interactions API calls (`generateOpponentTurn`, `analyzeDraftCheck`, `generateReviewReport`, `analyzeWeChatScreenshots`, `generateRandomScenario`, `customizeScenarioChat`), `STYLE_GUARDRAIL`, automatic reasoning-to-fast model fallback, and fallback routing to `demoEngine.ts` when key is empty |
| `apps/api/src/services/demoEngine.ts` | Keyword-aware local simulator implementing all 6 AI functions (`demoOpponentTurn`, `demoDraftCheck`, `demoReviewReport`, `demoScreenshotAnalysis`, `demoRandomScenario`, `demoCustomizeScenarioChat`) |
| `apps/api/src/routes/health.ts` | `GET /api/health` |
| `apps/api/src/routes/scenarios.ts` | `GET /api/scenarios`, `POST /api/scenarios`, `DELETE /api/scenarios/:id`, `POST /api/scenarios/random`, `POST /api/scenarios/customize-chat`, `POST /api/scenarios/from-screenshots` |
| `apps/api/src/routes/sessions.ts` | `POST /api/sessions`, `GET /api/sessions`, `GET /api/sessions/:id`, `PATCH /api/sessions/:id`, `POST /api/sessions/:id/message`, `POST /api/sessions/:id/review` |
| `apps/api/src/routes/coach.ts` | `POST /api/coach/draft-check` |
| `apps/api/src/routes/playbook.ts` | `GET /api/playbook`, `POST /api/playbook`, `PUT /api/playbook/:id`, `DELETE /api/playbook/:id` |
| `apps/api/src/index.ts` | Hono app setup, CORS, 35 MB body limit, route mounting, error handler, `@hono/node-server` listener |

### Mobile (`apps/mobile`)
| Path | Responsibility & Key Exports |
| --- | --- |
| `apps/mobile/app.json` | App name, scheme `dealforge`, dark UI, photo library permissions, `web.output: "single"` |
| `apps/mobile/app/_layout.tsx` | Root `Stack` (`(tabs)`, `chat/[id]`, `report/[sessionId]`, `screenshot-import`, `scenario-builder`), `SafeAreaProvider`, `AppSettingsProvider` |
| `apps/mobile/app/+not-found.tsx` | Fallback route linking back to `/(tabs)` |
| `apps/mobile/app/(tabs)/_layout.tsx` | 4-tab bottom bar: `index` (实战大厅), `chats` (模拟聊天), `reports` (战绩复盘), `playbook` (话术设置) |
| `apps/mobile/app/(tabs)/index.tsx` | Tab 1: random scenario generator card (difficulty chips + reroll + start), conversational builder entry, screenshot import entry, and user-saved scenarios list (source filter + delete modal); no preset scenarios |
| `apps/mobile/app/(tabs)/chats.tsx` | Tab 2: WeChat-style list of active and completed sessions with stage pill, score badge, and last message preview |
| `apps/mobile/app/(tabs)/reports.tsx` | Tab 3: KPI summary, SVG `ScoreTrendChart`, completed review cards |
| `apps/mobile/app/(tabs)/playbook.tsx` | Tab 4: segmented control switching between Playbook CRUD (5 tag filters, create/edit modal, `ConfirmModal` delete, 1-tap copy) and Settings (`SellerProfile`, `API_BASE_URL`, live `/api/health` diagnostics) |
| `apps/mobile/app/chat/[id].tsx` | Full-screen Chat Arena (tab bar hidden): mode toggle (`training` / `blind`), `MetricBar`, `DodgeAlertBanner`, split 1-2 opponent bubbles with tap/long-press inner monologue card, `把关` button opening `CoachSheet`, `结束并复盘` button |
| `apps/mobile/app/report/[sessionId].tsx` | Post-match review: grade circle, 6-axis SVG `RadarChart`, dimension bars, highlights and mistakes with inner thoughts and reference rewrites, 1-tap save to playbook, blind-mode rematch |
| `apps/mobile/app/screenshot-import.tsx` | Multi-image picker (1-5 screenshots) + sample loader, note input, multimodal analysis output, copy/save suggested replies, clone opponent and start session |
| `apps/mobile/app/scenario-builder.tsx` | Multi-turn conversational scenario customizer (`POST /api/scenarios/customize-chat`), starter prompt pills, force-generate option, inline draft preview card, and one-tap save and start |
| `apps/mobile/src/theme.ts` | Dark business color tokens, spacing, radii, `PLAYBOOK_TAGS`, `getDifficultyBadgeStyle`, `getStageLabel` |
| `apps/mobile/src/types.ts` | Client TypeScript types mirroring backend JSON contracts |
| `apps/mobile/src/utils/native.ts` | `triggerHaptic`, `copyText`, `pickWeChatScreenshots`, `formatShortTime` |
| `apps/mobile/src/context/AppSettingsContext.tsx` | Persists `@dealforge/api_base_url` and `@dealforge/seller_profile` via `AsyncStorage`, auto-detects Expo LAN host on native, renders global Toast banner |
| `apps/mobile/src/api/client.ts` | Typed `fetch` wrapper `api.*` for all backend routes |
| `apps/mobile/src/components/RadarChart.tsx` | Pure `react-native-svg` hexagonal 6-axis radar chart |
| `apps/mobile/src/components/ScoreTrendChart.tsx` | Pure `react-native-svg` score trend polyline chart |
| `apps/mobile/src/components/MetricBar.tsx` | Compact 4-metric status bar with delta badges and blind-mode mask |
| `apps/mobile/src/components/DodgeAlertBanner.tsx` | Top red alert bar for dodged questions; tap populates `suggestedFollowUp` |
| `apps/mobile/src/components/CoachSheet.tsx` | Bottom sheet modal for pre-send draft check with risk badge, 3 check rows, and 2 rewrite cards |
| `apps/mobile/src/components/ConfirmModal.tsx` | Cross-platform dark modal replacing `Alert.alert` |

## 3. Database Schema & State Machine

SQLite database: `apps/api/prisma/dev.db` (gitignored). Defined in `apps/api/prisma/schema.prisma`.

- **`Scenario`**: `id`, `slug?`, `title`, `difficulty` (`地狱级` | `进阶` | `高压` | `实战克隆` | `自定义`), `category`, `description`, `opponentName`, `opponentRole`, `opponentCompany`, `opponentAvatar`, `persona`, `dealContext`, `hiddenTrapsJson`, `keyQuestionsJson`, `openingMessagesJson`, `initialTrust`, `initialGuard`, `initialConcession`, `initialUrgency`, `source` (`random` | `chat_custom` | `custom` | `screenshot`), `isPreset` (always `false` for newly created scenarios; presets removed).
- **`Session`**: `id`, `scenarioId` (cascade delete), `mode` (`training` | `blind`), `status` (`active` | `completed`), `stageStatus` (`opening` | `probing` | `bargaining` | `closing` | `stalled` | `collapsed`), `trust`, `guard`, `concession`, `urgency`, `lastDeltaJson?`, `lastDodgedJson`, `sellerProfileJson`, `turnCount`.
- **`Message`**: `id`, `sessionId` (cascade delete), `role` (`user` | `opponent` | `system`), `content`, `turnIndex`, `bubbleIndex`, `innerMonologue?`, `stateDeltaJson?`, `dodgedQuestionsJson?`, `stageStatus?`, `aiMode?` (`preset` | `gemini` | `demo`). Indexed by `[sessionId, createdAt]`.
- **`ReviewReport`**: `id`, `sessionId` (unique, cascade delete), `overallScore` (0-100), `grade` (`S` | `A` | `B` | `C` | `D`), `summary`, `dimensionsJson` (6 fixed keys: `trust`, `pacing`, `anchor`, `probing`, `riskControl`, `cta`), `highlightsJson`, `mistakesJson`, `nextDrillTip`, `modelUsed`, `fallbackUsed`, `aiMode`.
- **`PlaybookItem`**: `id`, `tag` (`开场背书` | `拿样话术` | `拉回追问` | `淡季砍 MOQ` | `体面撤退`), `title`, `content`, `scenarioNote`, `source` (`preset` | `custom` | `review` | `screenshot`).

## 4. HTTP API Contract (`http://<host>:3001`)

| Method | Path | Request Body / Query | Response (Key Fields) |
| --- | --- | --- | --- |
| `GET` | `/api/health` | none | `{ ok, dbOk, scenarioCount, geminiConfigured, aiMode, demoFallbackEnabled, models: { fast, reasoning } }` |
| `GET` | `/api/scenarios` | none | `{ scenarios: Scenario[] }` |
| `POST` | `/api/scenarios` | `{ title, difficulty, category, description, opponentName, opponentRole, opponentCompany, persona, dealContext, hiddenTraps, keyQuestions, openingMessages, initial*, source }` | `201 { scenario }` |
| `POST` | `/api/scenarios/random` | `{ difficulty?, category?, excludeTitles?, sellerProfile?, autoSave? }` | `{ draft, scenario: Scenario \| null, aiMode, modelUsed }` |
| `POST` | `/api/scenarios/customize-chat` | `{ messages: [{ role, content }], sellerProfile?, forceGenerate? }` | `{ result: { reply, ready, missingHints, scenarioDraft, aiMode, modelUsed } }` |
| `POST` | `/api/scenarios/from-screenshots` | `{ images: [{ base64, mimeType }] (1-5), note?, sellerProfile?, autoCreateScenario? }` | `201 { analysis: ScreenshotAnalysisResult, scenario: Scenario \| null }` |
| `DELETE` | `/api/scenarios/:id` | none | `{ ok: true, id }` |
| `POST` | `/api/sessions` | `{ scenarioId, mode?, sellerProfile? }` | `201 { session: SessionDetail }` (seeded with opening opponent bubbles) |
| `GET` | `/api/sessions` | `?status=active\|completed` | `{ sessions: SessionSummary[] }` |
| `GET` | `/api/sessions/:id` | none | `{ session: SessionDetail }` |
| `PATCH` | `/api/sessions/:id` | `{ mode: "training" \| "blind" }` | `{ id, mode }` |
| `POST` | `/api/sessions/:id/message` | `{ content, sellerProfile? }` | `{ userMessage, opponentMessages (1-2), metrics, turnResult }` |
| `POST` | `/api/sessions/:id/review` | none | `{ review: ReviewReport, scenario }` (sets session `status = "completed"`) |
| `POST` | `/api/coach/draft-check` | `{ draft, sessionId?, sellerProfile? }` | `{ result: DraftCheckResult }` |
| `GET` | `/api/playbook` | `?tag=<tag>` | `{ items: PlaybookItem[] }` |
| `POST` | `/api/playbook` | `{ tag, title, content, scenarioNote?, source? }` | `201 { item }` |
| `PUT` | `/api/playbook/:id` | `{ tag?, title?, content?, scenarioNote? }` | `{ item }` |
| `DELETE` | `/api/playbook/:id` | none | `{ ok: true, id }` |

## 5. AI Service & Fallback Pipeline

```text
HTTP Route
  -> geminiService.ts
       if (!isGeminiConfigured())
         if (ALLOW_DEMO_FALLBACK !== "false") -> demoEngine.ts (aiMode: "demo")
         else -> throw Error
       else -> GoogleGenAI.interactions.create(...)
         - generateOpponentTurn()      -> GEMINI_FAST_MODEL (default: gemini-helium)
         - analyzeDraftCheck()         -> GEMINI_FAST_MODEL (default: gemini-helium)
         - analyzeWeChatScreenshots()  -> GEMINI_FAST_MODEL (inline base64 image parts)
         - generateRandomScenario()    -> GEMINI_FAST_MODEL (default: gemini-helium)
         - customizeScenarioChat()     -> GEMINI_FAST_MODEL (default: gemini-helium)
         - generateReviewReport()      -> GEMINI_REASONING_MODEL (default: gemini-4-neon)
                                          on quota/429/403/404/5xx -> fallback to GEMINI_FAST_MODEL (fallbackUsed: true)
```

Key implementation details:
- Every structured output uses `response_format: { type: "text", mime_type: "application/json", schema }`.
- `parseJsonResponse` strips optional markdown code fences before `JSON.parse`.
- All metrics are clamped to `[0, 100]` and deltas to `[-25, 25]` (`[-20, 20]` in demo mode).
- `STYLE_GUARDRAIL` is appended to all 6 Gemini system instructions to forbid emojis, decorative symbols, slash templates, and AI buzzwords.
- Screenshot base64 strings have any `data:<mime>;base64,` prefix stripped before passing into `input`.

## 6. Mobile Runtime Data Flow

1. `AppSettingsContext` initializes `apiBaseUrl`:
   - Web: `http://localhost:3001`
   - Native (Expo Go): extracts host IP from `Constants.expoConfig?.hostUri` and defaults to `http://<lan-ip>:3001`
   - User overrides persist in `AsyncStorage` under `@dealforge/api_base_url`.
2. In `chat/[id].tsx`:
   - Optimistic user message is appended before `POST /api/sessions/:id/message`.
   - On response, temporary message is replaced by persisted `userMessage` and 1-2 split `opponentMessages`.
   - Triggers `triggerHaptic("warning")` when `state_delta.guard >= 10` or `dodged_questions.length > 0`.
   - In `training` mode, tapping or long-pressing an opponent bubble toggles its `innerMonologue` card.
   - Tapping `DodgeAlertBanner` populates `input` with `suggestedFollowUp`.
   - Tapping `把关` opens `CoachSheet` and calls `POST /api/coach/draft-check` with current `sessionId` and `sellerProfile`.
   - Tapping `结束并复盘` calls `POST /api/sessions/:id/review` and navigates to `/report/[sessionId]`.

## 7. Common Task Recipes & Verification

- **Add or edit preset scenarios / playbook entries**: Edit `apps/api/prisma/seed.ts` and run `npm run db:setup` (or `npx tsx apps/api/prisma/seed.ts`). Note: `seed.ts` deletes and recreates only `source: "preset"` playbook items.
- **Change AI prompts or JSON schemas**: Edit `apps/api/src/services/geminiService.ts` and mirror contract updates in `apps/api/src/services/demoEngine.ts`, `apps/api/src/types.ts`, and `apps/mobile/src/types.ts`.
- **Add a new mobile screen**: Add file under `apps/mobile/app/`, register in `apps/mobile/app/_layout.tsx` (or `app/(tabs)/_layout.tsx` for tabs).
- **Add a new Expo package**: Run `npx expo install <pkg>` inside `apps/mobile` so SDK 58 compatible versions are selected.
- **Reset local SQLite database**: Delete `apps/api/prisma/dev.db` and run `npm run db:setup`.
- **Typecheck both apps**: `npm run typecheck` (must exit 0).
- **Start backend**: `npm run dev:api` (`http://0.0.0.0:3001/api/health`).
- **Start mobile (Expo Go / Web)**: `npm run dev:mobile` / `npm run dev:web` (`http://localhost:8081`).

## 8. Android APK Build & GitHub Release Pipeline

- Workflow: `.github/workflows/build-apk.yml` (`contents: write`, Node 22, Temurin Java 21, Gradle 9.4.1 via `setup-gradle@v4`).
- CNG patch script: `apps/mobile/scripts/configure-android-release.mjs` (runs immediately after `CI=1 npx expo prebuild --platform android --clean --no-install`).
  - Sets `android:usesCleartextTraffic="true"` for LAN `http://<ip>:3001` backend access.
  - Sets `reactNativeArchitectures` (default `arm64-v8a`) and `-Xmx4096m -XX:MaxMetaspaceSize=1024m`.
  - Injects SemVer `versionCode`/`versionName` (`MAJOR * 10000 + MINOR * 100 + PATCH`).
  - Dual signing: uses `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` when all 4 secrets exist; otherwise keeps Expo's deterministic debug keystore so builds succeed immediately.
- Outputs: `DealForge-Mobile-v<version>.apk` and `.sha256` uploaded as Actions artifacts and attached to GitHub Release `v<version>`.
- Never commit `apps/mobile/android/` or `*.jks`.
