const { test, expect } = require('@playwright/test');

test('opens the app and shows the room entry form', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText("WHO'S THE IMPOSTER?", { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play as Guest' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible();
});

test('explains that a name is required before creating a room', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play as Guest' }).click();
  await page.getByRole('button', { name: /Create a room/ }).click();

  await expect(page.getByRole('alert')).toContainText('Add your name first');
});

test('keeps room entry usable on a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play as Guest' }).click();

  await expect(page.getByRole('textbox', { name: 'Your name' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Six-character room code' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Join' })).toBeVisible();
  await expect(page.getByText('THE SECRET WORD')).toHaveCount(0);
  const entryPanel = await page.getByText('Create or join a game').boundingBox();
  expect(entryPanel.y).toBeLessThan(420);
});

test('theme control exposes its updated accessible name after switching', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Dark theme' }).click();

  await expect(page.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute('aria-checked', 'true');
});
