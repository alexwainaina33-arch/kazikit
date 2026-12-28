import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { addContactInteraction, getContactFollowUpQueue, getContactMessageTemplate, normalizeProfessionalContact, normalizeProfessionalContacts, summarizeContactNetwork } from '../lib/professional-contacts'

const panel = { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:18 }
const field = { width:'100%', minWidth:0, border:'1px solid var(--border)', borderRadius:8, padding:10, background:'var(--surface)', color:'var(--text)', font:'inherit', fontSize:13, boxSizing:'border-box' }
const primary = { border:0, borderRadius:8, padding:'9px 13px', background:'var(--green)', color:'#fff', fontWeight:700, cursor:'pointer', font:'inherit' }
const secondary = { ...primary, background:'var(--surface)', color:'var(--text)', border:'1px solid var(--border)' }
const TYPES = ['Recruiter','Hiring manager','Professional contact','Referral','Other']
const CHANNELS = ['Email','Phone','LinkedIn','Meeting','Other']
const empty = { name:'', company:'', role:'', type:'Recruiter', email:'', phone:'', profileUrl:'', notes:'', nextReminder:'' }

function loadContacts(key) {
  try {
    const raw = window.localStorage.getItem(key) || '[]'
    const value = JSON.parse(raw)
    const normalized = normalizeProfessionalContacts(value)
    // Persist the sanitised representation immediately so malformed legacy rows
    // and duplicate identifiers are not carried forward in browser storage.
    if (JSON.stringify(value) !== JSON.stringify(normalized)) {
      window.localStorage.setItem(key, JSON.stringify(normalized))
    }
    return normalized
  } catch { return [] }
}

