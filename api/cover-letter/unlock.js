import PocketBase from 'pocketbase'
import { requireUser, sendError, methodNotAllowed } from '../../lib/server-auth.js'
import { hasActiveEntitlement } from '../../lib/purchase-entitlements.js'
import { openCoverLetter } from '../../lib/cover-letter-token.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req)
    const token = req.body?.token
    if (typeof token !== 'string' || !token || token.length > 20000) {
      return res.status(400).json({ error: 'The cover letter session is invalid. Generate the letter again.' })
    }
    const secret = process.env.KAZIKIT_COVER_LETTER_SECRET
    if (!secret || secret.length < 32) {
      throw new Error('KAZIKIT_COVER_LETTER_SECRET must be configured with at least 32 characters.')
    }

    const pocketBase = new PocketBase(process.env.POCKETBASE_URL || 'https://fieldtrack-kenya.fly.dev')
    pocketBase.authStore.save(user.token)
    const result = await pocketBase.collection('kk_subscriptions').getList(1, 100, {
      filter: `user = "${user.id}"`,
      sort: '-created',
    })
    if (!hasActiveEntitlement(result.items, 'cover_letter')) {
      return res.status(402).json({ error: 'Purchase the cover-letter download or a qualifying bundle to unlock the full letter.' })
    }

    const letter = openCoverLetter(token, user.id, secret)
    if (!letter) {
      return res.status(400).json({ error: 'This cover-letter session has expired or is invalid. Generate the letter again.' })
    }

    return res.status(200).json({ letter })
  } catch (error) {
    return sendError(res, error)
  }
}
