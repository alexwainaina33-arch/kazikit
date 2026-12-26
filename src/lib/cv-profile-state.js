const DEFAULT_ORDER = ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees']

export function mergeCvProfile(savedRecord = {}, workingCopyContent = null, defaults = {}) {
  const saved = savedRecord && typeof savedRecord === 'object' ? savedRecord : {}
  const copy = workingCopyContent && typeof workingCopyContent === 'object' ? workingCopyContent : {}
  const merged = { ...defaults, ...saved, ...copy }
  const arrayFields = ['experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees', 'sectionOrder', 'hiddenSections']
  for (const field of arrayFields) {
    if (Array.isArray(copy[field])) merged[field] = copy[field]
    else if (Array.isArray(saved[field])) merged[field] = saved[field]
    else if (Array.isArray(defaults[field])) merged[field] = defaults[field]
  }
  const canonicalOrder = Array.isArray(defaults.sectionOrder) && defaults.sectionOrder.length
    ? defaults.sectionOrder
    : DEFAULT_ORDER
  const suppliedOrder = Array.isArray(merged.sectionOrder) ? merged.sectionOrder : []
  const validOrder = suppliedOrder.filter((id, index) =>
    canonicalOrder.includes(id) && suppliedOrder.indexOf(id) === index
  )
  merged.sectionOrder = [...validOrder, ...canonicalOrder.filter(id => !validOrder.includes(id))]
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
