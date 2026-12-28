import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { pb } from '../api/pocketbase'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { format, isValid, parseISO } from 'date-fns'
import { getApplicationInsights, getMonthlyApplications, getNextActionQueue } from '../lib/application-insights'
import { readApplicationIntelligence, writeApplicationIntelligence, addApplicationActivity, getFollowUpQueue, completeApplicationFollowUp, scheduleApplicationFollowUp, createApplicationCvSnapshot, deleteApplicationCvSnapshot, prepareApplicationCvWorkingCopy, compareApplicationCvSnapshot } from '../lib/application-intelligence'
import { getStaleApplications } from '../lib/application-attention'
import { getApplicationNextBestActions } from '../lib/application-next-actions'
import { createApplicationInterviewPrefill } from '../lib/application-interview'
import { getApplicationJourney } from '../lib/application-journey'
import { APPLICATION_OUTCOMES, getApplicationOutcomeInsights, recordApplicationOutcome } from '../lib/application-outcomes'
import { parseApplicationCsv } from '../lib/application-import'
import { prepareApplicationNetworkContact } from '../lib/application-network'
import { normalizeProfessionalContacts } from '../lib/professional-contacts'
import { fetchAllPages } from '../lib/dashboard-intelligence.js'
import { loadCandidateProfile } from '../lib/candidate-profile.js'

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
  contact_email: '',
  follow_up_date: '',
  activity_note: '',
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

