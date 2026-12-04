import { test, expect } from '../fixtures/readOnlyZendesk';

test.describe('Zendesk Tickets (Read-Only)', () => {
  test('opens Ticket Views in Agent Workspace without making changes', async ({ page }) => {
    await page.goto('/agent/filters', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(/\/agent\/filters/);
    await expect(page.locator('body')).not.toBeEmpty();

    // Verify we are not redirected back to a sign-in page.
    await expect(page).not.toHaveURL(/\/access\/(login|normal|unauthenticated)/);
  });

  test('views a specific ticket by ID in read-only mode', async ({ page }) => {
    const ticketId = process.env.ZENDESK_TEST_TICKET_ID?.trim();
    test.skip(
      !ticketId,
      'Set ZENDESK_TEST_TICKET_ID in .env to run the single-ticket viewing test.'
    );

    await page.goto(`/agent/tickets/${ticketId}`, { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(new RegExp(`/agent/tickets/${ticketId}\\b`));

    // Verify the ticket subject or workspace header renders.
    const subjectField = page
      .locator('[data-test-id="ticket-pane-subject"], input[aria-label="Subject"]')
      .first();
    await expect(subjectField).toBeVisible({ timeout: 30_000 });
  });
});
