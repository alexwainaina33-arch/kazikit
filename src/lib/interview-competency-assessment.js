const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const contains = (text, pattern) => pattern.test(text)

const RUBRICS = {
  ownership: [
    ['responsibility', 'Personal responsibility is clear', /\b(i|my|myself|owned|responsible|accountable|assigned)\b/i],
    ['decision', 'A decision or judgement is explained', /\b(decided|decision|chose|prioritised|prioritized|judgement|judgment|escalated)\b/i],
    ['follow-through', 'Follow-through is described', /\b(followed up|completed|delivered|monitored|checked back|closed)\b/i],
  ],
  analysis: [
    ['diagnosis', 'The problem or cause was investigated', /\b(investigated|analysed|analyzed|reviewed|examined|identified|root cause|compared)\b/i],
    ['evidence', 'Evidence or information informed the analysis', /\b(data|records|evidence|figures|reports|sample|variance|trend)\b/i],
    ['resolution', 'A resolution or recommendation is stated', /\b(resolved|corrected|recommended|implemented|reconciled|prevented|solution)\b/i],
  ],
  communication: [
    ['audience', 'The audience or stakeholder is identified', /\b(client|customer|team|manager|stakeholder|colleague|supplier|audience)\b/i],
    ['method', 'A communication method is described', /\b(explained|presented|reported|documented|emailed|briefed|discussed|listened)\b/i],
    ['response', 'Feedback or understanding was checked', /\b(feedback|confirmed|clarified|understood|responded|agreed|followed up)\b/i],
  ],
  delivery: [
    ['planning', 'Planning or prioritisation is described', /\b(planned|prioritised|prioritized|scheduled|organised|organized|timeline|milestone)\b/i],
    ['coordination', 'Dependencies or coordination are addressed', /\b(coordinated|delegated|team|stakeholder|resources|dependency|dependencies)\b/i],
    ['completion', 'A deadline or delivery outcome is stated', /\b(deadline|on time|delivered|completed|submitted|launched|within budget)\b/i],
  ],
  accuracy: [
    ['verification', 'Checks or verification are explained', /\b(checked|verified|reviewed|tested|reconciled|validated|cross-checked)\b/i],
    ['control', 'A control or standard is identified', /\b(control|checklist|approval|policy|procedure|audit|compliance|standard)\b/i],
    ['correction', 'An error or risk was corrected or prevented', /\b(corrected|prevented|resolved|error|discrepancy|variance|accurate)\b/i],
  ],
  customer: [
    ['understanding', 'The customer need or concern is understood', /\b(listened|understood|concern|requirement|needs|expectation|empathy)\b/i],
    ['response', 'A helpful response or action is described', /\b(explained|responded|supported|resolved|updated|offered|arranged)\b/i],
    ['follow-through', 'The outcome or follow-up is stated', /\b(followed up|confirmed|resolved|satisfied|feedback|relationship|retained)\b/i],
  ],
  technical: [
    ['method', 'A technical method or process is explained', /\b(analysed|analyzed|configured|developed|prepared|processed|reconciled|designed|implemented)\b/i],
    ['tools', 'Relevant tools or systems are named', /\b(excel|quickbooks|xero|software|system|database|spreadsheet|platform|tool)\b/i],
    ['validation', 'Testing or quality checks are described', /\b(tested|validated|checked|verified|reviewed|reconciled|accuracy|output)\b/i],
  ],
  adaptability: [
    ['change', 'The change or learning need is identified', /\b(new|change|changed|learned|learning|unfamiliar|adapted|feedback)\b/i],
    ['approach', 'Steps taken to adapt are described', /\b(practised|practiced|researched|trained|asked|experimented|studied|adjusted)\b/i],
    ['application', 'The learning was applied or improved', /\b(applied|improved|now|since then|going forward|result|faster|better)\b/i],
  ],
  motivation: [
    ['role-fit', 'The answer connects to the role or organisation', /\b(role|position|organisation|organization|company|team|responsibilit)\b/i],
    ['contribution', 'A relevant contribution is identified', /\b(contribute|bring|experience|skills|strength|value|support)\b/i],
    ['plan', 'A practical next step or plan is stated', /\b(first|90 days|priorit|learn|understand|review|plan|focus)\b/i],
  ],
}

const LABELS = {
  ownership: 'Ownership and accountability',
  analysis: 'Analysis and problem solving',
  communication: 'Communication and collaboration',
  delivery: 'Planning and delivery',
  accuracy: 'Accuracy and controls',
  customer: 'Customer and service orientation',
  technical: 'Technical capability',
  adaptability: 'Adaptability and learning',
  motivation: 'Motivation and role fit',
}

export function assessInterviewCompetency({ competencyId, answer = {} } = {}) {
  const rubric = RUBRICS[competencyId] || RUBRICS.motivation
  const combined = ['situation', 'task', 'action', 'result', 'learning']
    .map(key => clean(answer[key])).join(' ')
  const checks = rubric.map(([id, label, pattern]) => ({
    id, label, passed: contains(combined, pattern),
  }))
  const passed = checks.filter(check => check.passed).length
  return {
    competencyId: RUBRICS[competencyId] ? competencyId : 'motivation',
    label: LABELS[competencyId] || LABELS.motivation,
    score: Math.round((passed / checks.length) * 100),
    checks,
    guidance: checks.filter(check => !check.passed).map(check => ({
      id: check.id,
      text: `Strengthen this answer: ${check.label.toLowerCase()}.`,
    })),
    note: 'Keyword-based practice prompts only. This does not verify your claims, measure real-world competence or predict hiring outcomes.',
  }
}
