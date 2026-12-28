import { normalizeProfessionalContact } from './professional-contacts.js'

function clean(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

export function prepareApplicationNetworkContact(application = {}, existingContacts = [], options = {}) {
  const name = clean(application.name)
  if (!name) return { error: 'Add a contact person to this application first.' }

  const email = clean(application.email).toLowerCase()
  const company = clean(application.company)
  const role = clean(application.role)
  const existing = Array.isArray(existingContacts) ? existingContacts : []
  const duplicate = existing.find(contact =>
    (email && clean(contact?.email).toLowerCase() === email) ||
    (!email && clean(contact?.name).toLowerCase() === name.toLowerCase() &&
      clean(contact?.company).toLowerCase() === company.toLowerCase())
  )
  if (duplicate) return { duplicate }

  const normalized = normalizeProfessionalContact({
    name,
    company,
    role,
    type: 'Professional contact',
    email,
    phone: clean(application.phone),
    notes: `Saved from KaziKit application: ${role || 'Job application'} at ${company || 'employer'}.`,
  })
  if (normalized.error) return normalized

  const at = typeof options.at === 'string' && options.at ? options.at : new Date().toISOString()
  const id = clean(options.id) || `application-contact-${Date.now()}`
  return {
    contact: {
      ...normalized.contact,
      id,
      createdAt: at,
      updatedAt: at,
      history: [{
        id: `${id}-source`,
        channel: 'Other',
        message: `Contact copied from the application tracker for ${role || 'a job application'} at ${company || 'an employer'}.`,
        at,
      }],
    },
  }
}
