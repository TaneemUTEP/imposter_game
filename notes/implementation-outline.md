# Imposter App — Implementation Outline

Current map of the implemented product, code, database, and remaining work. This describes the repository as of **2026-12-02**. The original product specification remains in [imposter-app-plan.md](imposter-app-plan.md); the [codebase guide](codebase-guide.md) is the exhaustive folder and file inventory.

## 1. Product at a glance

Imposter is a private-room, word-based social deduction game for the web and Expo native targets. Players use a six-character room code, receive private roles, give unique-in-match clues in turn, choose by majority whether to reveal, then vote on suspected imposters and see a timed reveal with scoring.

The application uses Expo, React Native, and React Native Web. Supabase supplies authentication, PostgreSQL, storage, and Realtime. PostgreSQL functions are authoritative for room membership, game phases, ballots, scoring, and results.

## 2. Implemented player experience

### Entry and accounts

- New players choose between **Play as Guest** and **Log in**. Guest play opens the room form; log in opens the existing account screen in sign-in mode, with account creation available there. Successful login returns to room entry.
- Existing email sessions resume at room entry. Room invites open room entry with the code prefilled, so they do not require navigating through the choice screen.
- A player may enter a display name and create a room or join by code without first creating an email account; guest access uses Supabase anonymous authentication.
- The display name is saved locally for convenience and is also written to the server profile when the player creates or joins.
- Account options support email account creation and sign-in. Email sign-in includes a password-recovery email flow and a new-password screen. The profile screen supports upgrading a guest identity with email/password, signing out, and requesting account deletion.
- Profile editing includes display name, private avatar upload, basic round/imposter statistics, and earned titles.
- Profile photo selection crops to a square, resizes to at most 512 pixels, converts to JPEG, enforces a 5 MB upload limit, stores it in a private bucket, and loads it with a signed URL.
- Theme selection is available in the main, room, and profile views.
- Profile preferences control short game sound effects, haptic feedback, and reduced motion. The reveal roulette becomes a static, announced status when reduced motion is enabled; these choices are stored on the device.

### Rooms and lobby

- Rooms support four to eight seated players and use six-character codes from an unambiguous allowed alphabet.
- The host can choose Team, Partial, or Deception scoring; choose one or two imposters where the room size permits; and select one or more of six word categories.
- Players ready themselves before a round. Settings are locked while a match is active and are copied into the match record.
- A room has a maximum capacity of eight across its seated roster and waitlist. A person who joins during an active round gets a queue position and can mark ready for the next round.
- At the next round start, queued players are assigned open seats. The host can start only after the seated players and promoted queued players are ready.
- Room creation supports a client command ID for retry behavior. The database records rate-limit counters for create/join operations per authenticated user.
- Room invites can be shared as a browser URL or native deep link. Opening an invite fills in the room code for the player to review and join; the app also stores up to four recent room codes locally for quick rejoining.

### Round flow

1. The host starts a round. The server snapshots player names/seats and match settings, picks a random starting player, assigns one or two imposters, and selects a word/hint.
2. Civilians receive the secret word. Imposters receive a hint but not the word. Each player acknowledges their role card before clues begin.
3. Each player submits one clue in stable seat order, beginning with the random starter. A clue is one word, up to 30 characters, and cannot be a link or the normalized secret word. A submitted clue cannot be edited. Normalized clue words are unique across the entire match; a word can be reused in a later match.
4. After each complete clue pass, a shared 15-second decision asks players to choose More clues or Reveal. Choices remain editable until the deadline. Suspect voting opens only when strictly more than half of all players choose Reveal. Missing choices do not count as Reveal; without a Reveal majority, another clue pass begins with roles and word preserved and a new starter.
5. After the Reveal majority, each player selects exactly the configured number of suspects and can edit their ballot until the final ballot changes the round phase. Imposters vote too. The UI shows who has voted without revealing other players' selections. Once all ballots are in, the timed roulette reveal begins.
6. The reveal animates for four seconds plus 1.5 seconds for each additional imposter. Imposters are exposed in stable seat order; the word, complete results, and ballots become available at the reveal's end.
7. The backend stores each round result once. The host may start another round or finish the match. On match finish, the app calculates titles from scored results.

## 3. Scoring rules in the database

Catch counts use **civilian ballots only**. An imposter is caught only if strictly more than half of all civilians selected that imposter; a tie means the imposter escaped. Let `K` be the number of imposters, `C` the number of civilians, `correct(v)` the actual imposters selected by a civilian, and `fooled(i) = C - hits(i)`.

