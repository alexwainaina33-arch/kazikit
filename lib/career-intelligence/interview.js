const clean = value => typeof value === 'string' ? value.replace(/\\s+/g, ' ').trim() : ''
const lower = value => clean(value).toLowerCase()

const COMPETENCIES = [
  { id: 'ownership', label: 'Ownership and accountability', terms: ['manage', 'managed', 'lead', 'led', 'own', 'responsible', 'accountable', 'supervise'] },
  { id: 'analysis', label: 'Analysis and problem solving', terms: ['analysis', 'analytical', 'analyse', 'analyze', 'research', 'investigate', 'problem'] },
  { id: 'communication', label: 'Communication and collaboration', terms: ['communication', 'communicate', 'present', 'report', 'collaborate', 'team', 'stakeholder'] },
  { id: 'delivery', label: 'Planning and delivery', terms: ['project', 'deadline', 'deliver', 'coordinate', 'plan', 'prioritise', 'prioritize'] },
  { id: 'accuracy', label: 'Accuracy and controls', terms: ['accuracy', 'reconcile', 'reconciliation', 'audit', 'compliance', 'control', 'quality'] },
  { id: 'customer', label: 'Customer and service orientation', terms: ['customer', 'client', 'service', 'relationship', 'support', 'user'] },
  { id: 'technical', label: 'Role-specific technical capability', terms: ['excel', 'quickbooks', 'xero', 'accounting', 'bookkeeping', 'payroll', 'tax', 'software', 'data', 'programming', 'design', 'sales', 'marketing'] },
  { id: 'adaptability', label: 'Adaptability and learning', terms: ['adapt', 'learn', 'change', 'improve', 'new system', 'training', 'innovation'] },
]

const QUESTION_BANK = {
  ownership: ['Tell me about a responsibility you owned from beginning to end. What was at stake, what did you do, and what changed?'],
  analysis: ['Describe a difficult problem you had to investigate. How did you separate symptoms from the root cause?'],
  communication: ['Tell me about a time you had to explain complex information to someone with a different background.'],
  delivery: ['Describe a period when you had competing deadlines. How did you prioritise and keep people informed?'],
  accuracy: ['Give an example of how you found or prevented an error. What control or process did you use?'],
  customer: ['Tell me about a difficult customer or stakeholder interaction and how you handled it.'],
  technical: ['Which technical skill in your CV is most relevant to this role? Describe how you have applied it in practice.'],
  adaptability: ['Describe a time you had to learn a new tool, process or subject quickly. How did you approach it?'],
}

function cvEvidence(cv = {}) {
  const items = []
  for (const skill of Array.isArray(cv.skills) ? cv.skills : []) {
    const value = clean(skill)
    if (value) items.push({ type: 'Skill', text: value })
  }
  for (const job of Array.isArray(cv.experience) ? cv.experience : []) {
    const role = clean(job.role)
    const company = clean(job.company)
    const description = clean(job.description)
    if (role || description) items.push({ type: 'Experience', text: [role, company && 'at ' + company, description].filter(Boolean).join(' — ') })
  }
  for (const item of Array.isArray(cv.certifications) ? cv.certifications : []) {
    const title = clean(item.title)
    if (title) items.push({ type: 'Certification', text: [title, clean(item.issuer)].filter(Boolean).join(' — ') })
  }
  for (const item of Array.isArray(cv.education) ? cv.education : []) {
    const degree = clean(item.degree)
    if (degree) items.push({ type: 'Education', text: [degree, clean(item.school)].filter(Boolean).join(' — ') })
  }
  return items
}

export function analyseInterviewTarget({ cv = {}, jobDescription = '', role = '', company = '' } = {}) {
  const job = lower(jobDescription)
  const evidence = cvEvidence(cv)
  const evidenceText = evidence.map(item => lower(item.text)).join(' ')
  const detected = COMPETENCIES.filter(item => item.terms.some(term => job.includes(term)))
  const focus = detected.length ? detected : COMPETENCIES.filter(item => item.id !== 'technical').slice(0, 5)
  const competencies = focus.map(item => {
    const support = evidence.filter(entry => item.terms.some(term => lower(entry.text).includes(term)))
    return { id: item.id, label: item.label, supported: support.length > 0, evidence: support.slice(0, 3) }
  })
  const questions = competencies.map((item, index) => ({
    id: item.id,
    category: item.label,
    question: QUESTION_BANK[item.id][0],
    priority: index < 3 ? 'High' : 'Core',
    evidence: item.evidence,
    evidenceGap: item.evidence.length === 0,
  }))
  questions.push({
    id: 'motivation',
    category: 'Motivation and role fit',
    question: `Why are you interested in the ${clean(role) || 'position'} opportunity${clean(company) ? ' at ' + clean(company) : ''}, and what would you focus on in your first 90 days?`,
    priority: 'High',
    evidence: [],
    evidenceGap: false,
  })
  return {
    candidate: clean(cv.full_name),
    role: clean(role),
    company: clean(company),
    evidenceCount: evidence.length,
    competencies,
    questions,
    coverage: competencies.length ? Math.round(competencies.filter(item => item.supported).length / competencies.length * 100) : 0,
    note: 'This is a structured practice guide based only on the CV information supplied. It does not predict hiring outcomes or invent achievements.',
  }
}

export function buildAnswerFramework({ question, evidence = [], cv = {} } = {}) {
  const name = clean(cv.full_name) || 'I'
  const experience = (Array.isArray(cv.experience) ? cv.experience : []).filter(item => clean(item.role) || clean(item.description))
  const suggestedEvidence = evidence.length ? evidence.map(item => item.text) : experience.slice(0, 2).map(item => [clean(item.role), clean(item.company), clean(item.description)].filter(Boolean).join(' — '))
  return {
    question: clean(question),
    sections: [
      { key: 'situation', label: 'Situation', prompt: 'Set the context. Where were you, what was happening, and why did it matter?', target: '2–3 sentences' },
      { key: 'task', label: 'Task', prompt: 'What were you personally responsible for achieving?', target: '1–2 sentences' },
      { key: 'action', label: 'Action', prompt: 'Explain the specific steps YOU took. Name the tools, decisions and collaboration involved.', target: '3–5 sentences' },
      { key: 'result', label: 'Result', prompt: 'State the outcome. Use a real number or observable result if you have one; never invent a metric.', target: '1–3 sentences' },
      { key: 'learning', label: 'Learning', prompt: 'What did you learn, and how would you apply it in this role?', target: '1 sentence' },
    ],
    suggestedEvidence,
    opening: name === 'I' ? '' : `My example comes from my experience at ${clean(experience[0]?.company) || 'a previous role'}.`,
  }
}

export function scorePracticeAnswer({ situation = '', task = '', action = '', result = '', learning = '' } = {}) {
  const parts = { situation, task, action, result, learning }
  const checks = Object.entries(parts).map(([key, value]) => ({
    key,
    complete: clean(value).length >= (key === 'action' ? 35 : 18),
    length: clean(value).length,
  }))
  const completed = checks.filter(item => item.complete).length
  return {
    score: Math.round(completed / checks.length * 100),
    checks,
    feedback: completed === 5
      ? 'All five parts are present. Review clarity, relevance and whether every claim is accurate.'
      : `Your answer has ${completed} of 5 complete STAR-L sections. Strengthen the missing or underdeveloped sections before the interview.`,
  }
}
