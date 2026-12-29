import test from 'node:test';
import assert from 'node:assert/strict';
import { createDomainEvent, validateDomainEvent, DOMAIN_EVENT_TYPES, DOMAIN_EVENT_LIMITS } from '../src/lib/domain-events.js';

const validEvent = (overrides = {}) => ({
  eventId: 'evt_001',
  eventType: 'application.stage_changed',
  schemaVersion: 1,
  occurredAt: '2026-12-26T12:00:00.000Z',
  actorUserId: 'user_123',
  aggregateType: 'application',
  aggregateId: 'app_123',
  correlationId: 'flow_123',
  payload: { previousStatus: 'applied', newStatus: 'interview', opportunityId: 'opp_123' },
  ...overrides,
});

test('defines the complete first-version cross-module event vocabulary', () => {
  assert.ok(DOMAIN_EVENT_TYPES.includes('candidate.profile.updated'));
  assert.ok(DOMAIN_EVENT_TYPES.includes('opportunity.discovered'));
  assert.ok(DOMAIN_EVENT_TYPES.includes('application.stage_changed'));
  assert.ok(DOMAIN_EVENT_TYPES.includes('interview.feedback.recorded'));
  assert.ok(DOMAIN_EVENT_TYPES.includes('plan.task.completed'));
  assert.ok(DOMAIN_EVENT_TYPES.includes('entitlement.changed'));
  assert.equal(new Set(DOMAIN_EVENT_TYPES).size, DOMAIN_EVENT_TYPES.length);
});

test('creates a normalized immutable event envelope', () => {
  const event = createDomainEvent(validEvent({ occurredAt: '2026-12-26T15:00:00+03:00' }));
  assert.equal(event.occurredAt, '2026-12-26T12:00:00.000Z');
  assert.equal(event.eventType, 'application.stage_changed');
  assert.equal(event.payload.newStatus, 'interview');
  assert.ok(Object.isFrozen(event));
  assert.ok(Object.isFrozen(event.payload));
  assert.throws(() => { event.payload.newStatus = 'offer'; }, TypeError);
});

test('rejects unsupported event types and missing or unsafe identifiers', () => {
  assert.throws(() => createDomainEvent(validEvent({ eventType: 'application.deleted' })), /Unsupported domain event type/);
  assert.throws(() => createDomainEvent(validEvent({ actorUserId: ' ' })), /actorUserId/);
  assert.throws(() => createDomainEvent(validEvent({ aggregateId: 'bad id' })), /aggregateId/);
  assert.throws(() => createDomainEvent(validEvent({ correlationId: '' })), /correlationId/);
});

test('requires a supported schema version, valid timestamp and object payload', () => {
  assert.throws(() => createDomainEvent(validEvent({ schemaVersion: 0 })), /schemaVersion/);
  assert.throws(() => createDomainEvent(validEvent({ schemaVersion: 1.5 })), /schemaVersion/);
  assert.throws(() => createDomainEvent(validEvent({ occurredAt: 'not-a-date' })), /occurredAt/);
  assert.throws(() => createDomainEvent(validEvent({ payload: [] })), /plain object/);
});

test('blocks credentials and raw document or CV content from event payloads', () => {
  for (const key of ['password', 'accessToken', 'refresh_token', 'passphrase', 'ciphertext', 'documentBytes', 'cvContent']) {
    assert.throws(() => createDomainEvent(validEvent({ payload: { [key]: 'must-not-leak' } })), /Sensitive field/);
  }
});

test('rejects non-JSON values, non-finite numbers, and excessive nesting', () => {
  assert.throws(() => createDomainEvent(validEvent({ payload: { score: Number.NaN } })), /non-finite/);
  assert.throws(() => createDomainEvent(validEvent({ payload: { callback: () => true } })), /unsupported value/);
  let nested = {};
  let cursor = nested;
  for (let i = 0; i < DOMAIN_EVENT_LIMITS.maxDepth + 2; i += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  assert.throws(() => createDomainEvent(validEvent({ payload: nested })), /nested too deeply/);
});

test('enforces a bounded payload size and reports validation without throwing', () => {
  assert.throws(() => createDomainEvent(validEvent({ payload: { note: 'x'.repeat(DOMAIN_EVENT_LIMITS.maxPayloadBytes + 1) } })), /16 KB/);
  assert.deepEqual(validateDomainEvent(validEvent()), { valid: true, error: null });
  assert.equal(validateDomainEvent(validEvent({ eventType: 'unknown.event' })).valid, false);
});