export default function ProfessionalContacts() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const storageKey = useMemo(() => `kazikit-professional-contacts:${user?.id || 'guest'}`, [user?.id])
  const [contactStore, setContactStore] = useState(() => ({ key: storageKey, items: loadContacts(storageKey) }))
  // Do not read one account's records during render and then let an earlier
  // account's empty state overwrite them when authentication resolves.
  const contacts = contactStore.key === storageKey ? contactStore.items : []

  useEffect(() => {
    if (contactStore.key !== storageKey) {
      setContactStore({ key: storageKey, items: loadContacts(storageKey) })
    }
  }, [storageKey, contactStore.key])

  useEffect(() => {
    if (contactStore.key !== storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(contactStore.items))
    } catch {
      // Keep the in-memory contact view available if browser storage is full.
    }
  }, [storageKey, contactStore])
  const [templateKind, setTemplateKind] = useState('application_follow_up')
  const [messageDraft, setMessageDraft] = useState('')
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [selection, setSelection] = useState(() => ({ key: storageKey, id: searchParams.get('contact') || null }))
  const selectedId = selection.key === storageKey ? selection.id : null
  const setSelectedId = id => setSelection({ key: storageKey, id })
  const [interaction, setInteraction] = useState('')
  const [channel, setChannel] = useState('Email')
  const [saving, setSaving] = useState(false)
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`

  const persist = next => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
      setContactStore({ key: storageKey, items: next })
      return true
    } catch {
      toast.error('Could not save contacts on this device. Check available storage.')
      return false
    }
  }
  const summary = summarizeContactNetwork(contacts, today)
  const due = getContactFollowUpQueue(contacts, today)
  const filtered = contacts.filter(item => typeFilter === 'All' || item.type === typeFilter)
    .filter(item => !search.trim() || [item.name,item.company,item.role,item.email].some(value => String(value || '').toLowerCase().includes(search.trim().toLowerCase())))
  const selected = contacts.find(item => item.id === selectedId)
  const buildTemplate = () => setMessageDraft(getContactMessageTemplate(templateKind, selected || {}))
  const copyDraft = async () => {
    if (!messageDraft) return
    try { await navigator.clipboard.writeText(messageDraft); toast.success('Message copied. Review it before sending.') }
    catch { toast.error('Clipboard access is unavailable. Select and copy the draft manually.') }
  }

  const openNew = () => { setForm(empty); setEditingId(null); setShowForm(true) }
  const openEdit = item => {
    setForm({ name:item.name, company:item.company, role:item.role, type:item.type, email:item.email, phone:item.phone, profileUrl:item.profileUrl, notes:item.notes, nextReminder:item.nextReminder })
    setEditingId(item.id)
    setShowForm(true)
  }
  const saveContact = event => {
    event.preventDefault()
    if (saving) return
    const result = normalizeProfessionalContact(form)
    if (result.error) return toast.error(result.error)
    const duplicate = contacts.some(item => item.id !== editingId && item.email && item.email === result.contact.email && result.contact.email)
    if (duplicate) return toast.error('A contact with this email already exists.')
    setSaving(true)
    const now = new Date().toISOString()
    const next = editingId
      ? contacts.map(item => item.id === editingId ? { ...item, ...result.contact, id:item.id, history:item.history || [], createdAt:item.createdAt, updatedAt:now } : item)
      : [{ ...result.contact, id:crypto.randomUUID(), createdAt:now, updatedAt:now }, ...contacts]
    if (persist(next)) {
      setShowForm(false)
      setEditingId(null)
      toast.success(editingId ? 'Contact updated.' : 'Contact saved.')
    }
    setSaving(false)
  }
  const removeContact = item => {
    if (!window.confirm(`Delete ${item.name} and their interaction history from this device?`)) return
    if (persist(contacts.filter(contact => contact.id !== item.id))) {
      if (selectedId === item.id) setSelectedId(null)
      toast.success('Contact deleted.')
    }
  }
  const addInteraction = event => {
    event.preventDefault()
    if (!selected) return
    const result = addContactInteraction(selected, { channel, message:interaction, id:crypto.randomUUID(), at:new Date().toISOString() })
    if (result.error) return toast.error(result.error)
    if (persist(contacts.map(item => item.id === selected.id ? result.contact : item))) {
      setInteraction('')
      toast.success('Interaction added to timeline.')
    }
  }
  const markFollowUpDone = item => {
    if (persist(contacts.map(contact => contact.id === item.id ? { ...contact, nextReminder:'' , updatedAt:new Date().toISOString() } : contact))) toast.success('Follow-up reminder cleared.')
  }
  const exportContacts = () => {
    const blob = new Blob([JSON.stringify(contacts, null, 2)], { type:'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kazikit-professional-contacts.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return <div>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, flexWrap:'wrap', marginBottom:18 }}>
      <div><div className="page-title">Recruiter & Network CRM</div><p className="page-sub" style={{ marginBottom:0 }}>Keep professional contacts, conversation history and follow-up reminders organised.</p><p style={{ color:'var(--text2)', fontSize:11, margin:'7px 0 0' }}>Private to this browser profile and account. Contacts are stored locally on this device, not synced to KaziKit cloud storage.</p></div>
      <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}><button type="button" style={secondary} onClick={exportContacts} disabled={!contacts.length}>Export backup</button><button type="button" style={primary} onClick={openNew}>＋ Add contact</button></div>
    </div>

    <section style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))', gap:9, marginBottom:16 }}>
      {[['Contacts',summary.total],['Recruiters',summary.recruiters],['Referrals',summary.referrals],['With email',summary.withEmail],['Follow-ups due',summary.followUpsDue]].map(([label,value]) => <div key={label} style={panel}><div style={{ fontSize:11, color:'var(--text2)' }}>{label}</div><strong style={{ fontSize:25 }}>{value}</strong></div>)}
    </section>

    <section style={{ ...panel, marginBottom:16 }}>
      <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap', alignItems:'center' }}><div><h3 style={{ margin:'0 0 4px' }}>Follow-up queue</h3><p style={{ margin:0, color:'var(--text2)', fontSize:11 }}>Reminders due today or overdue.</p></div><strong>{due.length} due</strong></div>
      {!due.length ? <p style={{ color:'var(--text2)', fontSize:12, marginBottom:0 }}>No follow-ups due. Add reminder dates to contacts when you next need to reach out.</p> : <div style={{ display:'grid', gap:7, marginTop:12 }}>{due.map(item => <div key={item.id} style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center', flexWrap:'wrap', border:'1px solid var(--border)', borderRadius:8, padding:10 }}><div><strong style={{ fontSize:12 }}>{item.name}</strong><div style={{ fontSize:10, color:'var(--text2)' }}>{item.company || item.role || item.type} · Due {item.nextReminder}</div></div><div style={{ display:'flex', gap:6 }}><button type="button" style={{ ...secondary, padding:'6px 9px', fontSize:11 }} onClick={() => setSelectedId(item.id)}>Open</button><button type="button" style={{ ...secondary, padding:'6px 9px', fontSize:11 }} onClick={() => markFollowUpDone(item)}>Clear reminder</button></div></div>)}</div>}
    </section>

    <section style={panel}>
      <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center', flexWrap:'wrap', marginBottom:12 }}><div><h3 style={{ margin:'0 0 4px' }}>Your contacts</h3><p style={{ margin:0, color:'var(--text2)', fontSize:11 }}>Select a contact to review their details and timeline.</p></div><strong>{filtered.length} shown</strong></div>
      <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(145px,220px)', gap:8, marginBottom:12 }}><input aria-label="Search contacts" style={field} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, company, role or email…" /><select aria-label="Filter contact type" style={field} value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option>All</option>{TYPES.map(type => <option key={type}>{type}</option>)}</select></div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap:9 }}>
        {filtered.map(item => <article key={item.id} style={{ border:'1px solid var(--border)', borderRadius:9, padding:12, background:selectedId === item.id ? 'var(--surface2)' : 'transparent' }}>
          <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'flex-start' }}><div style={{ minWidth:0 }}><strong style={{ fontSize:13 }}>{item.name}</strong><div style={{ fontSize:11, color:'var(--text2)', marginTop:3 }}>{item.role || item.type}{item.company ? ` · ${item.company}` : ''}</div></div><span style={{ fontSize:9, border:'1px solid var(--border)', borderRadius:20, padding:'3px 7px', whiteSpace:'nowrap' }}>{item.type}</span></div>
          {item.email && <div style={{ fontSize:11, marginTop:9, overflowWrap:'anywhere' }}>{item.email}</div>}
          {item.nextReminder && <div style={{ fontSize:10, color:item.nextReminder <= today ? 'var(--amber)' : 'var(--text2)', marginTop:7 }}>Follow up: {item.nextReminder}</div>}
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:10 }}><button type="button" style={{ ...primary, padding:'6px 9px', fontSize:11 }} onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}>{selectedId === item.id ? 'Close details' : 'View timeline'}</button><button type="button" style={{ ...secondary, padding:'6px 9px', fontSize:11 }} onClick={() => openEdit(item)}>Edit</button><button type="button" style={{ ...secondary, padding:'6px 9px', fontSize:11 }} onClick={() => removeContact(item)}>Delete</button></div>
        </article>)}
      </div>
      {!filtered.length && <p style={{ color:'var(--text2)', fontSize:12, marginBottom:0 }}>{contacts.length ? 'No contacts match this search or filter.' : 'No contacts yet. Add your first recruiter or professional contact to start building your network.'}</p>}
    </section>

    {selected && <section style={{ ...panel, marginTop:16 }} aria-label="Selected contact details">
      <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap', alignItems:'center' }}><div><h3 style={{ margin:'0 0 4px' }}>{selected.name} · Interaction history</h3><p style={{ margin:0, color:'var(--text2)', fontSize:11 }}>{selected.company} {selected.role ? `· ${selected.role}` : ''}</p></div><button type="button" style={secondary} onClick={() => openEdit(selected)}>Edit contact</button></div>
      {selected.profileUrl && <p style={{ fontSize:12, marginBottom:0 }}><a href={selected.profileUrl} target="_blank" rel="noreferrer">Open professional profile ↗</a></p>}
      {selected.notes && <p style={{ fontSize:12, color:'var(--text2)', whiteSpace:'pre-wrap' }}>{selected.notes}</p>}
      <div style={{ border:'1px solid var(--border)', borderRadius:9, padding:12, marginTop:12 }}>
        <strong style={{ fontSize:12 }}>Communication templates</strong><p style={{ color:'var(--text2)', fontSize:11, margin:'4px 0 9px' }}>Prepare a personalised message, then review and send it yourself. KaziKit never sends messages automatically.</p>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}><select aria-label="Message template" style={{ ...field, maxWidth:260 }} value={templateKind} onChange={event => setTemplateKind(event.target.value)}><option value="application_follow_up">Application follow-up</option><option value="connection_request">LinkedIn connection request</option><option value="thank_you">Interview thank-you</option><option value="referral_request">Referral / guidance request</option><option value="recruiter_reply">Reply to recruiter</option></select><button type="button" style={secondary} onClick={buildTemplate}>Create draft</button><button type="button" style={secondary} onClick={copyDraft} disabled={!messageDraft}>Copy draft</button></div>
        <textarea aria-label="Message draft" rows={8} style={{ ...field, display:'block', marginTop:9, resize:'vertical' }} value={messageDraft} onChange={event => setMessageDraft(event.target.value)} placeholder="Choose a template and create a draft. You can edit it before copying." />
      </div>
      <form onSubmit={addInteraction} style={{ borderTop:'1px solid var(--border)', paddingTop:12, marginTop:12 }}>
        <strong style={{ fontSize:12 }}>Record a conversation or action</strong>
        <div style={{ display:'grid', gridTemplateColumns:'minmax(120px,180px) minmax(0,1fr) auto', gap:8, marginTop:8, alignItems:'end' }}><label style={{ fontSize:11 }}>Channel<select style={{ ...field, display:'block', marginTop:4 }} value={channel} onChange={event => setChannel(event.target.value)}>{CHANNELS.map(item => <option key={item}>{item}</option>)}</select></label><label style={{ fontSize:11 }}>What happened?<input style={{ ...field, display:'block', marginTop:4 }} value={interaction} onChange={event => setInteraction(event.target.value)} maxLength={1000} placeholder="e.g. Recruiter requested an updated CV" /></label><button type="submit" style={primary}>Add note</button></div>
      </form>
      <div style={{ marginTop:14 }}><strong style={{ fontSize:12 }}>Timeline ({selected.history?.length || 0})</strong>{selected.history?.length ? <div style={{ display:'grid', gap:8, marginTop:9 }}>{[...selected.history].reverse().map((item,index) => <div key={item.id || item.at + index} style={{ borderLeft:'2px solid var(--border)', padding:'3px 0 3px 10px' }}><div style={{ fontSize:12 }}>{item.message}</div><div style={{ fontSize:10, color:'var(--text2)', marginTop:3 }}>{item.channel} · {item.at ? new Date(item.at).toLocaleString() : 'Date not recorded'}</div></div>)}</div> : <p style={{ color:'var(--text2)', fontSize:11 }}>No interactions recorded yet.</p>}</div>
    </section>}

    {showForm && <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false) }} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.52)', display:'grid', placeItems:'center', zIndex:1200, padding:14 }}>
      <section role="dialog" aria-modal="true" aria-labelledby="contact-form-title" style={{ ...panel, width:'100%', maxWidth:620, maxHeight:'92dvh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center' }}><h2 id="contact-form-title" style={{ fontSize:19, margin:0 }}>{editingId ? 'Edit contact' : 'Add professional contact'}</h2><button type="button" style={secondary} onClick={() => setShowForm(false)}>Close</button></div>
        <form onSubmit={saveContact} style={{ marginTop:14 }}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:10 }}>
            {[
              ['Full name','name','e.g. Jane Mwangi','text'],
              ['Company / organisation','company','Employer or agency','text'],
              ['Role / position','role','Recruiter, HR Manager…','text'],
              ['Email address','email','name@example.com','email'],
              ['Phone','phone','Optional contact number','tel'],
              ['Professional profile URL','profileUrl','LinkedIn or portfolio URL','url'],
            ].map(([label,key,placeholder,type]) => <label key={key} style={{ fontSize:11, fontWeight:700 }}>{label}<input type={type} style={{ ...field, display:'block', marginTop:4 }} value={form[key]} onChange={event => setForm(current => ({ ...current,[key]:event.target.value }))} placeholder={placeholder} /></label>)}
            <label style={{ fontSize:11, fontWeight:700 }}>Contact type<select style={{ ...field, display:'block', marginTop:4 }} value={form.type} onChange={event => setForm(current => ({ ...current,type:event.target.value }))}>{TYPES.map(item => <option key={item}>{item}</option>)}</select></label>
            <label style={{ fontSize:11, fontWeight:700 }}>Next follow-up date<input type="date" style={{ ...field, display:'block', marginTop:4 }} value={form.nextReminder} onChange={event => setForm(current => ({ ...current,nextReminder:event.target.value }))} /></label>
            <label style={{ gridColumn:'1 / -1', fontSize:11, fontWeight:700 }}>Private notes<textarea rows={3} style={{ ...field, display:'block', marginTop:4 }} value={form.notes} onChange={event => setForm(current => ({ ...current,notes:event.target.value }))} placeholder="How you met, interests, role requirements or useful context…" /></label>
          </div>
          <div style={{ display:'flex', gap:8, marginTop:14 }}><button type="submit" disabled={saving} style={primary}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save contact'}</button><button type="button" style={secondary} onClick={() => setShowForm(false)}>Cancel</button></div>
        </form>
      </section>
    </div>}
  </div>
}