- **Team:** Civilians receive one point only when every imposter is caught. Each escaping imposter receives one point.
- **Partial:** Civilians receive `correct(v) / K`; each escaping imposter receives one point.
- **Deception:** Civilians receive `correct(v) / K`; each escaping imposter receives one point per civilian fooled.
- Scores are stored as integer half-point units. Caught imposters receive zero.

The client-side reference implementation in `src/lib/gameRules.js` exists for tests and presentation logic. PostgreSQL finalization remains authoritative.

## 4. Results and titles

- Results include the secret word and hint, player roles, each player's suspects, correct civilian picks, round points, cumulative match points, and caught/escaped details for imposters.
- The UI shows whether an imposter escaped and how many civilians they fooled, or how many civilian votes caught them.
- Match titles include Sharp Eye, Wild Guesser, Master of Disguise, Caught in the Act, Invisible Imposter, and Perfect Read, subject to the thresholds in the product specification.
- The backend stores round results once and uses role name/seat snapshots so results do not depend on current profile names or room membership.

## 5. Code map

| Path | Responsibility |
|---|---|
| `App.js` | Landing page, saved guest name, account/profile entry, and room routing; auth events and room commands go through `authApi` and `roomApi`. |
| `src/screens/RoomScreen.js` | Room coordinator for snapshots, private role loading, server commands, and shared UI state. |
| `src/screens/room/RoomPanels.js` | Lobby and active-round panels with focused role, clue, voting, continuation, reveal, and results phase components. |
| `src/screens/ProfileScreen.js` | Guest/account flows, password reset, profile editing, avatar upload, statistics, sign-out, and account deletion request. |
| `src/lib/rpc.js` | Shared database-RPC call boundary with sanitized error telemetry. |
| `src/lib/clientTelemetry.js`, `src/lib/telemetry.js` | Allowlisted event builders and delivery to the JWT-protected Supabase Edge log sink. |
| `src/lib/authApi.js`, `src/lib/roomApi.js`, `src/lib/roundApi.js`, `src/lib/profileApi.js`, `src/lib/wordPackApi.js` | Auth, room, round, profile, and word-pack client boundaries. RPC calls share the `rpc.js` error path. |
| `supabase/functions/report-client-event/` | Validates client telemetry and writes sanitized events to Supabase Function logs. |
| `src/lib/roomInvites.js` | Shareable browser/native invite URLs and invite-code parsing. |
| `src/lib/recentRooms.js` | Device-local recent room code storage. |
| `src/theme/ExperienceContext.js` | Persisted sound, haptic, and reduced-motion preferences. |
| `src/lib/gameRules.js` | Pure reference scorer used by unit tests; not the production scoring authority. |
| `src/types/database.types.ts`, `tsconfig.api.json` | Generated schema types and targeted JavaScript checking for the Supabase API boundary. |
| `src/components/` | Shared buttons, text fields, avatar, and theme control. |
| `src/theme/` | Color palettes and theme context. |
| `supabase/migrations/` | PostgreSQL schema, RLS policies, RPCs, seeds, and Realtime setup. |
| `tests/unit/gameRules.test.js` | Scoring rules and reference-contract parity tests using Node's built-in test runner. |
| `tests/unit/clientTelemetry.test.js` | Client and server allowlist tests for sanitized errors and phase events. |
| `tests/integration/gameplay_invariants.test.sql` | pgTAP checks for schema and word-pool invariants. |
| `tests/integration/full_game.test.sql` | Transaction-rolled-back four-player match simulation through database RPCs. |
| `tests/integration/scoring_parity.test.sql` | SQL results for all scoring modes against the shared reference fixture. |
| `tests/integration/recovery_invariants.test.sql` | Heartbeat, stale-host, departure, and missed-event snapshot recovery checks. |
| `tests/e2e/` | Playwright single-browser landing and phase walkthroughs; no multi-browser game simulation. |
| `notes/imposter-app-plan.md` | Original user-approved product plan and rules. |
| `notes/changes-made.md` | Chronological change log and template for future entries. |
| `notes/codebase-guide.md` | Complete tracked-file map, architecture, migration guide, and test commands. |

## 6. Database migration map

Migrations `0029`, `0030`, `20261206012834`, and `20261206014520` are applied locally and recorded in production. Migration `20261206031443` is applied and tested locally; production application is pending.

