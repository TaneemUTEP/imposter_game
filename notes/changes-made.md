# Changes Made

Chronological record of shipped changes. Add a dated entry here after each meaningful implementation, migration, or deployment. For the current feature map and behavioral details, see [implementation-outline.md](implementation-outline.md).

## Current working snapshot — 2026-11-30

- Git branch: `main`
- The last confirmed production migration/deployment state is not rechecked in this cleanup. The local Supabase database has migrations through `0027`.
- `npm run check` covers lint, typecheck, eight unit tests, and web export. `npm run test:integration` runs the SQL suite locally; `npm run test:e2e` runs Chromium smoke tests.
- Use `npm run test:all` for all available local checks. It requires local Supabase and the Playwright Chromium browser.
- No production database change or Git push was performed as part of this cleanup.

## Change history

### Foundation and hosting

- `b025e93` — Built the Expo app foundation: responsive landing page, shared theme/components, room and profile screens, Supabase client setup, and initial application structure.
- `05a2da4` — Prepared the web build for hosting and improved room controls.
- `87ac4a4` — Set a valid Vercel framework preset.
- `7504783` — Added Supabase CLI support for database migrations.
- `66f7064` — Aligned Expo modules with Expo SDK 54.
- `ee418be` — Improved account setup and added the dark theme.

### Room and database reliability fixes

- `c8e37f4` — Qualified the database room-code random-byte function.
- `3c4bc60` — Restricted generated join codes to the room table's allowed alphabet.
- `5b080fe` — Prevented host handoff from assigning a null host and added empty-room closing behavior.
- `f201c0b` — Fixed seat selection so joins use an available seat.

### Gameplay engine — commit `988ee9c` and migrations `0017`–`0022`

- Added room category configuration and immutable match snapshots for scoring mode, imposter count, and selected categories.
- Added stable player name/seat snapshots for each round, plus an eight-seat waitlist for arrivals during active rounds.
- Added readiness for queued players and promotion into seats between rounds.
- Added 120 new word/hint pairs, bringing the seeded pool to 150 or more across six categories. Added normalized answer checks and match-level no-repeat selection until the selected pool is exhausted.
- Added retry IDs for room creation and per-user database rate-limit accounting for room creation and joining.
- Tightened clue checks for one-word input, length, links, and exact normalized secret-word matches.
- Changed voting to serialize on the round and lock on phase, so vote edits do not fail just because the client version counter changed. Continuation choices stay editable through the shared 15-second deadline.
- Corrected scoring so only civilian ballots determine whether imposters are caught and how many civilians they fooled. Finalization is idempotent and waits for the reveal duration.
- Added sequential imposter reveal timing, saved result snapshots, correct-pick breakdowns, round points, match totals, and the `Perfect Read` title.
- Added private room Realtime policies and publication entries for room state. The client also refreshes on app foreground and polls as a fallback.
- Updated the room screen with category controls, queue/readiness status, voter progress, result details, next-round controls, and match-finish titles.
- Added six unit tests for scoring boundaries, both imposter counts, and invalid ballots; added a pgTAP database invariant test file.
- Applied and verified production migrations `0017`–`0022` after explicit user approval.

### Linting — commit `9449e06`

- Installed `eslint`, `@eslint/js`, and `globals` as development dependencies and updated `package-lock.json`.
- Added `eslint.config.mjs` for the repository's JavaScript and JSX sources, excluding generated output and dependencies.
- `npm run lint` now passes.

### 2026-11-18 — Account deletion and profile privacy follow-up (deferred)

- Changed locally: migration `0023` replaces the broad profile-read policy with visibility limited to the signed-in user's own profile and players seated in the same room. A pgTAP invariant was added for the policy. The app now clears its saved guest/display name after successful account deletion.
- Deferred: complete and verify the account-deletion lifecycle. The current deletion RPC may be blocked by foreign keys from rooms and game history, and its behavior does not match the UI promise to anonymize completed match records. Deleting avatar rows directly from `storage.objects` removes metadata but may leave the actual Storage file orphaned; cleanup should use the Storage API.
- Follow-up implementation should safely remove the auth identity, profile, and avatar; clean up or transfer active-room ownership; abort or close active games as needed; and retain completed results under a pseudonymous identity. Make the workflow idempotent and retryable so partial failures can be recovered.
- Verification: `npm run check` passed (lint, typecheck, eight unit tests, web export). The pgTAP database test was not run because Docker Desktop's WSL engine is still starting.
- Deployment status: migration `0023` has not been applied to production. No production database changes were made for this entry. Full deletion work is intentionally deferred until the database lifecycle can be tested reliably.

