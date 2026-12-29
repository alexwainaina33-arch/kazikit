import { useEffect, useMemo, useState } from 'react'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { analyseInterviewTarget, buildAnswerFramework, scorePracticeAnswer } from '../../lib/career-intelligence/interview.js'
import { parseInterviewJobPrefill } from '../lib/interview-prefill'
import { loadCandidateProfile } from '../lib/candidate-profile.js'
import { recordInterviewPractice } from '../lib/application-intelligence'
import { coachInterviewAnswer } from '../lib/interview-answer-coach'
import { assessInterviewCompetency } from '../lib/interview-competency-assessment'
import { formatInterviewClock, summarizeTimedInterview, clampInterviewMinutes } from '../lib/timed-interview'

const panel = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }
const field = { width: '100%', border: '1px solid var(--border)', borderRadius: 8, padding: 11, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: 14, boxSizing: 'border-box' }
const button = { border: 0, borderRadius: 8, padding: '10px 15px', background: 'var(--green)', color: '#fff', fontWeight: 700, cursor: 'pointer', font: 'inherit' }
const secondary = { ...button, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }

export default function InterviewPrep() {
  const { user } = useAuth()
  const [cv, setCv] = useState(null)
  const [cvLoading, setCvLoading] = useState(true)
  const [prefillJob] = useState(() => {
    try {
      return parseInterviewJobPrefill(window.sessionStorage.getItem('kazikit:interview-job'))
    } catch { return null }
  })
  const [jobDescription, setJobDescription] = useState(() => typeof prefillJob?.description === 'string' ? prefillJob.description : '')
  const [role, setRole] = useState(() => typeof prefillJob?.title === 'string' ? prefillJob.title : '')
  const [company, setCompany] = useState(() => typeof prefillJob?.company === 'string' ? prefillJob.company : '')
  const [report, setReport] = useState(null)
  const [active, setActive] = useState(0)
  const [answers, setAnswers] = useState({})
  const [history, setHistory] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(`kazikit-interview-practice:${user?.id || 'guest'}`) || '[]')
      return Array.isArray(saved) ? saved.slice(0, 20) : []
    } catch { return [] }
  })
  const [showHistory, setShowHistory] = useState(false)
  const [timedMinutes, setTimedMinutes] = useState(15)
  const [timedMode, setTimedMode] = useState(false)
  const [timerRunning, setTimerRunning] = useState(false)
  const [remainingSeconds, setRemainingSeconds] = useState(15 * 60)

  const storageKey = useMemo(() => `kazikit-interview-practice:${user?.id || 'guest'}`, [user?.id])

  useEffect(() => {
    if (!timerRunning) return undefined
    const interval = window.setInterval(() => {
      setRemainingSeconds(current => {
        if (current <= 1) {
          window.clearInterval(interval)
          setTimerRunning(false)
          return 0
        }
        return current - 1
      })
    }, 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  useEffect(() => {
    if (prefillJob) {
      try { window.sessionStorage.removeItem('kazikit:interview-job') } catch { /* Prefill remains available for this page session. */ }
    }
  }, [prefillJob])

  useEffect(() => {
    let cancelled = false
    loadCandidateProfile(pb.collection('kk_cvs'), user.id)
      .then(record => { if (!cancelled) setCv(record) })
      .catch(error => { if (!cancelled) { setCv(null); toast.error(error.message || 'Could not load your candidate profile.') } })
      .finally(() => { if (!cancelled) setCvLoading(false) })
    return () => { cancelled = true }
  }, [user.id])

  const generate = () => {
    if (!cv?.full_name) return toast.error('Complete and save your CV first so practice can use your real experience.')
    if (jobDescription.trim().length < 80) return toast.error('Paste a fuller job description (at least 80 characters) for useful targeting.')
    const next = analyseInterviewTarget({ cv, jobDescription, role, company })
    setReport(next)
    setActive(0)
    setAnswers({})
    setTimerRunning(false)
    setTimedMode(false)
    setRemainingSeconds(timedMinutes * 60)
    toast.success(`${next.questions.length} targeted practice questions prepared.`)
  }

  const question = report?.questions?.[active]
  const framework = useMemo(() => question ? buildAnswerFramework({ question: question.question, evidence: question.evidence, cv: cv || {} }) : null, [question, cv])
  const answer = answers[question?.id] || {}
  const evaluation = scorePracticeAnswer(answer)
  const coaching = useMemo(() => question ? coachInterviewAnswer({ answer, question: question.question, evidence: question.evidence }) : null, [answer, question])
  const competencyId = question?.id === 'motivation' ? 'motivation' : question?.id?.split('-')[0]
  const competencyAssessment = useMemo(() => question ? assessInterviewCompetency({ competencyId, answer }) : null, [competencyId, answer, question])

  const updateAnswer = (key, value) => setAnswers(current => ({
    ...current,
    [question.id]: { ...(current[question.id] || {}), [key]: value },
  }))

  const saveSession = async () => {
    if (!report) return
    const completed = report.questions.map(item => {
      const response = answers[item.id] || {}
      return { id: item.id, question: item.question, answer: response, score: scorePracticeAnswer(response).score }
    })
    const timedSummary = timedMode ? summarizeTimedInterview({
      durationSeconds: timedMinutes * 60, remainingSeconds,
      questionIds: report.questions.map(item => item.id), answers,
    }) : null
    const entry = { id: Date.now(), savedAt: new Date().toISOString(), role: report.role, company: report.company, completed, timedSummary }
    const next = [entry, ...history].slice(0, 20)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
      setHistory(next)
      if (prefillJob?.applicationId) {
        try {
          const application = await pb.collection('kk_applications').getOne(prefillJob.applicationId)
          if (application.user !== user.id) throw new Error('Application does not belong to the signed-in user')
          const notes = recordInterviewPractice(application.notes, {
            role: report.role, company: report.company,
            attempted: completed.filter(item => Object.values(item.answer || {}).some(value => String(value || '').trim())).length,
            total: completed.length,
            averageScore: completed.length ? completed.reduce((sum, item) => sum + item.score, 0) / completed.length : 0,
          })
          await pb.collection('kk_applications').update(application.id, { notes })
          toast.success('Practice saved on this device and linked to your application timeline.')
        } catch {
          toast('Practice saved on this device. Application timeline sync was unavailable.')
        }
      } else {
        toast.success('Practice session saved on this device.')
      }
    } catch { toast.error('Could not save this session on this device.') }
  }

  const downloadSession = () => {
    if (!report) return
    const lines = [`KaziKit Interview Practice — ${report.role || 'Target role'}`, report.company, '', ...report.questions.flatMap(item => {
      const response = answers[item.id] || {}
      return [item.question, ...['situation','task','action','result','learning'].map(key => `${key.toUpperCase()}: ${response[key] || '(not completed)'}`), '']
    })]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kazikit-interview-practice.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, flexWrap:'wrap', marginBottom:20 }}>
        <div>
          <div className="page-title">Interview Intelligence Studio</div>
          <p className="page-sub" style={{ marginBottom:0 }}>Prepare against a real vacancy, using evidence from your saved CV.</p>
          {prefillJob && <p role="status" style={{ color:'var(--green)', fontSize:12, margin:'7px 0 0' }}>Loaded {prefillJob.source ? `from ${prefillJob.source}` : 'from your selected job'}: {prefillJob.title || 'Target role'}{prefillJob.company ? ` · ${prefillJob.company}` : ''}. Review the description before generating your plan.</p>}
        </div>
        <button type="button" style={secondary} onClick={() => setShowHistory(value => !value)}>{showHistory ? 'Hide' : 'View'} saved practice ({history.length})</button>
      </div>

      {showHistory && <section style={{ ...panel, marginBottom:18 }}>
        <h3 style={{ marginTop:0 }}>Saved practice sessions</h3>
        {history.length === 0 ? <p style={{ color:'var(--text2)', marginBottom:0 }}>No sessions saved on this device yet.</p> : history.map(item => <div key={item.id} style={{ padding:'10px 0', borderBottom:'1px solid var(--border)' }}>
          <strong>{item.role || 'Target role'} {item.company ? `· ${item.company}` : ''}</strong>
          <div style={{ color:'var(--text2)', fontSize:12 }}>{new Date(item.savedAt).toLocaleString()} · {item.completed.filter(q => q.score > 0).length}/{item.completed.length} questions attempted</div>
        </div>)}
      </section>}

      <section style={{ ...panel, marginBottom:18 }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}>
          <div><h3 style={{ margin:'0 0 5px' }}>1. Analyse the opportunity</h3><p style={{ margin:0, color:'var(--text2)', fontSize:13 }}>Your saved CV is used as evidence. The analysis runs locally in the browser.</p></div>
          <span style={{ fontSize:12, color:cvLoading ? 'var(--text2)' : cv?.full_name ? 'var(--green)' : 'var(--amber)' }}>{cvLoading ? 'Loading CV…' : cv?.full_name ? `CV ready · ${cv.full_name}` : 'CV required'}</span>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:10, marginTop:16 }}>
          <label style={{ fontSize:12, fontWeight:700 }}>Target role<input style={{ ...field, display:'block', marginTop:6 }} value={role} onChange={event => setRole(event.target.value)} placeholder="e.g. Finance Officer" /></label>
          <label style={{ fontSize:12, fontWeight:700 }}>Organisation<input style={{ ...field, display:'block', marginTop:6 }} value={company} onChange={event => setCompany(event.target.value)} placeholder="e.g. Example Ltd" /></label>
        </div>
        <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:12 }}>Job description<textarea style={{ ...field, display:'block', marginTop:6, resize:'vertical' }} rows={7} value={jobDescription} onChange={event => setJobDescription(event.target.value)} placeholder="Paste the complete job description here. Include responsibilities and requirements for more relevant questions." /></label>
        <div style={{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap', marginTop:14 }}>
          <button type="button" style={button} disabled={cvLoading} onClick={generate}>Generate my interview plan</button>
          <span style={{ fontSize:12, color:'var(--text2)' }}>No AI provider key or paid API required.</span>
        </div>
      </section>

      {report && <>
        <section style={{ ...panel, marginBottom:18 }}>
          <h3 style={{ margin:'0 0 6px' }}>2. Your interview briefing</h3>
          <p style={{ color:'var(--text2)', fontSize:13, marginTop:0 }}>{report.note}</p>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))', gap:10 }}>
            <div style={{ background:'var(--green-light)', borderRadius:9, padding:12 }}><div style={{ fontSize:11, color:'var(--text2)' }}>CV evidence items</div><strong style={{ fontSize:24 }}>{report.evidenceCount}</strong></div>
            <div style={{ background:'var(--amber-light)', borderRadius:9, padding:12 }}><div style={{ fontSize:11, color:'var(--text2)' }}>Evidence coverage</div><strong style={{ fontSize:24 }}>{report.coverage}%</strong><div style={{ fontSize:10, color:'var(--text2)' }}>Coverage of detected competencies, not a hiring score</div></div>
            <div style={{ background:'var(--surface2, var(--cream))', borderRadius:9, padding:12 }}><div style={{ fontSize:11, color:'var(--text2)' }}>Practice questions</div><strong style={{ fontSize:24 }}>{report.questions.length}</strong></div>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:8, marginTop:14 }}>
            {report.competencies.map(item => <div key={item.id} style={{ border:'1px solid var(--border)', borderRadius:8, padding:10 }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{item.label}</div>
              <div style={{ fontSize:11, color:item.supported ? 'var(--green)' : 'var(--amber)', marginTop:4 }}>{item.supported ? `Evidence found · ${item.evidence.length} item(s)` : 'No direct evidence found in saved CV'}</div>
              {item.evidence.map((entry,index) => <div key={index} style={{ fontSize:11, color:'var(--text2)', marginTop:5 }}>{entry.type}: {entry.text}</div>)}
            </div>)}
          </div>
        </section>

        <section style={{ ...panel, marginBottom:18 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap' }}>
            <div>
              <h3 style={{ margin:'0 0 5px' }}>Timed mock interview</h3>
              <p style={{ margin:0, color:'var(--text2)', fontSize:12 }}>Practise under a single overall time limit. Your answers stay on this device until you save the session.</p>
            </div>
            <div style={{ fontSize:30, fontWeight:800, fontVariantNumeric:'tabular-nums', color:remainingSeconds <= 60 ? 'var(--amber)' : 'var(--text)' }} role="timer" aria-live="off">{formatInterviewClock(remainingSeconds)}</div>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:9, flexWrap:'wrap', marginTop:13 }}>
            <label style={{ fontSize:12, fontWeight:700 }}>Duration
              <select aria-label="Mock interview duration" value={timedMinutes} disabled={timerRunning || timedMode} onChange={event => {
                const minutes = clampInterviewMinutes(event.target.value)
                setTimedMinutes(minutes)
                setRemainingSeconds(minutes * 60)
              }} style={{ ...field, display:'block', marginTop:5, width:110 }}>
                <option value={10}>10 minutes</option><option value={15}>15 minutes</option><option value={20}>20 minutes</option>
              </select>
            </label>
            {!timedMode && <button type="button" style={button} onClick={() => {
              setRemainingSeconds(timedMinutes * 60)
              setTimedMode(true)
              setTimerRunning(true)
            }}>Start timed interview</button>}
            {timedMode && remainingSeconds > 0 && <button type="button" style={secondary} onClick={() => setTimerRunning(value => !value)}>{timerRunning ? 'Pause timer' : 'Resume timer'}</button>}
            {timedMode && <button type="button" style={secondary} onClick={() => setTimerRunning(false)}>End timed interview</button>}
            {timedMode && <button type="button" style={secondary} onClick={() => {
              setTimerRunning(false)
              setTimedMode(false)
              setRemainingSeconds(timedMinutes * 60)
            }}>Reset</button>}
            <span style={{ fontSize:11, color:'var(--text2)' }}>{!timedMode ? 'Timer has not started.' : remainingSeconds === 0 ? 'Time is up.' : timerRunning ? 'Interview in progress.' : 'Timer paused or ended.'}</span>
          </div>
          {timedMode && <div style={{ marginTop:12, padding:11, borderRadius:8, background:'var(--surface2)' }}>
            <strong style={{ fontSize:12 }}>Live progress</strong>
            <span style={{ fontSize:12, color:'var(--text2)', marginLeft:8 }}>{summarizeTimedInterview({ durationSeconds:timedMinutes*60, remainingSeconds, questionIds:report.questions.map(item=>item.id), answers }).attemptedQuestions} of {report.questions.length} questions attempted</span>
            <div style={{ height:5, background:'var(--border)', borderRadius:8, marginTop:8 }}><div style={{ height:5, width:`${summarizeTimedInterview({ durationSeconds:timedMinutes*60, remainingSeconds, questionIds:report.questions.map(item=>item.id), answers }).completionPercent}%`, background:'var(--green)', borderRadius:8 }} /></div>
          </div>}
        </section>

        <section style={{ ...panel, marginBottom:18 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
            <div><h3 style={{ margin:'0 0 4px' }}>3. Practise your answers</h3><p style={{ margin:0, color:'var(--text2)', fontSize:12 }}>Use STAR-L: Situation, Task, Action, Result and Learning.</p></div>
            <span style={{ fontSize:12, color:'var(--text2)' }}>Question {active + 1} of {report.questions.length}</span>
          </div>
          <div style={{ height:5, background:'var(--border)', borderRadius:9, margin:'14px 0' }}><div style={{ width:`${((active+1)/report.questions.length)*100}%`, height:5, background:'var(--green)', borderRadius:9 }} /></div>
          <div style={{ display:'flex', gap:7, flexWrap:'wrap', marginBottom:12 }}>
            {report.questions.map((item,index) => <button type="button" key={item.id} onClick={() => setActive(index)} style={{ ...secondary, padding:'6px 9px', fontSize:11, background:active===index?'var(--green-light)':'var(--surface)' }}>{index+1}. {item.category}</button>)}
          </div>
          <div style={{ borderLeft:'3px solid var(--amber)', padding:'5px 0 5px 14px', marginBottom:14 }}>
            <div style={{ fontSize:10, fontWeight:800, color:'var(--amber)', textTransform:'uppercase' }}>{question.priority} priority · {question.type || 'Interview question'} · {question.category}</div>
            <h3 style={{ margin:'6px 0 0', lineHeight:1.45 }}>{question.question}</h3>
          </div>
          {question.evidenceGap ? <div style={{ background:'var(--amber-light)', borderRadius:8, padding:11, fontSize:12, marginBottom:12 }}>Your saved CV does not contain direct evidence for this competency. Think of a genuine example from work, study or volunteering; do not claim experience you do not have.</div> : question.evidence.length > 0 && <div style={{ background:'var(--green-light)', borderRadius:8, padding:11, fontSize:12, marginBottom:12 }}><strong>CV evidence to consider:</strong> {question.evidence.map(item => item.text).join(' · ')}</div>}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))', gap:10 }}>
            {framework.sections.map(section => <label key={section.key} style={{ display:'block', fontSize:12, fontWeight:700 }}>{section.label} <span style={{ color:'var(--text3)', fontWeight:400 }}>· {section.target}</span><div style={{ fontSize:11, color:'var(--text2)', fontWeight:400, margin:'4px 0 6px' }}>{section.prompt}</div><textarea rows={section.key==='action'?4:2} style={{ ...field, resize:'vertical' }} value={answer[section.key] || ''} onChange={event => updateAnswer(section.key,event.target.value)} placeholder={`Write your ${section.label.toLowerCase()}...`} /></label>)}
          </div>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', marginTop:14 }}>
            <div><strong>{evaluation.score}%</strong><span style={{ fontSize:12, color:'var(--text2)', marginLeft:7 }}>answer structure completeness</span><div style={{ fontSize:11, color:'var(--text2)', marginTop:3 }}>{evaluation.feedback}</div></div>
            <div style={{ display:'flex', gap:8 }}><button type="button" style={secondary} disabled={active===0} onClick={() => setActive(index => index-1)}>Previous</button><button type="button" style={button} disabled={active===report.questions.length-1} onClick={() => setActive(index => index+1)}>Next question</button></div>
          </div>
          {coaching && <div style={{ marginTop:16, padding:14, border:'1px solid var(--border)', borderRadius:9, background:'var(--surface2)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
              <strong style={{ fontSize:13 }}>Answer quality coaching</strong>
              <span style={{ fontSize:12, fontWeight:700 }}>{coaching.score}% rubric signals present</span>
            </div>
            <p style={{ color:'var(--text2)', fontSize:11, margin:'5px 0 10px' }}>A transparent writing checklist, separate from STAR-L completeness. It does not judge truth, interview performance or hiring chances.</p>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))', gap:7 }}>
              {coaching.checks.map(check => <div key={check.id} style={{ display:'flex', alignItems:'flex-start', gap:7, fontSize:11, color:'var(--text2)' }}>
                <span aria-hidden="true" style={{ color:check.passed?'var(--green)':'var(--amber)', fontWeight:800 }}>{check.passed?'✓':'○'}</span>
                <span>{check.label}</span>
              </div>)}
            </div>
            {coaching.suggestions.length > 0 && <div style={{ marginTop:10 }}>
              <strong style={{ fontSize:11 }}>Ways to strengthen this answer</strong>
              <ul style={{ margin:'5px 0 0', paddingLeft:18, color:'var(--text2)', fontSize:11, lineHeight:1.6 }}>
                {coaching.suggestions.map(item => <li key={item}>{item}</li>)}
              </ul>
            </div>}
            <div style={{ marginTop:9, fontSize:10, color:'var(--text3)' }}>{coaching.evidenceContext}</div>
          </div>}
          {competencyAssessment && <div style={{ marginTop:14, padding:14, border:'1px solid var(--border)', borderRadius:9 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
              <strong style={{ fontSize:13 }}>Competency-specific assessment · {competencyAssessment.label}</strong>
              <span style={{ fontSize:13, fontWeight:800 }}>{competencyAssessment.score}% signals present</span>
            </div>
            <p style={{ color:'var(--text2)', fontSize:11, margin:'5px 0 10px' }}>A separate checklist for the skill this question tests. It looks for useful details in your written example, not whether you are competent.</p>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))', gap:7 }}>
              {competencyAssessment.checks.map(check => <div key={check.id} style={{ display:'flex', alignItems:'flex-start', gap:7, fontSize:11, color:'var(--text2)' }}>
                <span aria-hidden="true" style={{ color:check.passed?'var(--green)':'var(--amber)', fontWeight:800 }}>{check.passed?'✓':'○'}</span>
                <span>{check.label}</span>
              </div>)}
            </div>
            {competencyAssessment.guidance.length > 0 && <ul style={{ margin:'9px 0 0', paddingLeft:18, color:'var(--text2)', fontSize:11, lineHeight:1.6 }}>
              {competencyAssessment.guidance.map(item => <li key={item.id}>{item.text}</li>)}
            </ul>}
            <div style={{ marginTop:9, fontSize:10, color:'var(--text3)' }}>{competencyAssessment.note}</div>
          </div>}
        </section>

        <div style={{ display:'flex', gap:9, flexWrap:'wrap' }}>
          <button type="button" style={button} onClick={saveSession}>Save practice session</button>
          <button type="button" style={secondary} onClick={downloadSession}>Download my answers</button>
          {timedMode && <span style={{ fontSize:11, color:'var(--text2)', alignSelf:'center' }}>Timed summary will be included when you save this session.</span>}
          <button type="button" style={secondary} onClick={() => { setReport(null); setAnswers({}) }}>Start a new analysis</button>
        </div>
      </>}
    </div>
  )
}
