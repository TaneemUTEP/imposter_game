# Codebase Guide

This guide maps the tracked repository, explains what each code area owns, and describes how to run the complete test suite. Start with the product rules in [imposter-app-plan.md](imposter-app-plan.md), then use this guide to find the implementation. PostgreSQL is authoritative for multiplayer state, private roles, scoring, and round transitions; the app renders snapshots and calls validated Supabase RPCs.

## Repository map

```text
.
├── assets/                 App media
├── notes/                  Product plan, implementation history, and codebase docs
├── server/contracts/       Reference game contracts
├── src/                    Expo client source
│   ├── components/         Reusable controls
│   ├── lib/                Supabase, local storage, invites, and pure rules
│   ├── screens/            Room coordinator and focused lobby/phase, profile, and word-pack UI
│   └── theme/              Colors, theme, and accessibility preferences
├── supabase/               Local config, ordered SQL migrations, and Edge Functions
├── tasks/                  Active engineering follow-ups
└── tests/                  Unit, database integration, and browser tests
```

The file list below covers all files tracked by Git. `node_modules/`, `.expo/`, `dist/`, `test-results/`, `.playwright-cli/`, and `supabase/.branches/` are generated or local working directories and are not source files.
The generated schema declaration is kept under `src/types/` alongside the application code.

## Root files

| File | Purpose |
|---|---|
| `.env.example` | Names the public Supabase URL and anon-key variables used by Expo. Copy it to ignored `.env`; never put a service-role key in the client. |
| `.gitignore` | Excludes environment secrets, generated build output, dependency folders, and test artifacts. |
| `App.js` | App composition and landing-page flow: load the player's local name, parse invite links, create/join rooms through `roomApi`, subscribe to auth changes through `authApi`, and switch screens. |
| `README.md` | Quick start, Supabase setup, Vercel build, and links to the project notes. |
| `app.json` | Expo app identity, deep-link scheme, platform IDs, orientation, and native plugin settings. |
| `babel.config.js` | Loads the Expo Babel preset. |
| `eas.json` | EAS development, preview, and production build profiles. |
| `eslint.config.mjs` | ESLint flat configuration and ignored generated folders. |
| `package.json` | Runtime/dev dependencies and scripts for lint, typecheck, unit, integration, browser, aggregate checks, and web export. |
| `package-lock.json` | Exact npm dependency tree; update through npm rather than editing by hand. |
| `playwright.config.js` | Starts Expo web in offline mode for browser tests and stores artifacts outside Metro's watched project tree. |
| `tsconfig.json` | Base Expo TypeScript configuration. |
| `tsconfig.api.json` | Enables `checkJs` for Supabase API boundary modules and generated database types. |
| `vercel.json` | Static web export configuration for the `dist/` build. |

## Assets and project notes

| File | Purpose |
|---|---|
| `assets/sounds/confirm.wav` | Short optional confirmation sound used by the experience preferences. |
| `assets/animations/confetti.json` | Lottie celebration animation used on the results screen. |
| `notes/imposter-app-plan.md` | Product requirements, game rules, scoring, architecture, milestones, and acceptance criteria. |
| `notes/implementation-outline.md` | Detailed feature outline and current operational/testing notes. |
| `notes/changes-made.md` | Chronological change log and current known project state. Record meaningful code, migration, and deployment changes here. |
| `notes/codebase-guide.md` | This directory/file reference, architecture guide, migration map, and verification instructions. |
| `notes/software-architecture-improvements_v1.md` | Architecture review plan, implementation evidence, release status, and follow-up drift review. |
| `tasks/todo.md` | Deferred and remaining engineering tasks; keep statuses synchronized with the current implementation. |

## Reference game contract

| File | Purpose |
|---|---|
| `server/contracts/game.js` | Framework-independent test/reference validators and scorer. It is not called by the live app; PostgreSQL remains authoritative. Unit parity tests compare it to the JavaScript scorer, while a shared SQL fixture verifies database scores. |

## Client source

### `src/components/`

