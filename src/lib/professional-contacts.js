const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const TYPES = ['Recruiter', 'Hiring manager', 'Professional contact', 'Referral', 'Other']
const CHANNELS = ['Email', 'Phone', 'LinkedIn', 'Meeting', 'Other']

export function normalizeProfessionalContacts(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  return value.slice(0, 500).map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null
    const result = normalizeProfessionalContact(item)
    if (result.error) return null
    let id = clean(item.id) || `legacy-contact-${index + 1}`
    while (seen.has(id)) id = `${id}-${index + 1}`
    seen.add(id)
    return { ...result.contact, id, createdAt: clean(item.createdAt) || null, updatedAt: clean(item.updatedAt) || null }
  }).filter(Boolean)
}

export function getContactMessageTemplate(kind, contact = {}) {
  const name = clean(contact.name) || 'there'
  const company = clean(contact.company) || '[Company]'
  const role = clean(contact.role) || '[Role]'
  const templates = {
    application_follow_up: `Subject: Following up on my ${role} application\n\nHello ${name},\n\nI hope you are well. I am following up on my application for the ${role} position at ${company}. I remain interested in the opportunity and would appreciate any update you are able to share.\n\nThank you for your time.\n\nKind regards,\n[Your name]`,
    connection_request: `Hello ${name}, I came across your work at ${company} and would be glad to connect. I am interested in learning more about your work in ${role}. Thank you.`,
    thank_you: `Subject: Thank you\n\nHello ${name},\n\nThank you for taking the time to speak with me about the ${role} opportunity at ${company}. I appreciated learning more about the role and the team. Our conversation strengthened my interest, and I would be happy to provide any further information.\n\nKind regards,\n[Your name]`,
    referral_request: `Subject: Request for guidance\n\nHello ${name},\n\nI hope you are doing well. I am exploring opportunities related to ${role} and noticed your connection with ${company}. If you feel comfortable, I would appreciate any advice on suitable openings or the best way to apply. Please do not feel obliged.\n\nThank you,\n[Your name]`,
    recruiter_reply: `Subject: Re: ${role} opportunity\n\nHello ${name},\n\nThank you for reaching out about the ${role} opportunity at ${company}. I am interested in learning more. Please share the job description, key requirements and next steps when convenient.\n\nKind regards,\n[Your name]`
  }
  return templates[kind] || ''
}

export function normalizeProfessionalContact(input = {}) {
  const name = clean(input.name)
  if (!name) return { error: 'Contact name is required.' }
  if (name.length > 100) return { error: 'Keep the contact name under 100 characters.' }
  const email = clean(input.email).toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
  const rawReminder = typeof input.nextReminder === 'string' ? input.nextReminder : ''
  const dateParts = /^\d{4}-\d{2}-\d{2}$/.test(rawReminder) ? rawReminder.split('-').map(Number) : []
  const parsedReminder = dateParts.length === 3 ? new Date(dateParts[0], dateParts[1] - 1, dateParts[2]) : null
  const nextReminder = parsedReminder && parsedReminder.getFullYear() === dateParts[0] && parsedReminder.getMonth() === dateParts[1] - 1 && parsedReminder.getDate() === dateParts[2] ? rawReminder : ''
  return { contact: {
    id: clean(input.id) || null, name, company: clean(input.company).slice(0,120),
    role: clean(input.role).slice(0,120), type: TYPES.includes(input.type) ? input.type : 'Professional contact',
    email, phone: clean(input.phone).slice(0,40), profileUrl: (() => { const raw = clean(input.profileUrl); if (!raw) return ''; try { const url = new URL(raw); return ['http:', 'https:'].includes(url.protocol) ? url.toString().slice(0,500) : '' } catch { return '' } })(),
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
