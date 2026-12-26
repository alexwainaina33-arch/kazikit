const EVENT_TYPES = Object.freeze([
  'candidate.profile.updated',
  'candidate.evidence.added',
  'candidate.evidence.verified',
  'career.goal.changed',
  'opportunity.discovered',
  'opportunity.refreshed',
  'opportunity.saved',
  'application.created',
  'application.stage_changed',
  'application.follow_up.scheduled',
  'application.follow_up.completed',
  'application.artifact.attached',
  'application.outcome.recorded',
  'contact.interaction.recorded',
  'interview.scheduled',
  'interview.feedback.recorded',
  'interview.practice.completed',
  'development.goal.updated',
  'plan.task.completed',
  'entitlement.changed',
]);

const MAX_PAYLOAD_BYTES = 16 * 1024;
const MAX_DEPTH = 8;
const FORBIDDEN_KEY = /(?:password|passphrase|secret|access.?token|refresh.?token|authorization|ciphertext|document.?bytes|raw.?file|resume.?content|cv.?content)/i;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validatePayloadValue(value, path, depth) {
  if (depth > MAX_DEPTH) throw new TypeError(`Event payload is nested too deeply at ${path}`);
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`Event payload contains a non-finite number at ${path}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => validatePayloadValue(item, `${path}[${index}]`, depth + 1));
    return;
  }
  if (!isPlainObject(value)) throw new TypeError(`Event payload contains an unsupported value at ${path}`);
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEY.test(key)) throw new TypeError(`Sensitive field "${key}" must not be copied into a domain event`);
    validatePayloadValue(item, `${path}.${key}`, depth + 1);
  }
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function requireId(value, field) {
  const normalized = String(value ?? '').trim();
  if (!ID_PATTERN.test(normalized)) throw new TypeError(`${field} must be a non-empty identifier of at most 128 safe characters`);
  return normalized;
}

function normalizeOccurredAt(value) {
  const input = String(value ?? '').trim();
  const timestamp = Date.parse(input);
  if (!input || !Number.isFinite(timestamp)) throw new TypeError('occurredAt must be a valid ISO-compatible date');
  return new Date(timestamp).toISOString();
}

/**
 * Creates a versioned, privacy-conscious domain event envelope.
 * Persist and publish this envelope through a server-authorized event service;
 * this helper deliberately performs no storage or network operation.
 */
export function createDomainEvent(input = {}) {
  if (!isPlainObject(input)) throw new TypeError('A domain event must be a plain object');
  const eventType = String(input.eventType ?? '').trim();
  if (!EVENT_TYPES.includes(eventType)) throw new TypeError('Unsupported domain event type');
  const schemaVersion = Number(input.schemaVersion);
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1 || schemaVersion > 100) {
    throw new TypeError('schemaVersion must be an integer between 1 and 100');
  }
  if (!isPlainObject(input.payload)) throw new TypeError('Event payload must be a plain object');
  validatePayloadValue(input.payload, 'payload', 0);
  const payloadBytes = new TextEncoder().encode(JSON.stringify(input.payload)).byteLength;
  if (payloadBytes > MAX_PAYLOAD_BYTES) throw new RangeError('Event payload must be 16 KB or smaller');

  return Object.freeze({
    eventId: requireId(input.eventId, 'eventId'),
    eventType,
    schemaVersion,
    occurredAt: normalizeOccurredAt(input.occurredAt),
    actorUserId: requireId(input.actorUserId, 'actorUserId'),
    aggregateType: requireId(input.aggregateType, 'aggregateType'),
    aggregateId: requireId(input.aggregateId, 'aggregateId'),
    correlationId: requireId(input.correlationId, 'correlationId'),
    payload: deepFreeze({ ...input.payload }),
  });
}

export function validateDomainEvent(input) {
  try {
    createDomainEvent(input);
    return { valid: true, error: null };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

export const DOMAIN_EVENT_TYPES = EVENT_TYPES;
export const DOMAIN_EVENT_LIMITS = Object.freeze({
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  maxDepth: MAX_DEPTH,
});
