const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const ACTION_VERBS = /\b(analysed|analyzed|prepared|built|created|checked|reviewed|reconciled|investigated|resolved|coordinated|implemented|improved|reduced|increased|delivered|designed|tested|trained|communicated|prioritised|prioritized|led|managed|automated|identified|corrected|supported|negotiated|presented|developed|tracked|organised|organized)\b/i;
const OUTCOME_TERMS = /\b(completed|delivered|resolved|reconciled|improved|reduced|increased|achieved|met the deadline|on time|within budget|prevented|corrected|saved|passed|approved|launched|implemented|accuracy|zero errors)\b/i;
const REFLECTION_TERMS = /\b(learned|learning|now|since then|going forward|next time|changed|improved my|would apply|will apply|in future)\b/i;

export function coachInterviewAnswer({ answer = {}, question = '', evidence = [] } = {}) {
  const situation = clean(answer.situation);
  const task = clean(answer.task);
  const action = clean(answer.action);
  const result = clean(answer.result);
  const learning = clean(answer.learning);
  const actionOwnership = /\b(i|we|my|our)\b/i.test(action);
  const actionSpecificity = action.length >= 55 && ACTION_VERBS.test(action);
  const outcomeEvidence = result.length >= 18 && (OUTCOME_TERMS.test(result) || /\b\d+(?:\.\d+)?\s*(%|percent|days?|hours?|weeks?|months?|people|employees|accounts|records|clients|projects|shillings|kes)\b/i.test(result));
  const reflection = learning.length >= 25 && REFLECTION_TERMS.test(learning);
  const context = situation.length >= 18 && task.length >= 18;
  const checks = [
    { id: 'context', label: 'Clear context and responsibility', passed: context, guidance: 'Explain the situation and the responsibility you personally had.' },
    { id: 'ownership', label: 'Personal ownership is visible', passed: actionOwnership, guidance: 'Use accurate first-person language to distinguish your contribution from the team’s.' },
    { id: 'specific-action', label: 'Actions are specific', passed: actionSpecificity, guidance: 'Name the steps, tools, checks or decisions you actually used.' },
    { id: 'outcome', label: 'Outcome has supporting detail', passed: outcomeEvidence, guidance: 'Describe an observable result. Add a real figure only if you can substantiate it.' },
    { id: 'reflection', label: 'Learning is applied forward', passed: reflection, guidance: 'Explain what changed in your approach or how you would apply the lesson.' },
  ];
  const passed = checks.filter(item => item.passed).length;
  const suggestions = checks.filter(item => !item.passed).map(item => item.guidance);
  const evidenceTerms = evidence.map(item => clean(item?.text)).filter(Boolean);
  const hasEvidenceContext = evidenceTerms.length > 0;
  return {
    score: Math.round((passed / checks.length) * 100),
    checks,
    suggestions,
    evidenceContext: hasEvidenceContext ? 'CV evidence was available for this question. Check that your example genuinely reflects your own experience.' : 'No directly matched CV evidence was supplied for this question. Use a genuine example from work, study, volunteering or personal projects.',
    questionProvided: Boolean(clean(question)),
    note: 'This is a transparent writing-coach heuristic, not an AI judgement, fact-check, competency certification or prediction of hiring success.',
  };
}
