# Changes Made

Chronological record of shipped changes. Add a dated entry here after each meaningful implementation, migration, or deployment. For the current feature map and behavioral details, see [implementation-outline.md](implementation-outline.md).

## Current working snapshot — 2026-12-02

- Git branch: `main`
- Production migrations through `0029` and the `report-client-event` Edge Function have been deployed and verified. The exact Vercel source revision remains unverified.
- The 2026-12-02 architecture cleanup adds generated Supabase types and targeted API-boundary type checking, routes app auth and room operations through domain APIs, removes the unused compatibility barrel and `expo-status-bar`, restores the required direct web Lottie dependency, removes unreachable UI, and refreshes generated-file ignores and architecture docs.
- Latest client check: lint, both TypeScript checks, 14 unit tests, web export, and 5 Playwright checks passed. The six-file local SQL integration suite passed with 81 assertions.
- Use `npm run test:all` for all available local checks. It requires local Supabase and the Playwright Chromium browser.

### 2026-12-02 — Match-wide clue uniqueness and reveal majority gate

- Changed: A normalized clue word can be used only once in a match; the same word is allowed in later matches. Suspect voting is unavailable until strictly more than half of the players choose Reveal. If the 15-second choice window ends without that majority, another clue pass begins. Roulette/reveal remains after ballots are submitted.
- Why: Enforce the requested duplicate-clue rule and make players explicitly agree to reveal before suspect voting.
- Files/migrations: `supabase/migrations/0029_unique_clues_and_reveal_majority.sql`, `src/types/database.types.ts`, `src/screens/RoomScreen.js`, `src/screens/room/RoomPanels.js`, `tests/integration/full_game.test.sql`, `tests/e2e/room-phases.spec.js`, and implementation docs.
- Verification: Migration `0029` applied to local Supabase. `npm run test:integration` passed (81 pgTAP assertions across 6 files); `npm run check`, `npm run test:e2e` (5 checks), and `git diff --check` passed.
- Deployment status: Migration `0029` was applied to production project `ihdlqwukgesmkimbvgmg`; remote history now matches local through `0029`. Code is pushed to `main` in commit `0145115`; release status was recorded in the follow-up documentation commit.

### 2026-12-02 — Recent room cleanup and join guidance

- Changed: Recent room codes are labeled as device-local, can be removed individually, and are automatically removed from the list when rejoining reports that the room no longer exists. `ROOM_NOT_FOUND` now explains that the room may have expired and suggests checking the host's code or creating a new room.
- Why: Local rejoin history can outlive the server room, leaving stale codes and an opaque error.
- Files: `App.js`, `src/lib/recentRooms.js`, and this log.
- Verification: Not run in this change.
- Deployment status: Local changes only; not pushed.

### 2026-12-02 — Guest and account entry choices

- Changed: Replaced the initial room form with **Play as Guest** and **Log in** choices. Guest play opens the name/create/join form; log in opens the existing account UI directly in sign-in mode, where new players can switch to account creation. Existing email sessions resume at room entry, and invite links continue straight to the prefilled room form.
- Why: Make identity options clear up front while preserving quick guest play and the existing authentication/profile boundaries.
- Files: `App.js`, `src/screens/ProfileScreen.js`, `notes/implementation-outline.md`, and this log.
- Verification: Not run in this change.
- Deployment status: Local changes only; not pushed.

### 2026-12-02 — Account setup polish

- Changed: Made create-account and log-in copy distinct, added a password confirmation field and live mismatch feedback, added accessible show/hide controls, and set appropriate mobile autofill and keyboard hints. Guest-profile upgrades now also confirm the password and clear credentials after the verification email is sent. Reset-password mode has a focused heading and hides account-mode tabs.
- Why: Reduce signup mistakes and clarify the difference between creating, accessing, and recovering an account while preserving guest stats when upgrading.
- Files: `src/screens/ProfileScreen.js` and this log.
- Verification: Not run in this change.
- Deployment status: Local changes only; not pushed.

### 2026-12-02 — Repository architecture drift cleanup

