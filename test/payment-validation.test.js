import test from 'node:test'
import assert from 'node:assert/strict'
import { PRODUCTS, isVerifiedPaystackTransaction, validatePaymentRequest } from '../lib/payment-validation.js'

test('accepts a well-formed payment reference belonging to the signed-in user', () => {
  const result = validatePaymentRequest({
    reference: 'kk_cv_download_user123_1735000000',
    productKey: 'cv_download',
    userId: 'user123',
  })
  assert.equal(result.error, undefined)
  assert.equal(result.product.amount, 7000)
})

test('rejects unknown products and malformed references', () => {
  assert.equal(validatePaymentRequest({ reference: 'abc', productKey: 'unknown', userId: 'u1' }).statusCode, 400)
  assert.equal(validatePaymentRequest({ reference: 'bad ref', productKey: 'cv_download', userId: 'u1' }).statusCode, 400)
})

test('rejects a payment reference created for another account', () => {
  const result = validatePaymentRequest({
    reference: 'kk_cv_download_userA_1735000000',
    productKey: 'cv_download',
    userId: 'userB',
  })
  assert.equal(result.statusCode, 403)
})

test('requires a successful Paystack transaction with matching reference, currency and amount', () => {
  const product = PRODUCTS.cv_download
  const valid = {
    status: true,
    data: { status: 'success', reference: 'ref123', currency: 'KES', amount: 7000 },
  }
  assert.equal(isVerifiedPaystackTransaction(valid, 'ref123', product), true)
  assert.equal(isVerifiedPaystackTransaction({ ...valid, data: { ...valid.data, amount: 5000 } }, 'ref123', product), false)
  assert.equal(isVerifiedPaystackTransaction({ ...valid, data: { ...valid.data, currency: 'USD' } }, 'ref123', product), false)
  assert.equal(isVerifiedPaystackTransaction({ ...valid, data: { ...valid.data, reference: 'other' } }, 'ref123', product), false)
  assert.equal(isVerifiedPaystackTransaction({ ...valid, data: { ...valid.data, status: 'failed' } }, 'ref123', product), false)
  assert.equal(isVerifiedPaystackTransaction({ ...valid, status: false }, 'ref123', product), false)
})
