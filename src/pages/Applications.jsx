import { useEffect, useMemo, useState } from 'react'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { format, isValid, parseISO } from 'date-fns'

const STATUSES = ['applied', 'interview', 'offer', 'rejected', 'ghosted']
const STATUS_LABELS = { applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', ghosted: 'Ghosted' }
const STATUS_CLASS = { applied: 'badge-blue', interview: 'badge-amber', offer: 'badge-green', rejected: 'badge-red', ghosted: 'badge-gray' }
const EMPTY = {
  company: '',
  role: '',
  applied_date: new Date().toISOString().slice(0, 10),
  status: 'applied',
  salary_offered: '',
  contact_name: '',
  contact_phone: '',
  notes: '',
  next_action: '',
}

const inputStyle = {
  width: '100%',
  minWidth: 0,
  padding: '10px 12px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 14,
  background: 'var(--surface)',
  color: 'var(--text)',
  fontFamily: 'inherit',
}

function safeDate(value) {
  if (!value) return null
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : null
}

function csvCell(value) {
  let text = String(value ?? '')
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

function exportApplications(apps) {
  const columns = [
    ['Company', 'company'],
    ['Role', 'role'],
    ['Date applied', 'applied_date'],
    ['Status', 'status'],
    ['Salary offered (KES)', 'salary_offered'],
    ['Contact person', 'contact_name'],
    ['Contact phone', 'contact_phone'],
    ['Next action', 'next_action'],
    ['Notes', 'notes'],
  ]
  const rows = [
    columns.map(([label]) => csvCell(label)).join(','),
    ...apps.map(app => columns.map(([, key]) => csvCell(app[key])).join(',')),
  ]
  const blob = new Blob(['\uFEFF', rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `kazikit-applications-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
  toast.success(`Exported ${apps.length} application${apps.length === 1 ? '' : 's'}`)
}

function Metric({ label, value, detail }) {
  return (
    <div className="card" style={{ padding: '16px 18px', minWidth: 0 }}>
      <div style={{ fontSize: 12, color: 'var(--text3)', fontWeight: 600, marginBottom: 5 }}>{label}</div>
      <div style={{ fontSize: 27, lineHeight: 1.15, fontWeight: 700, color: 'var(--ink)' }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>{detail}</div>
    </div>
  )
}

export default function Applications() {
  const { user } = useAuth()
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(false)
    pb.collection('kk_applications')
      .getList(1, 200, { filter: `user = "${user.id}"`, sort: '-created' })
      .then(result => { if (active) setApps(result.items) })
      .catch(() => { if (active) setLoadError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id])

  const reload = async () => {
    try {
      const result = await pb.collection('kk_applications')
        .getList(1, 200, { filter: `user = "${user.id}"`, sort: '-created' })
      setApps(result.items)
      setLoadError(false)
    } catch {
      toast.error('Could not refresh your applications')
    }
  }

  const counts = useMemo(() => {
    const total = apps.length
    const count = status => apps.filter(app => app.status === status).length
    const progressed = apps.filter(app => ['interview', 'offer'].includes(app.status)).length
    const decided = apps.filter(app => ['interview', 'offer', 'rejected'].includes(app.status)).length
    return {
      total,
      interviews: count('interview'),
      offers: count('offer'),
      active: count('applied'),
      responseRate: total ? Math.round((decided / total) * 100) : 0,
      progressionRate: total ? Math.round((progressed / total) * 100) : 0,
    }
  }, [apps])

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return apps.filter(app => filter === 'all' || app.status === filter)
      .filter(app => !term || [app.company, app.role, app.contact_name].some(value => String(value || '').toLocaleLowerCase().includes(term)))
  }, [apps, filter, search])

  const setField = key => event => setForm(current => ({ ...current, [key]: event.target.value }))

  const openNew = () => {
    setForm({ ...EMPTY, applied_date: new Date().toISOString().slice(0, 10) })
    setEditing(null)
    setShowForm(true)
  }

  const openEdit = app => {
    setForm({ ...EMPTY, ...app })
    setEditing(app.id)
    setShowForm(true)
  }

  const save = async () => {
    const company = String(form.company || '').trim()
    const role = String(form.role || '').trim()
    if (!company || !role) return toast.error('Company and role are required')
    if (saving) return
    setSaving(true)
    try {
      const data = {
        ...form,
        company,
        role,
        salary_offered: String(form.salary_offered || '').trim(),
        contact_name: String(form.contact_name || '').trim(),
        contact_phone: String(form.contact_phone || '').trim(),
        notes: String(form.notes || '').trim(),
        next_action: String(form.next_action || '').trim(),
        user: user.id,
      }
      if (editing) await pb.collection('kk_applications').update(editing, data)
      else await pb.collection('kk_applications').create(data)
      toast.success(editing ? 'Application updated' : 'Application logged')
      setShowForm(false)
      setEditing(null)
      await reload()
    } catch {
      toast.error('Could not save this application. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async id => {
    if (!window.confirm('Delete this application? This cannot be undone.')) return
    try {
      await pb.collection('kk_applications').delete(id)
      setApps(current => current.filter(app => app.id !== id))
      toast.success('Application deleted')
    } catch {
      toast.error('Could not delete this application')
    }
  }

  const updateStatus = async (id, status) => {
    const previous = apps.find(app => app.id === id)?.status
    setApps(current => current.map(app => app.id === id ? { ...app, status } : app))
    try {
      await pb.collection('kk_applications').update(id, { status })
      toast.success(`Status changed to ${STATUS_LABELS[status]}`)
    } catch {
      setApps(current => current.map(app => app.id === id ? { ...app, status: previous } : app))
      toast.error('Status could not be updated')
    }
  }

  const formField = (label, key, options = {}) => (
    <div style={{ gridColumn: options.full ? '1 / -1' : undefined, minWidth: 0 }}>
      <label htmlFor={`application-${key}`}>{label}</label>
      {options.multiline ? (
        <textarea id={`application-${key}`} style={{ ...inputStyle, resize: 'vertical' }} rows={3} value={form[key] || ''} onChange={setField(key)} placeholder={options.placeholder || ''} />
      ) : options.select ? (
        <select id={`application-${key}`} style={inputStyle} value={form[key] || 'applied'} onChange={setField(key)}>
          {STATUSES.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
        </select>
      ) : (
        <input id={`application-${key}`} style={inputStyle} type={options.type || 'text'} value={form[key] ?? ''} onChange={setField(key)} placeholder={options.placeholder || ''} />
      )}
    </div>
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', marginBottom: 4 }}>
        <div className="page-title">Job Applications</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-outline" onClick={() => exportApplications(filtered)} disabled={filtered.length === 0} style={{ fontSize: 13, padding: '9px 13px' }}>↓ Export CSV</button>
          <button className="btn-primary" onClick={openNew} style={{ fontSize: 13, padding: '9px 13px' }}>+ Log application</button>
        </div>
      </div>
      <p className="page-sub">Keep every application, follow-up detail and outcome in one place.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 20 }}>
        <Metric label="Applications" value={counts.total} detail="Records tracked" />
        <Metric label="Awaiting response" value={counts.active} detail="Still marked applied" />
        <Metric label="Interviews" value={counts.interviews} detail="Interview stage" />
        <Metric label="Offers" value={counts.offers} detail={`${counts.progressionRate}% reached interview or offer`} />
      </div>

      <div className="card" style={{ padding: 16, marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Your application pipeline</div>
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>Response rate: {counts.responseRate}%</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
          {STATUSES.map(status => {
            const amount = apps.filter(app => app.status === status).length
            const width = counts.total ? Math.round(amount / counts.total * 100) : 0
            return (
              <button key={status} onClick={() => setFilter(filter === status ? 'all' : status)} aria-pressed={filter === status}
                style={{ textAlign: 'left', padding: '10px 9px', borderRadius: 6, border: `1px solid ${filter === status ? 'var(--forest)' : 'var(--border)'}`, background: filter === status ? 'var(--green-light)' : 'var(--surface)', color: 'var(--text)', cursor: 'pointer', minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 4 }}>{STATUS_LABELS[status]}</div>
                <div style={{ fontSize: 19, fontWeight: 700 }}>{amount}</div>
                <div style={{ height: 4, borderRadius: 5, background: 'var(--cream-dark)', marginTop: 7, overflow: 'hidden' }}>
                  <div style={{ width: `${width}%`, height: '100%', background: 'var(--forest)' }} />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input aria-label="Search applications" style={{ ...inputStyle, width: 240, flex: '1 1 200px' }} placeholder="Search company, role or contact…" value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Filter by status" style={{ ...inputStyle, width: 170, flex: '0 1 170px' }} value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">All statuses</option>
          {STATUSES.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
        </select>
        <div style={{ fontSize: 12, color: 'var(--text3)' }}>{filtered.length} shown</div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--text2)' }}>Loading your applications…</div>
      ) : loadError ? (
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Your applications could not be loaded</div>
          <p style={{ color: 'var(--text2)', fontSize: 13, marginBottom: 14 }}>Check your connection and try again. Your saved records have not been changed.</p>
          <button className="btn-primary" onClick={reload}>Try again</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <div style={{ fontSize: 34, marginBottom: 10 }}>📭</div>
          <div style={{ fontSize: 15, color: 'var(--text2)', marginBottom: 14 }}>{apps.length ? 'No applications match this search or filter.' : 'Your application tracker is ready.'}</div>
          {apps.length ? <button className="btn-outline" onClick={() => { setSearch(''); setFilter('all') }}>Clear filters</button> : <button className="btn-primary" onClick={openNew}>Log your first application</button>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(app => {
            const applied = safeDate(app.applied_date)
            return (
              <article key={app.id} className="card" style={{ padding: '15px 17px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ width: 42, height: 42, flex: '0 0 42px', borderRadius: 9, background: 'var(--green-light)', color: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18 }}>
                    {(app.company || '?').trim().charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, overflowWrap: 'anywhere' }}>{app.company || 'Unnamed company'}</div>
                    <div style={{ fontSize: 13, color: 'var(--text2)', overflowWrap: 'anywhere' }}>{app.role || 'Role not specified'}</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 7, fontSize: 11, color: 'var(--text3)' }}>
                      {applied && <span>Applied {format(applied, 'dd MMM yyyy')}</span>}
                      {app.salary_offered && <span>Salary: KES {app.salary_offered}</span>}
                      {app.contact_name && <span>Contact: {app.contact_name}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
                    <span className={`badge ${STATUS_CLASS[app.status] || 'badge-gray'}`}>{STATUS_LABELS[app.status] || app.status || 'Unknown'}</span>
                    <select aria-label={`Change status for ${app.company}`} value={STATUSES.includes(app.status) ? app.status : 'applied'} onChange={event => updateStatus(app.id, event.target.value)} style={{ ...inputStyle, width: 132, padding: '7px 8px', fontSize: 12 }}>
                      {STATUSES.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
                    </select>
                    <button className="btn-outline" onClick={() => openEdit(app)} style={{ padding: '7px 10px', fontSize: 12 }}>Edit</button>
                    <button className="btn-outline" onClick={() => remove(app.id)} aria-label={`Delete ${app.company}`} style={{ padding: '7px 10px', fontSize: 12 }}>Delete</button>
                  </div>
                </div>
                {app.next_action && <div style={{ marginTop: 11, padding: '9px 11px', borderRadius: 5, background: 'var(--surface2)', fontSize: 12, color: 'var(--text2)' }}><strong>Next action:</strong> {app.next_action}</div>}
                {app.notes && <div style={{ marginTop: 7, fontSize: 12, color: 'var(--text3)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{app.notes}</div>}
              </article>
            )
          })}
        </div>
      )}

      {showForm && (
        <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false) }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 14 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="application-form-title" className="card" style={{ width: '100%', maxWidth: 620, maxHeight: '92dvh', overflowY: 'auto', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18 }}>
              <h2 id="application-form-title" style={{ fontSize: 21 }}>{editing ? 'Edit application' : 'Log a new application'}</h2>
              <button className="btn-outline" onClick={() => setShowForm(false)} aria-label="Close form" style={{ padding: '6px 10px' }}>✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 13 }}>
              {formField('Company *', 'company', { full: true, placeholder: 'Company or organisation' })}
              {formField('Role *', 'role', { full: true, placeholder: 'Job title' })}
              {formField('Date applied', 'applied_date', { type: 'date' })}
              {formField('Application status', 'status', { select: true })}
              {formField('Salary offered (KES)', 'salary_offered', { placeholder: 'e.g. 65000' })}
              {formField('Contact person', 'contact_name', { placeholder: 'Recruiter or HR contact' })}
              {formField('Contact phone', 'contact_phone', { placeholder: '+254…' })}
              {formField('Next action', 'next_action', { full: true, placeholder: 'e.g. Email recruiter on Monday' })}
              {formField('Notes', 'notes', { full: true, multiline: true, placeholder: 'Interview details, job link, requirements or reminders…' })}
            </div>
            <div style={{ display: 'flex', gap: 9, marginTop: 18, flexWrap: 'wrap' }}>
              <button className="btn-primary" disabled={saving} onClick={save} style={{ flex: '1 1 180px', justifyContent: 'center' }}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save application'}</button>
              <button className="btn-outline" disabled={saving} onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
