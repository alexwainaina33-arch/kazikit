const DEFAULT_ORDER = ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees']
const OBJECT_ARRAY_FIELDS = ['experience', 'education', 'certifications', 'languages', 'achievements', 'referees']
const TEXT_FIELDS = ['full_name', 'job_title', 'email', 'phone', 'location', 'linkedin', 'website', 'summary']
const TEMPLATES = new Set(['modern', 'classic', 'bold', 'executive'])
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export function mergeCvProfile(savedRecord = {}, workingCopyContent = null, defaults = {}) {
  const saved = isRecord(savedRecord) ? savedRecord : {}
  const copy = isRecord(workingCopyContent) ? workingCopyContent : {}
  const merged = { ...defaults, ...saved, ...copy }

  for (const field of OBJECT_ARRAY_FIELDS) {
    const source = Array.isArray(copy[field]) ? copy[field]
      : Array.isArray(saved[field]) ? saved[field]
        : Array.isArray(defaults[field]) ? defaults[field] : []
    merged[field] = source.filter(isRecord).map(entry => Object.fromEntries(
      Object.entries(entry).map(([key, value]) => [
        key,
        typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '',
      ])
    ))
  }

  const skillSource = Array.isArray(copy.skills) ? copy.skills
    : Array.isArray(saved.skills) ? saved.skills
      : Array.isArray(defaults.skills) ? defaults.skills : []
  const uniqueSkills = new Map()
  for (const value of skillSource) {
    if (typeof value !== 'string' || !value.trim()) continue
    const skill = value.trim()
    const key = skill.toLocaleLowerCase()
    if (!uniqueSkills.has(key)) uniqueSkills.set(key, skill)
  }
  merged.skills = [...uniqueSkills.values()]

  for (const field of TEXT_FIELDS) {
    if (typeof merged[field] !== 'string') merged[field] = ''
  }
  if (!TEMPLATES.has(merged.template)) merged.template = defaults.template || 'modern'
  if (typeof merged.accentColor !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(merged.accentColor)) {
    merged.accentColor = null
  }
  if (typeof merged.photo !== 'string' || merged.photo.length > 700000 || !/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(merged.photo)) merged.photo = null

  const canonicalOrder = Array.isArray(defaults.sectionOrder) && defaults.sectionOrder.length
    ? defaults.sectionOrder
    : DEFAULT_ORDER
  const suppliedOrder = Array.isArray(merged.sectionOrder) ? merged.sectionOrder : []
  const validOrder = suppliedOrder.filter((id, index) =>
    canonicalOrder.includes(id) && suppliedOrder.indexOf(id) === index
  )
  merged.sectionOrder = [...validOrder, ...canonicalOrder.filter(id => !validOrder.includes(id))]
  const hidden = Array.isArray(merged.hiddenSections) ? merged.hiddenSections : []
  merged.hiddenSections = [...new Set(hidden.filter(id => canonicalOrder.includes(id)))]
  return merged
}

export function moveCvSection(order, index, offset) {
  if (!Array.isArray(order) || !Number.isInteger(index) || !Number.isInteger(offset)) return order
  const target = index + offset
  if (index < 0 || index >= order.length || target < 0 || target >= order.length || offset === 0) return order
  const next = [...order]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
