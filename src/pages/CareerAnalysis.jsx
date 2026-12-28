import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { analyseCareerFit, extractJobRequirements } from '../../lib/career-intelligence/cover-letter.js'
import { loadCandidateProfile } from '../lib/candidate-profile.js'
import { createInterviewJobPrefill } from '../lib/interview-prefill.js'
import { normalizeSavedCareerAnalyses } from '../lib/saved-career-analyses.js'

const panel = { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:18 }
const field = { width:'100%', border:'1px solid var(--border)', borderRadius:8, padding:11, background:'var(--surface)', color:'var(--text)', font:'inherit', fontSize:14, boxSizing:'border-box' }
const primary = { border:0, borderRadius:8, padding:'10px 15px', background:'var(--green)', color:'#fff', fontWeight:700, cursor:'pointer', font:'inherit' }
const secondary = { ...primary, background:'var(--surface)', color:'var(--text)', border:'1px solid var(--border)' }

export default function CareerAnalysis() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [cv, setCv] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [job, setJob] = useState('')
  const [role, setRole] = useState('')
  const [company, setCompany] = useState('')
  const [report, setReport] = useState(null)
  const [saved, setSaved] = useState(() => {
    try {
      const data = JSON.parse(window.localStorage.getItem(`kazikit-career-analysis:${user?.id || 'guest'}`) || '[]')
      return normalizeSavedCareerAnalyses(data)
    } catch { return [] }
  })
  const [showSaved, setShowSaved] = useState(false)

  const key = useMemo(() => `kazikit-career-analysis:${user?.id || 'guest'}`, [user?.id])

  const loadCv = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      setCv(await loadCandidateProfile(pb.collection('kk_cvs'), user.id))
    } catch (error) {
      setCv(null)
      setLoadError(error.message || 'Could not load your candidate profile.')
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => { Promise.resolve().then(loadCv) }, [loadCv])

  const analyse = () => {
    if (!cv?.full_name) return toast.error('Complete and save your CV first.')
    if (job.trim().length < 80) return toast.error('Paste a fuller job description (at least 80 characters).')
    const fit = analyseCareerFit(cv, job)
    const requirements = extractJobRequirements(job)
    setReport({
      role: role.trim(), company: company.trim(), jobDescription: job.trim(), fit, requirements,
      createdAt: new Date().toISOString(),
    })
  }

  const save = () => {
    if (!report) return
    const item = { id: `${Date.now()}-${saved.length}`, ...report }
    const next = [item, ...saved].slice(0, 20)
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
      setSaved(next)
      toast.success('Analysis saved on this device.')
    } catch { toast.error('Could not save this analysis on this device.') }
  }

  const exportReport = () => {
    if (!report) return
    const lines = [
      'KaziKit Career Fit & Gap Analysis',
      `Role: ${report.role || 'Not specified'}`,
      `Organisation: ${report.company || 'Not specified'}`,
      `Generated: ${new Date(report.createdAt).toLocaleString()}`,
      '',
      `Keyword coverage: ${report.fit.score === null ? 'Not enough recognised requirements to calculate' : report.fit.score + '%'}`,
      'This is a keyword/evidence coverage indicator, not a probability of being hired.',
      '',
      'MATCHED EVIDENCE',
      ...(report.fit.matched.length ? report.fit.matched.map(item => `- ${item.label}: ${item.evidence.join(', ')}`) : ['- No direct matches detected by this rules-based analysis.']),
      '',
      'GAPS TO REVIEW',
      ...(report.fit.missing.length ? report.fit.missing.map(item => `- ${item.label}: check whether you have genuine evidence not yet included in your CV.`) : ['- No gaps detected in the recognised requirement groups.']),
      '',
      'NEXT ACTIONS',
      '1. Review every match and confirm that your CV genuinely supports it.',
      '2. Add missing skills only if you actually possess them.',
      '3. Prepare one specific example for each important requirement.',
      '4. Use the Interview Intelligence Studio to practise role-specific questions.',
    ]
    const blob = new Blob([lines.join('\n')], { type:'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kazikit-career-fit-analysis.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const fit = report?.fit

  const openSaved = item => {
    setRole(item.role || '')
    setCompany(item.company || '')
    setJob(item.jobDescription || '')
    setReport(item)
    setShowSaved(false)
  }

  const deleteSaved = id => {
    const next = saved.filter(item => item.id !== id)
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
      setSaved(next)
      toast.success('Saved analysis deleted.')
    } catch { toast.error('Could not update saved analyses on this device.') }
  }

  const prepareInterview = () => {
    if (!report) return
    const prefill = createInterviewJobPrefill({ title: report.role, company: report.company, description: report.jobDescription, source: 'career-fit-analysis' })
    if (!prefill) return toast.error('Add a job description before preparing interview practice.')
    try {
      window.sessionStorage.setItem('kazikit:interview-job', JSON.stringify(prefill))
      navigate('/interview')
    } catch { toast.error('Could not pass this vacancy to Interview Prep.') }
  }

  const draftCoverLetter = () => {
    if (!report) return
    try {
      window.sessionStorage.setItem('kazikit:cover-letter-job', JSON.stringify({
        title: report.role, company: report.company, description: report.jobDescription,
      }))
      navigate('/cover-letter')
    } catch { toast.error('Could not pass this vacancy to Cover Letter AI.') }
  }

  const prepareApplication = () => {
    if (!report) return
    try {
      window.sessionStorage.setItem('kazikit:application-prefill', JSON.stringify({
        role: report.role, company: report.company, description: report.jobDescription,
        source: 'career-fit-analysis',
      }))
      navigate('/applications?new=1')
    } catch { toast.error('Could not prepare the application record.') }
  }

  const addGapsToDevelopmentPlan = () => {
    if (!fit?.missing?.length) return toast('No recognised gaps to add.')
    const storageKey = `kazikit-career-development:${user?.id || 'guest'}`
    try {
      const current = JSON.parse(window.localStorage.getItem(storageKey) || '[]')
      const goals = Array.isArray(current) ? current : []
      const existing = new Set(goals.map(item => String(item.skill || '').trim().toLowerCase()))
      const additions = fit.missing.filter(item => !existing.has(item.label.toLowerCase())).map((item, index) => ({
        id: Date.now() + index, skill: item.label, status: 'To learn', priority: 'High', dueDate: '',
        action: `Review the ${item.label} requirement for ${report.role || 'this target role'} and decide whether it is a genuine skill gap or missing CV evidence.`,
        evidence: '', updatedAt: new Date().toISOString(),
      }))
      if (!additions.length) return toast('These requirements are already in your development plan.')
      window.localStorage.setItem(storageKey, JSON.stringify([...additions, ...goals]))
      toast.success(`${additions.length} review goal${additions.length === 1 ? '' : 's'} added to Career Development.`)
      navigate('/career-development')
    } catch { toast.error('Could not update your development plan on this device.') }
  }

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, flexWrap:'wrap', marginBottom:20 }}>
        <div><div className="page-title">Career Fit & Gap Analysis</div><p className="page-sub" style={{ marginBottom:0 }}>Understand how your saved CV evidence aligns with a specific vacancy before applying.</p></div>
        <button type="button" style={secondary} onClick={() => setShowSaved(value => !value)}>{showSaved ? 'Hide' : 'View'} saved analyses ({saved.length})</button>
      </div>

      {showSaved && <section style={{ ...panel, marginBottom:18 }}>
        <h3 style={{ marginTop:0 }}>Saved analyses</h3>
        {saved.length === 0 ? <p style={{ color:'var(--text2)', marginBottom:0 }}>No analyses saved on this device.</p> : saved.map(item => <div key={item.id} style={{ padding:'10px 0', borderBottom:'1px solid var(--border)' }}>
          <strong>{item.role || 'Target role'}{item.company ? ` · ${item.company}` : ''}</strong>
          <div style={{ fontSize:12, color:'var(--text2)' }}>{new Date(item.createdAt).toLocaleString()} · {item.fit.score === null ? 'Unscored' : item.fit.score + '% keyword coverage'}</div>
          <div style={{ display:'flex', gap:8, marginTop:8 }}><button type="button" style={secondary} onClick={() => openSaved(item)}>Reopen</button><button type="button" style={secondary} onClick={() => deleteSaved(item.id)}>Delete</button></div>
        </div>)}
      </section>}

      <section style={{ ...panel, marginBottom:18 }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}>
          <div><h3 style={{ margin:'0 0 5px' }}>1. Select your opportunity</h3><p style={{ margin:0, fontSize:13, color:'var(--text2)' }}>Analysis runs in your browser using your saved CV. Your CV is not sent to an external AI provider.</p></div>
          <span role="status" style={{ fontSize:12, color:loading ? 'var(--text2)' : loadError ? 'var(--red)' : cv?.full_name ? 'var(--green)' : 'var(--amber)' }}>{loading ? 'Loading CV…' : loadError ? 'Could not load CV' : cv?.full_name ? `CV ready · ${cv.full_name}` : 'CV required'}</span>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:10, marginTop:16 }}>
          <label style={{ fontSize:12, fontWeight:700 }}>Target role<input style={{ ...field, display:'block', marginTop:6 }} value={role} onChange={event => setRole(event.target.value)} placeholder="e.g. Finance Officer" /></label>
          <label style={{ fontSize:12, fontWeight:700 }}>Organisation<input style={{ ...field, display:'block', marginTop:6 }} value={company} onChange={event => setCompany(event.target.value)} placeholder="e.g. Example Ltd" /></label>
        </div>
        <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:12 }}>Job description<textarea style={{ ...field, display:'block', marginTop:6, resize:'vertical' }} rows={8} value={job} onChange={event => setJob(event.target.value)} placeholder="Paste the job advert, including responsibilities, qualifications and required skills." /></label>
        {loadError && <div role="alert" style={{ marginTop:12, color:'var(--red)', fontSize:13 }}>{loadError} <button type="button" style={secondary} onClick={loadCv}>Retry CV loading</button></div>}
        {!loading && !loadError && !cv?.full_name && <p style={{ color:'var(--amber)', fontSize:13 }}>Complete and save your CV in <a href="/cv">CV Builder</a> before analysing a vacancy.</p>}
        <button type="button" style={{ ...primary, marginTop:14 }} disabled={loading || Boolean(loadError) || !cv?.full_name || job.trim().length < 80} onClick={analyse}>Analyse my career fit</button>
      </section>

      {report && <section style={{ ...panel, marginBottom:18 }}>
        <h3 style={{ margin:'0 0 6px' }}>2. Your evidence report</h3>
        <p style={{ color:'var(--text2)', fontSize:13, marginTop:0 }}>This rules-based indicator checks a controlled set of skill and competency terms. It is not a hiring prediction, recruiter score or assessment of your overall ability.</p>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:10, marginBottom:16 }}>
          <div style={{ background:'var(--green-light)', borderRadius:9, padding:13 }}><div style={{ fontSize:11, color:'var(--text2)' }}>Recognised requirements</div><strong style={{ fontSize:25 }}>{fit.requirements.length}</strong></div>
          <div style={{ background:'var(--amber-light)', borderRadius:9, padding:13 }}><div style={{ fontSize:11, color:'var(--text2)' }}>Evidence coverage</div><strong style={{ fontSize:25 }}>{fit.score === null ? '—' : `${fit.score}%`}</strong></div>
          <div style={{ background:'var(--surface2, var(--cream))', borderRadius:9, padding:13 }}><div style={{ fontSize:11, color:'var(--text2)' }}>Evidence items in CV</div><strong style={{ fontSize:25 }}>{fit.candidateEvidenceCount}</strong></div>
        </div>
        {fit.score === null && <p style={{ background:'var(--amber-light)', padding:12, borderRadius:8, fontSize:13 }}>The advert did not contain enough recognised skills for a coverage indicator. Review the vacancy manually and use the interview practice workflow to prepare.</p>}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))', gap:12 }}>
          <div style={{ border:'1px solid var(--border)', borderRadius:9, padding:14 }}>
            <h4 style={{ margin:'0 0 10px', color:'var(--green)' }}>Matched evidence ({fit.matched.length})</h4>
            {fit.matched.length ? fit.matched.map(item => <div key={item.label} style={{ marginBottom:10 }}><strong style={{ fontSize:13 }}>{item.label}</strong><div style={{ color:'var(--text2)', fontSize:12, marginTop:3 }}>CV evidence: {item.evidence.join(', ')}</div></div>) : <p style={{ fontSize:12, color:'var(--text2)' }}>No matches were detected. This does not mean you lack the skill; it may not be written in your CV using recognised terms.</p>}
          </div>
          <div style={{ border:'1px solid var(--border)', borderRadius:9, padding:14 }}>
            <h4 style={{ margin:'0 0 10px', color:'var(--amber)' }}>Gaps to review ({fit.missing.length})</h4>
            {fit.missing.length ? fit.missing.map(item => <div key={item.label} style={{ marginBottom:10 }}><strong style={{ fontSize:13 }}>{item.label}</strong><div style={{ color:'var(--text2)', fontSize:12, marginTop:3 }}>Check whether you have genuine experience or evidence that is not yet documented.</div></div>) : <p style={{ fontSize:12, color:'var(--text2)' }}>No gaps detected among the recognised requirements. Review the full job advert for requirements outside this rules-based library.</p>}
          </div>
        </div>
        <div style={{ background:'var(--green-light)', borderRadius:9, padding:14, marginTop:14 }}>
          <h4 style={{ margin:'0 0 8px' }}>3. Recommended next actions</h4>
          <ol style={{ paddingLeft:20, margin:'0 0 10px', fontSize:13, lineHeight:1.7 }}>
            <li>Verify each matched item against your actual work, training or qualification evidence.</li>
            <li>For each gap, decide whether the capability is genuinely missing or simply absent from your CV wording.</li>
            <li>Update your CV only with truthful, supportable details. Never add a skill just to increase this indicator.</li>
            <li>Prepare one real example for each high-priority requirement before the interview.</li>
          </ol>
          <div style={{ display:'flex', flexWrap:'wrap', gap:10 }}><button type="button" style={secondary} onClick={prepareApplication}>Track this vacancy →</button><button type="button" style={secondary} onClick={draftCoverLetter}>Draft cover letter →</button><button type="button" style={secondary} onClick={prepareInterview}>Prepare interview →</button><button type="button" style={secondary} onClick={addGapsToDevelopmentPlan} disabled={!fit.missing.length}>Add review gaps →</button><a href="/cv" style={{ color:'var(--green)', fontWeight:700, fontSize:13, alignSelf:'center' }}>Update your CV →</a></div>
        </div>
        <div style={{ display:'flex', gap:9, flexWrap:'wrap', marginTop:14 }}>
          <button type="button" style={primary} onClick={save}>Save analysis</button>
          <button type="button" style={secondary} onClick={exportReport}>Download report</button>
        </div>
      </section>}
    </div>
  )
}