| File | Purpose |
|---|---|
| `ActionButton.js` | Themed accessible action button with primary, secondary, and disabled states. |
| `Avatar.js` | Small emoji/color fallback avatar. Profile photos are rendered separately by the profile screen. |
| `TextField.js` | Theme-aware `TextInput` wrapper that requires an accessibility label and forwards native input props. |
| `ThemeToggle.js` | Accessible control for switching the persisted light/dark theme. |

### `src/lib/`

| File | Purpose |
|---|---|
| `authErrors.js` | Converts common Supabase auth/configuration errors to short player-facing guidance. |
| `gameRules.js` | Pure CommonJS reference scorer used by unit tests; not used to persist live results. |
| `recentRooms.js` | Validates and stores the four most recent room codes on the device. |
| `roomInvites.js` | Creates web/native invite links, invokes platform sharing/clipboard fallback, and parses room/pack tokens. |
| `supabaseClient.js` | Creates the shared Supabase client from public Expo environment variables. |
| `rpc.js` | Shared RPC boundary: handles unconfigured backend state and emits sanitized operation/code/status telemetry on failures. |
| `clientTelemetry.js` | Allowlisted RPC-failure and room-phase events; never logs request payloads, player identifiers, or raw backend messages. |
| `telemetry.js` | Sends allowlisted client events to the Supabase Edge Function and keeps telemetry delivery failures from interrupting gameplay. |
| `authApi.js` | Guest sessions, email registration/sign-in, password reset, and auth-state subscriptions. |
| `roomApi.js` | Room creation/join, snapshots, settings, readiness, presence maintenance, and leave commands. |
| `roundApi.js` | Round creation, private roles, clues, ballots, continuation, reveal, and match completion commands. |
| `wordPackApi.js` | Word-pack browsing, editing, sharing, reports, and moderation RPCs. |
| `profileApi.js` | Owner-checked profile RPCs, private avatar storage/signing, and account deletion RPC. |

### `src/types/`

| File | Purpose |
|---|---|
| `database.types.ts` | Generated Supabase schema types used by API-boundary checking and the typed client. |

### `src/screens/`

| File | Purpose |
|---|---|
| `ProfileScreen.js` | Email sign-up/sign-in/recovery, guest upgrade, display name, private avatar, stats, and account deletion UI. Deletion/cascade behavior remains a known item for isolated review. |
| `RoomScreen.js` | Room coordinator: refreshes authorized room snapshots, fetches the current player's private role separately, calls game RPCs, and reconciles Realtime with polling. It owns shared game state and passes data/actions to presentation panels. Never put secrets in shared snapshots. |
| `WordPacksScreen.js` | Pack browsing, editing, sharing, copy, report, and moderator-review UI. Secret pairs are read/written through permission-checked RPCs. |

### `src/screens/room/`

| File | Purpose |
|---|---|
| `RoomPanels.js` | Lobby panel, active-round container, and focused role, clue, voting, continuation, reveal, and results phase components. These components receive snapshots and callbacks from `RoomScreen`; server state, RPC orchestration, and phase rules stay in the coordinator/database. |

### `src/theme/`

| File | Purpose |
|---|---|
| `ExperienceContext.js` | Device-persisted sound, haptics, and reduced-motion preferences and feedback helpers. |
| `ThemeContext.js` | Light/dark palette provider, persisted theme choice, and `useTheme` hook. |
| `palette.js` | Shared light palette plus spacing and radius tokens. Dark values live beside the theme provider. |

## Supabase files

| File | Purpose |
|---|---|
| `supabase/config.toml` | Local Supabase Auth/API/database settings. It does not modify hosted project settings. |
| `supabase/functions/report-client-event/index.ts` | JWT-protected telemetry endpoint; validates events and writes only sanitized fields to Supabase Function logs. Deploy separately with the Supabase CLI. |
| `supabase/functions/report-client-event/validation.mjs` | Shared event allowlist and validation used by the Edge Function and unit tests. |

Migrations run in ascending order. Later migrations replace earlier RPC definitions; review the final function definition across the sequence, not just its first occurrence.

