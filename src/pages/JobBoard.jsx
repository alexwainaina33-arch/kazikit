import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { pb } from '../api/pocketbase'
import { writeApplicationIntelligence } from '../lib/application-intelligence';
import { fetchAllPages } from '../lib/dashboard-intelligence.js';
import { findExistingOpportunityApplication } from '../lib/opportunity-application-match.js';
import toast from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  JOBICY_API, REMOTE_OK_API, combineJobFeeds, filterRemoteJobs, getJobCacheExpiry, getJobCategories,
  getJobTypes, classifyWorkplace, getJobSources, scoreJobSearchRelevance,
} from '../lib/job-board';
import { findCvSkillMatches } from '../lib/job-match';
import { loadCandidateProfile } from '../lib/candidate-profile.js';
import { createOpportunityIdentity } from '../lib/opportunity-identity.js';
import { normalizeHimalayasJobs } from '../lib/himalayas';
import { createJobAlert, getJobAlertStorageKey, getJobAlertSeenStorageKey, getNewJobAlertMatches } from '../lib/job-alerts';
import { analyzeJobSafety } from '../lib/job-safety';
import { scoreJobListing, checkJobCountryEligibility } from '../lib/job-intelligence';
import { createInterviewJobPrefill } from '../lib/interview-prefill';
import { analyzeJobSalary } from '../lib/salary-intelligence';
import { findCrossSourceDuplicateCandidates } from '../lib/job-deduplication';
import { getVacancyEvidence } from '../lib/vacancy-evidence';

const CACHE_KEY = 'kazikit:job-board:multi-source:v2';
const panel = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 17 };
const control = { width: '100%', minWidth: 0, padding: '10px 11px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', font: 'inherit' };

function readCache() {
  try {
    const value = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
    if (value && Number(value.expiresAt) > Date.now() && Array.isArray(value.jobs)) return value;
  } catch { /* Ignore an unavailable or malformed browser cache. */ }
  return null;
}

