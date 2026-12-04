import { test, expect } from '@playwright/test';
import { evaluateZendeskRequest } from '../fixtures/readOnlyZendesk';

test.describe('Read-Only Guardrail Rules (Offline Unit Tests)', () => {
  test('allows GET requests to view tickets and views', () => {
    const decision = evaluateZendeskRequest(
      'GET',
      'https://example.zendesk.com/api/v2/tickets/123.json',
      null,
      'fetch'
    );
    expect(decision.allowed).toBe(true);
  });

  test('allows read-only GraphQL queries', () => {
    const body = JSON.stringify({
      operationName: 'GetTicket',
      query: 'query GetTicket($id: ID!) { ticket(id: $id) { id subject } }',
    });
    const decision = evaluateZendeskRequest(
      'POST',
      'https://example.zendesk.com/graphql',
      body,
      'fetch'
    );
    expect(decision.allowed).toBe(true);
  });

  test('blocks GraphQL mutations and fails the test', () => {
    const body = JSON.stringify({
      operationName: 'UpdateTicket',
      query: 'mutation UpdateTicket($id: ID!) { updateTicket(id: $id) { id } }',
    });
    const decision = evaluateZendeskRequest(
      'POST',
      'https://example.zendesk.com/graphql',
      body,
      'fetch'
    );
    expect(decision.allowed).toBe(false);
    expect(decision.failTest).toBe(true);
  });

  test('blocks PUT/PATCH/DELETE ticket updates and fails the test', () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const decision = evaluateZendeskRequest(
        method,
        'https://example.zendesk.com/api/v2/tickets/123.json',
        JSON.stringify({ ticket: { status: 'solved' } }),
        'fetch'
      );
      expect(decision.allowed).toBe(false);
      expect(decision.failTest).toBe(true);
    }
  });

  test('blocks POST ticket creation and fails the test', () => {
    const decision = evaluateZendeskRequest(
      'POST',
      'https://example.zendesk.com/api/v2/tickets.json',
      JSON.stringify({ ticket: { subject: 'Do not create' } }),
      'fetch'
    );
    expect(decision.allowed).toBe(false);
    expect(decision.failTest).toBe(true);
  });

  test('blocks navigating to Zendesk Admin Center', () => {
    const decision = evaluateZendeskRequest(
      'GET',
      'https://example.zendesk.com/admin/home',
      null,
      'document'
    );
    expect(decision.allowed).toBe(false);
    expect(decision.failTest).toBe(true);
  });
});
