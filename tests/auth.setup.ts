import fs from 'fs';
import path from 'path';
import { test as setup, expect } from '@playwright/test';

const authFile = path.join(__dirname, '..', 'playwright', '.auth', 'zendesk.json');

setup('authenticate to Zendesk with email and password', async ({ page }) => {
  const baseURL = process.env.ZENDESK_BASE_URL?.replace(/\/+$/, '');
  const email = process.env.ZENDESK_EMAIL;
  const password = process.env.ZENDESK_PASSWORD;

  if (!baseURL || !email || !password) {
    throw new Error(
      'Missing Zendesk credentials. Copy .env.example to .env and fill in ' +
        'ZENDESK_BASE_URL, ZENDESK_EMAIL, and ZENDESK_PASSWORD.'
    );
  }

  fs.mkdirSync(path.dirname(authFile), { recursive: true });

  // `/access/normal` opens Zendesk's standard email/password sign-in page.
  await page.goto(`${baseURL}/access/normal`, { waitUntil: 'domcontentloaded' });

  // If already redirected to the Agent Workspace, skip login form entry.
  if (!page.url().includes('/agent/')) {
    const emailInput = page.locator('#user_email, input[name="user[email]"], input[type="email"]').first();
    const passwordInput = page
      .locator('#user_password, input[name="user[password]"], input[type="password"]')
      .first();
    const submitButton = page
      .locator('#sign-in-submit-button, button[type="submit"], input[type="submit"]')
      .first();

    await expect(emailInput).toBeVisible({ timeout: 20_000 });
    await emailInput.fill(email);
    await passwordInput.fill(password);
    await submitButton.click();

    // Wait until Zendesk redirects into Agent Workspace.
    // If Zendesk prompts for 2FA/CAPTCHA/device verification, run `npm run auth:manual` instead.
    await page.waitForURL(/\/agent(\/|$)/, { timeout: 60_000 });
  }

  await page.context().storageState({ path: authFile });
});
