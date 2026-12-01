# Remaining Work

Implemented feature details and test commands are documented in [the codebase guide](../notes/codebase-guide.md). This list contains follow-ups that still need engineering or release work.

## Reliability and verification

- [ ] Review and repair account deletion against all foreign keys, owned rooms, avatars, and historical game results using an isolated local database. Decide and document retention/anonymization behavior before production changes.
- [ ] Add multi-browser multiplayer coverage for four/eight players, both imposter counts, all scoring modes, editable ballots, continuation deadlines, waitlist promotion, and reconnects.
- [ ] Add integration tests for the server scoring modes and room lifecycle edge cases beyond the current team-mode full-match simulation.
- [ ] Run a screen-reader/keyboard/contrast accessibility review and test web layouts at narrow and wide viewports.
- [ ] Run native iOS/Android development builds and verify deep links, image selection, haptics, and sound on devices.

## Release readiness

- [ ] Verify production migration history and Vercel deployment state before the next release; local migration `0027` fixes round word-source selection.
- [ ] Complete app icons/splash, privacy policy, terms, support contact, store metadata, and EAS production build/submission checks.
- [ ] Review auth/storage abuse controls, moderator operations, and account-deletion support procedures before opening public pack submissions broadly.
