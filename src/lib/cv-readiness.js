const WORDS = new Set(['the','and','for','with','from','that','this','you','your','our','are','was','were','will','have','has','had','into','their','they','them','who','what','when','where','how','can','may','must','should','would','could','a','an','to','of','in','on','at','by','as','or','be','is','it','we','i','he','she','his','her','its','not','but','if','than','then','also','all','any','more','most','such','per','via','etc','job','role','work','working','candidate','applicant','position','required','requirements']);

const textOf = value => typeof value === 'string' ? value.trim() : '';
const listOf = value => Array.isArray(value) ? value : [];
const SHORT_TERMS = new Set(['ai', 'bi', 'c#', 'c++', 'hr', 'ml', 'qa', 'ui', 'ux']);
const extractTerms = value => (textOf(value).toLowerCase().match(/[a-z][a-z+#.-]{1,}/g) || [])
  .filter(term => term.length >= 3 || SHORT_TERMS.has(term));

function hasNumber(text) {
  return /(?:\b\d+\b|%|KES\s?\d|Ksh\s?\d|\$\s?\d)/i.test(text);
}

export function analyseCvReadiness(cv = {}, jobDescription = '') {
  const experience = listOf(cv.experience).filter(item =>
    textOf(item?.company) || textOf(item?.role) || textOf(item?.description)
  );
  const education = listOf(cv.education).filter(item =>
    textOf(item?.school) || textOf(item?.degree)
  );
  const skills = [...new Set(listOf(cv.skills).map(textOf).filter(Boolean))];
  const certifications = listOf(cv.certifications).filter(item => textOf(item?.title));
  const achievements = listOf(cv.achievements).filter(item => textOf(item?.text));
  const hasCvContent = Boolean(
    textOf(cv.full_name) || textOf(cv.job_title) || textOf(cv.email) || textOf(cv.phone) ||
    textOf(cv.summary) || experience.length || education.length || skills.length ||
    certifications.length || achievements.length
  );

  const checks = [
    { id: 'name', label: 'Full name', points: 5, passed: Boolean(textOf(cv.full_name)), advice: 'Add your full name so employers can identify your CV.' },
    { id: 'email', label: 'Email address', points: 5, passed: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(textOf(cv.email)), advice: 'Add a valid professional email address.' },
    { id: 'phone', label: 'Phone number', points: 5, passed: textOf(cv.phone).replace(/\D/g, '').length >= 9, advice: 'Add a reachable phone number, including your country code.' },
    { id: 'location', label: 'Location', points: 5, passed: Boolean(textOf(cv.location)), advice: 'Add your town or city and country.' },
    { id: 'title', label: 'Target professional title', points: 5, passed: Boolean(textOf(cv.job_title)), advice: 'Add the professional title that best matches the roles you are targeting.' },
    { id: 'summary', label: 'Professional summary', points: 10, passed: textOf(cv.summary).length >= 80 && textOf(cv.summary).length <= 650, advice: 'Write an 80–650 character summary describing your experience, strengths and target contribution.' },
    { id: 'experience', label: 'Work experience', points: 10, passed: experience.some(item => textOf(item.role) && textOf(item.company) && textOf(item.description).length >= 40), advice: 'Add at least one role with an employer, job title and a meaningful description.' },
    { id: 'evidence', label: 'Evidence of results', points: 15, passed: experience.some(item => hasNumber(textOf(item.description))), advice: 'Where accurate, include measurable outcomes such as amounts, percentages, volumes or time saved. Never invent figures.' },
    { id: 'skills', label: 'Relevant skills', points: 10, passed: skills.length >= 5, advice: 'List at least five specific skills that you can confidently demonstrate.' },
    { id: 'education', label: 'Education', points: 10, passed: education.some(item => textOf(item.school) && textOf(item.degree)), advice: 'Add your education, qualification or relevant training with its institution.' },
    { id: 'supporting', label: 'Supporting evidence', points: 10, passed: certifications.length + achievements.length > 0, advice: 'Add relevant certifications, professional training or genuine achievements where applicable.' },
    { id: 'links', label: 'Professional profile', points: 5, passed: Boolean(textOf(cv.linkedin) || textOf(cv.website)), advice: 'Add a LinkedIn profile or professional portfolio link if you have one.' },
    { id: 'sections', label: 'Useful section visibility', points: 5, passed: hasCvContent && (listOf(cv.hiddenSections).length < 6), advice: 'Review hidden sections and show the information that strengthens your application.' },
  ];

  const score = checks.reduce((total, check) => total + (check.passed ? check.points : 0), 0);
  const missing = checks.filter(check => !check.passed).sort((a, b) => b.points - a.points);
  const cvText = [
    cv.job_title, cv.summary, ...skills,
    ...experience.flatMap(item => [item.role, item.company, item.description]),
    ...education.flatMap(item => [item.degree, item.school]),
    ...certifications.map(item => item.title),
  ].map(textOf).join(' ').toLowerCase();

  const stopWords = WORDS;
  const keywords = [...new Set(extractTerms(jobDescription)
    .filter(word => !stopWords.has(word) && !/^\d+$/.test(word)))].slice(0, 80);
  const cvWords = new Set(extractTerms(cvText));
  const matchedKeywords = keywords.filter(word => cvWords.has(word));
  const keywordMatch = keywords.length ? Math.round(matchedKeywords.length / keywords.length * 100) : null;

  return {
    score,
    checks,
    missing,
    grade: score >= 85 ? 'Strong foundation' : score >= 65 ? 'Developing CV' : score >= 40 ? 'Needs improvement' : 'Start with the essentials',
    keywordMatch,
    matchedKeywords,
    missingKeywords: keywords.filter(word => !matchedKeywords.includes(word)),
    keywordCount: keywords.length,
  };
}
