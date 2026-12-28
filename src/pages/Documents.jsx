import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { decryptVaultDocument, encryptVaultDocument } from '../lib/document-vault'
import { pb } from '../api/pocketbase'
import { createApplicationDocumentLink, filterApplicationDocuments, updateApplicationDocumentLink } from '../lib/application-document-links'
import { filterOwnedVaultRecords, isOwnedVaultRecord, summarizeVaultStorage } from '../lib/document-vault-management'

const DB_NAME = 'kazikit-private-document-vault'
const STORE_NAME = 'documents'

function openVaultDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('This browser does not support local document storage'))
    const request = window.indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('ownerId', 'ownerId', { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open your local document vault'))
  })
}

async function vaultRequest(mode, operation) {
  const database = await openVaultDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const request = operation(transaction.objectStore(STORE_NAME))
    let result
    request.onsuccess = () => { result = request.result }
    request.onerror = () => { database.close(); reject(request.error || new Error('Document vault operation failed')) }
    transaction.oncomplete = () => { database.close(); resolve(result) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Document vault transaction failed')) }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('Document vault transaction was cancelled')) }
  })
}

async function deleteOwnedVaultDocuments(ownerId) {
  const database = await openVaultDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const index = transaction.objectStore(STORE_NAME).index('ownerId')
    const request = index.openCursor(IDBKeyRange.only(ownerId))
    let deletedCount = 0
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      cursor.delete()
      deletedCount += 1
      cursor.continue()
    }
    request.onerror = () => { database.close(); reject(request.error || new Error('Could not clear your local vault')) }
    transaction.oncomplete = () => { database.close(); resolve(deletedCount) }
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Could not clear your local vault')) }
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('Vault deletion was cancelled')) }
  })
}

function assertOwnedVaultRecord(record, ownerId) {
  if (!isOwnedVaultRecord(record, ownerId)) {
    throw new Error('This document does not belong to the signed-in account. Refresh your vault and try again.')
  }
  if (record.id !== record.envelope?.id && typeof record.id !== 'string') {
    throw new Error('This document record is invalid.')
  }
  return record
}

