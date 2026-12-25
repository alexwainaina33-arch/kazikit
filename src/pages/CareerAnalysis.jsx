import { useEffect, useMemo, useState } from 'react'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { analyseCareerFit, extractJobRequirements } from '../../lib/career-intelligence/cover-letter.js'

const panel = { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:18 }
const field = { width:'100%', border:'1px solid var(--border)', borderRadius:8, padding:11, background:'var(--surface)', color:'var(--text)', font:'inherit', fontSize:14, boxSizing:'border-box' }
const primary = { border:0, borderRadius:8, padding:'10px 15px', background:'var(--green)', color:'#fff', fontWeight:700, cursor:'pointer', font:'inherit' }
const secondary = { ...primary, background:'var(--surface)', color:'var(--text)', border:'1px solid var(--border)' }

export default function CareerAnalysis() {
  const { user } = useAuth()
  const [cv, setCv] = useState(null)
  const [loading, setLoading] = useState(true)
  const [job, setJob] = useState('')
  const [role, setRole] = useState('')
  const [company, setCompany] = useState('')
  const [report, setReport] = useState(null)
  const [saved, setSaved] = useState(() => {\n    try {\n      const data = JSON.parse(window.localStorage.getItem(\`kazikit-career-analysis:\${user?.id || 'guest'}\`) || '[]')\n      return Array.isArray(data) ? data.slice(0, 20) : []\n    } catch { return [] }\n  })
  const [showSaved, setShowSaved] = useState(false)

  const key = useMemo(() => `kazikit-career-analysis:${user?.id || 'guest'}`, [user?.id])

  useEffect(() => {
    let cancelled = false
    pb.collection('kk_cvs').getFirstListItem(`user="${user.id}"`)
      .then(record => { if (!cancelled) setCv(record) })
      .catch(() => { if (!cancelled) setCv(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [user.id])

  useEffect(() => {
    try {
      const data = JSON.parse(window.localStorage.getItem(key) || '[]')
      setSaved(Array.isArray(data) ? data.slice(0, 20) : [])
    } catch { setSaved([]) }
  }, [key])

  const analyse = () => {
    if (!cv?.full_name) return toast.error('Complete and save your CV first.')
    if (job.trim().length < 80) return toast.error('Paste a fuller job description (at least 80 characters).')
    const fit = analyseCareerFit(cv, job)
    const requirements = extractJobRequirements(job)
    setReport({
      role: role.trim(), company: company.trim(), fit, requirements,
      createdAt: new Date().toISOString(),
    })
  }

  const save = () => {
    if (!report) return
    const item = { id: Date.now(), ...report }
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
        </div>)}
      </section>}

      <section style={{ ...panel, marginBottom:18 }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}>
          <div><h3 style={{ margin:'0 0 5px' }}>1. Select your opportunity</h3><p style={{ margin:0, fontSize:13, color:'var(--text2)' }}>Analysis runs in your browser using your saved CV. Your CV is not sent to an external AI provider.</p></div>
          <span style={{ fontSize:12, color:loading ? 'var(--text2)' : cv?.full_name ? 'var(--green)' : 'var(--amber)' }}>{loading ? 'Loading CV…' : cv?.full_name ? `CV ready · ${cv.full_name}` : 'CV required'}</span>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:10, marginTop:16 }}>
          <label style={{ fontSize:12, fontWeight:700 }}>Target role<input style={{ ...field, display:'block', marginTop:6 }} value={role} onChange={event => setRole(event.target.value)} placeholder="e.g. Finance Officer" /></label>
          <label style={{ fontSize:12, fontWeight:700 }}>Organisation<input style={{ ...field, display:'block', marginTop:6 }} value={company} onChange={event => setCompany(event.target.value)} placeholder="e.g. Example Ltd" /></label>
        </div>
        <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:12 }}>Job description<textarea style={{ ...field, display:'block', marginTop:6, resize:'vertical' }} rows={8} value={job} onChange={event => setJob(event.target.value)} placeholder="Paste the job advert, including responsibilities, qualifications and required skills." /></label>
        <button type="button" style={{ ...primary, marginTop:14 }} disabled={loading} onClick={analyse}>Analyse my career fit</button>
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
          <a href="/interview" style={{ color:'var(--green)', fontWeight:700, fontSize:13 }}>Open Interview Intelligence Studio →</a>
        </div>
        <div style={{ display:'flex', gap:9, flexWrap:'wrap', marginTop:14 }}>
          <button type="button" style={primary} onClick={save}>Save analysis</button>
          <button type="button" style={secondary} onClick={exportReport}>Download report</button>
        </div>
      </section>}
    </div>
  )
}
