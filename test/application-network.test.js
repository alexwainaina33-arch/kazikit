import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareApplicationNetworkContact } from '../src/lib/application-network.js'

test('copies an application contact into the private network format', () => {
  const result = prepareApplicationNetworkContact({
    name: '  Jane   Recruiter ',
    company: 'Acme Global',
    role: 'Finance Officer',
    email: 'JANE@ACME.EXAMPLE',
    phone: '+254700000000',
  }, [], { id: 'contact-1', at: '2026-12-28T08:00:00.000Z' })

  assert.equal(result.contact.id, 'contact-1')
  assert.equal(result.contact.name, 'Jane Recruiter')
  assert.equal(result.contact.email, 'jane@acme.example')
  assert.equal(result.contact.type, 'Professional contact')
  assert.equal(result.contact.history.length, 1)
  assert.match(result.contact.history[0].message, /application tracker/)
})

test('prevents duplicate network entries by email or by name and company', () => {
  const existing = [{ id: 'existing-1', name: 'Jane Recruiter', email: 'jane@acme.example', company: 'Acme Global' }]
  const byEmail = prepareApplicationNetworkContact({ name: 'Jane R', email: 'JANE@ACME.EXAMPLE' }, existing)
  const byName = prepareApplicationNetworkContact({ name: 'Jane Recruiter', company: 'ACME GLOBAL' }, existing)
  assert.equal(byEmail.duplicate.id, 'existing-1')
  assert.equal(byName.duplicate.id, 'existing-1')
  assert.equal(byEmail.contact, undefined)
})

test('requires a contact name and rejects invalid email addresses', () => {
  assert.match(prepareApplicationNetworkContact({ company: 'Acme' }).error, /contact person/)
  assert.match(prepareApplicationNetworkContact({ name: 'Jane', email: 'invalid' }).error, /valid email/)
})