- Changed: Routed the app's auth event subscription and room commands through `authApi` and `roomApi`; migrated both screens to domain API imports; removed the unused `supabase.js` compatibility barrel and unused `expo-status-bar` declaration; deleted the unreachable pre-room-screen notice; ignored Playwright CLI snapshots and Supabase branch metadata. The direct `@lottiefiles/dotlottie-react` declaration was restored after Vercel's clean install showed its optional-peer install was insufficient for web bundling.
- Why: Remove architectural leftovers and stale repository metadata after splitting the client API by domain.
- Files: `App.js`, `src/lib/authApi.js`, `src/lib/supabase.js` (removed), `src/screens/RoomScreen.js`, `src/screens/WordPacksScreen.js`, `package.json`, `.gitignore`, and architecture docs.
- Verification: Lint, both typechecks, 14 unit tests, web export, 5 Playwright tests, and `git diff --check` passed. SQL integration remains blocked by the unavailable local Docker/Postgres engine.
- Deployment status: no production database changes were part of this cleanup.

### 2026-12-02 — Restore clean-install Lottie web dependency

- Changed: Declared `@lottiefiles/dotlottie-react` directly so Vercel's clean dependency install includes the package imported by `lottie-react-native`'s web entry point.
- Why: Vercel failed to bundle commit `bdea258` because it omitted the optional peer dependency.
- Files: `package.json`, `package-lock.json`, and this deployment log.
- Verification: `npm ci` succeeded; lint, both typechecks, 14 unit tests, web export, and 5 Playwright tests passed. The Vercel error is addressed by making its required web runtime dependency explicit.
- Deployment status: no Supabase changes; pushing this fix will trigger a Vercel redeploy.

### 2026-12-01 — Architecture reliability improvements

- Changed: Split Supabase transport functions into auth, room, round, and word-pack modules while preserving the existing import barrel. Added a scheduled cleanup that closes rooms after one hour without a live heartbeat, aborts unfinished rounds, and retains match records. Added an isolated cleanup integration test and narrow-screen/theme browser checks.
- Why: Reduce client boundary coupling and make room lifecycle behavior deterministic and verified locally.
- Files/migrations: `src/lib/*Api.js`, `src/lib/supabaseClient.js`, `src/lib/supabase.js`, `supabase/migrations/0028_expire_inactive_rooms.sql`, `tests/integration/room_cleanup.test.sql`, `tests/e2e/landing.spec.js`, and architecture notes.
- Verification: `npm run test:all` passed (8 unit, 44 pgTAP, 4 browser checks, lint, typecheck, web export). Migration `0028` applied to local Supabase only.
- Deployment or migration status: No production migration, deployment, or Git push performed.

### 2026-12-01 - Room UI phase component refactor

- Changed: Extracted lobby and active-round presentation from `RoomScreen.js` into `LobbyPanel` and `RoundPanel`. Split the active round UI into role, clue, voting, continuation, reveal, and results phase components, each gated by the authoritative phase in the room snapshot. Room state, realtime/polling reconciliation, and server commands remain in `RoomScreen.js`.
- Why: Make the room UI easier to maintain without moving multiplayer rules or trusted state into client presentation code.
- Files: `src/screens/RoomScreen.js`, `src/screens/room/RoomPanels.js`, `notes/codebase-guide.md`, and `notes/implementation-outline.md`.
- Verification: `npm run test:all` passed (lint, typecheck, 8 unit tests, web export, 44 local pgTAP checks, and 4 Playwright browser checks). After formatting and documentation edits, lint and typecheck passed again.
- Deployment status: No production database change, Git push, or deployment performed.

### 2026-12-01 - Game parity, recovery coverage, and sanitized telemetry

