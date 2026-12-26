import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplicationDocumentLink, filterApplicationDocuments } from '../src/lib/application-document-links.js';

const documentRecord = { id: 'doc-1', ownerId: 'user-1', size: 1024, envelope: { ciphertext: 'encrypted' } };
const application = { id: 'app-1', user: 'user-1', company: 'Example Ltd', role: 'Accountant' };

test('links a locally encrypted document to an application owned by the same account', () => {
  const linked = createApplicationDocumentLink(documentRecord, application, 'user-1');
  assert.equal(linked.applicationId, 'app-1');
  assert.equal(linked.applicationLabel, 'Accountant at Example Ltd');
  assert.equal(linked.envelope, documentRecord.envelope);
  assert.equal(linked.id, documentRecord.id);
  assert.ok(linked.linkedAt);
});

test('rejects cross-account document and application links', () => {
  assert.throws(() => createApplicationDocumentLink(documentRecord, application, 'user-2'), /document does not belong/);
  assert.throws(() => createApplicationDocumentLink(documentRecord, { ...application, user: 'user-2' }, 'user-1'), /application owned/);
  assert.throws(() => createApplicationDocumentLink(documentRecord, null, 'user-1'), /application owned/);
});

test('filters all, unlinked and application-specific documents', () => {
  const records = [
    { id: 'a', applicationId: 'app-1' },
    { id: 'b', applicationId: 'app-2' },
    { id: 'c' },
  ];
  assert.deepEqual(filterApplicationDocuments(records).map(item => item.id), ['a', 'b', 'c']);
  assert.deepEqual(filterApplicationDocuments(records, 'unlinked').map(item => item.id), ['c']);
  assert.deepEqual(filterApplicationDocuments(records, 'app-1').map(item => item.id), ['a']);
  assert.deepEqual(filterApplicationDocuments(null), []);
});

test('relinks an owned document to another owned application or unlinks it', async () => {
  const { updateApplicationDocumentLink } = await import('../src/lib/application-document-links.js');
  const second = { id: 'app-2', user: 'user-1', company: 'Other Ltd', role: 'Finance Officer' };
  const linked = updateApplicationDocumentLink({ ...documentRecord, applicationId: 'app-1', applicationLabel: 'Old link', linkedAt: 'old' }, second, 'user-1');
  assert.equal(linked.applicationId, 'app-2');
  assert.equal(linked.applicationLabel, 'Finance Officer at Other Ltd');
  const unlinked = updateApplicationDocumentLink(linked, null, 'user-1');
  assert.equal('applicationId' in unlinked, false);
  assert.equal('applicationLabel' in unlinked, false);
  assert.equal(unlinked.envelope, documentRecord.envelope);
  assert.throws(() => updateApplicationDocumentLink(documentRecord, second, 'user-2'), /document does not belong/);
  assert.throws(() => updateApplicationDocumentLink(documentRecord, { ...second, user: 'user-2' }, 'user-1'), /application owned/);
});
