const ACTION_VERBS = new Set([
  'achieved','analysed','analyzed','automated','built','coached','collaborated','created',
  'delivered','designed','developed','directed','drove','established','evaluated','expanded',
  'generated','implemented','improved','increased','introduced','launched','led','managed',
  'negotiated','optimised','optimized','organised','organized','reduced','resolved','saved',
  'streamlined','supervised','trained','transformed'
]);
const WEAK_STARTS = /^(?:responsible for|duties included|worked on|helped with|assisted with|involved in|tasked with)\b/i;
const FIRST_PERSON = /\b(?:i|my|me|we|our|us)\b/i;
const QUANTIFIED = /(?:\b\d+(?:[.,]\d+)?\s?%|\b\d+(?:[.,]\d+)?\s?(?:k|m|b|million|billion|thousand)?\b|[$£€]\s?\d|\b(?:KES|KSH|USD|EUR|GBP)\s?\d)/i;

const cleanLine = value => String(value || '').replace(/^\s*(?:[•▪◦*-]|\d+[.)])\s*/, '').trim();

function splitEvidenceLines(value) {
  const source = String(value || '').trim();
  if (!source) return [];
  const lines = source.split(/\r?\n+/).map(cleanLine).filter(Boolean);
  if (lines.length > 1) return lines;
  return source.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(cleanLine).filter(Boolean);
}

export function analyseExperienceEvidence(description = '') {
  const bullets = splitEvidenceLines(description).map((text, index) => {
    const firstWord = (text.match(/^([a-z]+)/i) || [])[1]?.toLowerCase() || '';
    const flags = [];
    if (text.length < 35) flags.push({ id: 'too-brief', label: 'Add useful detail', advice: 'Explain the action, scope or outcome so the reader understands the contribution.' });
    if (!ACTION_VERBS.has(firstWord)) flags.push({ id: 'action-verb', label: 'Lead with a clear action', advice: 'Start with the specific action you took, such as managed, built, analysed or delivered.' });
    if (!QUANTIFIED.test(text)) flags.push({ id: 'evidence', label: 'Consider adding evidence', advice: 'Where truthful and available, add scale or results: volume, time saved, value, percentage or quality improvement.' });
    if (WEAK_STARTS.test(text)) flags.push({ id: 'vague', label: 'Replace vague wording', advice: 'Describe what you personally did instead of listing a responsibility.' });
    if (FIRST_PERSON.test(text)) flags.push({ id: 'first-person', label: 'Use concise CV style', advice: 'Remove first-person wording and begin with the action verb.' });
    return { index, text, flags, strong: flags.length === 0 };
  });
  const totalFlags = bullets.reduce((sum, bullet) => sum + bullet.flags.length, 0);
  return {
    bulletCount: bullets.length,
    strongCount: bullets.filter(bullet => bullet.strong).length,
    totalFlags,
    bullets,
    grade: !bullets.length ? 'No evidence added' : totalFlags === 0 ? 'Clear evidence' : totalFlags <= bullets.length ? 'Good starting point' : 'Needs more detail',
  };
}
