# Haraya Bank Zendesk Playwright Test Suite

Playwright (TypeScript) test suite for:
1. **Fraud Ticket Submission** (`https://harayabank.zendesk.com/hc/en-us/requests/new`) via [`tests/fraud-ticket.spec.ts`](tests/fraud-ticket.spec.ts).
2. **Read-Only Agent Workspace Ticket Viewing** via [`tests/tickets.readonly.spec.ts`](tests/tickets.readonly.spec.ts) and [`fixtures/readOnlyZendesk.ts`](fixtures/readOnlyZendesk.ts).

## Quick Start

> **Windows PowerShell note:** If `npm`/`npx` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

1. **Install dependencies and Chromium:**
   ```powershell
   npm.cmd install
   npx.cmd playwright install chromium
   ```

2. **Create `.env` from `.env.example`:**
   ```powershell
   Copy-Item .env.example .env
   ```

3. **Run the Fraud Ticket test in SAFE DRY-RUN mode** (`ALLOW_LIVE_SUBMIT=false`, creates **no** real ticket):
   ```powershell
   npm.cmd run test:fraud:headed
   ```

4. **Run the Fraud Ticket test with LIVE submission** (creates a real ticket prefixed with `[QA TEST]`):
   Set `ALLOW_LIVE_SUBMIT=true` in `.env` (or pass it in your shell), then run:
   ```powershell
   $env:ALLOW_LIVE_SUBMIT="true"; npm.cmd run test:fraud:headed
   ```

## Fields Covered in `tests/fraud-ticket.spec.ts`
- **Please choose your issue below:** `Report Fraud or Lost Card`
- **Your email address*:** `FRAUD_TEST_EMAIL`
- **Subject*:** `[QA TEST] Unauthorized Transaction Report (<timestamp>)`
- **Description*:** Rich-text editor input
- **How can we help?:** `Fraud / Unauthorized Transaction`
- **Last 4 Digits of Your Card*:** `FRAUD_TEST_CARD_LAST4` (default `4242`)
- **Transaction Reference No.:** Auto-generated `TXN-QA-<timestamp>`
- **Transaction Amount (PHP)*:** `FRAUD_TEST_AMOUNT` (default `5000.00`, without commas)

## Note on Cloudflare Protection
If `harayabank.zendesk.com` displays a Cloudflare *"Just a moment..."* anti-bot challenge to automated Chromium, ask your Zendesk/network admin to allowlist your QA runner IP or provide a sandbox URL without Cloudflare bot protection.
