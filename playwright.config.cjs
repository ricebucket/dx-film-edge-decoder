// End-to-end tests in a real browser: `npm run test:e2e`.
// Playwright is installed outside this repository; see scripts/run-e2e.mjs.
const os = require('node:os');
const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');

// Another port where 4173 is taken, or for a second copy of the project that runs at the same time.
const PORT = Number(process.env.E2E_PORT) || 4173;

// A Playwright without one of these phones would run its tests on the desktop
// browser instead, silently: they came with version 1.62.
function device(name) {
  if (!devices[name]) {
    const { version } = require('@playwright/test/package.json');
    throw new Error(`Playwright ${version} has no "${name}" device; update it (see scripts/run-e2e.mjs).`);
  }
  return devices[name];
}

module.exports = defineConfig({
  testDir: 'tests/e2e',
  // Keep test artifacts (traces, screenshots) out of the project folder, in a
  // folder of this copy's own: Playwright empties it as a run starts, which
  // would break a run of another copy at the same time.
  outputDir: process.env.E2E_OUTPUT_DIR
    || path.join(os.tmpdir(), `dx-film-edge-decoder-e2e-${require('node:crypto').createHash('sha256').update(__dirname).digest('hex').slice(0, 8)}`),
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // On CI a test that passes only when retried still fails the run; the retry keeps its trace.
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  // Phones in both mobile engines: Chromium (Android) and WebKit (Safari, iPhone).
  // The desktop and the iPhone run every test: the iPhone's is the one run in
  // Safari's engine. The Android phone runs only the tests tagged @phone: its
  // browser has the desktop's engine. On GitHub the iPhone too runs only the
  // tests tagged @phone, and the Android phone is not run
  // (.github/workflows/tests.yml).
  projects: [
    { name: 'desktop', use: { ...device('Desktop Chrome') } },
    { name: 'android', use: { ...device('Pixel 10 Pro') }, grep: /@phone/ },
    { name: 'iphone', use: { ...device('iPhone 17 Pro') } },
  ],
  webServer: {
    command: 'node scripts/serve.mjs',
    // Without the repository's custom films, which change with every film
    // added: a test of them brings its own (tests/e2e/helpers.cjs).
    env: { PORT: String(PORT), NO_CUSTOM_FILMS: '1' },
    url: `http://localhost:${PORT}`,
    // Never another server that happens to use the port (Vite's preview, or
    // another copy of this project): the run stops with an error instead.
    reuseExistingServer: false,
  },
});