| Migration | Main responsibility |
|---|---|
| `0001_game_schema.sql` | Profiles, rooms, members, matches, rounds, private roles/secrets, clues, ballots, results, base RLS. |
| `0002_room_commands.sql` | Room create/join RPCs. |
| `0003_round_commands.sql` | Round start, private role retrieval, sequential clue submission. |
| `0004_voting_and_words.sql` | Word-pair table/seeds, ballots, continuation votes. |
| `0005_finalize_round.sql` | Server-side score calculation and result storage. |
| `0006_lobby_and_role_ack.sql` | Readiness, lobby settings, role acknowledgement, snapshot/start-round functions. |
| `0007_snapshot_and_fixups.sql` | Room snapshot and reveal progression updates. |
| `0008_clue_order_and_result_reveal.sql` | Clue ordering and reveal-related corrections. |
| `0009_rls_membership_helper.sql` | Membership-scoped helper and policy corrections. |
| `0010_profiles_statistics_and_storage.sql` | Profile statistics, profile changes, and private avatar storage. |
| `0011_match_titles_and_deletion.sql` | Match finish/title calculation and account deletion RPC. |
| `0012_presence_and_cleanup.sql` | Room heartbeat, host reconciliation, leave behavior, and continuation deadline advancement. |
| `0013_fix_room_code_randomness.sql` | Corrected secure random-byte function qualification. |
| `0014_use_valid_room_code_alphabet.sql` | Made generated room codes satisfy the database's code constraint. |
| `0015_prevent_null_room_hosts.sql` | Prevented null host assignment and closed empty rooms on explicit leave. |
| `0016_fix_room_seat_selection.sql` | Corrected selection of open seats during room joins. |
| `0017_gameplay_foundation.sql` | Added category/match configuration, round/role snapshots, waitlist/rate tables, word normalization and constraints, and hardened membership helpers. |
| `0018_gameplay_flow.sql` | Added create retry IDs, category settings, waitlist promotion/readiness, round creation, clue validation, civilian-only scoring, reveal timing, and expanded word seeds. |
| `0019_snapshot_and_match_results.sql` | Added waitlist-aware authorized snapshots, locked-down result details, match totals/titles, and return to lobby after match finish. |
| `0020_retry_safe_voting.sql` | Made ballot edits phase-locked and continuation choices editable until deadline; made deadline advancement idempotent. |
| `0021_private_room_realtime.sql` | Added private room channel policies and Realtime publication for room-state tables. |
| `0022_waitlist_leave_cleanup.sql` | Added waitlist removal, safe host transfer when leaving, and time-aware private role data. |
| `0023_restrict_profile_reads.sql` | Restricted profile reads to self and room peers. |
| `0024_custom_word_packs.sql` | Added private pack metadata/entries, sharing, reporting/moderation, lobby selection, private frozen match pools, and RPC-only pack access. |
| `0025_word_pack_resubmission.sql` | Made submission idempotent when an edited or rejected pack is already pending. |
| `0026_validate_selected_packs.sql` | Revalidates selected pack status and pair count as a match starts, while active matches retain their private word snapshot. |
| `0027_fix_round_word_categories.sql` | Fixes category-array matching in `start_round` so the word pool loads when a match starts. |
| `0028_expire_inactive_rooms.sql` | Closes rooms with no member heartbeat for one hour and retains completed match history. |
| `0029_unique_clues_and_reveal_majority.sql` | Enforces match-wide clue uniqueness and opens suspect voting only after a strict Reveal majority. |
| `0030_default_single_word_pack.sql` | Makes new rooms start with one built-in word pack selected. |
| `20261206012834_replace_builtin_word_packs.sql` | Replaces the built-in words with seven new packs, enforces single built-in selection and one-word hints, and keeps old match snapshots readable. |
| `20261206014520_expand_builtin_packs_to_100.sql` | Historical migration that expanded the then-current seven built-in packs to 100 unique word/hint pairs. |
| `20261206033200_restructure_builtin_word_packs.sql` | Replaces the active built-in packs with Object, Food, Place, Pop Culture, Christmas, and Kids (100 pairs each), maps lobby selections, and preserves frozen match history. |
| `20261206040000_expand_object_pack_to_200.sql` | Expands Object to 200 word/hint pairs. |
| `20261206040500_allow_words_across_packs.sql` | Permits the same normalized word in different categories while preventing duplicates inside one category. |
| `20261206031443_expand_room_player_limits.sql` | Changes room and round seats, join capacity, clue rotation, and start validation to a 3–10 player range. |

The local SQL integration suite passed after applying migrations through `20261206031443`. Production application of the player-limit migration is pending.

