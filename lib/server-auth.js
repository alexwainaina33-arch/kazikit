import PocketBase from 'pocketbase'

const pocketBaseUrl = process.env.POCKETBASE_URL || 'https://fieldtrack-kenya.fly.dev'

export async function requireUser(req) {
  const authorization = req.headers.authorization || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) {
    const error = new Error('Sign in to continue.')
    error.statusCode = 401
    throw error
  }

  const pb = new PocketBase(pocketBaseUrl)
  pb.authStore.save(token)
  try {
    const result = await pb.collection('kk_users').authRefresh()
    return { id: result.record.id, email: result.record.email, token: pb.authStore.token }
  } catch {
    const error = new Error('Your session has expired. Sign in again.')
    error.statusCode = 401
    throw error
  }
}

export function sendError(res, error) {
  const status = Number.isInteger(error.statusCode) ? error.statusCode : 500
  if (status >= 500) console.error('KaziKit API error:', error)
  return res.status(status).json({
    error: status >= 500 ? `The request could not be completed (HTTP ${status}). Please try again.` : error.message,
  })
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '))
  return res.status(405).json({ error: 'Method not allowed.' })
}