| Migration | Responsibility |
|---|---|
| `0001_game_schema.sql` | Base schema, scoring/phase enums, roles/secrets, ballots/results, and initial RLS. |
| `0002_room_commands.sql` | Initial room creation and join RPCs. |
| `0003_round_commands.sql` | Round start, private role delivery, and clue submission. |
| `0004_voting_and_words.sql` | Initial word-pair table/seeds, ballots, and continuation votes. |
| `0005_finalize_round.sql` | Initial server-side score finalization. |
| `0006_lobby_and_role_ack.sql` | Lobby readiness/settings and role acknowledgements. |
| `0007_snapshot_and_fixups.sql` | Membership-scoped snapshots and reveal advancement. |
| `0008_clue_order_and_result_reveal.sql` | Circular clue order and reveal timing corrections. |
| `0009_rls_membership_helper.sql` | Shared room-membership helper and policy updates. |
| `0010_profiles_statistics_and_storage.sql` | Profile statistics, profile name updates, and private avatar storage. |
| `0011_match_titles_and_deletion.sql` | Match completion/title calculation and account deletion RPC. |
| `0012_presence_and_cleanup.sql` | Heartbeats, stale-host reconciliation, leave handling, and continuation deadlines. |
| `0013_fix_room_code_randomness.sql` | Secure room-code random-byte function qualification. |
| `0014_use_valid_room_code_alphabet.sql` | Room-code alphabet compatible with the schema constraint. |
| `0015_prevent_null_room_hosts.sql` | Safe host handoff and empty-room handling. |
| `0016_fix_room_seat_selection.sql` | Correct free-seat selection when joining a room. |
| `0017_gameplay_foundation.sql` | Frozen match configuration, role snapshots, waitlist/rate limits, and normalized word checks. |
| `0018_gameplay_flow.sql` | Authoritative lobby/round flow, clue checks, result scoring, reveal timing, and additional seeded words. |
| `0019_snapshot_and_match_results.sql` | Waitlist-aware snapshots, result details, match totals, titles, and lobby return after finish. |
| `0020_retry_safe_voting.sql` | Serialized/editable ballots, deadline-based continuation choices, and retry-safe advancement. |
| `0021_private_room_realtime.sql` | Private room-topic authorization and Realtime publication membership. |
| `0022_waitlist_leave_cleanup.sql` | Waitlist departure, safe host transfer, and time-aware private role disclosure. |
| `0023_restrict_profile_reads.sql` | Limits direct profile reads to self and room peers. |
| `0024_custom_word_packs.sql` | Pack ownership, content validation, sharing/report/moderation RPCs, lobby selection, and private match word pools. |
| `0025_word_pack_resubmission.sql` | Makes eligible pack resubmission idempotent. |
| `0026_validate_selected_packs.sql` | Revalidates selected packs when a match is created. |
| `0027_fix_round_word_categories.sql` | Fixes category-array matching in `start_round`, which otherwise prevented new matches from loading the selected word pool. |
| `0028_expire_inactive_rooms.sql` | Closes rooms with no member heartbeat for one hour, aborts unfinished rounds, retains match history, and schedules the cleanup job. |
| `0029_unique_clues_and_reveal_majority.sql` | Enforces match-wide clue uniqueness; opens suspect voting only after a strict Reveal majority, otherwise starting another clue pass at the deadline. |
| `0030_default_single_word_pack.sql` | Starts new rooms with one built-in word pack selected. |
| `20261206012834_replace_builtin_word_packs.sql` | Replaces the built-in library with seven themed packs, enforces one built-in selection and single-word hints, and preserves prior match snapshots. |
| `20261206014520_expand_builtin_packs_to_100.sql` | Expands each built-in pack to exactly 100 globally unique words with one-word hints. |
| `20261206033200_restructure_builtin_word_packs.sql` | Replaces the retired built-in names with Object, Food, Place, Pop Culture, Christmas, and Kids; keeps 100 pairs per pack and preserves match snapshots. |
| `20261206040000_expand_object_pack_to_200.sql` | Adds 100 Object word/hint pairs, bringing that pack to 200. |
| `20261206040500_allow_words_across_packs.sql` | Allows normalized words to recur across categories while retaining per-category uniqueness. |
| `20261206031443_expand_room_player_limits.sql` | Expands room seats and start rules to support 3–10 players. |

The local Supabase stack and linked production project both have migrations through `20261206033200` applied; the hosted migration history was checked after deployment and matches local.

