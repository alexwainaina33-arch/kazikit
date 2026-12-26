function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function comparableLocation(value) {
  const location = normalize(value);
  if (!location || /^(anywhere|worldwide|global|remote|hybrid|on site|onsite|location not specified|not specified|unknown)$/.test(location)) return '';
  return location;
}

function employerIsKnown(value) {
  const employer = normalize(value);
  return Boolean(employer && !/^(employer not disclosed|confidential|stealth|unknown|not disclosed)$/.test(employer));
}

/**
 * Finds conservative cross-provider duplicate candidates without merging or
 * hiding any listing. Exact normalized role and employer are required.
 * Conflicting specific locations prevent a match; missing/general locations
 * are treated as unknown rather than proof of equivalence.
 */
export function findCrossSourceDuplicateCandidates(jobs = []) {
  const groups = new Map();
  for (const job of jobs) {
    if (!job || !job.id || !job.source || !normalize(job.title) || !employerIsKnown(job.company)) continue;
    const key = `${normalize(job.title)}::${normalize(job.company)}`;
    const group = groups.get(key) || [];
    group.push(job);
    groups.set(key, group);
  }

  const candidates = new Map();
  for (const group of groups.values()) {
    if (new Set(group.map(job => job.source)).size < 2) continue;
    for (const job of group) {
      const peers = group.filter(other => other.id !== job.id && other.source !== job.source);
      const compatible = peers.filter(other => {
        const left = comparableLocation(job.location);
        const right = comparableLocation(other.location);
        return !left || !right || left === right;
      });
      if (!compatible.length) continue;
      const sources = [...new Set([job.source, ...compatible.map(other => other.source)])].sort();
      candidates.set(job.id, {
        status: 'possible-cross-source-duplicate',
        confidence: 'candidate',
        sources,
        matchingIds: compatible.map(other => other.id),
        explanation: 'Another provider lists the same normalized role and employer. Compare the original listings; these may be separate openings.',
      });
    }
  }
  return candidates;
}
