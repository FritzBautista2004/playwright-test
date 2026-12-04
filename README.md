# Haraya Bank Zendesk — Playwright Test Suite

Automated end-to-end (E2E) Playwright + TypeScript test suite for **Haraya Bank Zendesk**, covering:

1. **Fraud Ticket Submission** (`https://harayabank.zendesk.com/hc/en-us/requests/new`) — validates and submits the **Report Fraud or Lost Card → Fraud / Unauthorized Transaction** form, with a built-in **dry-run safety switch** so you don't create real tickets unintentionally.
2. **Read-Only Agent Workspace Verification** — opens Zendesk views and tickets while automatically blocking any `PUT`, `PATCH`, `DELETE`, write `POST`, GraphQL `mutation`, or Admin Center navigation.
3. **Offline Guardrail Unit Tests** — verifies the read-only request blocker locally without connecting to Zendesk.

---

## Prerequisites

Before cloning on a new PC, install the following:

- **Git** — https://git-scm.com/downloads
- **Node.js (v18 or newer, LTS recommended)** — https://nodejs.org/ (includes `npm`)

Verify both are installed by running:

```bash
git --version
node -v
npm -v
```

> **Windows PowerShell note:** If PowerShell says `npm.ps1 cannot be loaded because running scripts is disabled`, replace `npm` and `npx` with `npm.cmd` and `npx.cmd` in the commands below (or use **Command Prompt** / **Git Bash**).

---

## Installation on a New PC

### 1. Clone the repository

```bash
git clone https://github.com/FritzBautista2004/playwright-test.git
cd playwright-test
```

### 2. Install project dependencies

Using the lockfile (recommended for identical versions across machines):

```bash
npm ci
```

