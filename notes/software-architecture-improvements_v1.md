# Software Architecture Improvements — V1

**Status reviewed:** 2026-12-01

**Scope:** Non-security architecture and reliability work from the senior software architect review plan.
**Implementation commit:** `9418349` on `main` (pushed to GitHub).

This document records what was implemented, how it was verified, what reached production, and what remains. The existing [implementation outline](implementation-outline.md) and [codebase guide](codebase-guide.md) contain the broader product and file-level references.

## Architecture decisions

- PostgreSQL remains authoritative for room state, round phases, votes, scoring, and persisted results. The client requests commands through database RPCs and renders server snapshots.
- Realtime events are refresh signals. The latest authorized database snapshot is the source of truth; polling and app-foreground refresh cover missed events and reconnects.
- The room screen remains the coordinator for shared room state and commands, while phase-specific UI lives in focused components.
- Client APIs are split by responsibility. A shared RPC boundary handles domain calls and sanitized error telemetry.
- Supabase schema types are generated and the auth, room, round, profile, word-pack, and RPC boundary modules receive strict JavaScript checks without enabling `checkJs` across the whole UI.
- Automated multiplayer coverage uses database-level simulated users and a single-browser UI walkthrough. A multi-browser simulation was intentionally excluded from the original plan.

## Changes implemented

### Room UI structure

- Extracted lobby and round-phase panels from `src/screens/RoomScreen.js` into `src/screens/room/RoomPanels.js`.
- Added focused UI for lobby, private role, clues, voting, continuation decision, reveal, and results.
- Kept room snapshots, shared state, and server commands in the room coordinator. The extraction preserves the existing phase visuals and animation behavior.

### Client boundaries

- Split Supabase-facing operations into `authApi`, `roomApi`, `roundApi`, `profileApi`, and `wordPackApi` modules.
- Added `rpc.js` as the shared RPC/error-reporting boundary. The old `supabase.js` compatibility barrel was later removed after all application imports moved to domain APIs and repository search found no remaining callers.
- Generated `src/types/database.types.ts` from the linked database schema, passed that schema to the Supabase client type, and added a dedicated `tsconfig.api.json` check plus a local type-generation script.
- Moved the room screen's current-user lookup into `authApi` and its private Realtime subscription/cleanup into `roomApi`; the screen no longer accesses the Supabase client directly.
- Marked `server/contracts/game.js` as test/reference-only; PostgreSQL remains the production scorer.
- Added parity tests comparing the reference scorer with SQL results across Team, Partial, and Deception modes.

### Multiplayer recovery and room lifecycle

- Retained snapshot reconciliation, polling, and app-resume refresh so the UI can recover after missed Realtime messages.
- Added database coverage for idempotent retries, missed-event recovery, heartbeat handling, stale-host handoff, explicit host departure during a round, and player departure during a round.
- Added migration `0028_expire_inactive_rooms.sql`. It closes rooms after one hour without an active member heartbeat, aborts unfinished rounds, and retains completed match/result history.
- The cleanup migration schedules `public.expire_inactive_rooms()` with `pg_cron` once per minute.

### Safe diagnostics

- Added the `report-client-event` Supabase Edge Function. It requires JWT verification and accepts only allowlisted operation, status/code, or phase fields.
- Unexpected fields and oversized or invalid payloads are rejected. Raw backend messages, player names, and email addresses are not part of the event schema.
- Client delivery is asynchronous and does not block game actions.

## Verification evidence

Run on 2026-12-01 against the local Supabase stack:

| Check | Result |
|---|---|
| `npm run lint` | Passed |
| `npm run typecheck` | Passed for the base TypeScript config and the selected JavaScript API boundary modules (`checkJs: true`) |
| `npm run test:unit` | 14 passed |
| `npm run build:web` | Passed |
| `npm run test:integration` | 69 pgTAP assertions passed across six SQL files |
| Full-game SQL simulation | 22 assertions passed using four simulated Auth users and the real database RPCs; the outer transaction rolls fixtures back |
| `npm run test:e2e` | Five Playwright checks passed, including the room-phase walkthrough and app-resume snapshot refresh |
| Playwright CLI local smoke check | Landing page rendered; only informational React DevTools/application startup messages appeared in the captured console |

The SQL full-game simulation covers room setup, role assignment/private role payloads, clues, editable ballots, continuation voting, reveal, result persistence, scoring, and match completion. The browser phase test mocks Supabase responses; it verifies UI phase rendering and recovery behavior, not a live multi-browser match.

## Production release status

- Commit `9418349` and the four previously unpushed commits were pushed to `main`.
- Supabase migrations `0027` and `0028` were applied to the linked production project. Remote migration history confirms both are recorded.
- The production `expire-inactive-imposter-rooms` cron job was verified as scheduled every minute, and `public.expire_inactive_rooms()` exists.
- `report-client-event` was deployed to production and listed as **ACTIVE**, with JWT verification enabled. An authenticated invalid test payload returned the expected `400 INVALID_EVENT`; no telemetry event was emitted by that check.
- The exact Vercel deployment/source revision remains unverified.

## Remaining work

- **Accessibility review:** Verify keyboard navigation, screen-reader labels, contrast in both themes, reduced-motion behavior, and narrow/wide layouts.
- **Native verification:** Build and run iOS and Android development clients; check deep links, image selection, sound, haptics, and native Reanimated behavior on devices. Shared React Native code does not replace this native-runtime check.
- **Account deletion:** Review foreign-key effects, owned rooms, avatars, and historical results using an isolated database; decide and document retention/anonymization behavior before changing the production flow.
- **Real-player verification:** Run a game with multiple real browser/device clients against the deployed app. The existing automated SQL game is authoritative for database rules but is not a real-time multi-client browser test.
- **Vercel verification:** Confirm the deployment uses the intended `main` commit and smoke-test the deployed application after its build completes.
- **Store readiness:** Complete app icon/splash, privacy policy, terms, support contact, store metadata, EAS production build, and submission checks.

## Follow-up architecture drift review — 2026-12-02

- Moved `App.js` room commands to `roomApi` and auth-state subscription to `authApi`; moved `WordPacksScreen` identity lookup to `authApi` and pack operations to `wordPackApi`.
- Removed the unused `expo-status-bar` declaration. The app uses React Native's `StatusBar` and `lottie-react-native` for its reveal celebration. A direct `@lottiefiles/dotlottie-react` dependency is required because the React Native Lottie web entry point imports it; this declaration was restored after a Vercel clean-install build exposed the optional-peer gap.
- Removed the unreachable landing-page room notice that still claimed the live lobby was a future feature, plus its unused styles.
- Added `.playwright-cli/` and `supabase/.branches/` to `.gitignore` because they are local generated artifacts documented in the codebase guide.
- Updated stale code inventory, typecheck, and deployment notes. Lint, both typechecks, unit tests, web export, and all five Playwright tests passed. SQL integration was blocked because local Docker/Postgres was unavailable.

## Useful verification commands

```powershell
npm run test:all
npx supabase migration list --remote
npx supabase functions list --remote
```

Database integration tests must run against local Supabase or a dedicated staging project, never against production.
