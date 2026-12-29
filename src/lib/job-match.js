const SHORT_TERMS = new Set(['c', 'c++', 'c#', 'r', 'go', 'ai', 'ui', 'ux', 'qa', 'hr', 'bi', 'ml', 'it']);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeTerm(text, term) {
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}(?=$|[^a-z0-9])`, 'i');
  return pattern.test(text);
}

export function findCvSkillMatches(job, cvSkills = []) {
  const titleAndTags = [job?.title, job?.category, ...(job?.tags || [])].join(' ').toLocaleLowerCase();
  const fullText = [titleAndTags, job?.location, job?.description].join(' ').toLocaleLowerCase();
  const unique = [...new Set((Array.isArray(cvSkills) ? cvSkills : [])
    .map(skill => String(skill ?? '').trim())
    .filter(Boolean))];
  return unique.filter(skill => {
    const term = skill.toLocaleLowerCase();
    if (term.length < 2) return false;
    if (SHORT_TERMS.has(term)) return containsWholeTerm(titleAndTags, term);
    return containsWholeTerm(fullText, term);
  });
}
