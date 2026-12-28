const text = value => typeof value === 'string' ? value.slice(0, 12000) : ''

function normalizeRequirement(value) {
  if (!value || typeof value !== 'object' || typeof value.label !== 'string') return null
  return {
    label: text(value.label).slice(0, 100),
    matched: value.matched === true,
    evidence: Array.isArray(value.evidence) ? value.evidence.filter(item => typeof item === 'string').map(item => text(item).slice(0, 100)).slice(0, 20) : [],
  }
}

export function normalizeSavedCareerAnalyses(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 100).filter(item =>
    item && typeof item === 'object' && typeof item.id === 'string' &&
    item.fit && typeof item.fit === 'object' &&
    Array.isArray(item.fit.requirements) &&
    Array.isArray(item.fit.matched) &&
    Array.isArray(item.fit.missing) &&
    (item.fit.score === null || (Number.isFinite(item.fit.score) && item.fit.score >= 0 && item.fit.score <= 100))
  ).slice(0, 20).map(item => ({
    id: text(item.id).slice(0, 100),
    role: text(item.role).slice(0, 200),
    company: text(item.company).slice(0, 200),
    jobDescription: text(item.jobDescription).slice(0, 12000),
    createdAt: text(item.createdAt).slice(0, 80),
    requirements: Array.isArray(item.requirements) ? item.requirements.filter(value => typeof value === 'string').map(value => text(value).slice(0, 100)).slice(0, 40) : [],
    fit: {
      score: item.fit.score,
      requirements: item.fit.requirements.map(normalizeRequirement).filter(Boolean).slice(0, 40),
      matched: item.fit.matched.map(normalizeRequirement).filter(Boolean).slice(0, 40),
      missing: item.fit.missing.map(normalizeRequirement).filter(Boolean).slice(0, 40),
      candidateEvidenceCount: Number.isFinite(item.fit.candidateEvidenceCount) ? Math.max(0, Math.min(10000, item.fit.candidateEvidenceCount)) : 0,
      hasRelevantExperience: item.fit.hasRelevantExperience === true,
    },
  }))
}
