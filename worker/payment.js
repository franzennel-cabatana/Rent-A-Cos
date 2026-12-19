import { rentalTotal } from '../app/shared.js'
export const paymentTypes = {
  Card: ['card'],
  'E-wallet': ['gcash', 'paymaya'],
  'Bank transfer': ['dob']
}
export const mode = (env) =>
  !env.PAYMONGO_SECRET_KEY ? 'Demo' : env.PAYMONGO_SECRET_KEY.startsWith('sk_test_') ? 'Test' : 'Live'
async function paymongo(env, path, attributes) {
  const response = await fetch('https://api.paymongo.com/' + path, {
    method: attributes ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + btoa(env.PAYMONGO_SECRET_KEY + ':'),
      'Content-Type': 'application/json'
    },
    body: attributes ? JSON.stringify({ data: { attributes } }) : undefined,
    signal: AbortSignal.timeout(12000)
  })
  const data = (await response.json()).data
  if (!response.ok || !data?.attributes) throw new Error('Payment provider unavailable')
  return data
}
export async function createSession(env, r, method, origin) {
  const session = await paymongo(env, 'v2/checkout_sessions', {
    line_items: [
      {
        name: r.name + ' rental and refundable deposit',
        amount: rentalTotal(r) * 100,
        currency: 'PHP',
        quantity: 1
      }
    ],
    payment_method_types: paymentTypes[method],
    reference_number: r.id,
    success_url: origin + '/?paid=' + r.id,
    cancel_url: origin + '/?cancel=' + r.id
  })
  const url = new URL(session.attributes.checkout_url)
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.paymongo.com') ||
    !/^cs_[a-zA-Z0-9_-]+$/.test(session.id)
  )
    throw Error('Invalid checkout')
  return { id: session.id, url: url.href, method }
}
export async function paymentResult(env, r) {
  const data = await paymongo(env, 'v1/checkout_sessions/' + r.checkout.id)
  if (data.id !== r.checkout.id || data.attributes.reference_number !== r.id)
    throw Error('Payment reference mismatch')
  const p = data.attributes.payments?.find(
    ({ attributes: a }) =>
      a?.status === 'paid' && a.currency === 'PHP' && a.amount === 100 * rentalTotal(r)
  )
  return p?.id || (data.attributes.status === 'expired' ? 'expired' : null)
}

export async function expireSession(env, r) {
  const result = await fetch(
    'https://api.paymongo.com/v1/checkout_sessions/' + r.checkout.id + '/expire',
    {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(env.PAYMONGO_SECRET_KEY + ':') },
      signal: AbortSignal.timeout(9000)
    }
  )
  if (!result.ok) throw Error('Could not confirm session expiration')
}
