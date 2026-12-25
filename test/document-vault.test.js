import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCUMENT_VAULT_LIMITS,
  validateVaultDocument,
  encryptVaultDocument,
  decryptVaultDocument,
} from '../src/lib/document-vault.js';

const sample = (overrides = {}) => ({
  name: 'employment-letter.pdf',
  type: 'application/pdf',
  size: 8,
  bytes: new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]),
  ...overrides,
});

test('vault accepts supported documents and returns safe metadata', () => {
  assert.deepEqual(validateVaultDocument(sample()), {
    name: 'employment-letter.pdf',
    type: 'application/pdf',
    size: 8,
    category: 'supporting_document',
  });
});

test('vault rejects unsupported, empty, oversized and malformed files', () => {
  assert.throws(() => validateVaultDocument(null), TypeError);
  assert.throws(() => validateVaultDocument(sample({ type: 'application/zip' })), TypeError);
  assert.throws(() => validateVaultDocument(sample({ size: 0 })), TypeError);
  assert.throws(() => validateVaultDocument(sample({ size: DOCUMENT_VAULT_LIMITS.maxDocumentBytes + 1 })), RangeError);
  assert.throws(() => validateVaultDocument(sample({ name: 'x'.repeat(181) })), TypeError);
});

test('vault encrypts document bytes and decrypts only with the correct account and passphrase', async () => {
  const original = sample();
  const envelope = await encryptVaultDocument(original, 'a-long-private-passphrase', 'user-123');
  assert.equal(envelope.version, 1);
  assert.equal(envelope.ownerId, 'user-123');
  assert.equal(envelope.size, original.size);
  assert.equal('metadata' in envelope, false);
  assert.equal(typeof envelope.ciphertext, 'string');
  assert.notDeepEqual(envelope.ciphertext, Buffer.from(original.bytes).toString('base64'));
  const opened = await decryptVaultDocument(envelope, 'a-long-private-passphrase', 'user-123');
  assert.deepEqual([...opened.bytes], [...original.bytes]);
  assert.equal(opened.metadata.name, original.name);
  await assert.rejects(() => decryptVaultDocument(envelope, 'incorrect-passphrase', 'user-123'), /Could not unlock/);
  await assert.rejects(() => decryptVaultDocument(envelope, 'a-long-private-passphrase', 'another-user'), /does not belong/);
});

test('vault enforces strong passphrases and matching byte lengths', async () => {
  await assert.rejects(() => encryptVaultDocument(sample(), 'short', 'user-123'), /at least 12 characters/);
  await assert.rejects(() => encryptVaultDocument(sample({ bytes: new Uint8Array([1]) }), 'a-long-private-passphrase', 'user-123'), /size does not match/);
  await assert.rejects(() => encryptVaultDocument(sample(), 'a-long-private-passphrase', ''), /signed-in account/);
});

test('vault authentication detects ciphertext tampering', async () => {
  const envelope = await encryptVaultDocument(sample(), 'a-long-private-passphrase', 'user-123');
  const changed = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -4) + 'AAAA' };
  await assert.rejects(() => decryptVaultDocument(changed, 'a-long-private-passphrase', 'user-123'), /Could not unlock/);
});
