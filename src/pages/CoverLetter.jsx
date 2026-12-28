import { useState, useEffect } from 'react'
import { pb, PRODUCTS, PAYSTACK_PUBLIC_KEY } from '../api/pocketbase'
import { hasActiveEntitlement } from '../../lib/purchase-entitlements.js'
import { generateCoverLetter, unlockCoverLetter, verifyPurchase } from '../api/server'
import { useAuth } from '../context/AuthContext'
import { saveApplicationCoverLetter } from '../lib/application-intelligence'
import { loadCandidateProfile } from '../lib/candidate-profile.js'
import toast from 'react-hot-toast'

const TONE_OPTIONS = [
  { value: 'professional', label: 'Professional', desc: 'Formal, measured, suitable for banks and corporates' },
  { value: 'confident',    label: 'Confident',    desc: 'Direct and assertive — good for sales and marketing' },
  { value: 'warm',         label: 'Warm',         desc: 'Friendly and personable — ideal for NGOs and social sectors' },
  { value: 'concise',      label: 'Concise',      desc: 'Short and punchy — for busy tech and startup companies' },
]

export default function CoverLetter() {
  const { user } = useAuth()
  const [initialJob] = useState(() => {
    try {
      return JSON.parse(window.sessionStorage.getItem('kazikit:cover-letter-job') || 'null');
    } catch {
      return null;
    }
  });
  const [cvData, setCvData] = useState(null);
  const [cvLoading, setCvLoading] = useState(true);
  const [cvLoadError, setCvLoadError] = useState(false);
  const [applications, setApplications] = useState([]);
  const [selectedApplicationId, setSelectedApplicationId] = useState('');
  const [savingToApplication, setSavingToApplication] = useState(false);
  const [jobDesc, setJobDesc] = useState(() => typeof initialJob?.description === 'string' ? initialJob.description.slice(0, 12000) : '');
  const [company, setCompany] = useState(() => typeof initialJob?.company === 'string' ? initialJob.company.slice(0, 160) : '');
  const [role, setRole] = useState(() => typeof initialJob?.title === 'string' ? initialJob.title.slice(0, 160) : '');
  const [tone, setTone] = useState('professional');
  const [letter, setLetter] = useState('');
  const [letterToken, setLetterToken] = useState('');
  const [fitReport, setFitReport] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [paid, setPaid] = useState(false);
  const [purchaseVerified, setPurchaseVerified] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [purchaseLoading, setPurchaseLoading] = useState(true);
  const [purchaseError, setPurchaseError] = useState(false);
  const [paying, setPaying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const raw = window.sessionStorage.getItem('kazikit:cover-letter-job');
    if (!raw) return;
    window.sessionStorage.removeItem('kazikit:cover-letter-job');
    if (initialJob && typeof initialJob === 'object') {
      toast.success('Job details loaded into your cover letter');
    } else {
      toast.error('Could not load the selected job details');
    }
  }, [initialJob]);

  // Load the candidate CV and their purchase history independently.
  useEffect(() => {
    let cancelled = false
    loadCandidateProfile(pb.collection('kk_cvs'), user.id)
      .then(record => { if (!cancelled) { setCvData(record); setCvLoadError(false) } })
      .catch(error => { if (!cancelled) { setCvData(null); setCvLoadError(true); toast.error(error.message || 'Could not load your candidate profile.') } })
      .finally(() => { if (!cancelled) setCvLoading(false) })

    pb.collection('kk_applications').getList(1, 200, { filter: 'user = "' + user.id + '"', sort: '-updated' })
      .then(result => {
        if (!cancelled) {
          setApplications(result.items);
          const match = result.items.find(item => item.company?.trim().toLowerCase() === String(initialJob?.company || '').trim().toLowerCase() && item.role?.trim().toLowerCase() === String(initialJob?.title || '').trim().toLowerCase());
          if (initialJob?.applicationId && result.items.some(item => item.id === initialJob.applicationId)) setSelectedApplicationId(initialJob.applicationId);
          else if (match) setSelectedApplicationId(match.id);
        }
      }).catch(() => { if (!cancelled) setApplications([]) });

    pb.collection('kk_subscriptions').getList(1, 100, {
      filter: `user = "${user.id}"`, sort: '-created',
    }).then(result => {
      if (!cancelled) setPurchases(result.items)
    }).catch(() => {
      if (!cancelled) setPurchaseError(true)
    }).finally(() => {
      if (!cancelled) setPurchaseLoading(false)
    })

    return () => { cancelled = true }
  }, [user.id])

  // Generate with KaziKit Career Intelligence
  const generate = async () => {
    if (jobDesc.trim().length < 80 || jobDesc.trim().length > 12000) return toast.error('Paste a job description between 80 and 12,000 characters.')
    if (!cvData?.full_name) return toast.error('Complete your CV before generating a cover letter.')

    setGenerating(true)
    setPaid(false)
    setLetter('')
    setLetterToken('')
    setFitReport(null)

    try {
      const generated = await generateCoverLetter({
        jobDescription: jobDesc,
        company,
        role,
        tone,
      })
      setLetterToken(generated.token)
      setFitReport(generated.intelligence || null)
      setLetter(generated.preview)
      if (hasPaidAccess) {
        try {
          const fullLetter = await unlockCoverLetter(generated.token)
          setLetter(fullLetter)
          setPaid(true)
          toast.success('Your full cover letter is ready.')
        } catch (error) {
          toast.error(error.message || 'Letter generated, but secure access could not be loaded. Try again.')
        }
      } else {
        toast.success('Cover letter preview generated! Unlock to copy or download the full letter.')
      }
    } catch (err) {
      console.error(err)
      toast.error(err.message || 'Cover-letter generation failed. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  const wordCount = letter.trim() ? letter.trim().split(/\s+/).length : 0
  const hasPaidAccess = paid || purchaseVerified || hasActiveEntitlement(purchases, 'cover_letter')

  const saveToApplication = async () => {
    if (!hasPaidAccess || !letter.trim()) return toast.error('Unlock the full letter before saving it to an application.');
    if (!selectedApplicationId) return toast.error('Select the application this letter belongs to.');
    const application = applications.find(item => item.id === selectedApplicationId);
    if (!application || application.user !== user.id) return toast.error('That application is not available in your account.');
    setSavingToApplication(true);
    try {
      const notes = saveApplicationCoverLetter(application.notes, letter);
      await pb.collection('kk_applications').update(application.id, { notes });
      setApplications(current => current.map(item => item.id === application.id ? { ...item, notes } : item));
      toast.success('Cover letter saved to your application timeline.');
    } catch (error) {
      toast.error(error.message || 'Could not save the cover letter.');
    } finally {
      setSavingToApplication(false);
    }
  };

  // Pay for download only after purchase history has been checked.
  const payAndDownload = () => {
    if (hasPaidAccess) return
    if (purchaseLoading) return toast('Checking your purchase access…')
    if (purchaseError) return toast.error('Could not check your purchase history. Refresh the page before paying.')
    if (!PAYSTACK_PUBLIC_KEY || !window.PaystackPop?.setup) {
      return toast.error('The payment service is unavailable. Please try again later.')
    }

    setPaying(true)
    try {
      const handler = window.PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: user.email,
        amount: PRODUCTS.cover_letter.amount,
        currency: 'KES',
        ref: `kk_cover_${user.id}_${Date.now()}`,
        callback: async response => {
          try {
            await verifyPurchase(response.reference, 'cover_letter')
            setPurchaseVerified(true)
            try {
              const fullLetter = await unlockCoverLetter(letterToken)
              setLetter(fullLetter)
              setPaid(true)
              toast.success('Payment verified. Your full letter is unlocked.')
            } catch (unlockError) {
              toast.error(unlockError.message || 'Payment is verified. Use Retry unlock to retrieve your full letter.')
            }
          } catch (error) {
            toast.error(error.message || 'Payment verification is pending. Contact support if you were charged.')
          } finally {
            setPaying(false)
          }
        },
        onClose: () => { toast('Payment cancelled'); setPaying(false) },
      })
      if (!handler?.openIframe) throw new Error('The payment window could not be opened.')
      handler.openIframe()
    } catch (error) {
      setPaying(false)
      toast.error(error.message || 'The payment service could not be opened.')
    }
  }

  const copyLetter = async () => {
    try {
      await navigator.clipboard.writeText(letter)
      setCopied(true)
      toast.success('Copied to clipboard!')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Clipboard access failed. Please select and copy the letter manually.')
    }
  }

  const downloadLetter = () => {
    const blob = new Blob([letter], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cover_letter_${company || 'application'}_${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Downloaded!')
  }

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div className="page-title">Evidence-based Cover Letter Builder</div>
        <p className="page-sub" style={{ marginBottom: 0 }}>
          Build a job-specific draft from the experience and skills in your CV. Review and personalise it before sending. Ksh 50 to unlock copying and download.
        </p>
      </div>

      {/* CV missing warning */}
      {cvLoading && <div role="status" style={{ background: 'var(--surface2)', borderRadius: 'var(--radius)', padding: 14, marginBottom: 20, fontSize: 13 }}>Loading your CV profile…</div>}
      {cvLoadError && <div role="alert" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 14, marginBottom: 20 }}><strong>Could not load your CV.</strong><p style={{ fontSize: 13, margin: '6px 0 10px' }}>Check your connection and reload this page. We have not treated this as an empty CV.</p><button type="button" onClick={() => window.location.reload()} className="btn-secondary">Retry</button></div>}
      {!cvLoading && !cvLoadError && !cvData && (
        <div style={{ background: 'var(--sky-lite)', border: '1.5px solid var(--sky)', borderRadius: 'var(--radius)', padding: '14px 18px', marginBottom: 20, display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 20 }}>⚠️</span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--sky)', marginBottom: 3 }}>Your CV is empty</div>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              Fill in your CV first — the builder uses your documented experience, education and skills to prepare a targeted draft.{' '}
              <a href="/cv" style={{ color: 'var(--sky)', fontWeight: 700 }}>Go to CV Builder →</a>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 20, alignItems: 'start' }}>

        {/* ── LEFT: Input panel ──────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

          {/* Company + role */}
          <div style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>Job details</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
              <div>
                <label>Company name</label>
                <input className="input-field" value={company} onChange={e => setCompany(e.target.value)} placeholder="Safaricom PLC" />
              </div>
              <div>
                <label>Role / Position</label>
                <input className="input-field" value={role} onChange={e => setRole(e.target.value)} placeholder="Marketing Officer" />
              </div>
            </div>
          </div>

          {/* Job description */}
          <div style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              Job description *
            </div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
              Copy and paste the full job posting. The more detail, the better the letter.
            </div>
            <textarea
              className="input-field"
              rows={10}
              value={jobDesc}
              onChange={e => setJobDesc(e.target.value)}
              maxLength={12000}
              placeholder={`Paste the full job description here...\n\nExample:\nSafaricom is looking for a Marketing Officer to join our Brand team. The successful candidate will manage digital campaigns, work with agency partners, and report on ROI...\n\nKey requirements:\n• 3+ years in marketing\n• Strong data analysis skills\n• Experience with social media management...`}
              style={{ resize: 'vertical', lineHeight: 1.65 }}
            />
            <div style={{ fontSize: 11, color: jobDesc.trim().length > 12000 ? 'var(--red)' : 'var(--text3)', marginTop: 4 }}>{jobDesc.trim().length.toLocaleString()} / 12,000 characters · {jobDesc.trim() ? jobDesc.trim().split(/\s+/).length : 0} words{jobDesc.trim().length > 0 && jobDesc.trim().length < 80 ? ' · At least 80 characters required' : ''}</div>
          </div>

          {/* Tone */}
          <div style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>Letter tone</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {TONE_OPTIONS.map(t => (
                <button key={t.value} onClick={() => setTone(t.value)} style={{
                  padding: '10px 12px', borderRadius: 'var(--radius)', textAlign: 'left',
                  border: `2px solid ${tone === t.value ? 'var(--forest)' : 'var(--border)'}`,
                  background: tone === t.value ? 'var(--green-light)' : 'var(--surface2)',
                  cursor: 'pointer', fontFamily: 'inherit',
                }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: tone === t.value ? 'var(--forest)' : 'var(--ink)', marginBottom: 3 }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', lineHeight: 1.4 }}>{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* CV preview chip */}
          {cvData && (
            <div style={{ background: 'var(--green-light)', border: '1px solid #D5DEDA', borderRadius: 'var(--radius)', padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 18 }}>📄</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--forest)' }}>Using CV: {cvData.full_name}</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                  {cvData.experience?.filter(e=>e.company).length || 0} jobs · {cvData.skills?.length || 0} skills · {cvData.education?.filter(e=>e.school).length || 0} qualifications
                </div>
              </div>
            </div>
          )}

          {/* Generate button */}
          <button
            onClick={generate}
            disabled={generating || cvLoading || cvLoadError || !cvData?.full_name || jobDesc.trim().length < 80 || jobDesc.trim().length > 12000}
            style={{
              width: '100%', padding: '14px', borderRadius: 'var(--radius)',
              background: generating ? 'var(--border)' : 'var(--forest)',
              color: generating ? 'var(--text3)' : 'white',
              fontSize: 15, fontWeight: 700, border: 'none', cursor: generating ? 'wait' : 'pointer',
              fontFamily: 'inherit', letterSpacing: '0.02em', transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            }}
          >
            {generating ? (
              <>
                <span style={{ display: 'inline-block', animation: 'pulse-dot 1s infinite' }}>✦</span>
                Writing your cover letter...
              </>
            ) : (
              '✦ Generate cover letter'
            )}
          </button>

          {generating && (
            <div style={{ background: 'var(--cream-dark)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px' }}>
              <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.65 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>KaziKit is analysing:</div>
                <div>📄 Your CV — {cvData?.full_name}</div>
                <div>🎯 The job at {company || 'the company'}</div>
                <div>📝 Matching documented CV evidence to detected job requirements...</div>
              </div>
            </div>
          )}
        </div>

        {/* ── RIGHT: Output panel ──────────────────────────── */}
        <div style={{ position: 'sticky', top: 20 }}>
          {!letter && !generating && (
            <div style={{ background: 'var(--surface)', border: '1.5px dashed var(--border)', borderRadius: 'var(--radius)', padding: '60px 32px', textAlign: 'center' }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>✉️</div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, marginBottom: 10 }}>Your cover letter will appear here</h3>
              <p style={{ fontSize: 14, color: 'var(--text2)', lineHeight: 1.7, maxWidth: 320, margin: '0 auto 20px' }}>
                Fill in the job details on the left, then generate a draft. KaziKit uses documented CV details and a deterministic requirement matcher; it does not use a generative AI model.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 300, margin: '0 auto', fontSize: 13, color: 'var(--text3)' }}>
                <div>✓ References your actual experience</div>
                <div>✓ Mentions the company by name</div>
                <div>✓ Connects your skills to their requirements</div>
              </div>
            </div>
          )}

          {generating && (
            <div style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 32 }}>
              <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--forest)', animation: 'pulse-dot 1.2s infinite' }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--forest)' }}>Generating your cover letter...</span>
              </div>
              {[90, 70, 80, 60, 75, 50].map((w, i) => (
                <div key={i} style={{ height: 14, background: 'var(--cream-dark)', borderRadius: 3, marginBottom: 10, width: `${w}%`, animation: `fadeIn 0.3s ${i * 0.2}s both` }} />
              ))}
            </div>
          )}

          {letter && (
            <div style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
              {/* Letter toolbar */}
              <div style={{ padding: '12px 16px', background: 'var(--cream-dark)', borderBottom: '1.5px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--forest)' }}>✓ Letter generated</span>
                  <span style={{ fontSize: 11, color: 'var(--text3)' }}>{wordCount} words</span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={generate} disabled={generating} style={{ fontSize: 12, background: 'var(--cream-dark)', border: '1px solid var(--border)', color: 'var(--text2)', borderRadius: 'var(--radius)', padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                    ↻ Regenerate
                  </button>
                  {hasPaidAccess && !paid && letterToken ? (
                    <button onClick={async () => {
                      try {
                        const fullLetter = await unlockCoverLetter(letterToken)
                        setLetter(fullLetter)
                        setPaid(true)
                        toast.success('Your full cover letter is ready.')
                      } catch (error) {
                        toast.error(error.message || 'Could not unlock the letter. Try again.')
                      }
                    }} style={{ fontSize: 12, background: 'var(--forest)', border: 'none', color: 'white', borderRadius: 'var(--radius)', padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }}>
                      ↻ Retry unlock
                    </button>
                  ) : hasPaidAccess ? (
                    <>
                      <button onClick={copyLetter} style={{ fontSize: 12, background: 'var(--green-light)', border: '1px solid #D5DEDA', color: 'var(--forest)', borderRadius: 'var(--radius)', padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }}>
                        {copied ? '✓ Copied!' : '📋 Copy'}
                      </button>
                      <button onClick={downloadLetter} style={{ fontSize: 12, background: 'var(--forest)', border: 'none', color: 'white', borderRadius: 'var(--radius)', padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }}>
                        ⬇ Download
                      </button>
                    </>
                  ) : (
                    <button onClick={payAndDownload} disabled={paying || purchaseLoading || purchaseError} style={{ fontSize: 12, background: 'var(--ochre)', border: 'none', color: 'white', borderRadius: 'var(--radius)', padding: '6px 14px', cursor: paying ? 'wait' : 'pointer', fontFamily: 'inherit', fontWeight: 700 }}>
                      {purchaseLoading ? 'Checking access…' : purchaseError ? 'Refresh to check access' : paying ? 'Opening…' : '⚡ Unlock — Ksh 50'}
                    </button>
                  )}
                </div>
              </div>

              {applications.length > 0 && (
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                  <label htmlFor="cover-letter-application" style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Save this letter to an application</label>
                  <select id="cover-letter-application" value={selectedApplicationId} onChange={event => setSelectedApplicationId(event.target.value)} style={{ width: '100%', padding: 9, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)' }}>
                    <option value="">Choose an application…</option>
                    {applications.map(item => <option key={item.id} value={item.id}>{item.company} — {item.role}</option>)}
                  </select>
                  <button type="button" onClick={saveToApplication} disabled={!hasPaidAccess || savingToApplication || !selectedApplicationId} style={{ marginTop: 8, padding: '9px 12px', borderRadius: 6, border: 0, background: 'var(--forest)', color: 'white', fontWeight: 700, cursor: savingToApplication ? 'wait' : 'pointer' }}>
                    {savingToApplication ? 'Saving…' : 'Save full letter to application'}
                  </button>
                  {!hasPaidAccess && <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 5 }}>Unlock the full letter before saving it to your application record.</div>}
                </div>
              )}

              {fitReport && (
                <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                    <strong style={{ fontSize: 13 }}>CV-to-job analysis</strong>
                    <span style={{ fontSize: 12, color: 'var(--text2)' }}>
                      {fitReport.fitScore === null ? 'Not enough recognised requirements to score' : `${fitReport.fitScore}% of detected requirements matched`}
                    </span>
                  </div>
                  {fitReport.matchedRequirements?.length > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--forest)', marginBottom: 5 }}>
                      <strong>Matched:</strong> {fitReport.matchedRequirements.join(', ')}
                    </div>
                  )}
                  {fitReport.gaps?.length > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                      <strong>Not found in your CV:</strong> {fitReport.gaps.join(', ')}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 7 }}>
                    This is a keyword-based indicator, not an employer assessment or a prediction of hiring success.
                  </div>
                </div>
              )}

              {/* Letter body */}
              <div style={{ padding: '28px 32px', position: 'relative' }}>
                {/* Blur overlay for unpaid */}
                {!hasPaidAccess && (
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%', background: 'linear-gradient(transparent, rgba(245,240,230,0.97))', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 24 }}>
                    <button type="button" onClick={payAndDownload} disabled={paying || purchaseLoading || purchaseError} style={{ background: 'var(--ochre)', color: 'white', padding: '10px 20px', border: 'none', borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 700, marginBottom: 6, cursor: paying ? 'wait' : 'pointer', fontFamily: 'inherit' }}>
                      {purchaseLoading ? 'Checking access…' : purchaseError ? 'Refresh to check access' : paying ? 'Opening payment…' : '⚡ Pay Ksh 50 to copy & download →'}
                    </button>
                    <div style={{ fontSize: 11, color: 'var(--text3)' }}>M-PESA & card via Paystack</div>
                  </div>
                )}

                {/* Letter content */}
                <div style={{ fontFamily: 'Georgia, serif', fontSize: 13, lineHeight: 1.9, color: '#10201C', whiteSpace: 'pre-wrap', filter: !hasPaidAccess ? 'blur(2px)' : 'none' }}>
                  <div style={{ marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--ink)', marginBottom: 2 }}>{cvData?.full_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{cvData?.email} · {cvData?.phone}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
                  </div>
                  {company && <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 13 }}>Hiring Manager</div>}
                  {company && <div style={{ marginBottom: 16, fontSize: 13 }}>{company}</div>}
                  {role && <div style={{ fontWeight: 700, marginBottom: 16, fontSize: 13 }}>RE: Application for {role}</div>}
                  <div style={{ marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 8 }} />
                  {paid
                    ? <textarea aria-label="Edit your full cover letter" value={letter} onChange={event => setLetter(event.target.value)} rows={16} style={{ width: '100%', minHeight: 320, resize: 'vertical', border: '1px solid var(--border)', borderRadius: 6, padding: 12, color: '#10201C', background: 'var(--surface)', font: '13px/1.9 Georgia, serif', boxSizing: 'border-box' }} />
                    : letter}
                </div>
              </div>

              {paid && (
                <div style={{ padding: '12px 16px', background: 'var(--green-light)', borderTop: '1px solid #D5DEDA', fontSize: 12, color: 'var(--forest)', fontWeight: 600, textAlign: 'center' }}>
                  ✓ Unlocked — copy or download your letter above · Regenerate as many times as you like
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* How it works */}
      <div style={{ marginTop: 24, background: 'var(--cream-dark)', border: '1.5px solid var(--border)', borderRadius: 'var(--radius)', padding: '16px 20px' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.06em' }}>How it works</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 16 }}>
          {[
            { n: '1', title: 'Fill in your CV', desc: 'The builder uses your documented experience, skills and education.' },
            { n: '2', title: 'Paste the job description', desc: 'Copy the full job ad — more detail = better letter.' },
            { n: '3', title: 'Generate free', desc: 'A rules-based matcher compares selected CV evidence with detected job requirements and prepares a draft.' },
            { n: '4', title: 'Pay Ksh 50 to unlock', desc: 'Copy to clipboard or download. Regenerate unlimited times.' },
          ].map(s => (
            <div key={s.n} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--forest)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{s.n}</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 3 }}>{s.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}