function readSavedJobIds(userId) {
  try {
    const value = JSON.parse(window.localStorage.getItem('kazikit:saved-jobs:' + userId) || '[]');
    return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}

function readSavedJobAlert(userId) {
  try {
    const value = JSON.parse(window.localStorage.getItem(getJobAlertStorageKey(userId)) || 'null');
    return value && typeof value === 'object' && value.filters && typeof value.filters === 'object' ? value : null;
  } catch { return null; }
}

function formatDate(value) {
  if (!value) return 'Date not supplied';
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function JobBoard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState(() => readCache()?.jobs || []);
  const [savedOnly, setSavedOnly] = useState(() => searchParams.get('saved') === '1');
  const accountId = user?.id || 'guest';
  const [savedIdsState, setSavedIdsState] = useState(() => ({ userId: accountId, ids: readSavedJobIds(accountId) }));
  // Resolve account-scoped browser data during render. Auth restoration can
  // change accountId after mount; never briefly show another account's saves.
  const savedIds = savedIdsState.userId === accountId ? savedIdsState.ids : readSavedJobIds(accountId);
  const [trackedIds, setTrackedIds] = useState([]);
  const [trackingId, setTrackingId] = useState(null);
  const [loading, setLoading] = useState(() => !readCache());
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(() => readCache()?.fetchedAt || null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('all');
  const [type, setType] = useState('all');
  const [source, setSource] = useState('all');
  const [workplace, setWorkplace] = useState('all');
  const [countryCheck, setCountryCheck] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [cvSkills, setCvSkills] = useState([]);
  const [jobAlertState, setJobAlertState] = useState(() => ({ userId: accountId, value: readSavedJobAlert(accountId) }));
  const jobAlert = jobAlertState.userId === accountId ? jobAlertState.value : readSavedJobAlert(accountId);
  const [newAlertMatches, setNewAlertMatches] = useState(0);

  const loadJobs = useCallback(async (force = false) => {
    const cached = readCache();
    if (!force && cached) {
      setJobs(cached.jobs);
      setLastUpdated(cached.fetchedAt);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        ...[JOBICY_API, REMOTE_OK_API].map(async url => {
          const response = await fetch(url, { headers: { Accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        }),
        (async () => {
          const response = await fetch('/api/himalayas', { headers: { Accept: 'application/json' } });
          if (!response.ok) throw new Error(`Himalayas proxy HTTP ${response.status}`);
          return response.json();
        })(),
      ]);
      const jobicyPayload = results[0].status === 'fulfilled' ? results[0].value : null;
      const remoteOkPayload = results[1].status === 'fulfilled' ? results[1].value : null;
      const himalayasPayload = results[2].status === 'fulfilled' ? results[2].value : null;
      const normalized = [
        ...combineJobFeeds(jobicyPayload, remoteOkPayload),
        ...normalizeHimalayasJobs(himalayasPayload),
      ];
      const deduplicated = [...new Map(normalized.map(job => [job.id, job])).values()];
      const sourceFailures = results.filter(result => result.status === 'rejected').length;
      const partialProviderFailures = himalayasPayload?.partial ? 1 : 0;
      if (!deduplicated.length) throw new Error('All job sources are unavailable or returned no usable listings.');
      if (sourceFailures + partialProviderFailures) setError(`${sourceFailures + partialProviderFailures} job source request(s) temporarily unavailable; showing listings from the source(s) that responded.`);
      const fetchedAt = new Date().toISOString();
      const checkedJobs = deduplicated.map(job => ({ ...createOpportunityIdentity(job), sourceCheckedAt: fetchedAt }));
      const cache = { jobs: checkedJobs, fetchedAt, expiresAt: getJobCacheExpiry() };
      try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* Continue without persistent cache. */ }
      setJobs(checkedJobs);
      setLastUpdated(fetchedAt);
      try {
        const alertKey = getJobAlertStorageKey(user?.id);
        const seenKey = getJobAlertSeenStorageKey(user?.id);
        const savedAlert = JSON.parse(window.localStorage.getItem(alertKey) || 'null');
        if (savedAlert) {
          const seenIds = JSON.parse(window.localStorage.getItem(seenKey) || '[]');
          const newlyMatched = getNewJobAlertMatches(checkedJobs, savedAlert, seenIds);
          const allSeen = [...new Set([...(Array.isArray(seenIds) ? seenIds : []), ...checkedJobs.map(job => job.id)])];
          window.localStorage.setItem(seenKey, JSON.stringify(allSeen));
          setNewAlertMatches(newlyMatched.length);
          if (newlyMatched.length) toast.success(`${newlyMatched.length} new job match${newlyMatched.length === 1 ? '' : 'es'} for your saved alert`);
        }
      } catch { /* Feed results remain available if local alert storage is unavailable. */ }
    } catch (err) {
      setError(err.message || 'Could not load jobs right now.');
      // Keep any previously loaded listings visible when refresh fails.
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { Promise.resolve().then(() => loadJobs()); }, [loadJobs]);

  useEffect(() => {
    let active = true;
    loadCandidateProfile(pb.collection('kk_cvs'), user.id).then(record => {
      if (active) setCvSkills(Array.isArray(record.skills) ? record.skills : []);
    }).catch(error => { if (active) { setCvSkills([]); toast.error(error.message || 'Could not load your candidate profile.'); } });
    return () => { active = false; };
  }, [user.id]);

  const categories = useMemo(() => getJobCategories(jobs), [jobs]);
  const types = useMemo(() => getJobTypes(jobs), [jobs]);
  const sources = useMemo(() => getJobSources(jobs), [jobs]);
  const duplicateCandidates = useMemo(() => findCrossSourceDuplicateCandidates(jobs), [jobs]);
  const filtered = useMemo(() => {
    const matches = filterRemoteJobs(jobs, { search, category, location, type, source, workplace })
      .filter(job => !savedOnly || savedIds.includes(job.id))
      .map(job => ({ ...job, vacancyInfo: getVacancyEvidence(job), duplicateInfo: duplicateCandidates.get(job.id) || null, workplaceInfo: classifyWorkplace(job), countryInfo: checkJobCountryEligibility(job, countryCheck), salaryInfo: analyzeJobSalary(job.salary), matchedSkills: findCvSkillMatches(job, cvSkills), intelligence: scoreJobListing(job) }));
    if (sortBy === 'relevance') matches.sort((a, b) => scoreJobSearchRelevance(b, search) - scoreJobSearchRelevance(a, search) || String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
    else if (sortBy === 'cv-match') matches.sort((a, b) => b.matchedSkills.length - a.matchedSkills.length || String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
    return matches;
  }, [jobs, search, category, location, type, source, workplace, countryCheck, savedOnly, savedIds, cvSkills, sortBy]);
  const canRefresh = !readCache();

  function saveCurrentJobAlert() {
    const alert = createJobAlert({ search, category, location, type });
    try {
      const matchingIds = filterRemoteJobs(jobs, alert.filters).map(job => job.id);
      window.localStorage.setItem(getJobAlertStorageKey(user?.id), JSON.stringify(alert));
      window.localStorage.setItem(getJobAlertSeenStorageKey(user?.id), JSON.stringify(matchingIds));
      setJobAlertState({ userId: accountId, value: alert });
      setNewAlertMatches(0);
      toast.success('Job alert saved on this device. New matches will appear when you refresh the feed.');
    } catch {
      toast.error('Could not save this job alert on this device');
    }
  }

  function removeJobAlert() {
    try {
      window.localStorage.removeItem(getJobAlertStorageKey(user?.id));
      window.localStorage.removeItem(getJobAlertSeenStorageKey(user?.id));
    } catch { /* Keep the page usable if browser storage is unavailable. */ }
    setJobAlertState({ userId: accountId, value: null });
    setNewAlertMatches(0);
    toast('Saved job alert removed');
  }

  function toggleSaved(jobId) {
    const next = savedIds.includes(jobId) ? savedIds.filter(id => id !== jobId) : [...savedIds, jobId];
    try {
      window.localStorage.setItem('kazikit:saved-jobs:' + accountId, JSON.stringify(next));
      setSavedIdsState({ userId: accountId, ids: next });
    } catch { toast.error('Could not save this job on this device'); }
  }

  async function trackApplication(job) {
    if (!user?.id || trackingId) return;
    setTrackingId(job.id);
    try {
      const existing = await fetchAllPages((page, perPage) => pb.collection('kk_applications')
        .getList(page, perPage, { filter: `user = "${user.id}"`, fields: 'id,company,role,notes' }));
      const alreadyTracked = findExistingOpportunityApplication(existing, job);
      if (alreadyTracked) {
        setTrackedIds(current => current.includes(job.id) ? current : [...current, job.id]);
        toast('This job is already in your application tracker');
        return;
      }
      await pb.collection('kk_applications').create({ company: job.company, role: job.title, applied_date: new Date().toISOString().slice(0, 10), status: 'applied', salary_offered: '', contact_name: '', contact_phone: '', next_action: 'Review the application and plan a follow-up', notes: writeApplicationIntelligence({ notes: `Job listing saved from ${job.source}: ${job.url}`, job_url: job.url, job_description: job.description, job_source: job.source, opportunity_id: job.opportunityId, canonical_job_url: job.canonicalUrl }), user: user.id });
      setTrackedIds(current => [...current, job.id]);
      toast.success('Added to your application tracker');
    } catch {
      toast.error('Could not add this job. Open Applications and log it there instead.');
    } finally { setTrackingId(null); }
  }

  function draftCoverLetter(job) {
    try {
      window.sessionStorage.setItem('kazikit:cover-letter-job', JSON.stringify({
        title: job.title, company: job.company, description: job.description,
      }));
      navigate('/cover-letter');
    } catch {
      toast.error('Could not pass this job description to Cover Letter AI');
    }
  }

  function prepareInterview(job) {
    try {
      window.sessionStorage.setItem('kazikit:interview-job', JSON.stringify(createInterviewJobPrefill(job)));
      navigate('/interview');
    } catch {
      toast.error('Could not pass this job description to Interview Prep');
    }
  }

  function tailorCv(job) {
    try {
      window.sessionStorage.setItem('kazikit:cv-target-job', JSON.stringify({
        title: job.title, company: job.company, description: job.description,
        url: job.url, source: job.source,
      }));
      navigate('/cv');
    } catch {
      toast.error('Could not pass this job description to CV Builder');
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div><div className="page-title">Find remote jobs</div><p className="page-sub">Explore live listings from a named job platform, check location eligibility and apply on the original listing.</p></div>
        <button className="btn-outline" disabled={loading || !canRefresh} onClick={() => loadJobs(true)} title={canRefresh ? 'Fetch latest listings' : 'Listings refresh automatically every one hour'} style={{ padding: '9px 12px', fontSize: 12 }}>↻ {loading ? 'Loading…' : canRefresh ? 'Refresh jobs' : 'Refresh available in 1 hour'}</button>
      </div>

      <section style={{ ...panel, marginBottom: 15 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <div><strong style={{ fontSize: 14 }}>Job search</strong><div style={{ color: 'var(--text3)', fontSize: 11, marginTop: 3 }}>Search title, company, description and skills.</div></div>
          <span className="badge badge-green">Live sources · Jobicy + Remote OK + Himalayas</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}><button type="button" className={savedOnly ? 'btn-primary' : 'btn-outline'} aria-pressed={savedOnly} onClick={() => { const next = !savedOnly; setSavedOnly(next); const params = new URLSearchParams(searchParams); if (next) params.set('saved', '1'); else params.delete('saved'); setSearchParams(params, { replace: true }); }} style={{ padding: '7px 10px', fontSize: 11 }}>★ Saved jobs ({savedIds.length})</button><span style={{ fontSize: 11, color: 'var(--text3)' }}>Save interesting roles and keep them for later.</span></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button type="button" className="btn-outline" onClick={saveCurrentJobAlert} style={{ padding: '7px 10px', fontSize: 11 }}>♧ {jobAlert ? 'Update job alert' : 'Create job alert from these filters'}</button>
          {jobAlert && <><span className="badge badge-green">Alert active on this device</span><button type="button" className="btn-outline" onClick={removeJobAlert} style={{ padding: '6px 9px', fontSize: 10 }}>Remove alert</button></>}
        </div>
        {jobAlert && <div role="status" aria-live="polite" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '9px 11px', marginBottom: 10, background: 'var(--surface2)', fontSize: 11, color: 'var(--text2)' }}>
          <strong>Saved alert:</strong> {[jobAlert.filters.search || 'Any keyword', jobAlert.filters.category === 'all' ? 'All categories' : jobAlert.filters.category, jobAlert.filters.location === 'kenya' ? 'Kenya-eligible' : jobAlert.filters.location === 'worldwide' ? 'Worldwide' : 'All locations', jobAlert.filters.type === 'all' ? 'Any work type' : jobAlert.filters.type].join(' · ')}.
          {newAlertMatches > 0 ? <strong> {newAlertMatches} new matching listing{newAlertMatches === 1 ? '' : 's'} found on the last feed check.</strong> : ' No new matching listings on the last feed check.'}
          <span> Checks run when you open Find Jobs or refresh the feed; this is not an email or background push alert.</span>
        </div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 9 }}>
          <input aria-label="Search jobs" style={control} placeholder="e.g. accountant, Excel, developer…" value={search} onChange={event => setSearch(event.target.value)} />
          <input aria-label="Check eligibility in your country" style={control} placeholder="Check country, e.g. Kenya, Canada…" value={countryCheck} onChange={event => setCountryCheck(event.target.value)} />
          <select aria-label="Filter by location eligibility" style={control} value={location} onChange={event => setLocation(event.target.value)}><option value="all">All countries and regions (check eligibility)</option><option value="kenya">Kenya / Africa / EMEA / worldwide — check restrictions</option><option value="worldwide">Worldwide / anywhere only</option></select>
          <select aria-label="Filter by job category" style={control} value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select>
          <select aria-label="Filter by employment type" style={control} value={type} onChange={event => setType(event.target.value)}><option value="all">All employment types</option>{types.map(item => <option key={item} value={item.toLocaleLowerCase()}>{item}</option>)}</select><select aria-label="Filter by work arrangement" style={control} value={workplace} onChange={event => setWorkplace(event.target.value)}><option value="all">All work arrangements</option><option value="remote">Explicitly remote</option><option value="hybrid">Explicitly hybrid</option><option value="on-site">Explicitly on-site</option><option value="mixed">Conflicting work-mode details</option><option value="unspecified">Work mode not specified</option></select><select aria-label="Filter by job source" style={control} value={source} onChange={event => setSource(event.target.value)}><option value="all">All job sources</option>{sources.map(item => <option key={item} value={item}>{item}</option>)}</select><select aria-label="Sort job listings" style={control} value={sortBy} onChange={event => setSortBy(event.target.value)}><option value="newest">Newest first</option><option value="relevance" disabled={!search.trim()}>Best match for search</option><option value="cv-match" disabled={!cvSkills.length}>Most of your skills mentioned</option></select>
        </div>
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', color: 'var(--text3)', fontSize: 11 }}><span>{filtered.length} matching listings from {jobs.length} retrieved</span>{cvSkills.length ? <span>CV keyword overlap uses {cvSkills.length} saved skills; it is not an ATS score</span> : <a href="/cv" style={{ color: "var(--green)" }}>Add skills to your CV for match insights ↗</a>}<span>{lastUpdated ? `Updated ${new Date(lastUpdated).toLocaleString()}` : 'Waiting for source'}</span></div>
      </section>

      {error && <div role="alert" className="card" style={{ padding: 14, marginBottom: 12, borderColor: 'var(--ochre)' }}><strong>Job feed temporarily unavailable.</strong><p style={{ fontSize: 12, color: 'var(--text2)', margin: '5px 0 0' }}>{error} {jobs.length ? 'Showing previously saved listings where available.' : 'You can still visit the source platform directly.'}</p></div>}
      {loading && !jobs.length ? <div className="card" style={{ padding: 28, textAlign: 'center' }}>Loading job listings…</div> : !filtered.length ? <div className="card" style={{ padding: 28, textAlign: 'center' }}><strong>No matching listings found.</strong><p style={{ color: 'var(--text2)', fontSize: 12, margin: '7px 0 12px' }}>Try a broader keyword or change the location filter. Availability depends on the source.</p><button className="btn-outline" onClick={() => { setSearch(''); setCategory('all'); setLocation('all'); setType('all'); setSource('all'); setWorkplace('all'); setCountryCheck(''); }}>Clear filters</button></div> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,310px),1fr))', gap: 12 }}>
          {filtered.map(job => <article key={job.id} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 9, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><span className="badge badge-gray">{job.category}</span><span style={{ color: 'var(--text3)', fontSize: 10 }}>{formatDate(job.publishedAt)}</span></div>
            <div><h2 style={{ fontSize: 16, lineHeight: 1.35, margin: '0 0 4px', overflowWrap: 'anywhere' }}>{job.title}</h2><div style={{ fontSize: 13, fontWeight: 650, color: 'var(--text2)' }}>{job.company}</div></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}><span className="badge badge-blue">{job.jobType}</span><span className="badge badge-gray">{job.location}</span><span className="badge badge-blue" title={job.intelligence.eligibility.detail}>{job.intelligence.eligibility.label}</span>{countryCheck.trim() && <span className="badge badge-blue" title={job.countryInfo.detail}>{job.countryInfo.label}</span>}<span className="badge badge-gray" title="Inferred only from explicit wording in the listing; not independently confirmed">{job.workplaceInfo.label}</span><span className="badge badge-gray" title={job.intelligence.explanation}>{job.intelligence.band} · {job.intelligence.score}/100</span><span className="badge badge-gray">{job.intelligence.freshness.label}</span>{cvSkills.length > 0 && <span className="badge badge-blue">{job.matchedSkills.length} of your skills mentioned</span>}{job.verified && <span className="badge badge-green">Provider marked verified</span>}{job.duplicateInfo && <span className="badge badge-gray" title={job.duplicateInfo.explanation}>Possible listing on {job.duplicateInfo.sources.filter(item => item !== job.source).join(', ')}</span>}<span className="badge badge-gray" title={job.vacancyInfo.explanation}>Source checked {job.vacancyInfo.sourceCheckedAt ? formatDate(job.vacancyInfo.sourceCheckedAt) : 'date unavailable'}</span>{job.vacancyInfo.expiryDate && <span className={job.vacancyInfo.expiryStatus === 'advertised-expiry-passed' ? 'badge badge-red' : 'badge badge-gray'} title={job.vacancyInfo.explanation}>{job.vacancyInfo.expiryStatus === 'advertised-expiry-passed' ? 'Advertised expiry passed' : job.vacancyInfo.expiryStatus === 'advertised-expiry-soon' ? 'Advertised expiry soon' : `Advertised expiry ${formatDate(job.vacancyInfo.expiryDate)}`}</span>}{job.salary && <span className="badge badge-green" title={job.salaryInfo.explanation}>Advertised: {job.salary}</span>}{job.salaryInfo.annualized && <span className="badge badge-green" title={job.salaryInfo.explanation}>{job.salaryInfo.annualized.label}</span>}</div>
            <p style={{ color: 'var(--text2)', fontSize: 12, lineHeight: 1.55, margin: 0, flex: 1 }}>{job.description.slice(0, 230)}{job.description.length > 230 ? '…' : ''}</p>
            {analyzeJobSafety(job).map(warning => <div key={warning.code} role="note" aria-label={warning.title} style={{ border: '1px solid var(--ochre)', borderRadius: 7, padding: '9px 10px', background: 'var(--surface2)' }}>
              <strong style={{ display: 'block', fontSize: 11, color: 'var(--ochre)' }}>⚠ {warning.title}</strong>
              <span style={{ display: 'block', marginTop: 4, fontSize: 10, lineHeight: 1.5, color: 'var(--text2)' }}>{warning.detail}</span>
            </div>)}
            {job.tags.length > 0 && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{job.tags.slice(0, 5).map(tag => <span key={tag} style={{ padding: '3px 7px', borderRadius: 5, background: 'var(--surface2)', color: 'var(--text3)', fontSize: 10 }}>{tag}</span>)}</div>}{job.timezoneRestrictions?.length > 0 && <div style={{ fontSize: 10, color: 'var(--text3)' }}>Accepted UTC offsets: {job.timezoneRestrictions.map(offset => `${offset >= 0 ? '+' : ''}${offset}`).join(', ')}</div>}{job.matchedSkills.length > 0 && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}><span style={{ fontSize: 10, color: 'var(--text3)' }}>Your CV skills mentioned:</span>{job.matchedSkills.slice(0, 5).map(skill => <span key={skill} className="badge badge-green">{skill}</span>)}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 7, flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 2 }}><span style={{ color: 'var(--text3)', fontSize: 10 }}>Source: {job.source}</span><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button type="button" className="btn-outline" aria-pressed={savedIds.includes(job.id)} onClick={() => toggleSaved(job.id)} style={{ padding: '7px 9px', fontSize: 10 }}>{savedIds.includes(job.id) ? '★ Saved' : '☆ Save'}</button><button type="button" className="btn-outline" onClick={() => tailorCv(job)} style={{ padding: '7px 9px', fontSize: 10 }}>Tailor CV</button><button type="button" className="btn-outline" onClick={() => draftCoverLetter(job)} style={{ padding: '7px 9px', fontSize: 10 }}>Cover letter</button><button type="button" className="btn-outline" onClick={() => prepareInterview(job)} style={{ padding: '7px 9px', fontSize: 10 }}>Prepare interview</button><a href={job.url} target="_blank" rel="noopener noreferrer" className="btn-primary" style={{ textDecoration: 'none', padding: '8px 11px', fontSize: 11 }}>View & apply ↗</a></div></div><button type="button" disabled={trackedIds.includes(job.id) || trackingId === job.id} onClick={() => trackApplication(job)} className="btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '7px 9px', fontSize: 11 }}>{trackedIds.includes(job.id) ? '✓ In your application tracker' : trackingId === job.id ? 'Adding…' : 'I applied — add to tracker'}</button>
          </article>)}
        </div>
      )}
      <section style={{ ...panel, marginTop: 16 }}>
        <strong style={{ fontSize: 13 }}>About this job feed</strong>
        <p style={{ color: 'var(--text2)', fontSize: 11, lineHeight: 1.6, margin: '6px 0' }}>Listings are supplied by Jobicy, Remote OK and Himalayas. Each card names its provider and links to that provider’s original listing. Himalayas roles are fetched through KaziKit’s server-side endpoint so provider credentials, if configured, never reach the browser. Jobicy’s public feed covers recent remote vacancies and can be delayed by a few hours; KaziKit refreshes no more than once per hour. Confirm the vacancy is still open and accepts applicants in your country before applying. The default search includes all countries and regions; use the location filters to narrow it. A worldwide label is not a guarantee of eligibility. KaziKit’s listing information score summarises visible detail and freshness; it is not an employer verification, vacancy guarantee or candidate suitability score. CV skill overlap only identifies words found in the listing; it does not prove that you meet the job requirements.</p>
        <a href="https://jobicy.com/" target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>Browse Jobicy ↗</a><span> · </span><a href="https://remoteok.com/" target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>Remote OK ↗</a><span> · </span><a href="https://himalayas.app/" target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>Browse Himalayas ↗</a>
      </section>
    </div>
  );
}
