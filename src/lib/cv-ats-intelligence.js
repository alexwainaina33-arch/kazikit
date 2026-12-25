const text = value => typeof value === 'string' ? value.trim() : '';
const list = value => Array.isArray(value) ? value : [];
const KNOWN_SECTIONS = ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees'];
const SECTION_LABELS = {
  summary: 'Profile summary',
  experience: 'Work experience',
  education: 'Education',
  skills: 'Skills',
  certifications: 'Certifications',
  languages: 'Languages',
  achievements: 'Achievements and awards',
  referees: 'Referees',
};

function hasSectionContent(cv, id) {
  if (id === 'summary') return Boolean(text(cv.summary));
  if (id === 'experience') return list(cv.experience).some(item => text(item?.company) || text(item?.role) || text(item?.description));
  if (id === 'education') return list(cv.education).some(item => text(item?.school) || text(item?.degree));
  if (id === 'skills') return list(cv.skills).some(text);
  if (id === 'certifications') return list(cv.certifications).some(item => text(item?.title));
  if (id === 'languages') return list(cv.languages).some(item => text(item?.language));
  if (id === 'achievements') return list(cv.achievements).some(item => text(item?.text));
  if (id === 'referees') return Boolean(cv.refereesOnRequest) || list(cv.referees).some(item => text(item?.name) || text(item?.email) || text(item?.phone));
  return false;
}

export function analyseCvExportStructure(cv = {}) {
  const order = list(cv.sectionOrder);
  const hidden = new Set(list(cv.hiddenSections).filter(id => KNOWN_SECTIONS.includes(id)));
  const visible = order.filter(id => KNOWN_SECTIONS.includes(id) && !hidden.has(id));
  const experience = list(cv.experience).filter(item => text(item?.company) || text(item?.role) || text(item?.description));
  const skills = list(cv.skills).map(text).filter(Boolean);
  const summaryWords = text(cv.summary).split(/\\s+/).filter(Boolean).length;
  const completeExperience = experience.filter(item => text(item?.company) && text(item?.role));
  const describedExperience = completeExperience.filter(item => text(item?.description).split(/\\s+/).filter(Boolean).length >= 20);
  const malformedLinks = ['linkedin', 'website'].filter(key => {
    const value = text(cv[key]);
    return value && !/^(https?:\\/\\/)?([a-z0-9-]+\\.)+[a-z]{2,}([/:?#].*)?$/i.test(value);
  });
  const orderIsValid = order.length > 0 &&
    order.every(id => KNOWN_SECTIONS.includes(id)) &&
    new Set(order).size === order.length &&
    KNOWN_SECTIONS.every(id => order.includes(id));
  const checks = [
    {
      id: 'section-order', label: 'Recognised section order', points: 15,
      passed: orderIsValid,
      advice: 'Restore each recognised CV section once. Keep headings clear and use the section manager to arrange them.',
    },
    {
      id: 'essential-sections', label: 'Core sections visible', points: 20,
      passed: ['summary', 'experience', 'skills'].every(id => visible.includes(id)),
      advice: 'Keep Profile Summary, Work Experience and Skills visible when they contain relevant information.',
    },
    {
      id: 'structured-experience', label: 'Employer and role fields', points: 15,
      passed: experience.length > 0 && completeExperience.length === experience.length,
      advice: 'Give each work-history entry a clear employer and job title. Remove empty entries.',
    },
    {
      id: 'experience-detail', label: 'Readable experience detail', points: 15,
      passed: describedExperience.length > 0 && describedExperience.length === completeExperience.length,
      advice: 'Give each listed role a concise description of responsibilities and genuine results; aim for at least 20 words.',
    },
    {
      id: 'summary-length', label: 'Summary length', points: 10,
      passed: summaryWords >= 30 && summaryWords <= 100,
      advice: 'Keep the professional summary focused: aim for 30–100 words.',
    },
    {
      id: 'skills-structure', label: 'Individual skill entries', points: 10,
      passed: skills.length >= 3 && skills.every(skill => skill.length <= 60 && !/[;\\n]/.test(skill)),
      advice: 'Add at least three short, separate skill entries instead of long combined sentences.',
    },
    {
      id: 'contact', label: 'Readable contact details', points: 10,
      passed: Boolean(text(cv.full_name)) &&
        /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(text(cv.email)) &&
        text(cv.phone).replace(/\\D/g, '').length >= 9,
      advice: 'Keep your name, a valid email and a reachable phone number in the dedicated contact fields.',
    },
    {
      id: 'links', label: 'Professional links', points: 5,
      passed: malformedLinks.length === 0,
      advice: 'Check LinkedIn and portfolio links. Use a valid domain or full https:// URL.',
    },
  ];
  const score = checks.reduce((sum, check) => sum + (check.passed ? check.points : 0), 0);
  const warnings = [];
  if (text(cv.photo)) warnings.push('A profile photo is present. Consider exporting a no-photo version for applications that favour a simple text-first CV.');
  if (hidden.size) warnings.push(`Hidden sections: ${[...hidden].map(id => SECTION_LABELS[id]).join(', ')}. Check that no relevant information is hidden.`);
  if (malformedLinks.length) warnings.push(`Review these links: ${malformedLinks.join(', ')}.`);
  return {
    score,
    grade: score >= 85 ? 'Strong document structure' : score >= 65 ? 'Structure needs a few fixes' : 'Structure needs attention',
    checks,
    failed: checks.filter(check => !check.passed).sort((a, b) => b.points - a.points),
    warnings,
    visibleSections: visible,
  };
}
