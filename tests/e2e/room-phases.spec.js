const { test, expect } = require('@playwright/test');

const userId = '00000000-0000-4000-8000-000000000901';
const roundId = '00000000-0000-4000-8000-000000000902';
const roomId = '00000000-0000-4000-8000-000000000903';
const matchId = '00000000-0000-4000-8000-000000000904';

const user = {
  id: userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'browser-test@example.invalid',
  app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
  user_metadata: { is_anonymous: true },
  identities: [],
  is_anonymous: true,
};

function json(route, body) {
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
}

test('renders all room phases and refreshes the authoritative snapshot after app resume', async ({ page }) => {
  let phase = 'roles';
  let snapshotCalls = 0;
  let failNextSnapshot = false;
  const telemetryEvents = [];
  const members = [
    { id: userId, name: 'Tanisha', seat: 1, ready: true },
    { id: '00000000-0000-4000-8000-000000000911', name: 'Player Two', seat: 2, ready: true },
    { id: '00000000-0000-4000-8000-000000000912', name: 'Player Three', seat: 3, ready: true },
    { id: '00000000-0000-4000-8000-000000000913', name: 'Player Four', seat: 4, ready: true },
  ];

  await page.route('**/auth/v1/signup*', (route) => json(route, {
    access_token: 'browser-test-token',
    token_type: 'bearer',
    expires_in: 3600,
    refresh_token: 'browser-test-refresh-token',
    user,
  }));
  await page.route('**/auth/v1/user*', (route) => json(route, user));
  await page.route('**/functions/v1/report-client-event', async (route) => {
    telemetryEvents.push(route.request().postDataJSON());
    return json(route, { accepted: true });
  });
  await page.route('**/realtime/v1/**', (route) => route.abort());
  await page.route('**/rest/v1/rpc/**', async (route) => {
    const operation = new URL(route.request().url()).pathname.split('/').pop();
    if (operation === 'create_room') {
      return json(route, { room_id: roomId, code: 'PHASE2', host_id: userId });
    }
    if (operation === 'get_room_snapshot') {
      snapshotCalls += 1;
      if (failNextSnapshot) {
        failNextSnapshot = false;
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'P0001', message: 'private backend diagnostic', details: 'player@example.test' }),
        });
      }
      return json(route, {
        id: roomId,
        code: 'PHASE2',
        host_id: userId,
        status: 'active',
        scoring_mode: 'team',
        imposter_count: 1,
        enabled_categories: ['Animals'],
        is_waiting: false,
        waiting: [],
        members,
        round: {
          id: roundId,
          match_id: matchId,
          match_status: 'active',
          round_number: 1,
          phase,
          version: 1,
          clue_pass: 1,
          starting_user: userId,
          reveal_at: null,
          deadline_at: new Date(Date.now() + 60_000).toISOString(),
          clues: [],
          submitted_votes: 0,
          submitted_voters: [],
          submitted_continuations: 0,
          my_continuation: null,
          revealed_imposters: [members[1].id],
          word: 'Falcon',
          hint: 'A bird of prey',
          results: members.map((member, index) => ({
            player_id: member.id,
            name: member.name,
            points: index === 0 ? 1 : 0,
            match_points: index === 0 ? 1 : 0,
            is_imposter: index === 1,
            caught: index === 1,
            hits: index === 1 ? 3 : 0,
            fooled: index === 1 ? 0 : 0,
            correct_picks: index === 0 ? 1 : 0,
            votes: [],
          })),
        },
      });
    }
    if (operation === 'get_private_round') return json(route, { is_imposter: false, word: 'Falcon' });
    if (operation === 'list_word_packs') return json(route, []);
    return json(route, null);
  });

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Your name' }).fill('Tanisha');
  await page.getByRole('button', { name: /Create a room/ }).click();

  const refreshButton = page.getByRole('button', { name: 'Refresh game state' });
  await expect(page.getByText('Your secret card')).toBeVisible();

  phase = 'clues';
  await refreshButton.click();
  await expect(page.getByText('Clue pass', { exact: true })).toBeVisible();

  const snapshotsBeforeResume = snapshotCalls;
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  phase = 'continue_vote';
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText('Ready to reveal the imposters?', { exact: true })).toBeVisible();
  await expect.poll(() => snapshotCalls).toBeGreaterThan(snapshotsBeforeResume);

  for (const [nextPhase, heading] of [
    ['voting', 'Who are the imposters?'],
    ['reveal', /The reveal/],
    ['results', 'Round results'],
  ]) {
    phase = nextPhase;
    await refreshButton.click();
    await expect(page.getByText(heading, { exact: typeof heading === 'string' })).toBeVisible();
  }

  failNextSnapshot = true;
  await refreshButton.click();
  await expect(page.getByRole('alert')).toContainText('private backend diagnostic');
  await expect.poll(() => telemetryEvents.some((event) => event.event === 'rpc_failed' && event.operation === 'get_room_snapshot')).toBe(true);
  await expect.poll(() => telemetryEvents.some((event) => event.event === 'room_phase_transition')).toBe(true);
  expect(JSON.stringify(telemetryEvents)).not.toContain('player@example.test');
  expect(JSON.stringify(telemetryEvents)).not.toContain('private backend diagnostic');
});
