import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000

function deriveKey(secret) {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new Error('A server-side cover-letter encryption secret is required.')
  }
  return createHash('sha256').update(secret, 'utf8').digest()
}

export function sealCoverLetter(letter, userId, secret, now = Date.now()) {
  if (typeof letter !== 'string' || !letter.trim() || typeof userId !== 'string' || !userId) {
    throw new Error('A cover letter and account identifier are required.')
  }

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv)
  const payload = Buffer.from(JSON.stringify({
    version: 1,
    userId,
    expiresAt: now + TOKEN_TTL_MS,
    letter,
  }), 'utf8')
  const ciphertext = Buffer.concat([cipher.update(payload), cipher.final()])
  const tag = cipher.getAuthTag()

  return [iv, tag, ciphertext].map(part => part.toString('base64url')).join('.')
}

export function openCoverLetter(token, userId, secret, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 20000 || typeof userId !== 'string' || !userId) return null

  const parts = token.split('.')
  if (parts.length !== 3) return null

  try {
    const [iv, tag, ciphertext] = parts.map(part => Buffer.from(part, 'base64url'))
    if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) return null

    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    const payload = JSON.parse(plaintext.toString('utf8'))

    if (payload.version !== 1 || payload.userId !== userId) return null
    if (!Number.isFinite(payload.expiresAt) || payload.expiresAt <= now) return null
    if (typeof payload.letter !== 'string' || !payload.letter.trim()) return null
    return payload.letter
  } catch {
    return null
  }
}
