const STOP = new Set(['the','and','for','with','from','that','this','you','your','our','are','was','were','will','have','has','had','into','their','they','them','who','what','when','where','how','can','may','must','should','would','could','a','an','to','of','in','on','at','by','as','or','be','is','it','we','i','he','she','his','her','its','not','but','if','than','then','also','all','any','more','most','such','per','via','etc','job','role','work','working','candidate','applicant','position','required','requirements','responsibilities','ability','able','knowledge','experience','skills','skill']);
const clean = value => typeof value === 'string' ? value.trim() : '';
const tokens = value => [...new Set((clean(value).toLowerCase().match(/[a-z][a-z+#.-]{1,}/g) || []).filter(word => word.length > 2 && !STOP.has(word)))];
const CUES = /\b(?:required|must have|essential|mandatory|preferred|desirable|nice to have|proficient|proficiency|familiar with|knowledge of|experience with|experience in|skilled in|certification|qualification|degree in)\b/i;

export function analyseCvTailoring(cv = {}, jobDescription = '') {
  const description = clean(jobDescription).slice(0, 12000);
  const cvText = [clean(cv.job_title), clean(cv.summary), ...(Array.isArray(cv.skills) ? cv.skills : []), ...(Array.isArray(cv.experience) ? cv.experience.flatMap(item => [item?.role, item?.description]) : []), ...(Array.isArray(cv.education) ? cv.education.flatMap(item => [item?.degree, item?.school]) : []), ...(Array.isArray(cv.certifications) ? cv.certifications.map(item => item?.title) : [])].map(clean).join(' ');
  const cvTokens = new Set(tokens(cvText));
  const sentences = description.split(/[.!?;\\n]+/).map(sentence => sentence.trim()).filter(sentence => sentence.length >= 12 && CUES.test(sentence));
  const seen = new Set();
  const requirements = sentences.slice(0, 40).map(sentence => {
    const terms = tokens(sentence);
    const key = terms.join(' ');
    if (terms.length < 2 || seen.has(key)) return null;
    seen.add(key);
    const matchedTerms = terms.filter(term => cvTokens.has(term));
    const status = matchedTerms.length >= Math.max(2, Math.ceil(terms.length * 0.5)) ? 'matched' : 'missing';
    const priority = /\\b(?:required|must have|essential|mandatory)\\b/i.test(sentence) ? 'Required' : /\\b(?:preferred|desirable|nice to have)\\b/i.test(sentence) ? 'Preferred' : 'Mentioned';
    return { id: key.slice(0, 100), text: sentence.slice(0, 260), priority, status, matchedTerms, termCount: terms.length };
  }).filter(Boolean).slice(0, 12);
  return {
    requirements,
    requiredMissing: requirements.filter(item => item.priority === 'Required' && item.status === 'missing').length,
    matchedCount: requirements.filter(item => item.status === 'matched').length,
    source: 'job-description text supplied by the candidate',
  };
}
