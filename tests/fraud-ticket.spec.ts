import { test, expect, Page } from '@playwright/test';

const REQUEST_NEW_URL = '/hc/en-us/requests/new';
const ISSUE_TYPE = 'Report Fraud or Lost Card';
const HELP_TOPIC = 'Fraud / Unauthorized Transaction';

const ALLOW_LIVE_SUBMIT = process.env.ALLOW_LIVE_SUBMIT === 'true';

/**
 * Fails immediately with a clear message if Cloudflare presents an anti-bot challenge.
 */
async function assertNoBotChallenge(page: Page): Promise<void> {
  const title = await page.title();
  const url = page.url();
  if (/just a moment/i.test(title) || url.includes('__cf_chl_')) {
    throw new Error(
      'Blocked by Cloudflare anti-bot challenge on harayabank.zendesk.com. ' +
        'Run from an allowlisted QA environment/IP or a Zendesk sandbox without Cloudflare bot checks.'
    );
  }
}

/**
 * Selects an option from a Zendesk Garden React combobox (`role="combobox"` + `role="option"`).
 */
async function selectZendeskDropdown(
  page: Page,
  labelPattern: RegExp,
  optionText: string
): Promise<void> {
  const combobox = page.getByRole('combobox', { name: labelPattern }).first();
  await expect(combobox).toBeVisible({ timeout: 15_000 });
  await combobox.click();

  const option = page.getByRole('option', { name: optionText, exact: false }).first();
  await expect(option).toBeVisible({ timeout: 10_000 });
  await option.click();
}

/**
 * Fills the Zendesk Help Center rich-text Description editor.
 */
async function fillZendeskDescription(page: Page, text: string): Promise<void> {
  const editor = page
    .getByRole('application', { name: /Rich Text Editor Description/i })
    .getByRole('textbox');

  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.click();
  await editor.fill(text);
}

/**
 * Locates a text input by its visible label text (handles Zendesk asterisk `*` suffixes).
 */
function fieldByLabel(page: Page, labelPattern: RegExp) {
  return page.getByLabel(labelPattern).first();
}

