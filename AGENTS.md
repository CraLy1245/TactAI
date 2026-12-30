# AGENTS.md

Read `ARCHITECTURE.md` first before making non-trivial edits. It contains the full file index, Prisma schema, API contracts, AI pipeline, and mobile data flow.

## Non-Negotiable Rules

1. **Monorepo isolation**: Do NOT add `"workspaces"` to root `package.json`. Keep `apps/api/node_modules` and `apps/mobile/node_modules` separate to avoid Expo Metro hoisting conflicts.
2. **Backend stack (`apps/api`)**:
   - Hono 5 + TypeScript + `@hono/node-server` on `0.0.0.0:3001`.
   - Prisma 6 (`^6.19.3`) with SQLite (`file:./dev.db`). Do not upgrade to Prisma 7/8.
   - Gemini SDK must be `@google/genai` (`>= 3.8.0`). Never use `@google/generative-ai`.
   - Use Interactions API v1 (`ai.interactions.create`) with `response_format: { type: "text", mime_type: "application/json", schema }`. Never use legacy `response_mime_type`.
   - Never hardcode or print `GEMINI_API_KEY`. Load `dotenv/config` without `override: true`.
3. **Mobile stack (`apps/mobile`)**:
   - Expo SDK 58 + Expo Router. Routes live in `apps/mobile/app/` (NOT `src/app/`).
   - Keep `web.output: "single"` in `apps/mobile/app.json`.
   - Use React Native `StyleSheet` + `apps/mobile/src/theme.ts`. Do not introduce NativeWind or CSS compiler plugins.
   - Install Expo native packages via `npx expo install` inside `apps/mobile` to preserve Expo Go compatibility.
   - Guard haptics on web, keep clipboard web fallback, and use `ConfirmModal` instead of multi-button `Alert.alert`.
4. **Copy and UI style**:
   - Do not add emojis, decorative Unicode symbols (arrows, circled numbers, corner brackets, warning glyphs), `Sparkles` icons, or AI-sounding buzzwords in UI copy, seeded data, demo responses, or prompts.
5. **Verification**:
   - Run `npm run typecheck` after edits (must pass in both `apps/api` and `apps/mobile`).
   - Do not commit `apps/api/.env`, `apps/api/prisma/*.db*`, or `node_modules/`.
