import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeVaultStorage } from '../src/lib/document-vault-management.js';

test('storage summary totals document sizes and reports available quota', () => {
  assert.deepEqual(summarizeVaultStorage([{ size: 100 }, { size: 250 }], 1000), {
    documentCount: 2,
    usedBytes: 350,
    quotaBytes: 1000,
    availableBytes: 650,
    usagePercent: 35,
    nearQuota: false,
  });
});

test('storage summary warns at 80 percent and caps displayed usage at 100', () => {
  assert.equal(summarizeVaultStorage([{ size: 800 }], 1000).nearQuota, true);
  assert.equal(summarizeVaultStorage([{ size: 1200 }], 1000).usagePercent, 100);
  assert.equal(summarizeVaultStorage([{ size: 1200 }], 1000).availableBytes, 0);
});

test('storage summary handles unknown quota and invalid record sizes safely', () => {
  assert.deepEqual(summarizeVaultStorage([{ size: -1 }, { size: 'bad' }, {}]), {
    documentCount: 3,
    usedBytes: 0,
    quotaBytes: null,
    availableBytes: null,
    usagePercent: null,
    nearQuota: false,
  });
});

test('filters malformed and cross-account vault records before display', async () => {
  const { filterOwnedVaultRecords, isOwnedVaultRecord } = await import('../src/lib/document-vault-management.js')
  const valid = { id: 'doc-1', ownerId: 'user-a', createdAt: '2026-12-28T00:00:00.000Z', size: 20, envelope: { version: 1, ownerId: 'user-a', size: 20 } }
  const foreign = { ...valid, id: 'doc-2', ownerId: 'user-b', envelope: { ...valid.envelope, ownerId: 'user-b' } }
  const malformed = { ...valid, id: 'doc-3', envelope: { ...valid.envelope, ownerId: 'other' } }
  assert.equal(isOwnedVaultRecord(valid, 'user-a'), true)
  assert.equal(isOwnedVaultRecord(foreign, 'user-a'), false)
  assert.deepEqual(filterOwnedVaultRecords([valid, foreign, malformed, null], 'user-a'), [valid])
})
