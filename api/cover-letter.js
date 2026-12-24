import PocketBase from 'pocketbase'
import { requireUser, sendError, methodNotAllowed } from '../lib/server-auth.js'
import { validateCoverLetterInput } from '../lib/cover-letter-validation.js'
import { generateRuleBasedCoverLetter } from '../lib/career-intelligence/cover-letter.js'
import { sealCoverLetter } from '../lib/cover-letter-token.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req)
    const { jobDescription, company, role, tone } = req.body || {}
    const validationError = validateCoverLetterInput({ jobDescription, company, role, tone })
    if (validationError) return res.status(400).json({ error: validationError })

    const secret = process.env.KAZIKIT_COVER_LETTER_SECRET
    if (!secret || secret.length < 32) {
      throw new Error('KAZIKIT_COVER_LETTER_SECRET must be configured with at least 32 characters.')
    }

    const pocketBase = new PocketBase(process.env.POCKETBASE_URL || 'https://fieldtrack-kenya.fly.dev')
    pocketBase.authStore.save(user.token)
    let cv
    try {
      cv = await pocketBase.collection('kk_cvs').getFirstListItem(`user = "${user.id}"`)
    } catch (error) {
      if (error?.status === 404) {
        return res.status(400).json({ error: 'Complete your CV before generating a cover letter.' })
      }
      throw error
    }

    if (!cv.full_name) {
      return res.status(400).json({ error: 'Add your full name to your CV before generating a cover letter.' })
    }

    const generated = generateRuleBasedCoverLetter({ cv, jobDescription, company, role, tone })
    const letterToken = sealCoverLetter(generated.letter, user.id, secret)
    const preview = generated.letter.slice(0, 220).trim()

    return res.status(200).json({
      preview: preview + (generated.letter.length > 220 ? '…' : ''),
      token: letterToken,
      intelligence: {
        provider: generated.provider,
        mode: generated.mode,
        fitScore: generated.fit.score,
        matchedRequirements: generated.fit.matched.map(item => item.label),
        gaps: generated.fit.missing.map(item => item.label),
      },
    })
  } catch (error) {
    return sendError(res, error)
  }
}
