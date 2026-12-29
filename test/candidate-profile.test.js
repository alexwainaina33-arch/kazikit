import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadCandidateProfile,
  saveCandidateProfile,
  CandidateProfileIntegrityError,
  CANDIDATE_PROFILE_CONTRACT,
} from '../src/lib/candidate-profile.js';

function collectionWith(items = []) {
  const calls = [];
  return {
    calls,
    async getList(page, perPage, options) {
      calls.push({ method: 'getList', page, perPage, options });
      return { items };
    },
    async create(payload) {
      calls.push({ method: 'create', payload });
      return { id: 'new-profile', ...payload };
    },
    async update(id, payload) {
      calls.push({ method: 'update', id, payload });
      return { id, ...payload };
    },
  };
}

test('declares the existing PocketBase CV collection as the canonical profile store', () => {
  assert.equal(CANDIDATE_PROFILE_CONTRACT.collection, 'kk_cvs');
  assert.equal(CANDIDATE_PROFILE_CONTRACT.ownerField, 'user');
  assert.equal(CANDIDATE_PROFILE_CONTRACT.serverUniqueIndexRequired, true);
});

test('loads a single profile using an authenticated owner filter and duplicate-detection limit', async () => {
  const record = { id: 'cv_1', user: 'user_1', full_name: 'Amina Njeri', skills: ['Excel'] };
  const collection = collectionWith([record]);
  assert.equal(await loadCandidateProfile(collection, 'user_1'), record);
  assert.deepEqual(collection.calls[0], {
    method: 'getList',
    page: 1,
    perPage: 2,
    options: { filter: 'user = "user_1"', sort: '-updated,-created', requestKey: null },
  });
});

test('returns null when the authenticated user has no profile', async () => {
  assert.equal(await loadCandidateProfile(collectionWith([]), 'user_1'), null);
});

test('fails closed when duplicate candidate profiles exist', async () => {
  const collection = collectionWith([
    { id: 'cv_new', user: 'user_1' },
    { id: 'cv_old', user: 'user_1' },
  ]);
  await assert.rejects(
    loadCandidateProfile(collection, 'user_1'),
    error => error instanceof CandidateProfileIntegrityError &&
      error.statusCode === 409 &&
      error.recordIds.join(',') === 'cv_new,cv_old',
  );
});

test('rejects a record whose owner differs from the authenticated user', async () => {
  await assert.rejects(
    loadCandidateProfile(collectionWith([{ id: 'cv_1', user: 'user_2' }]), 'user_1'),
    CandidateProfileIntegrityError,
  );
});

test('creates a profile with server-derived ownership and excludes PocketBase system fields', async () => {
  const collection = collectionWith([]);
  const result = await saveCandidateProfile(collection, 'user_1', {
    full_name: '  Amina Njeri  ',
    user: 'attacker_user',
    id: 'spoofed_id',
    created: 'spoofed',
    skills: ['Excel'],
  });
  const write = collection.calls.find(call => call.method === 'create');
  assert.equal(result.user, 'user_1');
  assert.equal(write.payload.full_name, 'Amina Njeri');
  assert.equal(write.payload.user, 'user_1');
  assert.equal('id' in write.payload, false);
  assert.equal('created' in write.payload, false);
});

test('updates the only existing profile without creating a second record', async () => {
  const collection = collectionWith([{ id: 'cv_1', user: 'user_1' }]);
  await saveCandidateProfile(collection, 'user_1', { full_name: 'Amina Njeri', skills: ['Excel'] });
  assert.equal(collection.calls.filter(call => call.method === 'update').length, 1);
  assert.equal(collection.calls.filter(call => call.method === 'create').length, 0);
  assert.equal(collection.calls.find(call => call.method === 'update').id, 'cv_1');
});

test('does not write when duplicate records make canonical ownership ambiguous', async () => {
  const collection = collectionWith([{ id: 'cv_1', user: 'user_1' }, { id: 'cv_2', user: 'user_1' }]);
  await assert.rejects(saveCandidateProfile(collection, 'user_1', { full_name: 'Amina Njeri' }), CandidateProfileIntegrityError);
  assert.equal(collection.calls.some(call => call.method === 'create' || call.method === 'update'), false);
});

test('rejects missing owner IDs and incomplete candidate profiles', async () => {
  await assert.rejects(loadCandidateProfile(collectionWith(), 'bad user id'), /valid authenticated user ID/);
  await assert.rejects(saveCandidateProfile(collectionWith(), 'user_1', { full_name: ' ' }), /candidate name/);
});