## 7. Security and data boundaries

- Supabase Auth supplies identities; guests use anonymous auth. The app bundle uses only the public anon key. Never put a service-role key in client code or an `EXPO_PUBLIC_*` variable.
- Room/round commands run through PostgreSQL RPCs. Server-side checks cover membership, host permissions, turn order, clue content, ballot size/self-votes, phase transitions, and scoring.
- RLS restricts room and player data. Round roles and secrets do not have client table-read policies; `get_private_round` returns only the caller's role-appropriate information.
- Ballots remain private until results. The pre-reveal snapshot exposes vote participation, not other players' target choices.
- Realtime channels are private and use a room-membership or waitlist authorization check. Polling and app-foreground refresh remain as synchronization fallbacks.
- Avatar storage is private and served using short-lived signed URLs.

## 8. Leaving, closing, and retained data

- Tapping **Leave room** removes the caller from the room or waitlist. If the host leaves, the server transfers host to a seated member or, if needed, a queued player.
- If a player leaves during an unfinished round, that active round is aborted. Completed round results are retained when players leave.
- When the final seated player explicitly leaves, the room status becomes `closed`; future joins reject the code. Room/match/result rows are not automatically purged by this path.
- Closing the app is not equivalent to leaving. The client heartbeat stops; reconciliation can mark a member disconnected, transfer a stale host after 60 seconds, or abort an unfinished round after 120 seconds. A scheduled cleanup job closes rooms after one hour with no active member heartbeat and aborts any unfinished round; completed match rows remain.
- Do not describe account deletion as verified anonymization: the UI and RPC exist, but account-deletion effects on all historical foreign-key records need isolated database testing and review.

## 9. Commands and verification status

| Command/check | Current status |
|---|---|
| `npm run web` | Starts the Expo web development server. |
| `npm run build:web` | Passed with the custom word packs UI. |
| `npm run lint` | Passes with ESLint 10 flat config. |
| `npm run typecheck` | Runs the standard TypeScript check plus `tsconfig.api.json`, which enables `checkJs` for the Supabase API boundary modules using generated database types. |
| `npm run test:unit` | Game-rule/reference parity and telemetry tests. |
| `npm run test:integration` | Runs gameplay, word-pack, full-game retry, cleanup, scoring parity, and recovery SQL checks against local Supabase. |
| `npm run test:e2e` | Runs landing-page checks plus a single-browser mocked-backend walkthrough of all six game phases. |
| `npm run test:all` | Runs lint, typecheck, unit tests, web export, local SQL integration, and browser smoke tests. |
| Native iOS/Android run/build | Expo configuration exists; real-device and store-build verification remains. |

Database tests must target a local Supabase stack or a dedicated staging project with disposable test data. Do not run database reset or destructive integration tests against the production project.

## 10. Remaining work

- Accessibility and device review remains: keyboard/screen-reader use, contrast, reduced motion and layout review, plus iOS/Android development builds and device checks.
- Production migrations through `0029` and the `report-client-event` function have been deployed and verified. Verify the exact Vercel source revision; it remains unconfirmed.
- Verify account deletion and anonymization behavior against actual foreign-key/cascade rules; add and verify native deep-link handling for password recovery before relying on the reset flow in iOS/Android builds.
- Finish the release checklist: app icons/splash and permissions, EAS development/preview builds, privacy/terms/support, store metadata, and submission requirements.
# Custom word packs

The custom pack feature is implemented by migration 0024 and the small resubmission fix in 0025. Account holders can author up to 200 word/hint pairs, edit, delete, share by revocable link, or submit packs to a moderator. Pack names are limited to 1–40 characters, words to 1–80, and hints to 1–160. Packs need at least 10 valid pairs to play, share, or submit. Packs become publicly searchable only after approval; reports move an approved pack into review and hide it from the public library. Guests can browse approved packs, use those packs in a room, and preview shared links. Saving a shared copy and managing packs requires an account.

Room hosts can select any combination of built-in categories and up to ten eligible private or approved public packs, with at least one source selected. At the start of a match, the server freezes the selected word/hint pairs in a private match pool. Room snapshots return only pack IDs and names. Words remain private and are delivered only through the existing private role RPC. Active matches keep their frozen words after a pack is edited, reported, unpublished, or deleted.

Moderator access is assigned by trusted Supabase `app_metadata.role = word_pack_moderator`. Moderators can review submissions/reports, approve, reject, or unpublish. The client never assigns this role. The editor supports manual pair entry only; bulk import, pack images, and generated content are out of scope.
