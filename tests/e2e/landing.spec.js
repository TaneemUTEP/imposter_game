const { test, expect } = require('@playwright/test');

test('opens the app and shows the room entry form', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText("WHO'S THE IMPOSTER?", { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your name' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Six-character room code' })).toBeVisible();
});

test('explains that a name is required before creating a room', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Create a room/ }).click();

  await expect(page.getByRole('alert')).toContainText('Add your name first');
});
