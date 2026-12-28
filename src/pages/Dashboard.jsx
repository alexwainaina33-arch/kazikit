import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import { format, differenceInDays } from 'date-fns'
import { getDashboardMetrics, getApplicationHealth, getNextAction, fetchAllPages } from '../lib/dashboard-intelligence.js'
import { hasActiveEntitlement } from '../../lib/purchase-entitlements.js'
import { getContactFollowUpQueue, summarizeContactNetwork } from '../lib/professional-contacts.js'
import { getWeekKey, getPlanProgress, normalizePlan, createDefaultPlan } from '../lib/job-search-planner.js'

const SC = {
  applied:   { label: 'Applied',   bg: '#E4EEEA', tc: '#072A24' },
  interview: { label: 'Interview', bg: '#F7F0E4', tc: '#C8963E' },
  offer:     { label: 'Offer',     bg: '#E4EEEA', tc: '#0B3B32' },
  rejected:  { label: 'Rejected',  bg: '#FDEAEA', tc: '#B83232' },
  ghosted:   { label: 'Ghosted',   bg: '#E4EEEA', tc: '#52635E' },
}

// Rotating Kenya-specific tips — 14 so each day of the fortnight is unique
const TIPS = [
  { icon: '📅', tip: 'Record the date, role, source and next action for every application so nothing gets lost.' },
  { icon: '🎯', tip: 'Compare each vacancy with your CV and prioritise the requirements you can support with real evidence.' },
  { icon: '💼', tip: 'Keep your CV headline and professional summary aligned with the roles you are actively targeting.' },
  { icon: '👥', tip: 'Build professional relationships gradually. Keep a record of useful conversations and agreed follow-ups.' },
  { icon: '⏰', tip: 'Check the application deadline and source date before spending time tailoring an application.' },
  { icon: '📧', tip: 'Use a professional email address and check your inbox and spam folder for employer replies.' },
  { icon: '💰', tip: 'Record the advertised salary range and whether it is gross, net, monthly or annual before comparing roles.' },
  { icon: '📝', tip: 'Use a short, vacancy-specific cover letter that explains relevant experience without repeating your entire CV.' },
  { icon: '🤝', tip: 'After a meaningful professional conversation, record the next step and follow up when you said you would.' },
  { icon: '📊', tip: 'Review your application outcomes regularly. Look for patterns by role, source and CV version before changing strategy.' },
  { icon: '🌐', tip: 'Check location, work authorisation, language and relocation requirements before applying internationally.' },
  { icon: '📱', tip: 'Keep a copy of the vacancy and the exact CV version you submitted so you can prepare consistently for interviews.' },
  { icon: '✍️', tip: 'Use specific action verbs and evidence in your CV. Include numbers only when you can substantiate them.' },
  { icon: '🧭', tip: 'Set a realistic weekly target for applications, networking and interview practice, then review your progress.' },
]

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(true)
  const [purchases, setPurchases] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [networkSignals] = useState(() => {
    try {
      const contacts = JSON.parse(window.localStorage.getItem('kazikit-professional-contacts:' + (user?.id || 'guest')) || '[]')
      const safeContacts = Array.isArray(contacts) ? contacts : []
      const today = new Date().toISOString().slice(0, 10)
      return { summary: summarizeContactNetwork(safeContacts, today), due: getContactFollowUpQueue(safeContacts, today).slice(0, 3) }
    } catch {
      return { summary: { total: 0, followUpsDue: 0 }, due: [] }
    }
  })
  const [savedJobCount] = useState(() => {
    try {
      const ids = JSON.parse(window.localStorage.getItem('kazikit:saved-jobs:' + (user?.id || 'guest')) || '[]')
      return Array.isArray(ids) ? ids.filter(id => typeof id === 'string').length : 0
    } catch { return 0 }
  })
  const [weeklyProgress] = useState(() => {
    try {
      const week = getWeekKey()
      const saved = JSON.parse(window.localStorage.getItem('kazikit-job-plan:' + (user?.id || 'guest') + ':' + week) || 'null')
      return getPlanProgress(normalizePlan(saved || createDefaultPlan(week), week))
    } catch {
      return getPlanProgress(createDefaultPlan())
    }
  })

  const tipIdx = (new Date().getDate() - 1) % TIPS.length
  const tip = TIPS[tipIdx]

  const firstName = user?.name?.split(' ')[0] || 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoading(true)
      setLoadError('')
      try {
        const [applicationItems, subscriptionItems] = await Promise.all([
          fetchAllPages((page, perPage) => pb.collection('kk_applications').getList(page, perPage, { filter: `user = "${user.id}"`, sort: '-created' })),
          fetchAllPages((page, perPage) => pb.collection('kk_subscriptions').getList(page, perPage, { filter: `user = "${user.id}"`, sort: '-created' })).catch(() => null),
        ])
        if (!active) return
        setApps(applicationItems)
        setPurchases(subscriptionItems)
      } catch {
        if (active) setLoadError('We could not load your application data. Check your connection and try again.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()
    return () => { active = false }
  }, [user.id, reloadKey])

  const counts = getDashboardMetrics(apps)

  const health = getApplicationHealth(apps, counts.thisWeek)
  const nextAction = getNextAction(apps)
  const hasPurchasedCV = hasActiveEntitlement(purchases, 'cv_download')
  const hasInterviewPrep = hasActiveEntitlement(purchases, 'interview_prep')

  // Stage funnel data
  const funnelData = [
    { label: 'Applied', count: apps.filter(a => a.status === 'applied').length, ...SC.applied },
    { label: 'Interview', count: counts.interviews, ...SC.interview },
    { label: 'Offer', count: counts.offers, ...SC.offer },
  ]
  const funnelMax = Math.max(...funnelData.map(f => f.count), 1)

  if (loading) {
    return (
      <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300, color: 'var(--text2)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
          <div style={{ fontSize: 14 }}>Loading your dashboard...</div>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <section role="alert" className="card" style={{ maxWidth: 620, margin: '48px auto', textAlign: 'center', padding: 32 }}>
        <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
        <h2 style={{ fontSize: 22, marginBottom: 8 }}>Your dashboard could not load</h2>
        <p style={{ color: 'var(--text2)', marginBottom: 20 }}>{loadError}</p>
        <button type="button" className="btn-primary" onClick={() => setReloadKey(key => key + 1)}>Try again</button>
      </section>
    )
  }

  return (
    <div>
      {/* ── HEADER ─────────────────────────────────────────── */}
      <div style={{ marginBottom: 28 }}>
        <div className="page-title">{greeting}, {firstName} 👋</div>
        <p className="page-sub" style={{ marginBottom: 0 }}>Here's where your job hunt stands today.</p>
      </div>

      {/* ── NEXT ACTION ALERT ──────────────────────────────── */}
      {nextAction && (
        <div style={{ background: nextAction.type === 'followup' ? 'var(--amber-light)' : 'var(--green-light)', border: `1px solid ${nextAction.type === 'followup' ? '#E3B462' : '#D5DEDA'}`, borderRadius: 'var(--radius)', padding: '14px 18px', marginBottom: 20, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>{nextAction.type === 'followup' ? '⚡' : '🎯'}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: nextAction.type === 'followup' ? 'var(--amber)' : 'var(--green)', marginBottom: 2 }}>
              {nextAction.type === 'followup'
                ? `${nextAction.count} application${nextAction.count > 1 ? 's' : ''} need${nextAction.count === 1 ? 's' : ''} a follow-up`
                : `You have ${nextAction.count} active interview${nextAction.count > 1 ? 's' : ''}`}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              {nextAction.type === 'followup'
                ? `${nextAction.app?.company} was applied to 5+ days ago. Send a follow-up email today.`
                : 'Use interview prep to practise before your next interview.'}
            </div>
          </div>
          <Link to={nextAction.type === 'followup' && nextAction.app?.id ? `/applications?open=${encodeURIComponent(nextAction.app.id)}` : nextAction.type === 'followup' ? '/applications?status=applied' : '/interview'} style={{ background: nextAction.type === 'followup' ? 'var(--amber)' : 'var(--green)', color: 'white', padding: '8px 16px', borderRadius: 7, fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
            {nextAction.type === 'followup' ? 'View applications →' : 'Go to prep →'}
          </Link>
        </div>
      )}

      {/* ── STAT CARDS ─────────────────────────────────────── */}
      <div className="dashboard-stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Applications tracked', value: counts.total,        color: '#072A24', bg: '#E4EEEA', icon: '📋', to: '/applications' },
          { label: 'Interviews',    value: counts.interviews,   color: 'var(--amber)', bg: 'var(--amber-light)', icon: '🎤', to: '/applications?status=interview' },
          { label: 'Offers',        value: counts.offers,       color: 'var(--green)', bg: 'var(--green-light)', icon: '🎉', to: '/applications?status=offer' },
          { label: 'Awaiting response', value: counts.awaitingResponse, color: 'var(--text)', bg: 'var(--surface2)', icon: '📨', to: '/applications?status=applied' },
        ].map(s => (
          <Link key={s.label} to={s.to} style={{ background: s.bg, borderRadius: 'var(--radius)', padding: '18px 16px', textDecoration: 'none', display: 'block', transition: 'transform 0.1s' }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 32, fontWeight: 700, color: s.color, lineHeight: 1 }}>{s.value}</div>
              <span style={{ fontSize: 20 }}>{s.icon}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 500 }}>{s.label}</div>
          </Link>
        ))}
      </div>

      {/* ── TIP + HEALTH ROW ───────────────────────────────── */}
      <div className="dashboard-insight-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
        {/* Daily tip */}
        <div style={{ background: 'var(--green-light)', border: '1px solid #D5DEDA', borderRadius: 'var(--radius)', padding: '14px 18px', display: 'flex', gap: 12 }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>{tip.icon}</span>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 4 }}>Tip of the day</div>
            <div style={{ fontSize: 13, color: '#0B3B32', lineHeight: 1.65 }}>{tip.tip}</div>
          </div>
        </div>
        {/* Application activity */}
        <div style={{ background: health.bg, border: `1px solid ${health.color}40`, borderRadius: 'var(--radius)', padding: '14px 18px' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: health.color, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 6 }}>Application activity</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <div style={{ fontFamily: 'Fraunces,serif', fontSize: 22, fontWeight: 700, color: health.color }}>{health.score}</div>
            <div style={{ fontSize: 12, color: 'var(--text3)' }}>{counts.thisWeek} application{counts.thisWeek === 1 ? '' : 's'} in the last 7 days</div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{health.msg}</div>
        </div>
      </div>


      {/* ── CONNECTED WORKFLOWS ───────────────────────────── */}
      <div className="dashboard-connected-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 20 }}>
        <section className="card" aria-label="Network follow-up summary">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>👥 Network follow-ups</div>
            <Link to="/network" style={{ color: 'var(--green)', fontSize: 11, fontWeight: 650 }}>Open CRM →</Link>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginBottom: 8 }}>
            <strong style={{ fontSize: 25, color: networkSignals.summary.followUpsDue ? 'var(--amber)' : 'var(--green)' }}>{networkSignals.summary.followUpsDue}</strong>
            <span style={{ fontSize: 11, color: 'var(--text2)' }}>due or overdue · {networkSignals.summary.total} saved contacts</span>
          </div>
          {networkSignals.due.length ? <div style={{ display: 'grid', gap: 7 }}>{networkSignals.due.map(contact => <Link key={contact.id} to={'/network?contact=' + encodeURIComponent(contact.id)} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: 'var(--text)', textDecoration: 'none', borderTop: '1px solid var(--border)', paddingTop: 7, fontSize: 11 }}><span><strong>{contact.name}</strong>{contact.company ? ' · ' + contact.company : ''}</span><span style={{ color: 'var(--amber)', whiteSpace: 'nowrap' }}>{contact.nextReminder}</span></Link>)}</div> : <p style={{ color: 'var(--text2)', fontSize: 11, margin: 0 }}>No network reminders are due. Add contacts and follow-up dates in the CRM to keep relationships moving.</p>}
        </section>
        <section className="card" aria-label="Weekly job plan progress">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>🗓️ Weekly job plan</div>
            <Link to="/job-search-plan" style={{ color: 'var(--green)', fontSize: 11, fontWeight: 650 }}>Open plan →</Link>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginBottom: 9 }}><strong style={{ fontSize: 25 }}>{weeklyProgress.percentage}%</strong><span style={{ fontSize: 11, color: 'var(--text2)' }}>{weeklyProgress.completed} of {weeklyProgress.target} actions completed</span></div>
          <div role="progressbar" aria-label="Weekly job plan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={weeklyProgress.percentage} style={{ height: 8, background: 'var(--surface2)', borderRadius: 6, overflow: 'hidden' }}><div style={{ height: '100%', width: weeklyProgress.percentage + '%', background: 'var(--green)', borderRadius: 6, transition: 'width .2s ease' }} /></div>
          <p style={{ color: 'var(--text2)', fontSize: 11, margin: '8px 0 0' }}>Progress is read from this device's private weekly plan. Update tasks in the planner.</p>
        </section>

        <section className="card" aria-label="Saved job opportunities">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>★ Saved opportunities</div>
            <Link to="/jobs?saved=1" style={{ color: 'var(--green)', fontSize: 11, fontWeight: 650 }}>Review saved →</Link>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginBottom: 8 }}>
            <strong style={{ fontSize: 25 }}>{savedJobCount}</strong>
            <span style={{ fontSize: 11, color: 'var(--text2)' }}>saved roles on this device</span>
          </div>
          <p style={{ color: 'var(--text2)', fontSize: 11, margin: 0 }}>{savedJobCount ? 'Review these opportunities, tailor your CV, or add an application to your tracker.' : 'Save interesting vacancies in Find Jobs and they will appear here.'}</p>
        </section>
      </div>

      {/* ── MAIN CONTENT: funnel + quick actions + recent ─── */}
      <div className="dashboard-main-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>

        {/* Application funnel */}
        <div className="card">
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>📊 Your application pipeline</div>
          {funnelData.map(f => (
            <div key={f.label} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                <span style={{ fontSize: 13, color: 'var(--text2)' }}>{f.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: f.tc }}>{f.count}</span>
              </div>
              <div style={{ height: 8, background: 'var(--surface2)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: f.bg, borderRadius: 4, width: `${(f.count / funnelMax) * 100}%`, border: `1px solid ${f.tc}40`, transition: 'width 0.6s ease' }} />
              </div>
            </div>
          ))}
          {/* Status breakdown */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(SC).map(([key, s]) => {
                const c = apps.filter(a => a.status === key).length
                return c > 0 ? (
                  <Link key={key} to={'/applications?status=' + key} style={{ background: s.bg, color: s.tc, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, textDecoration: 'none' }}>
                    {s.label} {c} ↗
                  </Link>
                ) : null
              })}
            </div>
          </div>
          <Link to="/applications" style={{ display: 'block', marginTop: 14, fontSize: 13, color: 'var(--green)', fontWeight: 600 }}>View all applications →</Link>
        </div>

        {/* Quick actions */}
        <div className="card">
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>⚡ Quick actions</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button onClick={() => navigate('/applications?new=1')} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 9, background: 'var(--green-light)', border: '1px solid #D5DEDA', cursor: 'pointer', fontFamily: 'inherit', width: '100%', textAlign: 'left' }}>
              <span style={{ fontSize: 20, flexShrink: 0 }}>➕</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>Log a new application</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>Track a company you just applied to</div>
              </div>
            </button>
            <button onClick={() => navigate('/cv')} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 9, background: '#E4EEEA', border: '1px solid #D5DEDA', cursor: 'pointer', fontFamily: 'inherit', width: '100%', textAlign: 'left' }}>
              <span style={{ fontSize: 20, flexShrink: 0 }}>📄</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#072A24' }}>Update my CV</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>Edit sections, reorder, download PDF</div>
              </div>
            </button>
            <button onClick={() => navigate('/interview')} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 9, background: 'var(--amber-light)', border: '1px solid #E3B462', cursor: 'pointer', fontFamily: 'inherit', width: '100%', textAlign: 'left' }}>
              <span style={{ fontSize: 20, flexShrink: 0 }}>🎯</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--amber)' }}>Practise interview questions</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>Role-specific questions based on your CV and vacancy</div>
              </div>
            </button>
            {purchases && !hasPurchasedCV && apps.length > 0 && (
              <button onClick={() => navigate('/upgrade')} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 9, background: 'var(--green)', border: 'none', cursor: 'pointer', fontFamily: 'inherit', width: '100%', textAlign: 'left' }}>
                <span style={{ fontSize: 20, flexShrink: 0 }}>🖨️</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'white' }}>Download CV as PDF — Ksh 70</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>A4, no watermarks, print-ready</div>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── RECENT APPLICATIONS ────────────────────────────── */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ fontFamily: 'DM Sans', fontSize: 14, fontWeight: 700 }}>Recent applications</h3>
          <Link to="/applications" style={{ fontSize: 13, color: 'var(--green)', fontWeight: 600, textDecoration: 'none' }}>View all {counts.total > 5 ? `(${counts.total})` : ''} →</Link>
        </div>

        {apps.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>📭</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>No applications yet</div>
            <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 20 }}>Log your first application to start tracking your job hunt.</p>
            <Link to="/applications" className="btn-primary" style={{ display: 'inline-flex', fontSize: 13, padding: '9px 20px' }}>
              Log first application →
            </Link>
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Company', 'Role', 'Applied', 'Status', 'Days ago'].map(h => (
                  <th key={h} style={{ textAlign: 'left', fontSize: 11, color: 'var(--text3)', fontWeight: 600, paddingBottom: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apps.slice(0, 6).map(a => {
                const sc = SC[a.status] || SC.applied
                const appliedAt = new Date(a.applied_date || a.created)
                const hasValidAppliedAt = Number.isFinite(appliedAt.getTime())
                const daysAgo = hasValidAppliedAt ? differenceInDays(new Date(), appliedAt) : null
                const needsFollowUp = a.status === 'applied' && daysAgo !== null && daysAgo >= 5
                return (
                  <tr key={a.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '11px 0', fontSize: 14, fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--green-light)', color: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, fontFamily: 'Fraunces,serif', flexShrink: 0 }}>
                          {a.company?.charAt(0)?.toUpperCase()}
                        </div>
                        <Link to={`/applications?open=${encodeURIComponent(a.id)}`} style={{ color: 'inherit', textDecoration: 'none' }}>{a.company}</Link>
                      </div>
                    </td>
                    <td style={{ padding: '11px 0 11px 8px', fontSize: 13, color: 'var(--text2)' }}>{a.role}</td>
                    <td style={{ padding: '11px 0 11px 8px', fontSize: 12, color: 'var(--text3)', whiteSpace: 'nowrap' }}>
                      {a.applied_date && Number.isFinite(new Date(a.applied_date).getTime()) ? format(new Date(a.applied_date), 'dd MMM') : '—'}
                    </td>
                    <td style={{ padding: '11px 0 11px 8px' }}>
                      <span style={{ background: sc.bg, color: sc.tc, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, textTransform: 'capitalize' }}>
                        {a.status}
                      </span>
                    </td>
                    <td style={{ padding: '11px 0 11px 8px', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {daysAgo !== null ? (
                        <span style={{ color: needsFollowUp ? 'var(--amber)' : 'var(--text3)', fontWeight: needsFollowUp ? 700 : 400 }}>
                          {daysAgo === 0 ? 'Today' : `${daysAgo}d`}
                          {needsFollowUp && ' ⚡'}
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {/* ── UPSELL STRIP (only if not purchased) ───────────── */}
      {purchases && !hasInterviewPrep && counts.interviews > 0 && (
        <div style={{ marginTop: 16, background: 'var(--amber-light)', border: '1px solid #E3B462', borderRadius: 'var(--radius)', padding: '14px 18px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>🎯</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--amber)' }}>You have {counts.interviews} interview{counts.interviews !== 1 ? 's' : ''} — are you prepared?</div>
            <div style={{ fontSize: 13, color: '#072A24' }}>Practise structured, role-specific questions and improve your answers. One-time Ksh 79.</div>
          </div>
          <Link to="/upgrade" style={{ background: 'var(--amber)', color: 'white', padding: '9px 18px', borderRadius: 8, fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
            Unlock for Ksh 79 →
          </Link>
        </div>
      )}
    </div>
  )
}