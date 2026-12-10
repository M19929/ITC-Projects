import { defineConfig } from '@playwright/test';

/**
 * Runs against the real services started by scripts/dev-up.sh (Identity :5101, Commerce :5102, SQL Server).
 * Specs share database state through the flow, so they run serially in file order.
 */
export default defineConfig({
  testDir: './specs',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'off', screenshot: 'only-on-failure' },
});
