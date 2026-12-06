const { test, expect } = require('@playwright/test');
const os = require('node:os');
const path = require('node:path');

const accountUser = {
  id: '00000000-0000-4000-8000-000000000971',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'tanisha@example.invalid',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'Tanisha' },
  identities: [],
  is_anonymous: false,
};

async function mockAccountAuth(page) {
  await page.route('**/auth/v1/token**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      access_token: 'navigation-test-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: 'navigation-test-refresh',
      user: accountUser,
    }),
  }));
  await page.route('**/auth/v1/user*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(accountUser),
  }));
  await page.route('**/auth/v1/logout*', route => route.fulfill({ status: 204, body: '' }));
  await page.route('**/realtime/v1/**', route => route.abort());
  await page.route('**/functions/v1/report-client-event', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"accepted":true}' }));
  await page.route('**/rest/v1/rpc/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
}

test('phone menu exposes guest actions and opens settings', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');

  await expect(page.getByText("WHO'S THE IMPOSTER?", { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Light theme' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(3);
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Log in' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Word Pack' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Settings' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Profile' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Sign out' })).toHaveCount(0);
  await page.screenshot({ path: path.join(os.tmpdir(), 'imposter-phone-guest-menu.png') });

  await menu.getByRole('menuitem').filter({ hasText: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Light theme' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Dark theme' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Sound effects' }).first()).toBeVisible();
  await page.screenshot({ path: path.join(os.tmpdir(), 'imposter-phone-settings.png'), fullPage: true });
  await page.getByRole('radio', { name: 'Dark theme' }).click();
  await expect(page.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute('aria-checked', 'true');
});

test('iPad and laptop headers show login, theme, and menu controls with settings inside the menu', async ({ page }) => {
  for (const viewport of [{ width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByText("WHO'S THE IMPOSTER?", { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Light theme' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Dark theme' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Settings' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
    await page.screenshot({ path: path.join(os.tmpdir(), `imposter-header-${viewport.width}.png`) });

    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem').filter({ hasText: 'Settings' })).toBeVisible();
    await menu.getByRole('menuitem').filter({ hasText: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to game' }).click();
  }
});

test('signed-in header and menu show the player identity and account actions', async ({ page }) => {
  await mockAccountAuth(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Log in' }).first().click();
  await page.getByRole('textbox', { name: 'Email' }).fill(accountUser.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Log in' }).last().click();

  await expect(page.getByRole('button', { name: 'Profile, Tanisha' })).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(4);
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Profile' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Word Pack' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Settings' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Sign out' })).toBeVisible();
  await expect(menu.getByRole('menuitem').filter({ hasText: 'Log in' })).toHaveCount(0);

  await menu.getByRole('menuitem').filter({ hasText: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible();
});
