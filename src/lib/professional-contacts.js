const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const TYPES = ['Recruiter', 'Hiring manager', 'Professional contact', 'Referral', 'Other']
const CHANNELS = ['Email', 'Phone', 'LinkedIn', 'Meeting', 'Other']

export function normalizeProfessionalContact(input = {}) {
  const name = clean(input.name)
  if (!name) return { error: 'Contact name is required.' }
  if (name.length > 100) return { error: 'Keep the contact name under 100 characters.' }
  const email = clean(input.email).toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
  const nextReminder = /^\d{4}-\d{2}-\d{2}$/.test(input.nextReminder || '') ? input.nextReminder : ''
  return { contact: {
    id: clean(input.id) || null, name, company: clean(input.company).slice(0,120),
    role: clean(input.role).slice(0,120), type: TYPES.includes(input.type) ? input.type : 'Professional contact',
    email, phone: clean(input.phone).slice(0,40), profileUrl: clean(input.profileUrl).slice(0,500),
    notes: clean(input.notes).slice(0,2000), nextReminder,
    history: Array.isArray(input.history) ? input.history.filter(item => item && typeof item.message === 'string').slice(-100) : [],
    createdAt: clean(input.createdAt) || null, updatedAt: clean(input.updatedAt) || null,
  } }
}

export function addContactInteraction(contact, input = {}) {
  const message = clean(input.message)
  if (!message) return { error: 'Enter a note about the interaction.' }
  if (message.length > 1000) return { error: 'Keep the interaction note under 1,000 characters.' }
  const channel = CHANNELS.includes(input.channel) ? input.channel : 'Other'
  const entry = { id: clean(input.id) || null, channel, message, at: clean(input.at) || null }
  return { contact: { ...contact, history: [...(Array.isArray(contact.history) ? contact.history : []), entry].slice(-100), updatedAt: entry.at } }
}

export function getContactFollowUpQueue(contacts = [], today = new Date().toISOString().slice(0,10)) {
  return (Array.isArray(contacts) ? contacts : [])
    .filter(contact => contact.nextReminder && contact.nextReminder <= today)
    .sort((a,b) => a.nextReminder.localeCompare(b.nextReminder) || a.name.localeCompare(b.name))
}

export function summarizeContactNetwork(contacts = [], today = new Date().toISOString().slice(0,10)) {
  const safe = Array.isArray(contacts) ? contacts : []
  return {
    total: safe.length,
    recruiters: safe.filter(item => item.type === 'Recruiter').length,
    referrals: safe.filter(item => item.type === 'Referral').length,
    withEmail: safe.filter(item => Boolean(item.email)).length,
    followUpsDue: getContactFollowUpQueue(safe, today).length,
  }
}
