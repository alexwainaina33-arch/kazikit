import { pb } from './pocketbase'

export async function verifyPurchase(reference, productKey) {
  const response = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${pb.authStore.token}`,
    },
    body: JSON.stringify({ reference, productKey }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Payment could not be verified.')
  }
  return data
}

export async function generateCoverLetter(payload) {
  const response = await fetch('/api/cover-letter', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${pb.authStore.token}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || typeof data.letter !== 'string') {
    throw new Error(data.error || 'Cover-letter generation failed.')
  }
  return data.letter
}