- Changed: Added one shared RPC boundary that logs only operation, safe error code, and HTTP status. Room phase transitions emit names only. Tightened the reference-only JavaScript game contract and tested it against the scorer; added SQL coverage for all three scoring modes, idempotent retries, stale-host handoff, heartbeat retries, departures during a round, and fresh snapshots after missed events. Added a single-browser walkthrough for all six phases.
- Why: Verify that SQL remains the gameplay authority while the JavaScript reference stays aligned, and make common recovery failures diagnosable without logging request or player data.
- Files/migrations: `src/lib/rpc.js`, `src/lib/clientTelemetry.js`, domain API modules, `server/contracts/game.js`, `tests/unit/`, `tests/integration/`, `tests/e2e/room-phases.spec.js`, and test documentation.
- Verification: `npm run test:all` passed: lint, typecheck, 14 unit tests, web export, 69 local pgTAP checks, and 5 Playwright browser checks. The browser phase/resume walkthrough used a mocked single-player backend; SQL recovery simulations used rolled-back local fixtures.
- Deployment status at the time of this entry: migrations `0027`/`0028` and the function were awaiting release. They are now deployed and verified; see the current snapshot above. The Vercel source revision is still unverified.

### 2026-12-01 - Profile API and centralized telemetry follow-up

- Changed: Moved profile RPC, avatar storage, and account deletion calls behind the profile API; moved remaining account session/update/sign-out calls into the auth API. Added a JWT-verified `report-client-event` Supabase Edge Function that accepts only allowlisted telemetry and records sanitized events in Supabase Function logs. Added explicit host-leave and browser app-resume recovery checks.
- Why: Complete domain boundaries and cover the remaining recovery scenarios while ensuring request data, player identifiers, backend messages, and storage paths never reach telemetry logs.
- Files: `src/lib/authApi.js`, `src/lib/profileApi.js`, `src/lib/clientTelemetry.js`, `src/lib/telemetry.js`, `src/lib/rpc.js`, `src/screens/ProfileScreen.js`, `src/screens/RoomScreen.js`, `supabase/functions/report-client-event/`, `supabase/config.toml`, unit/integration/browser tests, and architecture notes.
- Verification: `npm run test:all` passed (lint, typecheck, 14 unit tests, web export, 69 local pgTAP checks, and 5 Playwright checks). The Edge Function input validator is unit-tested; browser reporting was verified against a mocked endpoint. The function was not deployed to production.
- Deployment status at the time of this entry: production migration/function release was still pending. They are now deployed and verified; see the current snapshot above. The Vercel source revision remains unverified.

### 2026-12-01 — API boundary typing and room coordinator cleanup

- Changed: Generated Supabase database types and enabled JavaScript type checking for the API boundary modules. Routed auth lookups through `authApi`, moved room Realtime ownership into `roomApi`, and changed `RoomScreen` and `WordPacksScreen` to import from domain APIs instead of the compatibility barrel. Removed the last direct Supabase Auth call from a screen.
- Why: Make `typecheck` cover the client/server boundary and keep screen components from reaching directly into Supabase Auth or Realtime.
- Files: `src/types/database.types.ts`, `tsconfig.api.json`, `package.json`, `src/lib/`, `src/screens/RoomScreen.js`, `notes/codebase-guide.md`, `notes/implementation-outline.md`, and `tasks/todo.md`.
- Verification: lint, both TypeScript checks, 14 unit tests, web export, and 5 Playwright checks passed after the screen boundary cleanup. SQL integration could not connect because the local Docker/Postgres service was unavailable.
- Deployment status: local changes only; not committed or pushed.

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

### 2026-12-02 ? Account and game UI polish

- Changed: Removed sound, haptic, and reduced-motion settings from the signed-out account form while keeping them in the signed-in profile. The account heading now reflects Create account, Log in, or Reset password. Added a compact game phase roadmap and improved word-pack cards and empty/search states.
- Why: Keep signup focused on account setup and help players understand the active round and word-pack library at a glance.
- Files: `src/screens/ProfileScreen.js`, `src/screens/RoomScreen.js`, `src/screens/WordPacksScreen.js`.
- Verification: ESLint passed for the touched app and navigation-test files; `npm run build:web` passed. Playwright was not run.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-03 ? Round-flow UI polish