## Tests and test commands

| File | Purpose |
|---|---|
| `tests/unit/gameRules.test.js` | Node built-in tests for scorer boundaries, multiple imposters, and invalid ballots. |
| `tests/unit/clientTelemetry.test.js` | Checks RPC/phase telemetry allowlists and verifies sensitive error text is excluded. |
| `tests/integration/gameplay_invariants.test.sql` | pgTAP checks for gameplay schema/security/seed invariants. |
| `tests/integration/word_packs.test.sql` | pgTAP checks for pack tables, access boundaries, and validation trigger. |
| `tests/integration/full_game.test.sql` | Transaction-rolled-back four-player RPC simulation from room creation through match finish. |
| `tests/integration/room_cleanup.test.sql` | Checks one-hour inactivity closure, active-round abort, retained match rows, and live-room exclusion. |
| `tests/integration/scoring_parity.test.sql` | Checks all three SQL scoring modes against the shared JavaScript reference fixture and verifies finalization retries. |
| `tests/integration/recovery_invariants.test.sql` | Checks stale-host handoff, retried heartbeat/reconciliation, host and player departure during rounds, and reconnect-style authoritative snapshots. |
| `tests/e2e/landing.spec.js` | Chromium smoke tests for landing-page room controls and missing-name feedback. |
| `tests/e2e/room-phases.spec.js` | Single-browser mocked-backend walkthrough of every phase, app foreground refresh, and sanitized telemetry delivery. |

| Command | What it runs |
|---|---|
| `npm run lint` | ESLint over the source and config files. |
| `npm run typecheck` | Runs the app TypeScript check and a targeted JavaScript check (`tsconfig.api.json`) for the Supabase boundary modules. |
| `npm run test:unit` | Pure game-rule parity and sanitized-telemetry unit tests. |
| `npm run test:integration` | pgTAP against the local Supabase database; start local Supabase first. Never point this test set at production. |
| `npm run test:e2e` | Playwright Chromium tests; installs/uses a local Expo web server in offline mode. Install browser once with `npx playwright install chromium`. |
| `npm run build:web` | Production Expo static export into ignored `dist/`. |
| `npm run check` | Lint, typecheck, unit tests, and web export. |
| `npm run test:all` | Full available suite: `check`, local database integration, and browser tests. Requires local Supabase plus Playwright Chromium. |

## Runtime flow and boundaries

1. `App.js` creates or resumes an anonymous/email identity when a room action needs one, then routes into `RoomScreen`.
2. The host configures scoring, imposters, and word sources. The server validates the configuration and snapshots it into a match.
3. `start_round` snapshots seats and roles and chooses a word from a private match pool. `get_private_round` returns only the caller's word or hint/role.
4. All players acknowledge roles; clue submission follows a server-selected circular turn order.
5. Normalized clue words cannot be repeated within a match; a new match starts with a fresh clue list.
6. After each full clue pass, players choose More clues or Reveal during a shared 15-second window. Suspect voting opens only if strictly more than half of players choose Reveal. Missing choices do not count as Reveal; without a majority, another clue pass starts.
7. Each player submits an editable suspect ballot after the Reveal majority. The final ballot advances the round to its timed reveal.
8. Server-timed reveal progression leads to one-time scoring and results. The host starts another round or finishes the match and awards eligible titles.

The UI may show shared roster/clues/progress, but role/word data remains private until the authorized reveal. Ballots remain private until results. The client never awards points.

## Known operational limits

- The local database test wraps its fixtures in a transaction and rolls them back. The full-game SQL simulation exercises RPC behavior, not several simultaneous browser sessions.
- Playwright checks the landing page and walks all room phases in one browser with a mocked backend. True four/eight-browser online multiplayer and native-device play require further coverage.
- A scheduled database job closes rooms after one hour without a member heartbeat; active rounds are aborted and completed match rows are retained.
- Account deletion and historical foreign-key behavior have not been fully verified. Keep deletion testing isolated and review how rooms and completed game records reference the user before changing that flow.
- `.env`, generated exports, package installation folders, and local Supabase branch metadata are intentionally excluded from the tracked source map.
