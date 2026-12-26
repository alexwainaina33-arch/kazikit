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
  if (!merged.sectionOrder?.length) merged.sectionOrder = [...(defaults.sectionOrder?.length ? defaults.sectionOrder : DEFAULT_ORDER)]
  return merged
}
