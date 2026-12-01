const { defineConfig } = require('@playwright/test');
const os = require('node:os');
const path = require('node:path');

module.exports = defineConfig({
  testDir: './tests/e2e',
  // Keep artifacts outside Metro's project watcher to avoid transient watch errors.
  outputDir: path.join(os.tmpdir(), 'imposter-playwright-results'),
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8081',
    browserName: 'chromium',
    headless: true,
  },
  webServer: {
    // Offline mode avoids Expo's optional remote dependency-version check.
    command: 'npm run web -- --offline --port 8081',
    url: 'http://127.0.0.1:8081',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
