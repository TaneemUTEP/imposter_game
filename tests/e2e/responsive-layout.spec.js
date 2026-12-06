const { test, expect } = require('@playwright/test');
const os = require('node:os');
const path = require('node:path');

const user = {
  id: '00000000-0000-4000-8000-000000000951',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'responsive@example.invalid',
  app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
  user_metadata: { is_anonymous: true },
  identities: [],
  is_anonymous: true,
};

const viewports = [
  { width: 320, height: 568, name: 'phone-small' },
  { width: 360, height: 780, name: 'phone' },
  { width: 390, height: 844, name: 'phone-large' },
  { width: 430, height: 932, name: 'phone-xl' },
  { width: 568, height: 320, name: 'phone-small-landscape' },
  { width: 844, height: 390, name: 'phone-landscape' },
  { width: 768, height: 1024, name: 'tablet-portrait' },
  { width: 820, height: 1180, name: 'ipad-portrait' },
  { width: 834, height: 1194, name: 'ipad-large-portrait' },
  { width: 1024, height: 768, name: 'ipad-landscape' },
  { width: 1180, height: 820, name: 'ipad-large-landscape' },
];

async function expectNoHorizontalOverflow(page, screen, viewport) {
  const width = await page.evaluate(() => ({ viewport: window.innerWidth, content: document.documentElement.scrollWidth }));
  expect(width.content, `${screen} overflows horizontally at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(width.viewport + 1);
}

async function mockSupabase(page) {
  let selectedCategories = ['Easy'];
  await page.route('**/auth/v1/signup*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ access_token: 'responsive-token', token_type: 'bearer', expires_in: 3600, refresh_token: 'responsive-refresh', user }),
  }));
  await page.route('**/auth/v1/user*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) }));
  await page.route('**/realtime/v1/**', route => route.abort());
  await page.route('**/functions/v1/report-client-event', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"accepted":true}' }));
  await page.route('**/rest/v1/rpc/**', async route => {
    const operation = new URL(route.request().url()).pathname.split('/').pop();
    if (operation === 'list_word_packs') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    if (operation === 'create_room') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ room_id: '00000000-0000-4000-8000-000000000952', code: 'MOBILE', host_id: user.id }) });
    if (operation === 'update_room_settings') {
      selectedCategories = JSON.parse(route.request().postData()).p_categories;
      return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    }
    if (operation === 'get_room_snapshot') return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '00000000-0000-4000-8000-000000000952', code: 'MOBILE', host_id: user.id, status: 'lobby',
        scoring_mode: 'team', imposter_count: 1, enabled_categories: selectedCategories, enabled_pack_ids: [],
        is_waiting: false, waiting: [],
        members: [
          { id: user.id, name: 'Player One', seat: 1, ready: true },
          { id: '00000000-0000-4000-8000-000000000953', name: 'Player Two', seat: 2, ready: true },
          { id: '00000000-0000-4000-8000-000000000954', name: 'Player Three', seat: 3, ready: true },
          { id: '00000000-0000-4000-8000-000000000955', name: 'Player Four', seat: 4, ready: true },
        ],
        round: null,
      }),
    });
    return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
}

test('landing, account, and word pack screens fit phones and iPad sizes', async ({ page }) => {
  await mockSupabase(page);
  const screenshotDir = path.join(os.tmpdir(), 'imposter-responsive');
  require('node:fs').mkdirSync(screenshotDir, { recursive: true });

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Play as Guest' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'landing', viewport);
    if (viewport.width <= 600) {
      await expect(page.getByText('THE SECRET WORD')).toHaveCount(0);
      await expect(page.getByText('One word. One secret.', { exact: true })).toBeVisible();
    } else {
      await expect(page.getByText('THE SECRET WORD')).toBeVisible();
    }
    if (viewport.name === 'phone') await page.screenshot({ path: path.join(screenshotDir, 'landing-phone.png'), fullPage: true });
    if (viewport.name === 'ipad-landscape') await page.screenshot({ path: path.join(screenshotDir, 'landing-ipad-landscape.png'), fullPage: true });

    if (viewport.width <= 600) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.getByRole('menuitem').filter({ hasText: 'Log in' }).click();
    } else {
      await page.getByRole('button', { name: 'Log in' }).first().click();
    }
    await expect(page.getByRole('textbox', { name: /Email/ }).first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Password/ }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page, 'account', viewport);
    if (viewport.name === 'phone') await page.screenshot({ path: path.join(screenshotDir, 'account-phone.png'), fullPage: true });
    await page.getByRole('button', { name: 'Back to game' }).click();

    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('menuitem').filter({ hasText: 'Word Pack' }).click();
    await expect(page.getByText('Word packs', { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'word packs', viewport);
    if (viewport.name === 'ipad-portrait') await page.screenshot({ path: path.join(screenshotDir, 'word-packs-ipad.png'), fullPage: true });
  }
});

test('room lobby fits phones and iPad sizes with key controls visible', async ({ page }) => {
  await mockSupabase(page);
  const screenshotDir = path.join(os.tmpdir(), 'imposter-responsive');
  require('node:fs').mkdirSync(screenshotDir, { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play as Guest' }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Player One');
  await page.getByRole('button', { name: 'Create a room' }).click();
  await expect(page.getByText(/Players.*4\/8/)).toBeVisible();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expect(page.getByText('WORD PACK', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start round' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'room lobby', viewport);
    if (viewport.name === 'phone-small') await page.screenshot({ path: path.join(screenshotDir, 'lobby-phone-small.png'), fullPage: true });
    if (viewport.name === 'ipad-portrait') await page.screenshot({ path: path.join(screenshotDir, 'lobby-ipad-portrait.png'), fullPage: true });
  }
});

test('built-in word packs are replaced and only one can be selected', async ({ page }) => {
  await mockSupabase(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play as Guest' }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Player One');
  await page.getByRole('button', { name: 'Create a room' }).click();

  const packs = ['Easy', 'Food & Drink', 'Places & Travel', 'Pop Culture', 'Hard', 'Christmas & Winter', 'Kids'];
  for (const pack of packs) await expect(page.getByRole('radio', { name: pack })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Easy' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Food & Drink' })).toHaveAttribute('aria-checked', 'false');

  await page.getByRole('radio', { name: 'Food & Drink' }).click();
  await expect(page.getByRole('radio', { name: 'Food & Drink' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Easy' })).toHaveAttribute('aria-checked', 'false');
});

test('iPhone header keeps the brand and hamburger on one row', async ({ page }) => {
  await mockSupabase(page);
  const viewport = { width: 393, height: 852 };
  await page.setViewportSize(viewport);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play as Guest' }).click();

  const brand = page.getByText("WHO'S THE IMPOSTER?", { exact: true });
  await expect(brand).toBeVisible();
  const menuButton = page.getByRole('button', { name: 'Open menu' });
  await expect(menuButton).toBeVisible();
  const brandHeight = await brand.evaluate(element => element.getBoundingClientRect().height);
  expect(brandHeight, 'the brand should occupy one line').toBeLessThanOrEqual(18);
  const brandBox = await brand.boundingBox();
  const menuBox = await menuButton.boundingBox();
  const brandCenterY = brandBox.y + brandBox.height / 2;
  const menuCenterY = menuBox.y + menuBox.height / 2;
  expect(Math.abs(brandCenterY - menuCenterY), 'the title and hamburger should share a row').toBeLessThan(8);
  await expectNoHorizontalOverflow(page, 'iPhone guest header', viewport);
  await page.screenshot({ path: path.join(os.tmpdir(), 'imposter-responsive', 'guest-header-iphone-393.png'), fullPage: true });
});
