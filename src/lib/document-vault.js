const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MIN_PASSPHRASE_LENGTH = 12;
const PBKDF2_ITERATIONS = 310000;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/jpeg',
  'image/png',
]);

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function getCrypto(provider) {
  const selected = provider || globalThis.crypto;
  if (!selected?.subtle || !selected?.getRandomValues) {
    throw new Error('Secure browser encryption is not available in this browser');
  }
  return selected;
}

export function validateVaultDocument(file) {
  if (!file || typeof file !== 'object') throw new TypeError('Choose a document first');
  const name = String(file.name || '').trim();
  if (!name || name.length > 180) throw new TypeError('Document name must be between 1 and 180 characters');
  if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) {
    throw new TypeError('Use a PDF, DOC, DOCX, TXT, JPG or PNG document');
  }
  if (!Number.isFinite(file.size) || file.size < 1) throw new TypeError('The selected document is empty or invalid');
  if (file.size > MAX_DOCUMENT_BYTES) throw new RangeError('Documents must be 5 MB or smaller');
  return {
    name,
    type: String(file.type).toLowerCase(),
    size: file.size,
    category: 'supporting_document',
  };
}

async function deriveKey(passphrase, salt, cryptoProvider) {
  const cryptoApi = getCrypto(cryptoProvider);
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new TypeError('Use a vault passphrase with at least 12 characters');
  }
  const material = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return cryptoApi.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVaultDocument(file, passphrase, ownerId, cryptoProvider) {
  const metadata = validateVaultDocument(file);
  if (!String(ownerId || '').trim()) throw new TypeError('A signed-in account is required');
  const cryptoApi = getCrypto(cryptoProvider);
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, cryptoApi);
  const bytes = file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes);
  if (bytes.byteLength !== metadata.size) throw new TypeError('Document data size does not match its file metadata');
  const createdAt = new Date().toISOString();
  const payload = new TextEncoder().encode(JSON.stringify({
    metadata: { ...metadata, createdAt },
    bytes: bytesToBase64(bytes),
  }));
  const ciphertext = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(String(ownerId)) },
    key,
    payload,
  );
  return {
    version: 1,
    ownerId: String(ownerId),
    createdAt,
    size: metadata.size,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptVaultDocument(envelope, passphrase, ownerId, cryptoProvider) {
  if (!envelope || envelope.version !== 1 || envelope.ownerId !== String(ownerId || '')) {
    throw new TypeError('This encrypted document does not belong to the signed-in account');
  }
  const cryptoApi = getCrypto(cryptoProvider);
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const key = await deriveKey(passphrase, salt, cryptoApi);
    const plaintext = await cryptoApi.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(String(ownerId)) },
      key,
      base64ToBytes(envelope.ciphertext),
    );
    const payload = JSON.parse(new TextDecoder().decode(plaintext));
    const bytes = base64ToBytes(payload.bytes);
    if (bytes.byteLength !== envelope.size || bytes.byteLength > MAX_DOCUMENT_BYTES ||
        payload.metadata?.size !== bytes.byteLength || !ALLOWED_TYPES.has(payload.metadata?.type)) {
      throw new Error('Encrypted document size validation failed');
    }
    return { metadata: { ...payload.metadata }, bytes };
  } catch {
    throw new Error('Could not unlock this document. Check your passphrase or the stored file integrity.');
  }
}

export const DOCUMENT_VAULT_LIMITS = Object.freeze({
  maxDocumentBytes: MAX_DOCUMENT_BYTES,
  minPassphraseLength: MIN_PASSPHRASE_LENGTH,
  pbkdf2Iterations: PBKDF2_ITERATIONS,
});
