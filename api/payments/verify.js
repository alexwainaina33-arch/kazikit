import PocketBase from 'pocketbase'
import { requireUser, sendError, methodNotAllowed } from '../../lib/server-auth.js'
import { validatePaymentRequest, isVerifiedPaystackTransaction } from '../../lib/payment-validation.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req)
    const { reference, productKey } = req.body || {}
    const validation = validatePaymentRequest({ reference, productKey, userId: user.id })
    if (validation.error) return res.status(validation.statusCode).json({ error: validation.error })
    const { product } = validation

    if (!process.env.PAYSTACK_SECRET_KEY) {
      throw new Error('PAYSTACK_SECRET_KEY is not configured.')
    }
    if (!process.env.POCKETBASE_SUPERUSER_EMAIL || !process.env.POCKETBASE_SUPERUSER_PASSWORD) {
      throw new Error('PocketBase server credentials are not configured.')
    }

    const verification = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
    })
    const verificationBody = await verification.json().catch(() => ({}))

    if (!verification.ok || !isVerifiedPaystackTransaction(verificationBody, reference, product)) {
      return res.status(402).json({ error: 'Payment has not been verified. If you were charged, contact support with your payment reference.' })
    }

    const admin = new PocketBase(process.env.POCKETBASE_URL || 'https://fieldtrack-kenya.fly.dev')
    await admin.collection('_superusers').authWithPassword(
      process.env.POCKETBASE_SUPERUSER_EMAIL,
      process.env.POCKETBASE_SUPERUSER_PASSWORD,
    )

    // Idempotency: a Paystack reference can activate only one account and product.
    let existing = null
    try {
      existing = await admin.collection('kk_subscriptions').getFirstListItem(
        `paystack_reference = "${reference}"`,
      )
    } catch (error) {
      if (error?.status !== 404) throw error
    }

    if (existing) {
      if (existing.user !== user.id || existing.plan !== productKey) {
        return res.status(409).json({ error: 'This payment reference has already been used.' })
      }
      return res.status(200).json({ success: true, alreadyActivated: true, plan: productKey })
    }

    try {
      await admin.collection('kk_subscriptions').create({
        user: user.id,
        plan: productKey,
        paystack_reference: reference,
        expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        active: true,
      })
    } catch (createError) {
      // If a unique reference index rejects a simultaneous retry, confirm the winning record.
      let racedRecord = null
      try {
        racedRecord = await admin.collection('kk_subscriptions').getFirstListItem(
          `paystack_reference = "${reference}"`,
        )
      } catch (lookupError) {
        if (lookupError?.status !== 404) throw lookupError
      }
      if (racedRecord?.user !== user.id || racedRecord?.plan !== productKey) throw createError
      return res.status(200).json({ success: true, alreadyActivated: true, plan: productKey })
    }

    return res.status(200).json({ success: true, alreadyActivated: false, plan: productKey })
  } catch (error) {
    return sendError(res, error)
  }
}
