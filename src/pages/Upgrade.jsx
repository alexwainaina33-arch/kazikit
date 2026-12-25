import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { pb, PRODUCTS, PAYSTACK_PUBLIC_KEY } from '../api/pocketbase'
import { verifyPurchase } from '../api/server'
import toast from 'react-hot-toast'
import { hasActiveEntitlement, hasActivePlan } from '../../lib/purchase-entitlements.js'

function createPaymentReference(productKey, userId) {
  return `kk_${productKey}_${userId}_${Date.now()}`
}

export default function Upgrade() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(null)
  const [purchases, setPurchases] = useState([])
  const [purchaseLoading, setPurchaseLoading] = useState(true)
  const [purchaseError, setPurchaseError] = useState(false)

  useEffect(() => {
    let cancelled = false
    pb.collection('kk_subscriptions')
      .getList(1, 100, { filter: `user = "${user.id}"`, sort: '-created' })
      .then(result => { if (!cancelled) setPurchases(result.items) })
      .catch(() => { if (!cancelled) setPurchaseError(true) })
      .finally(() => { if (!cancelled) setPurchaseLoading(false) })
    return () => { cancelled = true }
  }, [user.id])

  const hasPurchased = key => {
    if (key === 'interview_prep') return hasActiveEntitlement(purchases, 'interview_prep')
    if (key === 'full_kit') return hasActivePlan(purchases, ['full_kit'])
    return false
  }

  function pay(productKey) {
    const product = PRODUCTS[productKey]
    if (!product) return toast.error('This product is unavailable.')
    if (purchaseLoading) return toast('Checking your purchase history…')
    if (purchaseError) return toast.error('Could not check your purchase history. Refresh before making another purchase.')
    if (hasPurchased(productKey) && !['cv_download', 'cover_letter', 'bundle'].includes(productKey)) {
      return toast('You already have an active purchase for this product.')
    }
    if (!PAYSTACK_PUBLIC_KEY || !window.PaystackPop?.setup) {
      return toast.error('The payment service is unavailable. Please try again later.')
    }

    setLoading(productKey)
    try {
      const handler = window.PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: user.email,
        amount: product.amount,
        currency: 'KES',
        ref: createPaymentReference(productKey, user.id),
        callback: async response => {
          let verified = false
          try {
            await verifyPurchase(response.reference, productKey)
            verified = true
            toast.success(`Payment verified — ${product.name} unlocked!`)
            const latest = await pb.collection('kk_subscriptions').getList(1, 100, {
              filter: `user = "${user.id}"`, sort: '-created',
            })
            setPurchases(latest.items)
            setPurchaseError(false)
          } catch (error) {
            if (verified) {
              setPurchaseError(true)
              toast.error('Payment is verified. Refresh the page to reload your purchase access.')
            } else {
              toast.error(error.message || 'Payment verification is pending. Contact support if you were charged.')
            }
          } finally {
            setLoading(null)
          }

          if (verified && ['cv_download', 'bundle', 'full_kit'].includes(productKey)) {
            toast('Your CV download is unlocked. Opening the CV Builder…', { icon: '🖨️' })
            window.setTimeout(() => navigate('/cv'), 700)
          }
        },
        onClose: () => { toast('Payment cancelled'); setLoading(null) },
      })
      if (!handler?.openIframe) throw new Error('The payment window could not be opened.')
      handler.openIframe()
    } catch (error) {
      setLoading(null)
      toast.error(error.message || 'The payment service could not be opened.')
    }
  }

  const productList = [
    { ...PRODUCTS.cv_download,   canRepurchase: true },
    { ...PRODUCTS.cover_letter,  canRepurchase: true },
    { ...PRODUCTS.bundle,        canRepurchase: true },
    { ...PRODUCTS.interview_prep },
    { ...PRODUCTS.full_kit },
  ]

  return (
    <div>
      <div className="page-title">Buy What You Need</div>
      <p className="page-sub">No subscription. No monthly charge. Pay once for exactly what you need.</p>

      {/* Free reminder */}
      <div style={{ background: 'var(--green-light)', border: '1px solid #D5DEDA', borderRadius: 'var(--radius)', padding: '12px 16px', marginBottom: 24, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 18 }}>✅</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>These are always free for you</div>
          <div style={{ fontSize: 12, color: '#0B3B32', marginTop: 2 }}>Build & edit your CV · Live preview · Track 5 applications · Dashboard · Basic interview questions</div>
        </div>
      </div>

      {purchaseLoading && <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 16 }}>Checking your purchase access…</p>}
      {purchaseError && <p role="alert" style={{ fontSize: 12, color: 'var(--danger, #A33)', marginBottom: 16 }}>We could not verify your purchase history. Refresh this page before purchasing to avoid duplicate charges.</p>}

      {/* Purchase history */}
      {purchases.length > 0 && (
        <div style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px', marginBottom: 24 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Your purchases</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {purchases.map((p, i) => (
              <span key={i} style={{ background: 'var(--green-light)', color: 'var(--green)', fontSize: 12, fontWeight: 600, padding: '4px 12px', borderRadius: 20 }}>
                {hasActivePlan([p], [p.plan]) ? '✓' : '⌛'} {PRODUCTS[p.plan]?.name || p.plan} · {hasActivePlan([p], [p.plan]) ? 'Active' : 'Expired/inactive'}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Products grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16, maxWidth: 860 }}>
        {productList.map((product) => {
          const purchased = hasPurchased(product.key)
          const isLoading = loading === product.key
          const isFeatured = product.key === 'full_kit'

          return (
            <div key={product.key} className="card" style={{ border: isFeatured ? '2px solid var(--green)' : '1px solid var(--border)', position: 'relative', background: isFeatured ? 'var(--green)' : 'var(--surface)' }}>
              {product.badge && (
                <div style={{ position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)', background: isFeatured ? 'var(--amber)' : 'var(--green)', color: 'white', padding: '4px 14px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {product.badge}
                </div>
              )}

              <div style={{ fontSize: 28, marginBottom: 10 }}>{product.icon}</div>
              <div style={{ fontFamily: 'Fraunces,serif', fontSize: 32, fontWeight: 700, color: isFeatured ? 'white' : 'var(--green)', marginBottom: 4 }}>
                Ksh {product.price}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: isFeatured ? 'rgba(255,255,255,0.9)' : 'var(--text)', marginBottom: 6 }}>{product.name}</div>
              <p style={{ fontSize: 13, color: isFeatured ? 'rgba(255,255,255,0.7)' : 'var(--text2)', lineHeight: 1.6, marginBottom: 20 }}>{product.desc}</p>

              {/* What's included */}
              {product.key === 'full_kit' && (
                <div style={{ marginBottom: 16 }}>
                  {['CV Download (Ksh 70 value)', 'Cover Letter (Ksh 50 value)', 'Interview Prep Forever (Ksh 79 value)', 'Unlimited app tracking'].map(f => (
                    <div key={f} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ color: 'rgba(255,255,255,0.85)', fontWeight: 700, flexShrink: 0 }}>✓</span>
                      <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)' }}>{f}</span>
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 6 }}>Total value: Ksh 199 · You pay: Ksh 149 · Save Ksh 50</div>
                </div>
              )}

              {product.key === 'interview_prep' && purchased && (
                <div style={{ background: 'var(--green-light)', border: '1px solid #D5DEDA', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: 'var(--green)', fontWeight: 600 }}>
                  ✅ Unlocked — full access active
                </div>
              )}

              <button
                onClick={() => pay(product.key)}
                disabled={isLoading || purchaseLoading || purchaseError || (purchased && !product.canRepurchase)}
                style={{
                  width: '100%', padding: 12, borderRadius: 8, border: 'none',
                  background: purchased && !product.canRepurchase ? 'rgba(255,255,255,0.2)' : isFeatured ? 'var(--amber)' : 'var(--green)',
                  color: 'white', fontSize: 14, fontWeight: 700,
                  cursor: isLoading || purchaseLoading || purchaseError || (purchased && !product.canRepurchase) ? 'default' : 'pointer',
                  fontFamily: 'inherit', opacity: isLoading ? 0.7 : 1,
                  transition: 'opacity 0.15s',
                }}
              >
                {purchaseLoading ? 'Checking purchases…' : purchaseError ? 'Refresh to retry' : isLoading ? 'Opening payment...'
                  : purchased && !product.canRepurchase ? `✓ Already purchased`
                  : product.canRepurchase && purchases.some(p => p.plan === product.key) ? `Download again — Ksh ${product.price}`
                  : `Pay Ksh ${product.price} →`}
              </button>
              <p style={{ fontSize: 11, color: isFeatured ? 'rgba(255,255,255,0.45)' : 'var(--text3)', textAlign: 'center', marginTop: 8 }}>
                M-PESA & card via Paystack
              </p>
            </div>
          )
        })}
      </div>

      {/* Pricing clarity */}
      <div style={{ marginTop: 28, maxWidth: 860, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Simple, one-time pricing</div>
        <p style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
          Build and edit your CV for free. Choose a one-time purchase only when you need a downloadable document, a cover letter or expanded interview preparation. No recurring subscription is shown at checkout.
        </p>
      </div>
    </div>
  )
}