import { test as base, Request } from '@playwright/test';

/**
 * Pure helper to decide whether a Zendesk network request is safe in read-only mode.
 * Exported so it can be unit-tested independently of a live Zendesk instance.
 */
export interface GuardDecision {
  allowed: boolean;
  reason?: string;
  /** Whether blocking this request should fail the test (true for ticket/data mutations). */
  failTest?: boolean;
}

/**
 * Known read-only POST endpoints used by Zendesk Agent Workspace to load views/tickets/telemetry.
 * Everything else on `/api/` using POST is blocked by default.
 */
const ALLOWED_READ_ONLY_POST_PATTERNS: RegExp[] = [
  /\/api\/(v2|lotus)\/tickets\/show_many\b/i,
  /\/api\/(v2|lotus)\/views\/count_many\b/i,
  /\/api\/(v2|lotus)\/search\b/i,
  /\/api\/v2\/users\/show_many\b/i,
  /\/api\/v2\/organizations\/show_many\b/i,
  /\/(radar|events|telemetry|metrics|logging|csp-report)\b/i,
];

/**
 * Patterns that indicate a direct data write to Zendesk resources.
 * If a test triggers one of these, we both abort the request AND fail the test.
 */
const CRITICAL_WRITE_PATTERNS: RegExp[] = [
  /\/api\/(v2|lotus)\/(tickets|requests|ticket_audits|uploads|users|organizations|views|macros|triggers|automations|groups|tags|imports|jobs)/i,
  /\/graphql\b/i,
];

/**
 * URL paths that are blocked from top-level navigation while in ticket-viewing-only mode.
 */
const BLOCKED_NAVIGATION_PATTERNS: RegExp[] = [
  /\/admin(\/|$)/i,
  /\/agent\/admin(\/|$)/i,
];

export function evaluateZendeskRequest(
  method: string,
  url: string,
  postData: string | null,
  resourceType: string
): GuardDecision {
  const upperMethod = method.toUpperCase();

  // Block navigating into Zendesk Admin Center while testing ticket viewing.
  if (resourceType === 'document') {
    for (const pattern of BLOCKED_NAVIGATION_PATTERNS) {
      if (pattern.test(url)) {
        return {
          allowed: false,
          reason: `Navigation to admin route is blocked in read-only mode: ${url}`,
          failTest: true,
        };
      }
    }
  }

  // Standard read-only HTTP methods are always allowed.
  if (['GET', 'HEAD', 'OPTIONS'].includes(upperMethod)) {
    return { allowed: true };
  }

  // Always block PUT, PATCH, and DELETE against Zendesk.
  if (['PUT', 'PATCH', 'DELETE'].includes(upperMethod)) {
    const isCritical = CRITICAL_WRITE_PATTERNS.some((p) => p.test(url));
    return {
      allowed: false,
      reason: `Blocked ${upperMethod} request in read-only mode: ${url}`,
      failTest: isCritical,
    };
  }

  // For POST requests, inspect GraphQL and known read-only endpoints carefully.
  if (upperMethod === 'POST') {
    if (/\/graphql\b/i.test(url)) {
      const body = postData ?? '';
      const isMutation = isGraphQLMutation(body);
      if (isMutation) {
        return {
          allowed: false,
          reason: `Blocked GraphQL mutation in read-only mode: ${url}`,
          failTest: true,
        };
      }
      return { allowed: true };
    }

    if (ALLOWED_READ_ONLY_POST_PATTERNS.some((p) => p.test(url))) {
      return { allowed: true };
    }

    if (/\/api\//i.test(url)) {
      const isCritical = CRITICAL_WRITE_PATTERNS.some((p) => p.test(url));
      return {
        allowed: false,
        reason: `Blocked POST API request in read-only mode: ${url}`,
        failTest: isCritical,
      };
    }

    // Non-API POSTs (e.g., frontend analytics beacons) are aborted silently unless critical.
    return {
      allowed: false,
      reason: `Blocked non-API POST request in read-only mode: ${url}`,
      failTest: false,
    };
  }

  return {
    allowed: false,
    reason: `Blocked unexpected HTTP method ${upperMethod}: ${url}`,
    failTest: true,
  };
}

function isGraphQLMutation(rawBody: string): boolean {
  if (!rawBody.trim()) {
    return false;
  }

  try {
    const parsed = JSON.parse(rawBody);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of items) {
      const query = typeof item?.query === 'string' ? item.query : '';
      if (/^\s*mutation\b/i.test(query) || /\bmutation\s+[A-Za-z0-9_]+\s*[({]/i.test(query)) {
        return true;
      }
    }
    return false;
  } catch {
    // If body is not valid JSON, fall back to a conservative regex check.
    return /\bmutation\b/i.test(rawBody);
  }
}

export interface ReadOnlyFixtures {
  /** List of write attempts blocked during the test. */
  blockedWriteAttempts: string[];
}

export const test = base.extend<ReadOnlyFixtures>({
  blockedWriteAttempts: async ({}, use) => {
    const blocked: string[] = [];
    await use(blocked);
  },

  page: async ({ page, blockedWriteAttempts }, use) => {
    const criticalViolations: string[] = [];

    await page.route('**/*.zendesk.com/**', async (route) => {
      const req: Request = route.request();
      const decision = evaluateZendeskRequest(
        req.method(),
        req.url(),
        req.postData(),
        req.resourceType()
      );

      if (!decision.allowed) {
        const message = decision.reason ?? `Blocked ${req.method()} ${req.url()}`;
        blockedWriteAttempts.push(message);

        if (decision.failTest) {
          criticalViolations.push(message);
          console.error(`[ZENDESK READ-ONLY GUARD] ${message}`);
        } else {
          console.warn(`[ZENDESK READ-ONLY GUARD] (non-fatal) ${message}`);
        }

        await route.abort('blockedbyclient');
        return;
      }

      await route.continue();
    });

    await use(page);

    if (criticalViolations.length > 0) {
      throw new Error(
        `Read-only guardrail intercepted ${criticalViolations.length} write/admin attempt(s):\n` +
          criticalViolations.map((v) => `  - ${v}`).join('\n')
      );
    }
  },
});

export { expect } from '@playwright/test';