function displayDate(value) {
  const parsed = safeDate(String(value || ''))
  return parsed ? format(parsed, 'dd MMM yyyy') : 'Date not recorded'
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
    ['Contact email', 'contact_email'],
    ['Next action', 'next_action'],
    ['Follow-up date', 'follow_up_date'],
    ['Notes', 'notes'],
    ['Employer outcomes / milestones', 'outcomes'],
  ]
  const rows = [
    columns.map(([label]) => csvCell(label)).join(','),
    ...apps.map(app => columns.map(([, key]) => {
      const intelligence = readApplicationIntelligence(app.notes)
      const value = key === 'notes' ? intelligence.notes : key === 'contact_email' ? intelligence.contact_email : key === 'follow_up_date' ? intelligence.follow_up_date : key === 'outcomes' ? intelligence.activity.filter(item => item.message.startsWith('Outcome recorded: ')).map(item => `${item.at} ${item.message}`).join(' | ') : app[key]
      return csvCell(value)
    }).join(',')),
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
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialCreateRequested = searchParams.get('new') === '1'
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(initialCreateRequested)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(() => initialCreateRequested ? { ...EMPTY, applied_date: new Date().toISOString().slice(0, 10) } : EMPTY)
  const [filter, setFilter] = useState(() => {
    const requested = searchParams.get('status')
    return STATUSES.includes(requested) ? requested : 'all'
  })
  const [viewMode, setViewMode] = useState('board')
  const [search, setSearch] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [outcomeType, setOutcomeType] = useState('interview_scheduled')
  const [outcomeDetail, setOutcomeDetail] = useState('')
  const [outcomeSaving, setOutcomeSaving] = useState(false)
  const [snapshotSaving, setSnapshotSaving] = useState(false)
  const [snapshotComparison, setSnapshotComparison] = useState(null)
  const [comparingSnapshot, setComparingSnapshot] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [importPreview, setImportPreview] = useState(null)
  const [importFileName, setImportFileName] = useState('')
  const [importing, setImporting] = useState(false)
  const [jobPrefill, setJobPrefill] = useState(() => {
    try {
      const value = JSON.parse(window.sessionStorage.getItem('kazikit:application-prefill') || 'null')
      return value && typeof value === 'object' ? value : null
    } catch { return null }
  })

  const requestedApplicationId = searchParams.get('open')
  useEffect(() => {
    let active = true
    fetchAllPages((page, perPage) => pb.collection('kk_applications')
      .getList(page, perPage, { filter: `user = "${user.id}"`, sort: '-created' }))
      .then(items => {
        if (!active) return
        setApps(items)
        if (initialCreateRequested) {
          setForm({
            ...EMPTY,
            applied_date: new Date().toISOString().slice(0, 10),
            company: typeof jobPrefill?.company === 'string' ? jobPrefill.company : '',
            role: typeof jobPrefill?.role === 'string' ? jobPrefill.role : '',
            notes: typeof jobPrefill?.description === 'string' && jobPrefill.description
              ? `Vacancy description from ${jobPrefill.source || 'KaziKit'}: ${jobPrefill.description}`
              : '',
            next_action: jobPrefill ? 'Review vacancy and decide whether to apply' : '',
          })
          setEditing(null)
          setShowForm(true)
          setSearchParams({}, { replace: true })
        } else if (requestedApplicationId) {
          const requestedApplication = items.find(app => app.id === requestedApplicationId)
          if (requestedApplication) {
            const intelligence = readApplicationIntelligence(requestedApplication.notes)
            setForm({ ...EMPTY, ...requestedApplication, notes: intelligence.notes, contact_email: intelligence.contact_email, follow_up_date: intelligence.follow_up_date, activity_note: '' })
            setEditing(requestedApplication.id)
            setShowForm(true)
          } else {
            toast.error('That application could not be found. It may have been deleted.')
          }
          setSearchParams({}, { replace: true })
        }
      })
      .catch(() => { if (active) setLoadError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id, initialCreateRequested, requestedApplicationId, setSearchParams, jobPrefill])

  const reload = async () => {
    try {
      const items = await fetchAllPages((page, perPage) => pb.collection('kk_applications')
        .getList(page, perPage, { filter: `user = "${user.id}"`, sort: '-created' }))
      setApps(items)
      setLoadError(false)
    } catch {
      toast.error('Could not refresh your applications')
    }
  }

  const counts = useMemo(() => getApplicationInsights(apps), [apps])
  const outcomeInsights = useMemo(() => getApplicationOutcomeInsights(apps), [apps])
  const monthly = useMemo(() => getMonthlyApplications(apps), [apps])
  const actionQueue = useMemo(() => {
    const combined = new Map([...getNextActionQueue(apps), ...getFollowUpQueue(apps)].map(app => [app.id, app]))
    return [...combined.values()].sort((a, b) => {
      const aDate = readApplicationIntelligence(a.notes).follow_up_date
      const bDate = readApplicationIntelligence(b.notes).follow_up_date
      if (aDate && bDate) return aDate.localeCompare(bDate)
      if (aDate) return -1
      if (bDate) return 1
      return String(b.updated || b.created || '').localeCompare(String(a.updated || a.created || ''))
    })
  }, [apps])
  const followUpQueue = useMemo(() => getFollowUpQueue(apps), [apps])
  const staleApplications = useMemo(() => getStaleApplications(apps), [apps])
  const nextBestActions = useMemo(() => getApplicationNextBestActions(apps), [apps])
  const maxMonthly = Math.max(1, ...monthly.map(item => item.count))

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return apps.filter(app => filter === 'all' || app.status === filter)
      .filter(app => !term || [app.company, app.role, app.contact_name, readApplicationIntelligence(app.notes).contact_email].some(value => String(value || '').toLocaleLowerCase().includes(term)))
  }, [apps, filter, search])

  const setField = key => event => setForm(current => ({ ...current, [key]: event.target.value }))

  const openNew = () => {
    setForm({ ...EMPTY, applied_date: new Date().toISOString().slice(0, 10) })
    setEditing(null)
    setShowForm(true)
  }

  const openEdit = app => {
    const intelligence = readApplicationIntelligence(app.notes)
    setForm({ ...EMPTY, ...app, notes: intelligence.notes, contact_email: intelligence.contact_email, follow_up_date: intelligence.follow_up_date, activity_note: '' })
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
      const previousIntelligence = editing
        ? readApplicationIntelligence(apps.find(app => app.id === editing)?.notes)
        : { activity: [] }
      // Send only collection fields. Editing forms are hydrated from PocketBase
      // records, so spreading the form would also resend system metadata.
      const data = {
        company,
        role,
        applied_date: String(form.applied_date || ''),
        status: STATUSES.includes(form.status) ? form.status : 'applied',
        salary_offered: String(form.salary_offered || '').trim(),
        contact_name: String(form.contact_name || '').trim(),
        contact_phone: String(form.contact_phone || '').trim(),
        next_action: String(form.next_action || '').trim(),
        notes: writeApplicationIntelligence({
          ...previousIntelligence,
          notes: form.notes,
          contact_email: form.contact_email,
          follow_up_date: form.follow_up_date,
          activity: previousIntelligence.activity,
          ...(jobPrefill && !editing ? {
            job_description: jobPrefill.description,
            job_source: jobPrefill.source || 'career-fit-analysis',
          } : {}),
        }),
        user: user.id,
      }
      // Keep intelligence metadata inside the existing notes field; these are UI-only fields, not PocketBase columns.
      delete data.contact_email
      delete data.follow_up_date
      delete data.activity_note
      delete data.activity
      const activityMessage = String(form.activity_note || '').trim()
      data.notes = addApplicationActivity(data.notes, editing ? 'Application details updated' : 'Application created')
      if (activityMessage) data.notes = addApplicationActivity(data.notes, activityMessage)
      if (editing) await pb.collection('kk_applications').update(editing, data)
      else await pb.collection('kk_applications').create(data)
      if (!editing && jobPrefill) {
        window.sessionStorage.removeItem('kazikit:application-prefill')
        setJobPrefill(null)
      }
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
    const existing = apps.find(app => app.id === id)
    const previous = existing?.status
    if (!existing || previous === status) return
    const notes = addApplicationActivity(existing.notes, `Status changed from ${STATUS_LABELS[previous] || previous} to ${STATUS_LABELS[status]}`)
    setApps(current => current.map(app => app.id === id ? { ...app, status, notes } : app))
    try {
      await pb.collection('kk_applications').update(id, { status, notes })
      toast.success(`Status changed to ${STATUS_LABELS[status]}`)
    } catch {
      // Do not let a late failed request overwrite a newer status chosen by
      // the user while this request was in flight.
      setApps(current => current.map(app => app.id === id && app.status === status
        ? { ...app, status: previous, notes: existing.notes }
        : app))
      toast.error('Status could not be updated')
    }
  }

  const prepareInterview = app => {
    const prefill = createApplicationInterviewPrefill(app);
    if (!prefill) return toast.error('Add a role title before preparing an interview.');
    try {
      window.sessionStorage.setItem('kazikit:interview-job', JSON.stringify(prefill));
      navigate('/interview');
    } catch {
      toast.error('Could not pass this application to Interview Studio.');
    }
  }

  const scheduleQuickFollowUp = async app => {
    const scheduled = scheduleApplicationFollowUp(app.notes, 'Check application status', 7);
    try {
      await pb.collection('kk_applications').update(app.id, scheduled);
      setApps(current => current.map(item => item.id === app.id ? { ...item, ...scheduled } : item));
      toast.success(`Follow-up scheduled for ${app.company}`);
    } catch {
      toast.error('Could not schedule this follow-up');
    }
  }

  const markFollowUpComplete = async app => {
    const completion = completeApplicationFollowUp(app.notes, app.next_action);
    try {
      await pb.collection('kk_applications').update(app.id, completion);
      setApps(current => current.map(item => item.id === app.id ? { ...item, ...completion } : item));
      toast.success(`Follow-up completed for ${app.company}`);
    } catch {
      toast.error('Could not record this completed follow-up');
    }
  }

  const readImportFile = async event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.name.toLocaleLowerCase().endsWith('.csv')) return toast.error('Choose a CSV file exported from a spreadsheet.')
    try {
      const text = await file.text()
      setImportFileName(file.name)
      setImportPreview(parseApplicationCsv(text, apps))
      setShowImport(true)
    } catch {
      toast.error('Could not read this CSV file')
    }
  }

  const importApplications = async () => {
    if (!importPreview || importPreview.errors.length || !importPreview.rows.length || importing) return
    setImporting(true)
    let created = 0
    try {
      for (const item of importPreview.rows) {
        const notes = writeApplicationIntelligence({ notes: item.notes, contact_email: item.contact_email, follow_up_date: item.follow_up_date, activity: [{ message: 'Application imported from CSV', at: new Date().toISOString() }] })
        const record = { company: item.company, role: item.role, applied_date: item.applied_date, status: item.status, salary_offered: item.salary_offered, contact_name: item.contact_name, contact_phone: item.contact_phone, next_action: item.next_action, notes, user: user.id }
        await pb.collection('kk_applications').create(record)
        created += 1
      }
      toast.success(`Imported ${created} application${created === 1 ? '' : 's'}${importPreview.duplicates.length ? `; skipped ${importPreview.duplicates.length} duplicates` : ''}`)
      setShowImport(false)
      setImportPreview(null)
      setImportFileName('')
      await reload()
    } catch {
      await reload()
      toast.error(`Import stopped after ${created} of ${importPreview.rows.length} records. Saved records remain; review the tracker before retrying.`)
    } finally {
      setImporting(false)
    }
  }


  const saveCurrentCvSnapshot = async application => {
    if (!application || snapshotSaving) return
    setSnapshotSaving(true)
    try {
      const cv = await loadCandidateProfile(pb.collection('kk_cvs'), user.id)
      const intelligence = readApplicationIntelligence(application.notes)
      const notes = createApplicationCvSnapshot(application.notes, cv, new Date().toISOString(), {
        role: application.role,
        company: application.company,
        job_url: intelligence.job_url,
      })
      await pb.collection('kk_applications').update(application.id, { notes })
      setApps(current => current.map(item => item.id === application.id ? { ...item, notes } : item))
      const version = readApplicationIntelligence(notes).cv_versions.at(-1)?.version
      toast.success('Saved CV snapshot v' + version + ' for ' + application.company)
    } catch (error) {
      toast.error(error instanceof TypeError || error instanceof RangeError ? error.message : 'Could not save a CV snapshot. Save your CV first, then try again.')
    } finally {
      setSnapshotSaving(false)
    }
  }

  const deleteCvSnapshot = async (application, snapshot) => {
    if (!application || !snapshot || !window.confirm('Delete CV snapshot v' + snapshot.version + ' for ' + application.company + '? This cannot be undone.')) return;
    try {
      const notes = deleteApplicationCvSnapshot(application.notes, snapshot.version);
      await pb.collection('kk_applications').update(application.id, { notes });
      setApps(current => current.map(item => item.id === application.id ? { ...item, notes } : item));
      if (snapshotComparison?.applicationId === application.id && snapshotComparison.version === snapshot.version) setSnapshotComparison(null);
      toast.success('Deleted CV snapshot v' + snapshot.version);
    } catch (error) {
      toast.error(error instanceof TypeError ? error.message : 'Could not delete this CV snapshot');
    }
  }

  const openCvSnapshotForEditing = (application, snapshot) => {
    try {
      const workingCopy = prepareApplicationCvWorkingCopy(snapshot);
      window.sessionStorage.setItem('kazikit:cv-working-copy', JSON.stringify({
        ...workingCopy,
        application: { company: application.company, role: application.role },
      }));
      navigate('/cv');
    } catch (error) {
      toast.error(error instanceof TypeError || error instanceof RangeError ? error.message : 'Could not open this CV version');
    }
  }

  const compareCvSnapshot = async (application, snapshot) => {
    if (comparingSnapshot) return
    setComparingSnapshot(true)
    setSnapshotComparison(null)
    try {
      const currentCv = await loadCandidateProfile(pb.collection('kk_cvs'), user.id)
      const comparison = compareApplicationCvSnapshot(snapshot, currentCv)
      setSnapshotComparison({ applicationId: application.id, ...comparison })
    } catch (error) {
      toast.error(error instanceof TypeError ? error.message : 'Could not compare this snapshot with your current CV')
    } finally {
      setComparingSnapshot(false)
    }
  }

  const downloadCvSnapshot = (application, snapshot) => {
    const payload = {
      application: { company: application.company, role: application.role, applied_date: application.applied_date },
      version: snapshot.version,
      created_at: snapshot.created_at,
      profile_photo_included: false,
      cv: snapshot.content,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kazikit-' + String(application.company || 'application').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-') + '-cv-v' + snapshot.version + '.json'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    toast.success('Downloaded CV snapshot v' + snapshot.version)
  }

  const saveOutcome = async () => {
    const application = apps.find(app => app.id === editing)
    if (!application || outcomeSaving) return
    setOutcomeSaving(true)
    try {
      const notes = recordApplicationOutcome(application.notes, outcomeType, outcomeDetail)
      await pb.collection('kk_applications').update(application.id, { notes })
      setApps(current => current.map(app => app.id === application.id ? { ...app, notes } : app))
      setOutcomeDetail('')
      toast.success('Employer outcome added to the timeline')
    } catch (error) {
      toast.error(error instanceof RangeError ? error.message : 'Could not save this outcome')
    } finally {
      setOutcomeSaving(false)
    }
  }

  const saveContactToNetwork = () => {
    if (!editing) return toast.error('Save this application before linking its contact to your network.')
    const application = apps.find(item => item.id === editing)
    if (!application) return toast.error('Save this application before linking its contact.')
    const details = readApplicationIntelligence(application.notes)
    const contactDetails = {
      name: form.contact_name,
      company: form.company,
      role: form.role,
      email: form.contact_email || details.contact_email,
      phone: form.contact_phone,
    }
    let existing = []
    try {
      existing = normalizeProfessionalContacts(JSON.parse(window.localStorage.getItem(`kazikit-professional-contacts:${user.id}`) || '[]'))
      const result = prepareApplicationNetworkContact(contactDetails, existing, {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
      })
      if (result.error) return toast.error(result.error)
      const contact = result.contact || result.duplicate
      const next = result.duplicate ? existing : [contact, ...existing]
      window.localStorage.setItem(`kazikit-professional-contacts:${user.id}`, JSON.stringify(next))
      toast.success(result.duplicate ? 'This contact is already in your Network CRM. Opening it.' : 'Contact saved to your Network CRM on this device.')
      navigate(`/network?contact=${encodeURIComponent(contact.id)}`)
    } catch {
      toast.error('Could not save this contact to your local Network CRM. Check browser storage and try again.')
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
          <button className="btn-outline" onClick={() => document.getElementById('application-csv-import')?.click()} style={{ fontSize: 13, padding: '9px 13px' }}>↑ Import CSV</button>
          <input id="application-csv-import" type="file" accept=".csv,text/csv" onChange={readImportFile} style={{ display: 'none' }} />
          <button className="btn-outline" onClick={() => exportApplications(filtered)} disabled={filtered.length === 0} style={{ fontSize: 13, padding: '9px 13px' }}>↓ Export CSV</button>
          <button className="btn-primary" onClick={openNew} style={{ fontSize: 13, padding: '9px 13px' }}>+ Log application</button>
        </div>
      </div>
      <p className="page-sub">Keep every application, follow-up detail and outcome in one place.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10, marginBottom: 20 }}>
        <Metric label="Applications" value={counts.total} detail="Records tracked" />
        <Metric label="Awaiting response" value={counts.applied} detail="Still marked applied" />
        <Metric label="Interviews" value={counts.interviews} detail="Interview stage" />
        <Metric label="Offers" value={counts.offers} detail={`${counts.interviewRate}% reached interview or offer`} />
        <Metric label="Overdue follow-ups" value={followUpQueue.filter(app => app.followUpState === 'overdue').length} detail="Need your attention" />
      </div>

      <section className="card" aria-label="Recorded employer outcomes" style={{ padding: '13px 16px', marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div><strong style={{ fontSize: 13 }}>Employer milestones you recorded</strong><div style={{ color: 'var(--text3)', fontSize: 11, marginTop: 3 }}>{outcomeInsights.applicationsWithOutcomes} applications with milestones · {outcomeInsights.totalEvents} milestones recorded</div></div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
            <span>Interviews: <strong>{outcomeInsights.interview_scheduled + outcomeInsights.interview_completed}</strong></span>
            <span>Offers received: <strong>{outcomeInsights.offer_received}</strong></span>
            <span>Accepted: <strong>{outcomeInsights.offer_accepted}</strong></span>
            <span>Declined: <strong>{outcomeInsights.offer_declined}</strong></span>
          </div>
        </div>
        <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 6 }}>These are separate from pipeline stages above. Only milestones you manually add to an application timeline are counted; KaziKit does not infer employer responses.</div>
      </section>

      <div className="card" style={{ padding: 16, marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Your application pipeline</div>
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>Recorded response rate: {counts.responseRate}%</div>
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

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(260px, .8fr)', gap: 14, marginBottom: 18 }}>
        <section className="card" aria-label="Job search performance" style={{ padding: 17 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Job search performance</div>
          <p style={{ color: 'var(--text3)', fontSize: 12, marginBottom: 14 }}>Your application funnel and six-month activity.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 18 }}>
            <div><div style={{ fontSize: 11, color: 'var(--text3)' }}>Response rate</div><strong style={{ fontSize: 21 }}>{counts.responseRate}%</strong></div>
            <div><div style={{ fontSize: 11, color: 'var(--text3)' }}>Interview rate</div><strong style={{ fontSize: 21 }}>{counts.interviewRate}%</strong></div>
            <div><div style={{ fontSize: 11, color: 'var(--text3)' }}>Offer / progressed</div><strong style={{ fontSize: 21 }}>{counts.offerRate}%</strong></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'end', gap: 9, height: 104, borderBottom: '1px solid var(--border)', padding: '0 2px 1px' }}>
            {monthly.map(item => (
              <div key={item.key} title={`${item.label}: ${item.count} applications`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'end', alignItems: 'center', gap: 5 }}>
                <strong style={{ fontSize: 11, color: 'var(--text2)' }}>{item.count}</strong>
                <div style={{ width: '100%', maxWidth: 42, height: `${Math.max(4, item.count / maxMonthly * 68)}px`, borderRadius: '5px 5px 0 0', background: 'var(--forest)', opacity: item.count ? 1 : .22 }} />
                <span style={{ fontSize: 10, color: 'var(--text3)' }}>{item.label}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8 }}>Monthly applications by date applied. Response rate = interview, offer or rejected stages ÷ all tracked applications. Interview rate = interview or offer stages ÷ all tracked applications. Offer / progressed = offers ÷ interview or offer stages.</div>
        </section>
        <section className="card" aria-label="Follow-up action list" style={{ padding: 17 }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 11, marginBottom: 14, background: 'var(--surface2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 4 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>KaziKit recommended next steps</div>
              <span className="badge badge-amber">{nextBestActions.length} suggestions</span>
            </div>
            <p style={{ color: 'var(--text3)', fontSize: 11, marginBottom: 9 }}>Prioritised from your saved dates, pipeline stages and activity. KaziKit explains each suggestion and never assumes an employer has replied.</p>
            {nextBestActions.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {nextBestActions.slice(0, 3).map(item => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 9, padding: '8px 9px', borderRadius: 7, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 650 }}>{item.company} · {item.role}</div>
                      <div style={{ fontSize: 11, color: 'var(--text)', marginTop: 2 }}>{item.title}</div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>{item.reason}</div>
                    </div>
                    <button type="button" className="btn-outline" onClick={() => {
                      const app = apps.find(record => record.id === item.id)
                      if (!app) return
                      if (item.type === 'interview_prep') prepareInterview(app)
                      else openEdit(app)
                    }} style={{ flexShrink: 0, padding: '6px 8px', fontSize: 10 }}>{item.type === 'interview_prep' ? 'Prepare' : 'Review'}</button>
                  </div>
                ))}
                {nextBestActions.length > 3 && <div style={{ fontSize: 10, color: 'var(--text3)' }}>Showing 3 highest-priority suggestions from {nextBestActions.length} recorded opportunities.</div>}
              </div>
            ) : <div style={{ fontSize: 11, color: 'var(--text2)' }}>You are up to date. New suggestions appear when an application needs attention.</div>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 4 }}>
            <div style={{ fontWeight: 700 }}>Follow-up actions</div>
            <span className="badge badge-amber">{actionQueue.length} open</span>
          </div>
          <p style={{ color: 'var(--text3)', fontSize: 12, marginBottom: 12 }}>Actions saved in each application record.</p>
          {actionQueue.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {actionQueue.slice(0, 5).map(app => {
                const details = readApplicationIntelligence(app.notes);
                const state = getFollowUpQueue([app])[0]?.followUpState;
                return (
                  <div key={app.id} style={{ padding: '9px 10px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)' }}>
                    <button type="button" onClick={() => openEdit(app)} style={{ width: '100%', textAlign: 'left', padding: 0, border: 0, background: 'transparent', color: 'var(--text)', cursor: 'pointer' }}>
                      <div style={{ fontWeight: 650, fontSize: 12 }}>{app.company} · {app.role}</div>
                      <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{app.next_action || 'Scheduled follow-up'}</div>
                      {details.follow_up_date && <div style={{ fontSize: 11, color: state === 'overdue' ? 'var(--ochre)' : 'var(--text3)', marginTop: 4 }}>{state === 'overdue' ? 'Overdue · ' : state === 'today' ? 'Due today · ' : 'Due '}{displayDate(details.follow_up_date)}</div>}
                    </button>
                    <button type="button" className="btn-outline" onClick={() => markFollowUpComplete(app)} style={{ marginTop: 8, padding: '6px 9px', fontSize: 10 }}>✓ Mark follow-up done</button>
                  </div>
                );
              })}
              {actionQueue.length > 5 && <div style={{ fontSize: 11, color: 'var(--text3)' }}>And {actionQueue.length - 5} more actions in your tracker.</div>}
            </div>
          ) : <div style={{ fontSize: 13, color: 'var(--text2)', padding: '14px 0' }}>No open next actions yet. Add a next action to an application to build your follow-up list.</div>}
          <div style={{ borderTop: '1px solid var(--border)', marginTop: 13, paddingTop: 10, fontSize: 12, color: counts.missingNextAction ? 'var(--ochre)' : 'var(--text2)' }}>
            {counts.missingNextAction} active application{counts.missingNextAction === 1 ? '' : 's'} without a next action
          </div>
        </section>
      </div>

      {staleApplications.length > 0 && (
        <section className="card" aria-label="Applications needing attention" style={{ padding: 17, marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 5 }}>
            <div style={{ fontWeight: 700 }}>Applications needing attention</div>
            <span className="badge badge-amber">{staleApplications.length} waiting</span>
          </div>
          <p style={{ color: 'var(--text3)', fontSize: 12, marginBottom: 12 }}>
            These applications have been marked Applied for at least 14 days, with no next action or follow-up date recorded.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 9 }}>
            {staleApplications.slice(0, 5).map(app => (
              <div key={app.id} style={{ border: '1px solid var(--border)', borderRadius: 7, padding: 11, background: 'var(--surface)' }}>
                <div style={{ fontWeight: 650, fontSize: 13 }}>{app.company} · {app.role}</div>
                <div style={{ color: 'var(--ochre)', fontSize: 11, marginTop: 4 }}>Waiting {app.daysWaiting} days</div>
                <div style={{ color: 'var(--text3)', fontSize: 11, marginTop: 5 }}>Consider checking the application status or recording the next step.</div>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 9 }}>
                  <button type="button" className="btn-outline" onClick={() => openEdit(app)} style={{ padding: '6px 9px', fontSize: 11 }}>Review application</button>
                  <button type="button" className="btn-primary" onClick={() => scheduleQuickFollowUp(app)} style={{ padding: '6px 9px', fontSize: 11 }}>Schedule follow-up in 7 days</button>
                </div>
              </div>
            ))}
          </div>
          {staleApplications.length > 5 && <div style={{ color: 'var(--text3)', fontSize: 11, marginTop: 9 }}>Showing 5 of {staleApplications.length} applications. Search or filter the tracker to find the rest.</div>}
        </section>
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <div role="group" aria-label="Application layout" style={{ display: 'flex', gap: 5 }}>
          <button className={viewMode === 'board' ? 'btn-primary' : 'btn-outline'} aria-pressed={viewMode === 'board'} onClick={() => setViewMode('board')} style={{ padding: '8px 11px', fontSize: 12 }}>Pipeline board</button>
          <button className={viewMode === 'list' ? 'btn-primary' : 'btn-outline'} aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} style={{ padding: '8px 11px', fontSize: 12 }}>List view</button>
        </div>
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
      ) : viewMode === 'board' ? (
        <div aria-label="Application pipeline board" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 9, alignItems: 'start' }}>
          {STATUSES.map(status => {
            const columnApps = filtered.filter(app => app.status === status)
            return (
              <section key={status} aria-label={`${STATUS_LABELS[status]} applications`} style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 9, padding: 9, minHeight: 170 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5, marginBottom: 9 }}>
                  <strong style={{ fontSize: 12 }}>{STATUS_LABELS[status]}</strong>
                  <span className="badge badge-gray">{columnApps.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {columnApps.map(app => (
                    <article key={app.id} className="card" style={{ padding: 10, borderRadius: 7 }}>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{app.company}</div>
                      <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{app.role}</div>
                      {app.applied_date && <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 6 }}>Applied {displayDate(app.applied_date)}</div>}
                      {app.next_action && <div style={{ fontSize: 11, background: 'var(--surface2)', borderRadius: 5, padding: 6, marginTop: 7 }}><strong>Next:</strong> {app.next_action}</div>}
                      {readApplicationIntelligence(app.notes).follow_up_date && <div style={{ fontSize: 10, color: getFollowUpQueue([app])[0]?.followUpState === 'overdue' ? 'var(--ochre)' : 'var(--text3)', marginTop: 5 }}>Follow up: {displayDate(readApplicationIntelligence(app.notes).follow_up_date)}</div>}
                      <select aria-label={`Move ${app.company} to another stage`} value={status} onChange={event => updateStatus(app.id, event.target.value)} style={{ ...inputStyle, fontSize: 11, padding: '6px 7px', marginTop: 8 }}>
                        {STATUSES.map(option => <option key={option} value={option}>{STATUS_LABELS[option]}</option>)}
                      </select>
                      <button className="btn-outline" onClick={() => openEdit(app)} style={{ width: '100%', justifyContent: 'center', padding: '6px 8px', fontSize: 11, marginTop: 6 }}>Open details</button>
                      {status === 'interview' && <button className="btn-primary" onClick={() => prepareInterview(app)} style={{ width: '100%', justifyContent: 'center', padding: '7px 8px', fontSize: 11, marginTop: 6 }}>Prepare for interview →</button>}
                    </article>
                  ))}
                  {!columnApps.length && <div style={{ fontSize: 11, color: 'var(--text3)', textAlign: 'center', padding: '18px 4px' }}>No applications</div>}
                </div>
              </section>
            )
          })}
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
                      {readApplicationIntelligence(app.notes).contact_email && <span>Email: {readApplicationIntelligence(app.notes).contact_email}</span>}
                      {readApplicationIntelligence(app.notes).follow_up_date && <span>Follow up: {displayDate(readApplicationIntelligence(app.notes).follow_up_date)}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
                    <span className={`badge ${STATUS_CLASS[app.status] || 'badge-gray'}`}>{STATUS_LABELS[app.status] || app.status || 'Unknown'}</span>
                    <select aria-label={`Change status for ${app.company}`} value={STATUSES.includes(app.status) ? app.status : 'applied'} onChange={event => updateStatus(app.id, event.target.value)} style={{ ...inputStyle, width: 132, padding: '7px 8px', fontSize: 12 }}>
                      {STATUSES.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
                    </select>
                    {app.status === 'interview' && <button className="btn-primary" onClick={() => prepareInterview(app)} style={{ padding: '7px 10px', fontSize: 12 }}>Prepare interview</button>}
                    <button className="btn-outline" onClick={() => openEdit(app)} style={{ padding: '7px 10px', fontSize: 12 }}>Edit</button>
                    <button className="btn-outline" onClick={() => remove(app.id)} aria-label={`Delete ${app.company}`} style={{ padding: '7px 10px', fontSize: 12 }}>Delete</button>
                  </div>
                </div>
                {app.next_action && <div style={{ marginTop: 11, padding: '9px 11px', borderRadius: 5, background: 'var(--surface2)', fontSize: 12, color: 'var(--text2)' }}><strong>Next action:</strong> {app.next_action}</div>}
                {readApplicationIntelligence(app.notes).notes && <div style={{ marginTop: 7, fontSize: 12, color: 'var(--text3)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{readApplicationIntelligence(app.notes).notes}</div>}
              </article>
            )
          })}
        </div>
      )}

      {showImport && importPreview && (
        <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !importing) setShowImport(false) }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.52)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: 14 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="application-import-title" className="card" style={{ width: '100%', maxWidth: 760, maxHeight: '90dvh', overflowY: 'auto', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 10 }}><h2 id="application-import-title" style={{ fontSize: 20 }}>Import applications</h2><button className="btn-outline" disabled={importing} onClick={() => setShowImport(false)} aria-label="Close import" style={{ padding: '6px 10px' }}>✕</button></div>
            <div style={{ color: 'var(--text2)', fontSize: 12, marginBottom: 12 }}>{importFileName} · {importPreview.total} rows detected · Maximum 500 rows and 1 MB.</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 13 }}>
              <Metric label="Ready to import" value={importPreview.rows.length} detail="New application records" />
              <Metric label="Duplicates" value={importPreview.duplicates.length} detail="Will be skipped" />
              <Metric label="Validation errors" value={importPreview.errors.length} detail="Must be fixed first" />
            </div>
            {importPreview.errors.length > 0 && <div role="alert" style={{ border: '1px solid var(--ochre)', borderRadius: 7, padding: 11, marginBottom: 12, color: 'var(--text)', fontSize: 12 }}><strong>Import blocked — fix these issues in your CSV:</strong><ul style={{ margin: '7px 0 0', paddingLeft: 19 }}>{importPreview.errors.slice(0, 12).map((error, index) => <li key={index}>{error}</li>)}</ul>{importPreview.errors.length > 12 && <div>And {importPreview.errors.length - 12} more errors.</div>}</div>}
            {importPreview.duplicates.length > 0 && <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 12 }}>Duplicates are matched by company, role and application date (case-insensitive). They will not be created again.</div>}
            {importPreview.rows.length > 0 && <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 7, marginBottom: 14 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}><thead><tr>{['Company','Role','Date applied','Status'].map(label => <th key={label} style={{ textAlign: 'left', padding: 9, background: 'var(--surface2)' }}>{label}</th>)}</tr></thead><tbody>{importPreview.rows.slice(0, 8).map((item,index) => <tr key={index}>{[item.company,item.role,item.applied_date,item.status].map((value,i) => <td key={i} style={{ padding: 9, borderTop: '1px solid var(--border)' }}>{value}</td>)}</tr>)}</tbody></table>{importPreview.rows.length > 8 && <div style={{ padding: 8, color: 'var(--text3)' }}>Showing first 8 of {importPreview.rows.length} valid records.</div>}</div>}
            <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 13 }}>No records are created during preview. If validation errors exist, the entire import is blocked. A network failure during saving can leave already-created records in place; KaziKit reports the exact completed count so you can review before retrying.</div>
            <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}><button className="btn-primary" disabled={importing || importPreview.errors.length > 0 || importPreview.rows.length === 0} onClick={importApplications} style={{ flex: '1 1 180px', justifyContent: 'center' }}>{importing ? 'Importing…' : `Import ${importPreview.rows.length} applications`}</button><button className="btn-outline" disabled={importing} onClick={() => setShowImport(false)}>Cancel</button></div>
          </section>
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
              {formField('Contact email', 'contact_email', { placeholder: 'recruiter@company.com' })}
              {formField('Next action', 'next_action', { full: true, placeholder: 'e.g. Email recruiter about interview feedback' })}
              {formField('Follow-up / interview date', 'follow_up_date', { type: 'date' })}
              {formField('Notes', 'notes', { full: true, multiline: true, placeholder: 'Interview details, job link, requirements or reminders…' })}
              {formField('Add to activity timeline', 'activity_note', { full: true, multiline: true, placeholder: 'e.g. HR confirmed the interview will be online. Keep this factual.' })}
              <div style={{ gridColumn: '1 / -1', border: '1px solid var(--border)', borderRadius: 8, padding: 11 }}>
                <div style={{ fontSize: 12, fontWeight: 650 }}>Recruiter & Network CRM</div>
                <p style={{ fontSize: 11, color: 'var(--text3)', margin: '4px 0 9px' }}>Copy this application's contact person into your private, device-local Network CRM. It will not send a message or sync the contact to cloud storage.</p>
                <button type="button" className="btn-outline" disabled={!editing || !String(form.contact_name || '').trim()} onClick={saveContactToNetwork} style={{ padding: '7px 10px', fontSize: 11 }}>Save contact to Network CRM</button>
              </div>
              {editing && (() => {
                const application = apps.find(app => app.id === editing)
                const intelligence = readApplicationIntelligence(application?.notes)
                const history = intelligence.activity
                const journey = getApplicationJourney({ ...application, activity: history })
                return <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  <section aria-label="Application CV snapshot history" style={{ border: '1px solid var(--border)', borderRadius: 9, padding: 13, marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: 13 }}>CV versions for this application</strong>
                        <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 3 }}>{intelligence.cv_versions.length} of 10 saved versions · profile photo is excluded</div>
                      </div>
                      <button type="button" className="btn-primary" disabled={snapshotSaving} onClick={() => saveCurrentCvSnapshot(application)} style={{ padding: '7px 10px', fontSize: 11 }}>{snapshotSaving ? 'Saving snapshot…' : '＋ Save current CV version'}</button>
                    </div>
                    <p style={{ color: 'var(--text3)', fontSize: 11, margin: '8px 0 10px' }}>Save the CV currently in your profile as a named, job-linked copy. Versions keep their own content and can be reopened or compared without overwriting the archived copy. The newest 10 are retained.</p>
                    {intelligence.cv_versions.length ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                        {[...intelligence.cv_versions].reverse().map(snapshot => (
                          <div key={snapshot.version} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, border: '1px solid var(--border)', borderRadius: 7, padding: '8px 10px', background: 'var(--surface2)' }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 650 }}>v{snapshot.version} · {snapshot.label || snapshot.content.full_name || 'CV version'}</div>
                              <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 3 }}>{snapshot.content.full_name || 'Candidate'} · {isValid(new Date(snapshot.created_at)) ? format(new Date(snapshot.created_at), 'dd MMM yyyy, HH:mm') : snapshot.created_at}</div>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              <button type="button" className="btn-outline" disabled={comparingSnapshot} onClick={() => compareCvSnapshot(application, snapshot)} style={{ padding: '6px 9px', fontSize: 10 }}>{comparingSnapshot ? 'Comparing…' : '⇄ Compare'}</button>
                              <button type="button" className="btn-outline" onClick={() => openCvSnapshotForEditing(application, snapshot)} style={{ padding: '6px 9px', fontSize: 10 }}>✎ Edit a copy</button>
                              <button type="button" className="btn-outline" onClick={() => downloadCvSnapshot(application, snapshot)} style={{ padding: '6px 9px', fontSize: 10 }}>↓ Export JSON</button>
                              <button type="button" className="btn-outline" onClick={() => deleteCvSnapshot(application, snapshot)} style={{ padding: '6px 9px', fontSize: 10, color: 'var(--red)' }}>Delete</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : <div style={{ color: 'var(--text3)', fontSize: 11 }}>No CV version has been captured for this application yet.</div>}
                    {snapshotComparison?.applicationId === application.id && (
                      <div role="status" aria-label="CV snapshot comparison" style={{ marginTop: 10, padding: 11, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                        <strong style={{ fontSize: 12 }}>Snapshot v{snapshotComparison.version || 'saved'} compared with your current CV</strong>
                        {snapshotComparison.changedCount === 0 ? (
                          <p style={{ fontSize: 11, color: 'var(--text2)', margin: '6px 0 0' }}>No differences found in the saved CV sections.</p>
                        ) : (
                          <>
                            <p style={{ fontSize: 11, color: 'var(--text2)', margin: '6px 0' }}>{snapshotComparison.changedCount} section{snapshotComparison.changedCount === 1 ? '' : 's'} differ. The archived snapshot has not been changed.</p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {snapshotComparison.changedFields.map(item => <span key={item.field} style={{ fontSize: 10, border: '1px solid var(--border)', borderRadius: 20, padding: '3px 8px', color: 'var(--text2)' }}>{item.label}</span>)}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </section>
                  {intelligence.cover_letter && <section aria-label="Saved cover letter" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 9, padding: 13, marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                      <strong style={{ fontSize: 13 }}>Saved cover letter</strong>
                      <span style={{ color: 'var(--text3)', fontSize: 11 }}>{intelligence.cover_letter_saved_at && isValid(new Date(intelligence.cover_letter_saved_at)) ? format(new Date(intelligence.cover_letter_saved_at), 'dd MMM yyyy, HH:mm') : 'Saved'}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 240, overflowY: 'auto' }}>{intelligence.cover_letter}</div>
                  </section>}
                  {journey && <section aria-label="Application stage journey" style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 9, padding: 13, marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                      <div><div style={{ fontWeight: 700, fontSize: 13 }}>Application journey</div><div style={{ color: 'var(--text3)', fontSize: 11, marginTop: 3 }}>{journey.totalDays} days in your pipeline · {journey.transitions} recorded stage change{journey.transitions === 1 ? '' : 's'}</div></div>
                      <span className="badge badge-amber">{journey.currentStageLabel} · {journey.currentStageDays}d</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))', gap: 7, marginTop: 12 }}>
                      {journey.durations.map((item, index) => <div key={item.stage + index} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 7, padding: 9 }}><div style={{ color: 'var(--text3)', fontSize: 10 }}>{item.label}</div><div style={{ fontSize: 19, fontWeight: 700, marginTop: 3 }}>{item.days}<span style={{ fontSize: 10, fontWeight: 500, marginLeft: 3 }}>days</span></div><div style={{ height: 4, background: 'var(--border)', borderRadius: 5, marginTop: 7, overflow: 'hidden' }}><div style={{ height: '100%', width: journey.totalDays ? Math.min(100, item.days / journey.totalDays * 100) + '%' : '0%', background: item.current ? 'var(--ochre)' : 'var(--green)' }} /></div></div>)}
                    </div>
                    {journey.hasInferredStage && <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 9 }}>Some older stage history was not recorded. The current stage is shown, but no missing transition date has been invented.</div>}
                  </section>}
                  <section aria-label="Record employer outcome" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginBottom: 14 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Record an employer outcome</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr) auto', gap: 8, alignItems: 'end' }}>
                      <label style={{ minWidth: 0, fontSize: 11 }}>Milestone<select aria-label="Employer outcome milestone" value={outcomeType} onChange={event => setOutcomeType(event.target.value)} style={{ ...inputStyle, marginTop: 4, fontSize: 12, padding: '8px 9px' }}>{APPLICATION_OUTCOMES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                      <label style={{ minWidth: 0, fontSize: 11 }}>Optional factual note<input aria-label="Employer outcome note" value={outcomeDetail} maxLength={500} onChange={event => setOutcomeDetail(event.target.value)} placeholder="e.g. HR confirmed the interview date" style={{ ...inputStyle, marginTop: 4, fontSize: 12, padding: '8px 9px' }} /></label>
                      <button type="button" className="btn-primary" disabled={outcomeSaving} onClick={saveOutcome} style={{ padding: '9px 12px', fontSize: 11 }}>{outcomeSaving ? 'Saving…' : 'Add outcome'}</button>
                    </div>
                    <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 6 }}>Records a dated event in this application only. It does not automatically change the pipeline status.</div>
                  </section>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 9 }}>Application timeline ({history.length})</div>
                  {history.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {[...history].reverse().map((item, index) => <div key={item.at + item.message + index} style={{ borderLeft: '2px solid var(--border)', padding: '2px 0 2px 11px' }}>
                      <div style={{ fontSize: 12, color: 'var(--text)', overflowWrap: 'anywhere' }}>{item.message}</div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 3 }}>{isValid(new Date(item.at)) ? format(new Date(item.at), 'dd MMM yyyy, HH:mm') : item.at}</div>
                    </div>)}
                  </div> : <div style={{ fontSize: 12, color: 'var(--text3)' }}>No activity recorded yet. Updates and status changes will appear here.</div>}
                </div>
              })()}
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
