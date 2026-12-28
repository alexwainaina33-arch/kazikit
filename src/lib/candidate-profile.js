const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const SYSTEM_FIELDS = new Set(['id', 'collectionId', 'collectionName', 'created', 'updated', 'expand']);

export class CandidateProfileIntegrityError extends Error {
  constructor(message, recordIds = []) {
    super(message);
    this.name = 'CandidateProfileIntegrityError';
    this.statusCode = 409;
    this.recordIds = recordIds;
  }
}

function assertUserId(userId) {
  if (typeof userId !== 'string' || !USER_ID_PATTERN.test(userId)) {
    throw new TypeError('A valid authenticated user ID is required');
  }
}

function assertProfile(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    throw new TypeError('A candidate profile object is required');
  }
  if (!String(profile.full_name ?? '').trim()) {
    throw new TypeError('Enter the candidate name before saving the profile');
  }
}

function profilePayload(profile, userId) {
  const payload = {};
  for (const [key, value] of Object.entries(profile)) {
    if (!SYSTEM_FIELDS.has(key) && key !== 'user') payload[key] = value;
  }
  payload.full_name = String(payload.full_name).trim();
  payload.user = userId;
  return payload;
}

/**
 * Loads the single canonical kk_cvs record for an authenticated user.
 * Fetching two records is deliberate: it detects duplicate profiles instead
 * of silently selecting one. A server-side unique index is still required
 * to prevent concurrent first-save races.
 */
export async function loadCandidateProfile(collection, userId) {
  assertUserId(userId);
  if (!collection || typeof collection.getList !== 'function') {
    throw new TypeError('A PocketBase collection adapter is required');
  }

  const result = await collection.getList(1, 2, {
    filter: `user = "${userId}"`,
    sort: '-updated,-created',
    // React StrictMode may start the same profile read twice during mount.
    // Keep both reads independent instead of PocketBase auto-cancelling one.
    requestKey: null,
  });
  const records = Array.isArray(result?.items) ? result.items : [];
  if (records.length > 1) {
    throw new CandidateProfileIntegrityError(
      'More than one candidate profile exists. Resolve the duplicate records before editing or saving.',
      records.map(record => record?.id).filter(id => typeof id === 'string'),
    );
  }

  const record = records[0] || null;
  if (record && record.user !== userId) {
    throw new CandidateProfileIntegrityError('The candidate profile owner does not match the authenticated user.');
  }
  return record;
}

/**
 * Creates or updates the user's canonical profile while forcing ownership
 * from the authenticated session, never from editable profile data.
 */
export async function saveCandidateProfile(collection, userId, profile) {
  assertUserId(userId);
  assertProfile(profile);
  if (!collection || typeof collection.create !== 'function' || typeof collection.update !== 'function') {
    throw new TypeError('A writable PocketBase collection adapter is required');
  }

  const existing = await loadCandidateProfile(collection, userId);
  const payload = profilePayload(profile, userId);
  if (existing) return collection.update(existing.id, payload);
  return collection.create(payload);
}

export const CANDIDATE_PROFILE_CONTRACT = Object.freeze({
  collection: 'kk_cvs',
  ownerField: 'user',
  canonicality: 'one-record-per-authenticated-user',
  duplicateReadLimit: 2,
  requiredFields: Object.freeze(['full_name']),
  serverUniqueIndexRequired: true,
});