- Changed: Clarified role and clue instructions, made the full clue history scrollable with a compact four-row viewport, added active-turn and vote/continuation progress feedback, refined roulette/reveal and round score presentation, and retained the lobby label ?Word Pack?. Updated Playwright tests for the current guest-entry flow and phase copy.
- Why: Help players understand their role, turn, and next decision while making reveal and results easier to scan.
- Files: `src/screens/RoomScreen.js`, `src/screens/room/RoomPanels.js`, `tests/e2e/landing.spec.js`, `tests/e2e/room-phases.spec.js`.
- Verification: `npx playwright test --workers=1` passed (5 tests); ESLint on changed source and E2E files passed.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 ? Default word pack and room QR invites

- Changed: New rooms default to the Food word pack through migration 0030. Added a room invite sheet with a browser join link, copy and share actions, and a scannable QR code.
- Why: Let groups start quickly with a ready-to-play pack and join the same room by link or camera scan.
- Files/migrations: `src/screens/RoomScreen.js`, `src/lib/roomInvites.js` (existing URL builder reused), `supabase/migrations/0030_default_single_word_pack.sql`, `package.json`, `package-lock.json`.
- Verification: `npm run lint` and `npm run build:web` passed. No database migration was applied to production.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Compact phone landing layout

- Changed: On screens narrower than 600px, the landing page hides the decorative word-card scene, uses a shorter headline and supporting line, and tightens the header and create/join panel spacing. Added a Playwright assertion that the form is positioned higher on mobile.
- Why: Put the guest play and room entry actions closer to the top of the phone screen and reduce scrolling.
- Files: `App.js`, `tests/e2e/landing.spec.js`.
- Verification: ESLint passed; `npx playwright test --workers=1` passed all 5 tests.
- Deployment: Local changes only; not pushed or deployed.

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

### 2026-12-05 - Phone and iPad responsive review

- Changed: Added responsive browser coverage for landing, account, word-pack, lobby, and every gameplay phase at small/large phone portrait and landscape sizes plus standard and large iPad portrait/landscape sizes. Captured screenshots for key screens. Replaced the browser Lottie result confetti (which stretched the result hero to 366px) with a compact decorative burst; native builds retain the Lottie animation. Added a regression assertion for the results hero height.
- Why: Verify the complete game UI across device classes and keep the results screen compact when the web animation runtime lays out differently.
- Files: `src/screens/RoomScreen.js`, `src/screens/room/RoomPanels.js`, `tests/e2e/responsive-layout.spec.js`, `tests/e2e/room-phases.spec.js`.
- Verification: `npx playwright test --workers=1` passed all 7 tests. The responsive matrix covers 11 sizes; the active gameplay phase test checks all 11 phone/tablet/iPad breakpoints. Targeted ESLint, `npm run build:web`, and `git diff --check` passed. Representative screenshots were visually inspected. No native simulator/device builds were run.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Compact phone navigation follow-up

- Changed: Shortened the mobile brand to `IMPOSTER`, reduced `Word packs` to `Packs` while preserving its accessible label, hid the redundant account caption while retaining the accessible avatar button, and expanded phone content width with 16px side padding. Added an iPhone 393x852 regression test for the one-line brand and visible navigation controls.
- Why: The real iPhone screenshot showed the full brand wrapping across several lines and squeezing the navigation.
- Files: `App.js`, `tests/e2e/responsive-layout.spec.js`.
- Verification: `npx playwright test --workers=1` passed all 8 tests, including the iPhone 393x852 header regression; targeted ESLint, `npm run build:web`, and `git diff --check` passed.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Clue history transcript cards

- Changed: Replaced the fixed-height nested clue scroller with a chronological transcript of player cards. Each card shows the player's initial and name, clue pass, and the clue under an "Earlier:" label; the outer room page handles scrolling.
- Why: Keep earlier clues visible as a readable conversation history without requiring players to discover and scroll a small nested panel.
- Files: `src/screens/room/RoomPanels.js`, `src/screens/RoomScreen.js`, `tests/e2e/room-phases.spec.js`.
- Verification: `npx playwright test --workers=1` passed all 8 tests; targeted ESLint, `npm run build:web`, and `git diff --check` passed. Inspected the phone transcript screenshot.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Responsive header navigation and settings

