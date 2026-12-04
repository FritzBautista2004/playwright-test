import path from 'path';
import dotenv from 'dotenv';
import { defineConfig, devices } from '@playwright/test';

dotenv.config({ path: path.resolve(__dirname, '.env') });

const authFile = path.join(__dirname, 'playwright', '.auth', 'zendesk.json');
const skipAuthSetup = process.env.SKIP_AUTH_SETUP === 'true';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  // Keep concurrency low against Zendesk to avoid rate limits and agent session collisions.
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,

  use: {
    baseURL: (process.env.ZENDESK_BASE_URL || 'https://harayabank.zendesk.com').replace(/\/+$/, ''),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // Offline unit tests that verify the read-only guardrail without touching Zendesk.
    {
      name: 'guardrail-unit',
      testMatch: /readonly-guard\.spec\.ts/,
    },

    // Public Help Center test for submitting a Fraud / Unauthorized Transaction ticket.
    // Runs in safe dry-run mode unless ALLOW_LIVE_SUBMIT=true is set in .env.
    {
      name: 'fraud-ticket',
      testMatch: /fraud-ticket\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
      },
    },

    // Logs into Zendesk Agent Workspace once using email/password and saves the session state.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },

    // Runs read-only Zendesk Agent Workspace ticket viewing tests using the saved session.
    {
      name: 'zendesk-readonly',
      testMatch: /.*\.readonly\.spec\.ts/,
      dependencies: skipAuthSetup ? [] : ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: authFile,
      },
    },
  ],
});
