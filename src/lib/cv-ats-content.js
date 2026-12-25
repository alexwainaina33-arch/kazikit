const text = value => typeof value === 'string' ? value.trim() : '';
const list = value => Array.isArray(value) ? value : [];
const experienceOf = cv => list(cv.experience).filter(item =>
  text(item?.company) || text(item?.role) || text(item?.description)
);
const ACTION_VERBS = /^(?:managed|led|prepared|analysed|analyzed|reconciled|developed|implemented|improved|reduced|increased|created|delivered|coordinated|maintained|automated|supported|reviewed|processed|designed|built|launched|trained|negotiated|forecast|audited|resolved|streamlined|administered|oversaw|achieved|introduced|generated|monitored|produced|organised|organized|supervised|conducted|completed|tracked|optimised|optimized)\b/i;

function startYear(value) {
  const years = [...text(value).matchAll(/\b(?:19|20)\d{2}\b/g)].map(match => Number(match[0]));
  return years.length ? years[0] : null;
}

export function analyseCvAtsContent(cv = {}) {
  const experience = experienceOf(cv);
  const descriptions = experience.map(item => text(item.description)).filter(Boolean);
  const datedRoles = experience
    .map(item => ({ year: startYear(item.duration), role: text(item.role) }))
    .filter(item => item.year !== null);
  const chronological = datedRoles.length < 2 ||
    datedRoles.every((item, index) => index === 0 || datedRoles[index - 1].year >= item.year);
  const actionLed = descriptions.filter(description =>
    description.split(/\n+/).map(line => line.trim().replace(/^[•*-]\s*/, '')).filter(Boolean)
      .some(line => ACTION_VERBS.test(line))
  ).length;
  const allDescriptionsActionLed = descriptions.length > 0 && actionLed === descriptions.length;
  const measurable = descriptions.some(description =>
    /(?:\b\d+(?:\.\d+)?\s?%|\b(?:KES|Ksh|USD|EUR|GBP)\s?[\d,]+|\b\d[\d,]*\+?\s?(?:clients|customers|employees|staff|branches|reports|transactions|days|hours|months|years)\b)/i.test(description)
  );
  const wordCounts = descriptions.map(description => description.split(/\s+/).filter(Boolean).length);
  const concise = wordCounts.length > 0 && wordCounts.every(count => count >= 15 && count <= 120);
  const contentText = [text(cv.summary), ...descriptions].join(' ');
  const firstPerson = /\b(?:I|me|my|mine|we|our|ours|us)\b/i.test(contentText);
  const skills = list(cv.skills).map(skill => text(skill).toLowerCase()).filter(Boolean);
  const duplicateSkills = [...new Set(skills.filter((skill, index) => skills.indexOf(skill) !== index))];
  const hasReviewableContent = Boolean(text(cv.summary) || experience.length || skills.length);\n  const simpleTemplate = ['modern', 'classic'].includes(text(cv.template || 'modern').toLowerCase());

  const checks = [
    {
      id: 'reverse-chronology', label: 'Reverse-chronological work history', points: 20,
      passed: datedRoles.length > 0 && chronological,
      advice: 'List your most recent role first. KaziKit checks years it can recognise in the date fields; review entries with missing or unclear dates manually.',
    },
    {
      id: 'action-led-evidence', label: 'Action-led experience statements', points: 20,
      passed: allDescriptionsActionLed,
      advice: 'Start each role description with clear action language such as Prepared, Managed, Reconciled or Improved. Keep every claim truthful.',
    },
    {
      id: 'measurable-evidence', label: 'Measurable results where available', points: 15,
      passed: measurable,
      advice: 'Where you can support it, add genuine scale or outcomes: amounts, percentages, volumes, time saved or service levels. Never invent figures.',
    },
    {
      id: 'description-length', label: 'Concise experience detail', points: 15,
      passed: concise,
      advice: 'Aim for 15–120 words per role description. Prefer focused, readable statements over one long paragraph.',
    },
    {
      id: 'first-person', label: 'Professional, direct wording', points: 10,
      passed: Boolean(contentText.trim()) && !firstPerson,
      advice: 'Remove first-person phrasing such as “I”, “my” and “we”. Lead with the work performed and the result.',
    },
    {
      id: 'duplicate-skills', label: 'No duplicate skill entries', points: 10,
      passed: skills.length > 0 && duplicateSkills.length === 0,
      advice: 'Remove repeated skills and keep one consistent spelling for each capability.',
    },
    {
      id: 'simple-template', label: 'Text-first CV template', points: 10,
      passed: hasReviewableContent && simpleTemplate,
      advice: 'For applications that rely on automated parsing, consider the Modern or Classic template instead of the more decorative Bold or Executive layouts.',
    },
  ];
  const score = checks.reduce((total, check) => total + (check.passed ? check.points : 0), 0);
  const warnings = [];
  if (datedRoles.length < experience.length) {
    warnings.push('Some work-history dates could not be interpreted as years. Check those dates and the order manually.');
  }
  if (duplicateSkills.length) warnings.push(`Repeated skills: ${duplicateSkills.join(', ')}.`);
  if (text(cv.photo)) warnings.push('A photo is included. Consider keeping a separate text-first version for systems or employers that do not request photos.');
  if (!simpleTemplate) warnings.push('The selected template uses more decorative styling; review the exported document before submitting.');
  return {
    score,
    grade: score >= 85 ? 'Strong content and format' : score >= 65 ? 'A few improvements recommended' : 'Several improvements recommended',
    checks,
    failed: checks.filter(check => !check.passed).sort((a, b) => b.points - a.points),
    warnings,
    datedRoleCount: datedRoles.length,
    duplicateSkills,
  };
}
