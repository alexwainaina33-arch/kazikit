import { useEffect, useMemo, useState } from 'react'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { mergeCvSkillsIntoPlan, normalizeDevelopmentGoal, normalizeSavedDevelopmentGoals, summarizeDevelopmentPlan, getDevelopmentGoalDueState } from '../lib/career-development-plan'
import { loadCandidateProfile } from '../lib/candidate-profile.js'

const panel = { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:18 }
const field = { width:'100%', border:'1px solid var(--border)', borderRadius:8, padding:10, background:'var(--surface)', color:'var(--text)', font:'inherit', fontSize:13, boxSizing:'border-box' }
const primary = { border:0, borderRadius:8, padding:'10px 14px', background:'var(--green)', color:'#fff', fontWeight:700, cursor:'pointer', font:'inherit' }
const secondary = { ...primary, background:'var(--surface)', color:'var(--text)', border:'1px solid var(--border)' }
const STATUSES = ['To learn', 'In progress', 'Practised', 'Demonstrated']

export default function CareerDevelopment() {
  const { user } = useAuth()
  const storageKey = useMemo(() => `kazikit-career-development:${user?.id || 'guest'}`, [user?.id])
  const targetRoleKey = useMemo(() => `kazikit-career-development-target-role:${user?.id || 'guest'}`, [user?.id])
  const [goals, setGoals] = useState(() => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(`kazikit-career-development:${user?.id || 'guest'}`) || '[]')
      return normalizeSavedDevelopmentGoals(parsed)
    } catch { return [] }
  })
  const [cvSkills, setCvSkills] = useState([])
  const [cvLoading, setCvLoading] = useState(true)
  const [targetRole, setTargetRole] = useState(() => {
    try { return window.localStorage.getItem(`kazikit-career-development-target-role:${user?.id || 'guest'}`) ?? '' } catch { return '' }
  })
  const [skill, setSkill] = useState('')
  const [priority, setPriority] = useState('High')
  const [dueDate, setDueDate] = useState('')
  const [action, setAction] = useState('')
  const [evidence, setEvidence] = useState('')

  useEffect(() => {
    let cancelled = false
    loadCandidateProfile(pb.collection('kk_cvs'), user.id)
      .then(record => {
        if (!cancelled) {
          setCvSkills(Array.isArray(record.skills) ? record.skills : [])
          if (window.localStorage.getItem(targetRoleKey) === null) setTargetRole(record.job_title || '')
        }
      })
      .catch(error => { if (!cancelled) { setCvSkills([]); toast.error(error.message || 'Could not load your candidate profile.') } })
      .finally(() => { if (!cancelled) setCvLoading(false) })
    return () => { cancelled = true }
  }, [user.id, targetRoleKey])

  const summary = summarizeDevelopmentPlan(goals)
  const persist = next => {
    if (next.length > 200) {
      toast.error('Your development plan can contain up to 200 goals. Remove an existing goal before adding more.')
      return false
    }
    try {
      const normalized = normalizeSavedDevelopmentGoals(next)
      window.localStorage.setItem(storageKey, JSON.stringify(normalized))
      setGoals(normalized)
      return true
    } catch {
      toast.error('Could not save your development plan on this device.')
      return false
    }
  }

  const addGoal = event => {
    event.preventDefault()
    const result = normalizeDevelopmentGoal({ skill, priority, dueDate, action, evidence })
    if (result.error) return toast.error(result.error)
    if (goals.some(item => item.skill.toLowerCase() === result.goal.skill.toLowerCase())) return toast.error('That skill is already in your plan.')
    const next = [{ ...result.goal, id: Date.now(), updatedAt: new Date().toISOString() }, ...goals]
    if (persist(next)) {
      setSkill('')
      setDueDate('')
      setAction('')
      setEvidence('')
      toast.success('Development goal added.')
    }
  }

  const updateGoal = (id, patch) => {
    const next = goals.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item)
    persist(next)
  }

  const removeGoal = id => {
    if (!window.confirm('Remove this development goal from your plan?')) return
    if (persist(goals.filter(item => item.id !== id))) toast.success('Goal removed.')
  }

  const importCvSkills = () => {
    const merged = mergeCvSkillsIntoPlan(goals, cvSkills)
    if (merged.length === goals.length) return toast('All saved CV skills are already in your plan.')
    if (persist(merged)) toast.success(`${merged.length - goals.length} CV skills added as demonstrated.`)
  }

  const exportPlan = () => {
    const lines = ['KaziKit Career Development Plan', `Target role: ${targetRole || 'Not specified'}`, '', ...goals.flatMap(item => [
      item.skill, `Status: ${item.status} · Priority: ${item.priority}`, `Target date: ${item.dueDate || 'Not set'}`,
      `Next action: ${item.action || 'Not set'}`, `Evidence: ${item.evidence || 'Not recorded'}`, '',
    ])]
    const blob = new Blob([lines.join('\n')], { type:'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kazikit-career-development-plan.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, flexWrap:'wrap', marginBottom:20 }}>
        <div>
          <div className="page-title">Career Development Planner</div>
          <p className="page-sub" style={{ marginBottom:0 }}>Turn career gaps into practical learning goals, track progress and record real evidence.</p>
          <p style={{ color:'var(--text2)', fontSize:11, margin:'7px 0 0' }}>Your plan is stored locally on this device and is not synced to cloud storage.</p>
        </div>
        <button type="button" style={secondary} onClick={exportPlan} disabled={!goals.length}>Download plan</button>
      </div>

      <section style={{ ...panel, marginBottom:18 }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div><h3 style={{ margin:'0 0 4px' }}>Your progress</h3><p style={{ margin:0, color:'var(--text2)', fontSize:12 }}>Only goals marked Demonstrated count as completed.</p></div>
          <strong style={{ fontSize:28 }}>{summary.completionPercent}%</strong>
        </div>
        <div style={{ height:8, background:'var(--border)', borderRadius:20, overflow:'hidden', marginTop:12 }}><div style={{ height:'100%', width:`${summary.completionPercent}%`, background:'var(--green)', borderRadius:20 }} /></div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))', gap:8, marginTop:14 }}>
          {[
            ['Total goals', summary.total],
            ['To learn', summary.toLearn],
            ['In progress', summary.inProgress],
            ['Practised', summary.practised],
            ['Demonstrated', summary.demonstrated],
            ['High priority open', summary.highPriority],
            ['Overdue', summary.overdue],
            ['Due in 7 days', summary.dueSoon],
          ].map(([label, value]) => <div key={label} style={{ background:'var(--surface2)', borderRadius:8, padding:10 }}><div style={{ fontSize:10, color:'var(--text2)' }}>{label}</div><strong style={{ fontSize:20 }}>{value}</strong></div>)}
        </div>
      </section>

      <section style={{ ...panel, marginBottom:18 }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div><h3 style={{ margin:'0 0 4px' }}>1. Set your career direction</h3><p style={{ margin:0, color:'var(--text2)', fontSize:12 }}>Use the target role to keep your learning focused.</p></div>
          <span style={{ fontSize:11, color:cvLoading ? 'var(--text2)' : cvSkills.length ? 'var(--green)' : 'var(--amber)' }}>{cvLoading ? 'Checking CV…' : cvSkills.length ? `${cvSkills.length} CV skills available` : 'No saved CV skills found'}</span>
        </div>
        <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:12 }}>Target role<input style={{ ...field, display:'block', marginTop:5 }} value={targetRole} onChange={event => { const value = event.target.value.slice(0, 200); setTargetRole(value); try { window.localStorage.setItem(targetRoleKey, value) } catch { toast.error('Could not save your target role on this device.') } }} placeholder="e.g. Senior Accountant, Software Developer" maxLength={200} /></label>
        <button type="button" style={{ ...secondary, marginTop:10 }} onClick={importCvSkills} disabled={cvLoading || !cvSkills.length}>Add my saved CV skills as demonstrated</button>
        <p style={{ fontSize:11, color:'var(--text2)', margin:'7px 0 0' }}>This imports skills already listed in your CV as existing evidence. It does not claim you have mastered new skills.</p>
      </section>

      <section style={{ ...panel, marginBottom:18 }}>
        <h3 style={{ margin:'0 0 5px' }}>2. Add a skill gap or development goal</h3>
        <form onSubmit={addGoal}>
          <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:12 }}>Skill or capability<input style={{ ...field, display:'block', marginTop:5 }} value={skill} onChange={event => setSkill(event.target.value)} placeholder="e.g. Advanced Excel dashboards, SQL, payroll compliance" maxLength={100} required /></label>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))', gap:10, marginTop:10 }}>
            <label style={{ fontSize:12, fontWeight:700 }}>Priority<select style={{ ...field, display:'block', marginTop:5 }} value={priority} onChange={event => setPriority(event.target.value)}><option>High</option><option>Medium</option><option>Low</option></select></label>
            <label style={{ fontSize:12, fontWeight:700 }}>Target date<input type="date" style={{ ...field, display:'block', marginTop:5 }} value={dueDate} onChange={event => setDueDate(event.target.value)} /></label>
          </div>
          <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:10 }}>Next practical action<textarea style={{ ...field, display:'block', marginTop:5, resize:'vertical' }} rows={2} value={action} onChange={event => setAction(event.target.value)} placeholder="What will you do to learn or practise this skill?" /></label>
          <label style={{ display:'block', fontSize:12, fontWeight:700, marginTop:10 }}>Evidence or proof<textarea style={{ ...field, display:'block', marginTop:5, resize:'vertical' }} rows={2} value={evidence} onChange={event => setEvidence(event.target.value)} placeholder="Record a project, certificate, work example or assessment when you have it." /></label>
          <button type="submit" style={{ ...primary, marginTop:12 }}>Add development goal</button>
        </form>
      </section>

      <section style={panel}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap', alignItems:'center' }}>
          <div><h3 style={{ margin:'0 0 4px' }}>3. Track your development</h3><p style={{ margin:0, color:'var(--text2)', fontSize:12 }}>Update each goal as you learn, practise and gather evidence.</p></div>
          <strong>{goals.length} goals</strong>
        </div>
        {!goals.length ? <p style={{ color:'var(--text2)', fontSize:13, marginBottom:0 }}>Your plan is empty. Add your first skill gap above or import skills from your saved CV.</p> : <div style={{ display:'grid', gap:10, marginTop:14 }}>
          {goals.map(item => <article key={item.id} style={{ border:'1px solid var(--border)', borderRadius:9, padding:13 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'flex-start', flexWrap:'wrap' }}>
              <div style={{ minWidth:180, flex:1 }}><strong>{item.skill}</strong><div style={{ display:'flex', gap:7, flexWrap:'wrap', marginTop:6 }}><span style={{ fontSize:10, color:item.priority === 'High' ? 'var(--amber)' : 'var(--text2)' }}>{item.priority} priority</span>{item.dueDate && <span style={{ fontSize:10, color:'var(--text2)' }}>Target: {item.dueDate}</span>}{['overdue', 'due-soon'].includes(getDevelopmentGoalDueState(item)) && <span style={{ fontSize:10, fontWeight:700, color:getDevelopmentGoalDueState(item) === 'overdue' ? 'var(--red)' : 'var(--amber)' }}>{getDevelopmentGoalDueState(item) === 'overdue' ? 'Overdue' : 'Due within 7 days'}</span>}</div></div>
              <button type="button" style={{ ...secondary, padding:'6px 9px', fontSize:11 }} onClick={() => removeGoal(item.id)}>Remove</button>
            </div>
            <label style={{ display:'block', fontSize:11, fontWeight:700, marginTop:10 }}>Progress status<select aria-label={`Status for ${item.skill}`} style={{ ...field, display:'block', marginTop:4 }} value={STATUSES.includes(item.status) ? item.status : 'To learn'} onChange={event => updateGoal(item.id, { status:event.target.value })}>{STATUSES.map(status => <option key={status}>{status}</option>)}</select></label>
            <label style={{ display:'block', fontSize:11, fontWeight:700, marginTop:9 }}>Next action<textarea aria-label={`Next action for ${item.skill}`} style={{ ...field, display:'block', marginTop:4 }} rows={2} value={item.action || ''} onChange={event => updateGoal(item.id, { action:event.target.value })} /></label>
            <label style={{ display:'block', fontSize:11, fontWeight:700, marginTop:9 }}>Evidence<textarea aria-label={`Evidence for ${item.skill}`} style={{ ...field, display:'block', marginTop:4 }} rows={2} value={item.evidence || ''} onChange={event => updateGoal(item.id, { evidence:event.target.value })} placeholder="Add a real example, project or certificate." /></label>
          </article>)}
        </div>}
      </section>
    </div>
  )
}