*(Or `npm install` if you don't want a strict lockfile install. On restricted PowerShell, use `npm.cmd ci`.)*

### 3. Install Playwright's Chromium browser

Playwright browser binaries are not stored in Git and must be downloaded once per PC:

```bash
npx playwright install chromium
```

- **Windows PowerShell (if `npx` is blocked):**
  ```powershell
  npx.cmd playwright install chromium
  ```
- **Linux (also installs required OS system libraries):**
  ```bash
  npx playwright install --with-deps chromium
  ```

### 4. Create your local `.env` file

`.env` is git-ignored so credentials are never committed. Copy `.env.example` to `.env`:

- **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```
- **Windows Command Prompt (`cmd`):**
  ```cmd
  copy .env.example .env
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  cp .env.example .env
  ```

Open `.env` and review/update the values:

| Variable | Required For | Default / Example | Description |
| --- | --- | --- | --- |
| `ZENDESK_BASE_URL` | All Zendesk tests | `https://harayabank.zendesk.com` | Target Zendesk URL (use a sandbox URL if available) |
| `ALLOW_LIVE_SUBMIT` | Fraud ticket test | `false` | `false` = safe dry-run (no real ticket created); `true` = submits a real `[QA TEST]` ticket |
| `FRAUD_TEST_EMAIL` | Fraud ticket test | `qa.fraud.test@example.com` | Email address entered into the fraud request form |
| `FRAUD_TEST_CARD_LAST4` | Fraud ticket test | `4242` | Last 4 digits of card entered into the form |
| `FRAUD_TEST_AMOUNT` | Fraud ticket test | `5000.00` | Transaction amount in PHP (without commas) |
| `ZENDESK_EMAIL` | Read-only agent tests | `qa-readonly@yourcompany.com` | Dedicated restricted QA / Light Agent email |
| `ZENDESK_PASSWORD` | Read-only agent tests | — | Password for the restricted QA account |
| `ZENDESK_TEST_TICKET_ID` | Read-only agent tests | *(optional)* | Existing ticket ID to inspect in Agent Workspace |
| `SKIP_AUTH_SETUP` | Read-only agent tests | `false` | Set `true` if you captured `playwright/.auth/zendesk.json` manually |

### 5. Verify the installation (offline check)

Run TypeScript typechecking and the offline guardrail unit tests to confirm everything is installed properly before hitting Zendesk:

```bash
npm run typecheck
npm run test:guardrail
```

You should see `0` TypeScript errors and `6 passed` for the guardrail tests.

---

## Running the Tests

### Fraud Ticket Test — Safe Dry-Run (Default)

Fills out all required fraud fields, clicks **Submit**, verifies the outgoing `POST` payload contains your test data, and intercepts it so **no live ticket is created**:

```bash
npm run test:fraud:headed
```

*(Use `npm.cmd run test:fraud:headed` on restricted PowerShell. Run `npm run test:fraud` for headless mode.)*

### Fraud Ticket Test — Live Ticket Submission

Creates a real ticket prefixed with `[QA TEST]` in Haraya Bank Zendesk:

- **Windows PowerShell:**
  ```powershell
  $env:ALLOW_LIVE_SUBMIT="true"; npm.cmd run test:fraud:headed
  ```
- **Windows Command Prompt (`cmd`):**
  ```cmd
  set ALLOW_LIVE_SUBMIT=true && npm run test:fraud:headed
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  ALLOW_LIVE_SUBMIT=true npm run test:fraud:headed
  ```

*(Alternatively, set `ALLOW_LIVE_SUBMIT=true` inside `.env`.)*

### Read-Only Agent Workspace Ticket Tests

Requires `ZENDESK_EMAIL` and `ZENDESK_PASSWORD` in `.env` (use a restricted **Light Agent** or **Read-Only** QA account):

```bash
npm run test:readonly
```

If Zendesk prompts for 2FA/CAPTCHA during automated login, capture the session once manually in a visible browser window, then set `SKIP_AUTH_SETUP=true` in `.env`:

```bash
npm run auth:manual
```

### Interactive UI Mode & HTML Report

```bash
# Launch Playwright's interactive test runner UI
npm run test:ui

# Open the HTML report from the latest test run
npm run report
```

---

## Available Scripts

| Script | Command | What It Does |
| --- | --- | --- |
| `npm run test:fraud:headed` | `playwright test --project=fraud-ticket --headed` | Runs the Haraya Bank fraud ticket tests in a visible browser |
| `npm run test:fraud` | `playwright test --project=fraud-ticket` | Runs the fraud ticket tests headlessly |
| `npm run test:readonly` | `playwright test --project=zendesk-readonly` | Runs read-only Agent Workspace ticket viewing tests |
| `npm run test:guardrail` | `playwright test --project=guardrail-unit` | Runs offline unit tests for the read-only guardrail |
| `npm run auth:setup` | `playwright test --project=setup` | Logs into Zendesk Agent Workspace and saves `playwright/.auth/zendesk.json` |
| `npm run auth:manual` | `playwright codegen --save-storage=...` | Opens a browser to log in manually and save session cookies |
| `npm run test:ui` | `playwright test --ui` | Opens Playwright's interactive UI runner |
| `npm run report` | `playwright show-report` | Opens the HTML test report |
| `npm run typecheck` | `tsc --noEmit` | Verifies TypeScript types without emitting files |

---

## Project Structure

```text
playwright-test/
├── fixtures/
│   └── readOnlyZendesk.ts        # Network guardrail blocking write/mutation/admin requests
├── tests/
│   ├── fraud-ticket.spec.ts      # Haraya Bank "Report Fraud or Lost Card" form tests
│   ├── tickets.readonly.spec.ts  # Read-only Agent Workspace ticket viewing tests
│   ├── auth.setup.ts             # Email/password login setup saving browser storageState
│   └── readonly-guard.spec.ts    # Offline unit tests for the read-only guardrail
├── playwright.config.ts          # Playwright projects and configuration
├── tsconfig.json                 # TypeScript configuration
├── package.json                  # Dependencies and npm scripts
├── .env.example                  # Template for local environment variables
└── .gitignore                    # Excludes node_modules, .env, auth state, and reports
```

---

## Troubleshooting

- **`npm.ps1 cannot be loaded because running scripts is disabled` (Windows PowerShell):**
  Use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`, switch to Command Prompt / Git Bash, or allow local scripts for your user:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```
- **`Executable doesn't exist` when running tests:**
  Playwright's Chromium binary hasn't been installed on this PC yet. Run:
  ```bash
  npx playwright install chromium
  ```
- **Cloudflare *"Just a moment..."* anti-bot challenge:**
  Headless runs against `harayabank.zendesk.com` may be challenged by Cloudflare. Run in headed mode (`npm run test:fraud:headed`), or ask your Zendesk/network admin to allowlist your QA runner IP or provide a sandbox URL without Cloudflare bot protection.
- **Never commit secrets:**
  `.env` and `playwright/.auth/` are listed in `.gitignore`. Keep credentials and saved session files local to each PC.