- Changed: Replaced the compact landing header controls with a phone hamburger menu and a wider tablet/desktop toolbar. The phone menu exposes Log in, Word Pack, and Settings for guests; signed-in users see Profile, Word Pack, Settings, and Sign out. Wider layouts show the Log in/account identity, light/dark selector, and menu. Added a dedicated Settings screen for appearance, sound, haptics, and reduced motion; removed duplicate theme controls from Profile.
- Why: Put secondary actions into a consistent navigation menu on phones while keeping frequent account and appearance controls directly available on larger screens.
- Files: `App.js`, `src/components/ThemeModeSwitch.js`, `src/screens/SettingsScreen.js`, `src/screens/ProfileScreen.js`, `src/lib/authApi.js`, `tests/e2e/navigation.spec.js`, `tests/e2e/landing.spec.js`, `tests/e2e/responsive-layout.spec.js`.
- Verification: `npx playwright test --workers=1` passed all 11 tests, including guest phone navigation, signed-in identity/menu/sign-out, tablet/laptop controls, settings, and the existing 11-size responsive matrix. Inspected phone menu, phone settings, and iPad header screenshots. `npm run check` passed lint, typecheck, all 14 unit tests, and web export. No database behavior changed, so the SQL integration suite was not rerun.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Replacement built-in word packs