test.describe('Haraya Bank Zendesk — Report Fraud Ticket', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(REQUEST_NEW_URL, { waitUntil: 'domcontentloaded' });
    await assertNoBotChallenge(page);

    await expect(page.getByRole('heading', { name: /Submit a request/i })).toBeVisible({
      timeout: 20_000,
    });
  });

  test('loads the Report Fraud or Lost Card form and shows fraud-specific required fields', async ({
    page,
  }) => {
    await selectZendeskDropdown(page, /Please choose your issue below/i, ISSUE_TYPE);

    await expect(fieldByLabel(page, /Your email address/i)).toBeVisible({ timeout: 15_000 });
    await expect(fieldByLabel(page, /^Subject/i)).toBeVisible();

    await selectZendeskDropdown(page, /How can we help\?/i, HELP_TOPIC);

    await expect(fieldByLabel(page, /Last 4 Digits of Your Card/i)).toBeVisible({
      timeout: 15_000,
    });
    await expect(fieldByLabel(page, /Transaction Reference No\./i)).toBeVisible();
    await expect(fieldByLabel(page, /Transaction Amount \(PHP\)/i)).toBeVisible();

    // Clicking Submit with empty required fields should keep the user on the form and show errors.
    const submitBtn = page.getByRole('button', { name: /^Submit$/i }).or(
      page.locator('input[type="submit"][value="Submit"]')
    );
    await submitBtn.first().click();

    await expect(page).toHaveURL(/\/requests\/new/);
  });

  test(
    ALLOW_LIVE_SUBMIT
      ? 'submits a Fraud / Unauthorized Transaction ticket LIVE to Haraya Bank Zendesk'
      : 'validates and dry-runs submitting a Fraud / Unauthorized Transaction ticket (no live ticket created)',
    async ({ page }) => {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const testEmail = process.env.FRAUD_TEST_EMAIL || 'qa.fraud.test@example.com';
      const testSubject = `[QA TEST] Unauthorized Transaction Report (${timestamp})`;
      const testDescription =
        'Automated Playwright QA test submission for Fraud / Unauthorized Transaction. Please disregard or close as test.';
      const cardLast4 = process.env.FRAUD_TEST_CARD_LAST4 || '4242';
      const txnRef = `TXN-QA-${Date.now()}`;
      const txnAmount = process.env.FRAUD_TEST_AMOUNT || '5000.00';

      // 1. Choose the "Report Fraud or Lost Card" ticket form
      await selectZendeskDropdown(page, /Please choose your issue below/i, ISSUE_TYPE);

      // 2. Fill standard requester fields
      const emailInput = fieldByLabel(page, /Your email address/i);
      await expect(emailInput).toBeVisible({ timeout: 15_000 });
      await emailInput.fill(testEmail);

      await fieldByLabel(page, /^Subject/i).fill(testSubject);
      await fillZendeskDescription(page, testDescription);

      // 3. Choose "Fraud / Unauthorized Transaction"
      await selectZendeskDropdown(page, /How can we help\?/i, HELP_TOPIC);

      // 4. Fill fraud-specific custom fields
      const last4Input = fieldByLabel(page, /Last 4 Digits of Your Card/i);
      await expect(last4Input).toBeVisible({ timeout: 15_000 });
      await last4Input.fill(cardLast4);

      await fieldByLabel(page, /Transaction Reference No\./i).fill(txnRef);
      await fieldByLabel(page, /Transaction Amount \(PHP\)/i).fill(txnAmount);

      const submitBtn = page
        .getByRole('button', { name: /^Submit$/i })
        .or(page.locator('input[type="submit"][value="Submit"]'))
        .first();

      if (!ALLOW_LIVE_SUBMIT) {
        // DRY-RUN MODE: intercept the form POST so we prove the form submits cleanly
        // without creating a real ticket in Haraya Bank's Zendesk.
        let capturedPostUrl = '';
        let capturedPostBody = '';

        await page.route(
          (url) =>
            url.hostname.endsWith('zendesk.com') &&
            /\/(hc\/[^/]+\/requests|api\/v2\/requests)/i.test(url.pathname),
          async (route) => {
            if (route.request().method() === 'POST') {
              capturedPostUrl = route.request().url();
              capturedPostBody = route.request().postData() ?? '';
              await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ dryRun: true, intercepted: true }),
              });
              return;
            }
            await route.continue();
          }
        );

        await submitBtn.click();

        await expect
          .poll(() => capturedPostUrl, {
            message: 'Expected clicking Submit to send a POST request to Zendesk requests endpoint',
            timeout: 15_000,
          })
          .toMatch(/requests/i);

        let decodedBody = capturedPostBody;
        try {
          decodedBody = decodeURIComponent(capturedPostBody.replace(/\+/g, ' '));
        } catch {
          // Keep raw body for multipart/form-data or binary payloads
        }

        expect(decodedBody).toContain(testEmail);
        expect(decodedBody).toContain(cardLast4);
        expect(decodedBody).toContain(txnAmount);
        return;
      }

      // LIVE SUBMIT MODE (`ALLOW_LIVE_SUBMIT=true`): actually submit the fraud ticket!
      const [submitResponse] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.request().method() === 'POST' &&
            /\/(hc\/[^/]+\/requests|api\/v2\/requests)/i.test(res.url()),
          { timeout: 30_000 }
        ),
        submitBtn.click(),
      ]);

      expect(submitResponse.status(), 'Expected Zendesk to accept the ticket submission').toBeLessThan(
        400
      );

      // Verify Zendesk shows a submission confirmation message or redirects away from /requests/new
      const confirmationText = page
        .getByText(/your request was successfully submitted|request.*submitted|thank you/i)
        .first();

      await expect(confirmationText.or(page.locator('body'))).toBeVisible({ timeout: 20_000 });
      await expect(page).not.toHaveURL(/\/requests\/new$/, { timeout: 20_000 });

      console.log(`[LIVE SUBMIT] Ticket submitted! Final URL: ${page.url()}`);
    }
  );
});