### 2026-11-18 — Email password reset

- Changed: email-account sign-in now offers a password reset email request. Supabase redirects the recovery link to the current web-app origin; the app detects the `PASSWORD_RECOVERY` auth event, presents a new-password and confirmation form, and saves the password through Supabase Auth.
- The reset request confirmation does not reveal whether an email address belongs to an account.
- Files: `App.js`, `src/lib/supabase.js`, `src/screens/ProfileScreen.js`, and `notes/implementation-outline.md`.
- Verification: not run in this change.
- Deployment/configuration: no database migration is required. Production Supabase already allows the deployed web origin in its redirect URL list. Native iOS/Android deep-link handling remains future work; this flow is currently wired for the browser version.

### 2026-11-18 — Room invites and player experience

- Added share controls that create a browser URL or native `imposter://` deep link with the room code. Invite links prefill the code and leave the player in control of joining.
- Added a device-local list of the four most recent room codes for quick rejoining. The existing join RPC supports returning to the room or joining its active-round waitlist.
- Added persisted sound, haptic, and reduced-motion settings. A short generated confirmation tone plays when results arrive if sound is enabled; the reveal animation is replaced by a calm status message when reduced motion is enabled.
- Added responsive compact-width spacing and improved touch targets/screen-reader labels. Added Expo SDK 54-compatible `expo-audio`, `expo-haptics`, and `expo-linking`; configured the native scheme and disabled unused microphone/background-audio capabilities.
- Files: `App.js`, `app.json`, `package.json`, `package-lock.json`, `src/lib/roomInvites.js`, `src/lib/recentRooms.js`, `src/screens/RoomScreen.js`, `src/screens/ProfileScreen.js`, `src/components/ThemeToggle.js`, `src/theme/ExperienceContext.js`, `assets/sounds/confirm.wav`, and implementation documentation.
- Verification: `npm run check` passes (lint, typecheck, eight unit tests, and web export). Browser interaction was not manually inspected: the available CUA browser host was unavailable and local port 8081 belongs to an unrelated Python process.
- Deployment: local changes only; a new native build is required for the `imposter` URL scheme and native audio/haptic modules to be included.

## Ongoing entry template

### 2026-11-19 — Custom word packs

- Changed: Added manual custom word-pack authoring, owner library, public searchable metadata, revocable share links and copy, reporting, moderator review, and lobby selection alongside built-in categories. The match server freezes selected secret word/hint pairs privately at match start.
- Why: Add community-customizable secret words without exposing answers in public browsing, room snapshots, or client table reads.
- Files/migrations: `src/screens/WordPacksScreen.js`, `src/lib/supabase.js`, `src/lib/roomInvites.js`, `App.js`, `src/screens/RoomScreen.js`, `supabase/migrations/0024_custom_word_packs.sql`–`0026_validate_selected_packs.sql`, `tests/integration/word_packs.test.sql`, `README.md`, and the notes in this folder.
- Verification: Local migrations 0024–0026 applied; `npm run test:integration` passed 22 pgTAP checks. `npm run check` passed lint, typecheck, eight unit tests, and web export.
- Deployment or migration status: Local Supabase only; no production migration, Git push, or deployment performed.

### 2026-11-30 — Repository cleanup, documentation, and full test command

- Changed: Added an inventory and architecture guide for every tracked folder/file, refreshed stale setup/testing follow-ups, documented source/SQL responsibilities, and added a `test:all` command.
- Why: Give contributors a current map of the repository and one command for the complete local verification suite.
- Files/migrations: `README.md`, `notes/codebase-guide.md`, `notes/implementation-outline.md`, `notes/changes-made.md`, `tasks/todo.md`, source comments, migration headers, `package.json`.
- Verification: `npm run test:all` passed: ESLint, TypeScript, 8 unit tests, web export, 40 local pgTAP integration checks, and 2 Playwright browser smoke tests. `git diff --check` passed.
- Deployment or migration status: Documentation/code-comment changes only; no remote database or deployment changes.

Copy this section when recording the next change:

```markdown
### YYYY-MM-DD — Short change title

- Changed:
- Why:
- Files/migrations:
- Verification:
- Deployment or migration status:
```
