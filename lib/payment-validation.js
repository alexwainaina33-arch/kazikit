export const PRODUCTS = Object.freeze({
  cv_download: { amount: 7000, prefix: 'kk_cv_download_' },
  cover_letter: { amount: 5000, prefix: 'kk_cover_' },
  bundle: { amount: 9900, prefix: 'kk_bundle_' },
  interview_prep: { amount: 7900, prefix: 'kk_interview_prep_' },
  full_kit: { amount: 14900, prefix: 'kk_full_kit_' },
})

export function validatePaymentRequest({ reference, productKey, userId }) {
  const product = PRODUCTS[productKey]
  if (!product || typeof reference !== 'string' || reference.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(reference)) {
    return { statusCode: 400, error: 'Invalid payment details.' }
  }
  if (typeof userId !== 'string' || !userId || !reference.startsWith(product.prefix + userId + '_')) {
    return { statusCode: 403, error: 'This payment reference does not belong to your account.' }
  }
  return { product }
}

export function isVerifiedPaystackTransaction(body, reference, product) {
  const transaction = body?.data
  return Boolean(
    body?.status === true &&
    transaction &&
    transaction.status === 'success' &&
    transaction.reference === reference &&
    transaction.currency === 'KES' &&
    transaction.amount === product.amount
  )
}
