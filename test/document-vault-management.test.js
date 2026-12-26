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