- Changed: Replaced all prior built-in word/hint entries with 155 pairs across Easy, Food & Drink, Places & Travel, Pop Culture, Hard, Christmas & Winter, and Kids. Every hint is one word. The adult-only funny list is excluded. The lobby now presents these as radio choices and limits a room to one built-in pack; custom packs remain supported. The migration maps existing room selections forward and leaves frozen match word pools intact.
- Why: Refresh the built-in library from the linked [Duoo Imposter Game words guide](https://www.duoo-games.com/guides/imposter-game-words) while preserving the game's one-word clueing rule and existing match history.
- Files/migrations: `src/screens/room/RoomPanels.js`, `supabase/migrations/20261206012834_replace_builtin_word_packs.sql`, `tests/integration/gameplay_invariants.test.sql`, `tests/integration/full_game.test.sql`, `tests/e2e/responsive-layout.spec.js`.
- Verification: Local migrations `0030` and `20261206012834` applied. All 86 SQL integration assertions and all 12 Playwright tests pass; `npm run check` passed lint, typecheck, 14 unit tests, and web export. A read-only production query confirmed 155 words across all seven packs and zero multiword hints.
- Deployment: Migration `20261206012834` applied to linked production Supabase. A post-deployment history check confirmed local and production match through this version.

### 2026-12-05 - Expand built-in word packs to 100 entries

- Changed: Expanded Easy, Food & Drink, Places & Travel, Pop Culture, Hard, Christmas & Winter, and Kids to exactly 100 globally unique word/hint pairs apiece (700 total). Hints remain one related word and do not contain the answer; the adult-only funny-word examples remain excluded.
- Why: Give each built-in category enough variety for repeated play while preserving the game's secret-word and one-word-hint rules.
- Files/migrations: `supabase/migrations/20261206014520_expand_builtin_packs_to_100.sql`, `tests/integration/gameplay_invariants.test.sql`, `README.md`, `notes/codebase-guide.md`, `notes/implementation-outline.md`.
- Verification: Local Supabase migration applied; `npm run test:integration` passed all 87 SQL assertions. `npm run check` passed lint, typecheck, all 14 unit tests, and web export. A read-only production query confirmed exactly 100 entries per category, zero multiword hints, and zero answer-containing hints. Hosted migration history matches local through `20261206014520`.
- Deployment: Migration `20261206014520` applied to linked production Supabase; code changes remain local and have not been pushed to GitHub.

### 2026-12-05 - Restructure built-in word packs

- Changed: Replaced the active built-in pack set with Object, Food, Place, Pop Culture, Christmas, and Kids. Each pack contains 100 unique words with one-word related hints (600 total). Lobby selections are translated to the new names, the Object pack replaces mixed Easy/Hard entries, and frozen match snapshots remain unchanged.
- Why: Make the built-in library match the requested themes and remove categories that no longer belong in the game.
- Files/migrations: `src/screens/room/RoomPanels.js`, `supabase/migrations/20261206033200_restructure_builtin_word_packs.sql`, `tests/integration/gameplay_invariants.test.sql`, `tests/integration/full_game.test.sql`, `tests/e2e/responsive-layout.spec.js`, `tests/e2e/room-phases.spec.js`, `README.md`, and migration notes.
- Verification: Local migrations applied; all 93 SQL integration assertions passed. `npm run check` passed lint, typecheck, 15 unit tests, and web export; the responsive Playwright suite passed all 4 tests. The production read-only check reports 600 rows, 100 per requested category, no invalid categories, no multiword hints, no answer-containing hints, and no lobby rooms with retired category labels. Production migration history matches local through `20261206033200`.
- Deployment: Migrations `20261206031443` and `20261206033200` are applied to production Supabase. Client changes remain local and have not been pushed.

### 2026-12-06 - Expand Object pack and allow cross-pack repeats

- Changed: Added 100 Object word/hint pairs, bringing Object to 200 while leaving each other built-in pack at 100. Words may recur across packs; normalized duplicates remain blocked within a pack.
- Why: Increase variety in Object while allowing category-specific curation.
- Files/migrations: `supabase/migrations/20261206040000_expand_object_pack_to_200.sql`, `supabase/migrations/20261206040500_allow_words_across_packs.sql`, `tests/integration/gameplay_invariants.test.sql`, `README.md`, and migration references.
- Verification: Production migrations applied. Local Docker engine was unavailable, so the local integration suite was not run.
- Deployment: Database migration files and test/documentation updates are being pushed to GitHub.

### 2026-12-05 - Icon theme toggle and simpler wide header

- Changed: Replaced the labeled theme buttons with a rounded sun/moon toggle styled after the supplied reference. Removed the standalone Settings gear from the tablet/desktop header; Settings remains available in the menu.
- Why: Make the theme control more visual and keep the wide header focused on the player, theme, and menu.
- Files: `src/components/ThemeModeSwitch.js`, `App.js`, `tests/e2e/navigation.spec.js`.
- Verification: Not run.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Copy room code action

- Changed: Added an accessible copy icon beside the room code. Pressing it copies the code to the clipboard and announces confirmation in the room screen.
- Why: Let players copy the short code directly without opening the invite sheet.
- Files: `src/screens/RoomScreen.js`.
- Verification: ESLint passed for `src/screens/RoomScreen.js`; `npm run build:web` passed.
- Deployment: Local changes only; not pushed or deployed.

### 2026-12-05 - Expand rooms to 3–10 players

- Changed: Updated lobby capacity and start messaging for three minimum and ten maximum players. Expanded database seats, joining, waitlist promotion, round validation, and clue rotation; added unit and SQL coverage for the 3-player minimum, 10-player maximum, and rejection outside the range.
- Why: Support smaller groups while allowing larger game nights without relying on client-only limits.
- Files/migrations: `src/screens/room/RoomPanels.js`, `src/lib/gameRules.js`, `server/contracts/game.js`, `supabase/migrations/20261206031443_expand_room_player_limits.sql`, `tests/unit/gameRules.test.js`, `tests/integration/player_limits.test.sql`, `tests/integration/full_game.test.sql`, `tests/e2e/responsive-layout.spec.js`, `package.json`, and the app plan/migration notes.
- Verification: Local migration applied. `npm run test:integration` passed all 93 SQL assertions; `npm run check` passed lint, typecheck, 15 unit tests, and web export. The responsive Playwright suite passed all 4 tests.
- Deployment: Migration `20261206031443` was applied to production with the current database update. Client changes remain local and have not been pushed.