function formatBytes(bytes) {
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

export default function Documents() {
  const { user } = useAuth()
  const [documents, setDocuments] = useState([])
  const [storageSummary, setStorageSummary] = useState(null)
  const [applications, setApplications] = useState([])
  const [selectedApplicationId, setSelectedApplicationId] = useState('')
  const [filterApplicationId, setFilterApplicationId] = useState('all')
  const [passphrase, setPassphrase] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const records = filterOwnedVaultRecords(await vaultRequest('readonly', store => store.index('ownerId').getAll(user.id)), user.id)
      setDocuments(records.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))))
      const estimate = await navigator.storage?.estimate?.()
      setStorageSummary(summarizeVaultStorage(records, estimate?.quota))
    } catch (cause) {
      setError(cause.message || 'Could not read your local vault')
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    let active = true
    pb.collection('kk_applications').getList(1, 200, { filter: 'user = "' + user.id + '"', sort: '-created' })
      .then(result => { if (active) setApplications(result.items) })
      .catch(() => { if (active) setApplications([]) })
    vaultRequest('readonly', store => store.index('ownerId').getAll(user.id))
      .then(rawRecords => {
        const records = filterOwnedVaultRecords(rawRecords, user.id)
        if (active) {
          setDocuments(records.sort((a, b) => String(b.metadata.createdAt).localeCompare(String(a.metadata.createdAt))))
          navigator.storage?.estimate?.().then(estimate => {
            if (active) setStorageSummary(summarizeVaultStorage(records, estimate?.quota))
          }).catch(() => {
            if (active) setStorageSummary(summarizeVaultStorage(records))
          })
        }
      })
      .catch(cause => {
        if (active) setError(cause.message || 'Could not read your local vault')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [user.id])

  const saveDocument = async () => {
    if (!selectedFile || saving) return
    if (passphrase.length < 12) return toast.error('Enter a vault passphrase with at least 12 characters')
    setSaving(true)
    try {
      const bytes = new Uint8Array(await selectedFile.arrayBuffer())
      const envelope = await encryptVaultDocument({
        name: selectedFile.name,
        type: selectedFile.type,
        size: selectedFile.size,
        bytes,
      }, passphrase, user.id)
      const record = {
        id: crypto.randomUUID(),
        ownerId: user.id,
        createdAt: envelope.createdAt,
        size: envelope.size,
        envelope,
      }
      const application = applications.find(item => item.id === selectedApplicationId)
      const savedRecord = application ? createApplicationDocumentLink(record, application, user.id) : record
      await vaultRequest('readwrite', store => store.add(savedRecord))
      setSelectedFile(null)
      setSelectedApplicationId('')
      const picker = document.getElementById('vault-file-input')
      if (picker) picker.value = ''
      await refresh()
      toast.success('Encrypted document saved on this device')
    } catch (cause) {
      toast.error(cause.message || 'Could not save this document')
    } finally {
      setSaving(false)
    }
  }


  const changeDocumentLink = async (record, applicationId) => {
    try {
      assertOwnedVaultRecord(record, user.id)
      const application = applicationId ? applications.find(item => item.id === applicationId) : null
      if (applicationId && !application) throw new Error('Choose an application from your account')
      const updated = updateApplicationDocumentLink(record, application, user.id)
      await vaultRequest('readwrite', store => store.put(updated))
      await refresh()
      toast.success(application ? 'Document linked to ' + application.company : 'Application link removed')
    } catch (cause) {
      toast.error(cause.message || 'Could not update this document link')
    }
  }

  const clearVault = async () => {
    if (!documents.length) return
    if (!window.confirm('Permanently delete all ' + documents.length + ' encrypted documents belonging to this account from this browser? This cannot be undone.')) return
    try {
      const deletedCount = await deleteOwnedVaultDocuments(user.id)
      await refresh()
      toast.success(deletedCount + ' encrypted document(s) permanently deleted')
    } catch (cause) {
      toast.error(cause.message || 'Could not clear your local vault')
    }
  }

  const downloadDocument = async record => {
    try { assertOwnedVaultRecord(record, user.id) } catch (cause) { return toast.error(cause.message) }
    if (!passphrase) return toast.error('Enter your vault passphrase to unlock this document')
    try {
      const opened = await decryptVaultDocument(record.envelope, passphrase, user.id)
      const blob = new Blob([opened.bytes], { type: opened.metadata.type })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = opened.metadata.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success('Document decrypted and downloaded')
    } catch (cause) {
      toast.error(cause.message || 'Could not unlock this document')
    }
  }

  const deleteDocument = async record => {
    try { assertOwnedVaultRecord(record, user.id) } catch (cause) { return toast.error(cause.message) }
    if (!window.confirm('Permanently delete ' + 'Encrypted document' + ' from this browser vault?')) return
    try {
      await vaultRequest('readwrite', store => store.delete(record.id))
      await refresh()
      toast.success('Encrypted document deleted')
    } catch (cause) {
      toast.error(cause.message || 'Could not delete this document')
    }
  }

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div className="page-title">Private document vault</div>
        <p className="page-sub">Keep supporting documents encrypted in this browser, ready to retrieve when preparing an application.</p>
      </div>

      <section className="card" style={{ padding: 20, marginBottom: 18 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Your vault passphrase</div>
        <p style={{ color: 'var(--text3)', fontSize: 12, lineHeight: 1.6, margin: '0 0 12px' }}>Choose a unique passphrase of at least 12 characters. It is never saved by KaziKit. The same passphrase is needed to decrypt every document you save with it.</p>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }} htmlFor="vault-passphrase">Passphrase</label>
        <input id="vault-passphrase" type="password" autoComplete="new-password" value={passphrase} onChange={event => setPassphrase(event.target.value)} placeholder="At least 12 characters" style={{ width: '100%', maxWidth: 480, padding: '11px 12px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', font: 'inherit' }} />
        <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 6 }}>Passphrase strength is your responsibility. KaziKit cannot recover a forgotten passphrase.</div>
      </section>

      <section className="card" style={{ padding: 20, marginBottom: 18 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Add a supporting document</div>
        <p style={{ color: 'var(--text3)', fontSize: 12, margin: '0 0 12px' }}>PDF, DOC, DOCX, TXT, JPG or PNG · maximum 5 MB per file.</p>
        <input id="vault-file-input" aria-label="Choose a document for your private vault" type="file" accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png" onChange={event => setSelectedFile(event.target.files?.[0] || null)} style={{ display: 'block', marginBottom: 12, maxWidth: '100%' }} />
        {selectedFile && <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>{selectedFile.name} · {formatBytes(selectedFile.size)}</div>}
        <label htmlFor="vault-application" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Link to an application (optional)</label>
        <select id="vault-application" value={selectedApplicationId} onChange={event => setSelectedApplicationId(event.target.value)} style={{ width: '100%', maxWidth: 480, padding: '10px 12px', marginBottom: 12, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', font: 'inherit' }}>
          <option value="">Save without linking</option>
          {applications.map(application => <option key={application.id} value={application.id}>{application.role} · {application.company}</option>)}
        </select>
        <button type="button" className="btn-primary" disabled={!selectedFile || saving || passphrase.length < 12} onClick={saveDocument} style={{ padding: '10px 16px' }}>{saving ? 'Encrypting and saving…' : 'Encrypt and save document'}</button>
      </section>

      <section className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Encrypted documents ({filterApplicationDocuments(documents, filterApplicationId).length})</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {documents.length > 0 && <button type="button" className="btn-outline" onClick={clearVault} disabled={loading} style={{ padding: '7px 10px', fontSize: 11, color: 'var(--red)' }}>Clear my vault</button>}
            <select aria-label="Filter documents by application" value={filterApplicationId} onChange={event => setFilterApplicationId(event.target.value)} style={{ padding: '7px 9px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: 11 }}>
              <option value="all">All documents</option><option value="unlinked">Not linked</option>
              {applications.map(application => <option key={application.id} value={application.id}>{application.role} · {application.company}</option>)}
            </select>
            <button type="button" className="btn-outline" onClick={refresh} disabled={loading} style={{ padding: '7px 10px', fontSize: 11 }}>Refresh</button>
          </div>
        </div>
        {storageSummary && <div aria-live="polite" style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: 'var(--surface2)', color: 'var(--text3)', fontSize: 11 }}>
          <strong style={{ color: 'var(--text)' }}>This account's local storage:</strong> {storageSummary.documentCount} document(s) · {formatBytes(storageSummary.usedBytes)} encrypted file data
          {storageSummary.quotaBytes ? ' · ' + storageSummary.usagePercent + '% of browser storage quota' : ' · browser quota estimate unavailable'}
          {storageSummary.nearQuota && <div role="status" style={{ color: 'var(--red)', marginTop: 5 }}>Storage is nearly full. Download a secure backup and remove documents you no longer need.</div>}
        </div>}
        {loading ? <div role="status" style={{ color: 'var(--text3)', fontSize: 13 }}>Reading this browser's vault…</div>
          : error ? <div role="alert" style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>
            : filterApplicationDocuments(documents, filterApplicationId).length === 0 ? <div style={{ color: 'var(--text3)', fontSize: 13 }}>{documents.length ? 'No documents match this application filter.' : 'No documents saved yet. Your first encrypted document will appear here.'}</div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {filterApplicationDocuments(documents, filterApplicationId).map(record => <div key={record.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 650, overflowWrap: 'anywhere' }}>Encrypted document</div>
                    <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 4 }}>{formatBytes(record.size)} · {new Date(record.createdAt).toLocaleDateString()}</div>
                    <div style={{ color: 'var(--green)', fontSize: 10, marginTop: 4 }}>Filename and contents encrypted with AES-256-GCM</div>
                    <div style={{ color: 'var(--text3)', fontSize: 10, marginTop: 4 }}>{record.applicationLabel ? 'Linked to ' + record.applicationLabel : 'Not linked to an application'}</div>
                    <label htmlFor={'document-link-' + record.id} style={{ display: 'block', fontSize: 10, marginTop: 7 }}>Change application link</label>
                    <select id={'document-link-' + record.id} aria-label={'Application link for document ' + record.id} value={record.applicationId || ''} onChange={event => changeDocumentLink(record, event.target.value)} style={{ maxWidth: '100%', padding: '6px 8px', marginTop: 3, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: 11 }}>
                      <option value="">Not linked</option>
                      {applications.map(application => <option key={application.id} value={application.id}>{application.role} · {application.company}</option>)}
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: 7 }}>
                    <button type="button" className="btn-outline" onClick={() => downloadDocument(record)} style={{ padding: '7px 10px', fontSize: 11 }}>Unlock & download</button>
                    <button type="button" className="btn-outline" onClick={() => deleteDocument(record)} style={{ padding: '7px 10px', fontSize: 11, color: 'var(--red)' }}>Delete</button>
                  </div>
                </div>)}
              </div>}
      </section>

      <section aria-label="Important storage limitations" style={{ marginTop: 16, padding: 14, borderRadius: 8, background: 'var(--surface2)', border: '1px solid var(--border)' }}>
        <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 5 }}>Privacy and storage limitations</div>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text3)', fontSize: 11, lineHeight: 1.7 }}>
          <li>Files are encrypted in your browser before being written to this device's IndexedDB. KaziKit does not upload their contents to PocketBase.</li>
          <li>This vault is local to this browser and device; it does not sync across devices or browsers.</li>
          <li>Clearing browser site data, losing the device, or forgetting the passphrase can make documents unrecoverable. Keep separate secure backups.</li>
          <li>Use a private device and keep your browser and operating system updated. This is client-side encryption, not an independently audited security product.</li>
        </ul>
      </section>
    </div>
  )
}
