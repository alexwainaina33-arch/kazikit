const SKILL_GROUPS = [
  ['accounting', ['accounting', 'accounts', 'financial accounting', 'general ledger']],
  ['bookkeeping', ['bookkeeping', 'book keeping', 'ledger', 'transaction recording']],
  ['reconciliation', ['reconciliation', 'reconciliations', 'bank reconciliation']],
  ['financial reporting', ['financial reporting', 'management accounts', 'financial statements', 'reporting']],
  ['excel', ['excel', 'spreadsheets', 'pivot tables', 'vlookup']],
  ['quickbooks', ['quickbooks', 'quickbooks online', 'qbo']],
  ['xero', ['xero']],
  ['tax', ['tax', 'taxation', 'vat', 'paye', 'withholding tax']],
  ['payroll', ['payroll', 'nssf', 'shif', 'housing levy']],
  ['data analysis', ['data analysis', 'data analytics', 'analytical']],
  ['customer service', ['customer service', 'client service', 'customer relations']],
  ['communication', ['communication', 'written communication', 'verbal communication']],
  ['project management', ['project management', 'project coordination']],
  ['leadership', ['leadership', 'team management', 'supervision']],
  ['sales', ['sales', 'business development', 'client acquisition']],
  ['compliance', ['compliance', 'regulatory', 'internal controls', 'audit']],
]

const clean = value => typeof value === 'string' ? value.replace(/\\s+/g, ' ').trim() : ''
const unique = values => [...new Set(values.filter(Boolean))]

function cvFacts(cv = {}) {
  const experience = Array.isArray(cv.experience) ? cv.experience : []
  const skills = Array.isArray(cv.skills) ? cv.skills.map(clean).filter(Boolean) : []
  const certifications = Array.isArray(cv.certifications) ? cv.certifications : []
  const education = Array.isArray(cv.education) ? cv.education : []
  const workText = experience.map(item =>
    [item.role, item.company, item.duration, item.description].map(clean).filter(Boolean).join(' ')
  ).filter(Boolean)
  const educationText = education.map(item =>
    [item.degree, item.school, item.year].map(clean).filter(Boolean).join(' ')
  ).filter(Boolean)
  const certificationText = certifications.map(item =>
    [item.title, item.issuer].map(clean).filter(Boolean).join(' ')
  ).filter(Boolean)
  return {
    name: clean(cv.full_name),
    title: clean(cv.job_title),
    location: clean(cv.location),
    summary: clean(cv.summary),
    skills,
    workText,
    educationText,
    certificationText,
    evidenceText: [cv.job_title, cv.summary, ...skills, ...workText, ...educationText, ...certificationText]
      .map(clean).filter(Boolean).join(' ').toLowerCase(),
    experience,
  }
}

export function analyseCareerFit(cv, jobDescription) {
  const facts = cvFacts(cv)
  const jobText = clean(jobDescription).toLowerCase()
  const requirements = SKILL_GROUPS
    .filter(([, terms]) => terms.some(term => jobText.includes(term)))
    .map(([label, terms]) => {
      const matchedTerms = terms.filter(term => facts.evidenceText.includes(term))
      return { label, matched: matchedTerms.length > 0, evidence: matchedTerms }
    })
  const matched = requirements.filter(item => item.matched)
  const missing = requirements.filter(item => !item.matched)
  const score = requirements.length ? Math.round((matched.length / requirements.length) * 100) : null
  return {
    score,
    requirements,
    matched,
    missing,
    candidateEvidenceCount: facts.skills.length + facts.workText.length + facts.certificationText.length,
    hasRelevantExperience: facts.workText.some(text => {
      const terms = jobText.split(/[^a-z0-9+#.]+/).filter(word => word.length > 4)
      return terms.some(term => text.toLowerCase().includes(term))
    }),
  }
}

function bestEvidence(facts, requirement) {
  const terms = SKILL_GROUPS.find(([label]) => label === requirement)?.[1] || [requirement]
  const skill = facts.skills.find(item => terms.some(term => item.toLowerCase().includes(term)))
  if (skill) return skill
  const experience = facts.experience.find(item => {
    const text = [item.role, item.description].map(clean).join(' ').toLowerCase()
    return terms.some(term => text.includes(term))
  })
  if (experience) {
    const role = clean(experience.role)
    const company = clean(experience.company)
    return [role, company && `at ${company}`].filter(Boolean).join(' ')
  }
  const certification = facts.certificationText.find(item => terms.some(term => item.toLowerCase().includes(term)))
  return certification || ''
}

export function generateRuleBasedCoverLetter({ cv, jobDescription, company = '', role = '', tone = 'professional' }) {
  const facts = cvFacts(cv)
  if (!facts.name || !facts.evidenceText || !clean(jobDescription)) {
    throw new Error('A complete CV and job description are required to generate a cover letter.')
  }
  const fit = analyseCareerFit(cv, jobDescription)
  const targetRole = clean(role) || facts.title || 'the advertised position'
  const targetCompany = clean(company) || 'your organisation'
  const matchedEvidence = fit.matched
    .map(item => ({ requirement: item.label, evidence: bestEvidence(facts, item.label) }))
    .filter(item => item.evidence)
  const evidenceSentence = matchedEvidence.length
    ? matchedEvidence.slice(0, 4).map(item => `${item.requirement} through ${item.evidence}`).join('; ')
    : 'the professional experience and skills documented in my CV'
  const experienceSentence = facts.workText.slice(0, 2).map(item => {
    const shortened = item.length > 180 ? `${item.slice(0, 177).trim()}...` : item
    return shortened
  }).join('; ')
  const opening = tone === 'warm'
    ? `I am pleased to express my interest in the ${targetRole} opportunity at ${targetCompany}. I value work that combines dependable delivery with thoughtful collaboration, and I would welcome the opportunity to contribute.`
    : tone === 'confident'
      ? `I am applying for the ${targetRole} position at ${targetCompany, targetCompany}. My background offers practical strengths relevant to the role, supported by the experience and capabilities set out in my CV.`
      : tone === 'concise'
        ? `Please consider my application for the ${targetRole} position at ${targetCompany}. My documented experience and skills provide a relevant foundation for this opportunity.`
        : `I wish to be considered for the ${targetRole} position at ${targetCompany}. My professional background has developed capabilities that align with several of the requirements outlined in the vacancy.`
  const middle = matchedEvidence.length
    ? `The strongest points of alignment include ${evidenceSentence}. These are supported by the experience, skills and qualifications recorded in my CV.`
    : `My CV sets out my professional background, skills and qualifications for your consideration. I would be glad to explain how this experience could support the responsibilities of the position.`
  const detail = experienceSentence
    ? `My relevant background includes ${experienceSentence}. I approach my work with attention to accuracy, accountability and the needs of the organisation.`
    : `I am committed to applying my documented skills carefully, learning the specific processes of the organisation and contributing reliably to the team.`
  const closing = `Thank you for considering my application. I would welcome an opportunity to discuss how my background could contribute to ${targetCompany}.`
  const letter = [opening, middle, detail, closing, 'Yours sincerely,', facts.name].join('\n\n')
  return { letter, fit, provider: 'kazikit-rules', mode: 'rules' }
}

export function extractJobRequirements(jobDescription) {
  const text = clean(jobDescription).toLowerCase()
  return SKILL_GROUPS.filter(([, terms]) => terms.some(term => text.includes(term))).map(([label]) => label)
}
