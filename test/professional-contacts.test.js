import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfessionalContact, addContactInteraction, getContactFollowUpQueue, summarizeContactNetwork } from '../src/lib/professional-contacts.js';

test('normalizes contact fields and applies safe defaults', () => {
  const result = normalizeProfessionalContact({ name:'  Ada   Njeri ', email:' ADA@EXAMPLE.COM ', type:'unknown', nextReminder:'2027-02-01' });
  assert.equal(result.contact.name, 'Ada Njeri');
  assert.equal(result.contact.email, 'ada@example.com');
  assert.equal(result.contact.type, 'Professional contact');
  assert.equal(result.contact.nextReminder, '2027-02-01');
});

test('requires a name and validates an optional email', () => {
  assert.match(normalizeProfessionalContact({ name:' ' }).error, /name is required/);
  assert.match(normalizeProfessionalContact({ name:'Ada', email:'not-an-email' }).error, /valid email/);
});

test('records dated interaction history and rejects blank notes', () => {
  const contact = normalizeProfessionalContact({ name:'Ada' }).contact;
  assert.match(addContactInteraction(contact, {}).error, /note about the interaction/);
  const result = addContactInteraction(contact, { channel:'Email', message:'Sent portfolio', at:'2026-12-26T10:00:00Z' });
  assert.equal(result.contact.history.length, 1);
  assert.equal(result.contact.history[0].channel, 'Email');
});

test('follow-up queue includes due and overdue contacts in date order', () => {
  const contacts = [
    { name:'Tomorrow', nextReminder:'2026-12-27' },
    { name:'Overdue', nextReminder:'2026-12-20' },
    { name:'No date', nextReminder:'' },
  ];
  assert.deepEqual(getContactFollowUpQueue(contacts, '2026-12-26').map(item => item.name), ['Overdue']);
});

test('network summary counts categories and due follow-ups', () => {
  const contacts = [
    { type:'Recruiter', email:'a@b.com', nextReminder:'2026-12-20' },
    { type:'Referral', email:'', nextReminder:'' },
  ];
  assert.deepEqual(summarizeContactNetwork(contacts, '2026-12-26'), { total:2, recruiters:1, referrals:1, withEmail:1, followUpsDue:1 });
});

test('normalizes malformed saved contact collections and assigns unique legacy ids', async () => {
  const { normalizeProfessionalContacts } = await import('../src/lib/professional-contacts.js');
  const result = normalizeProfessionalContacts([{ name:'Ada' }, null, { name:'Grace' }, { name:'Lin', id:'same' }, { name:'Maya', id:'same' }]);
  assert.equal(result.length, 4);
  assert.equal(new Set(result.map(item => item.id)).size, 4);
});

test('rejects unsafe profile URLs and impossible reminder dates', () => {
  const result = normalizeProfessionalContact({ name:'Ada', profileUrl:'javascript:alert(1)', nextReminder:'2027-02-31' });
  assert.equal(result.contact.profileUrl, '');
  assert.equal(result.contact.nextReminder, '');
});

test('creates contact-specific copy-ready communication templates', async () => {
  const { getContactMessageTemplate } = await import('../src/lib/professional-contacts.js');
  const draft = getContactMessageTemplate('application_follow_up', { name:'Jane', company:'Acme', role:'Analyst' });
  assert.match(draft, /Jane/);
  assert.match(draft, /Acme/);
  assert.match(draft, /Analyst/);
});
