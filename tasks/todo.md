# Remaining Work

Implemented feature details and test commands are documented in [the codebase guide](../notes/codebase-guide.md). This list contains follow-ups that still need engineering or release work.

## Reliability and verification

- [x] Apply migration `0029_unique_clues_and_reveal_majority.sql` locally; full SQL suite passed. Apply `0029` to production as a separate release step before relying on the updated rules online.
- [ ] Review and repair account deletion against all foreign keys, owned rooms, avatars, and historical game results using an isolated local database. Decide and document retention/anonymization behavior before production changes.
- [x] Add SQL parity coverage for all scoring modes and recovery checks for idempotent retries, stale hosts, player departure, and fresh snapshots after missed events.
- [x] Add a single-browser mocked-backend walkthrough for each room phase. Multi-browser game simulation is intentionally out of scope for this plan.
- [x] Route profile reads/updates, avatar storage, and account deletion through the profile/auth APIs; add tests for explicit host departure and app foreground snapshot recovery.
- [x] Add a JWT-protected Supabase Edge telemetry sink that validates and logs sanitized RPC, phase, and storage events.
- [x] Generate Supabase database types and enable strict JavaScript checking for the client API boundary modules.
- [x] Move room-screen auth lookups and room Realtime subscription ownership behind auth/room APIs.
- [ ] Run a screen-reader/keyboard/contrast accessibility review and test web layouts at narrow and wide viewports.
- [ ] Run native iOS/Android development builds and verify deep links, image selection, haptics, and sound on devices.

## Release readiness

- [x] Verify production migration history; migrations `0027` and `0028` are applied and the one-hour cleanup job is scheduled.
- [x] Deploy `report-client-event` to production and verify it is active with JWT verification enabled.
- [ ] Verify Vercel points at the intended source revision and smoke-test the deployed app.
- [ ] Complete app icons/splash, privacy policy, terms, support contact, store metadata, and EAS production build/submission checks.
- [ ] Review auth/storage abuse controls, moderator operations, and account-deletion support procedures before opening public pack submissions broadly.
