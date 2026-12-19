import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomBytes, createHash } from 'node:crypto'
import { localDB } from '../scripts/local-db.mjs'
import { api } from '../worker/api.js'
import { otp } from '../worker/auth.js'
import { stock, phDate, plusDay } from '../app/shared.js'

const origin = 'https://test-rentals.onrender.com'
const id = () => crypto.randomUUID()
const envFor = () => ({ DB: localDB(), RENT_A_COS_MFA_KEY: randomBytes(32).toString('base64') })
function client(env, role) {
  let access = ''
  return async (data, status = 200) => {
    const res = await api(
      new Request(origin + '/api/shop?role=' + role, {
        method: data ? 'POST' : 'GET',
        headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Rent-A-Cos-Auth': access },
        body: data ? JSON.stringify(data) : undefined
      }),
      env
    )
    const result = await res.json()
    assert.equal(res.status, status, result.error || data?.type)
    if (result.access) access = result.access
    return result
  }
}
function update(env, fn) {
  const s = JSON.parse(env.DB.prepare("SELECT content FROM shops WHERE id='main'").first().content)
  fn(s)
  env.DB.prepare("UPDATE shops SET content=? WHERE id='main'").bind(JSON.stringify(s)).run()
}
test('Provider-backed signup, account-bound Calendar consent, reminders, and optimized costume photos', async (t) => {
  const env = {
    ...envFor(),
    RESEND_API_KEY: id(),
    RENT_A_COS_SENDER: 'Rentals <hello@example.org>',
    GOOGLE_CLIENT_ID: id(),
    GOOGLE_CLIENT_SECRET: id(),
    GOOGLE_MAPS_BROWSER_KEY: 'browser-key',
    CLOUDINARY_CLOUD_NAME: 'sample',
    CLOUDINARY_API_KEY: id(),
    CLOUDINARY_API_SECRET: id()
  }
  const owner = client(env, 'Owner')
  const renter = client(env, 'Renter')
  const messages = [],
    events = [],
    pics = []
  const scope = 'https://www.googleapis.com/auth/calendar.events.owned'
  const refresh = id()
  t.mock.method(globalThis, 'fetch', async (url, { headers, body }) => {
    if (url === 'https://api.resend.com/emails') {
      assert.equal(headers.Authorization, 'Bearer ' + env.RESEND_API_KEY)
      messages.push(JSON.parse(body))
      return Response.json({ id: id() })
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(body.get('client_secret'), env.GOOGLE_CLIENT_SECRET)
      if (body.get('grant_type') === 'refresh_token') {
        assert.equal(body.get('refresh_token'), refresh)
        return Response.json({ access_token: 'temporary' })
      }
      assert.equal(body.get('redirect_uri'), origin + '/')
      return Response.json({ refresh_token: refresh, scope })
    }
    if (url === 'https://www.googleapis.com/calendar/v3/calendars/primary/events') {
      assert.equal(headers.Authorization, 'Bearer temporary')
      events.push(JSON.parse(body))
      return Response.json({ id: 'ok' })
    }
    if (url === 'https://api.cloudinary.com/v1_1/sample/image/upload') {
      const public_id = body.get('public_id')
      assert.equal(
        body.get('signature'),
        createHash('sha256')
          .update(
            'public_id=' + public_id + '&timestamp=' + body.get('timestamp') + env.CLOUDINARY_API_SECRET
          )
          .digest('hex')
      )
      assert.equal(body.get('file').type, 'image/webp')
      pics.push(public_id)
      return Response.json({ public_id, version: 42 })
    }
    throw Error('Unexpected external request')
  })
  for (const [call, email] of [
    [owner, 'owner@example.org'],
    [renter, 'renter@example.org']
  ]) {
    const { challenge, demoCode } = await call({ type: 'register', email, password: id() })
    assert.equal(demoCode, undefined)
    const proof = messages.at(-1).text.match(/\d{6}/)[0]
    await call({ type: 'email', email, challenge, proof })
    const { secret } = await call({ type: 'begin', email, challenge })
    await call({
      type: 'unlock',
      email,
      challenge,
      code: await otp(secret, Math.floor(Date.now() / 30000))
    })
    const { redirect } = await call({ type: 'calendar-connect' })
    const path = new URL(redirect)
    assert.equal(path.searchParams.get('scope'), scope)
    const state = path.searchParams.get('state')
    await call({ type: 'calendar-confirm', code: 'test', state: 'mismatch' }, 400)
    const connected = await call({ type: 'calendar-confirm', code: 'test', state })
    assert.equal(connected.calendarState.connected, true)
    assert.ok(!JSON.stringify(connected).includes(refresh))
    assert.ok(!JSON.stringify(connected).includes(env.GOOGLE_CLIENT_SECRET))
    await call({ type: 'calendar-confirm', code: 'test', state }, 400)
  }
  update(env, (s) => {
    for (const p of s.people)
      if (p.uid) {
        p.name = p.role
        p.verification = 'Verified'
      }
    assert.ok(!JSON.stringify(s).includes(refresh))
  })
  const photos = stock[1].photos.map(
    (path) => 'data:image/webp;base64,' + readFileSync('public' + path).toString('base64')
  )
  const item = (await owner({ type: 'save', values: { ...stock[1], photos } })).items[0]
  assert.equal(pics.length, 3)
  assert.match(item.photo, /^https:\/\/res.cloudinary.com\/sample\/image\/upload\/f_auto,q_auto\//)
  const request = {
    type: 'request',
    item: item.id,
    from: phDate(),
    to: plusDay(phDate()),
    size: item.sizes[0],
    price: item.price,
    agreed: true,
    rules: item.rules
  }
  const booking = (await renter(request)).rentals[0]
  await owner({ type: 'approve', id: booking.id })
  await renter({ type: 'pay', id: booking.id, method: 'Card', demo: true })
  await renter()
  await owner()
  assert.equal(events.length, 4)
  assert.equal(new Set(events.map((x) => x.id)).size, 4)
  assert.ok(events.every((e) => e.start.timeZone === 'Asia/Manila'))
  assert.equal(messages.filter((m) => m.subject.includes('reminder')).length, 4)
  assert.equal((await owner({ type: 'calendar-disconnect' })).calendarState.connected, false)
})
test('Paid checkout is reconciled before expiry, stale unpaid checkout is closed by PayMongo', async (t) => {
  const env = { ...envFor(), PAYMONGO_SECRET_KEY: 'sk_test_fake' }
  const guest = client(env, 'Renter')
  await guest()
  update(env, (s) => {
    for (const k of ['paid', 'waiting'])
      s.rentals.push({
        id: k,
        owner: 'a',
        renter: 'b',
        item: k,
        status: 'Approved',
        created: Date.now() - 100000000,
        approvedAt: Date.now() - 86400001,
        from: phDate(),
        to: plusDay(phDate()),
        price: 400,
        deposit: 200,
        checkout: { id: 'cs_' + k, method: 'Card' }
      })
  })
  let expired = false
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/expire')) {
      expired = true
      return Response.json({})
    }
    const paid = url.endsWith('_paid')
    return Response.json({
      data: {
        id: url.split('/').at(-1),
        attributes: {
          reference_number: paid ? 'paid' : 'waiting',
          status: expired ? 'expired' : 'active',
          payments: paid
            ? [{ id: 'payment', attributes: { currency: 'PHP', amount: 60000, status: 'paid' } }]
            : []
        }
      }
    })
  })
  await guest()
  assert.ok(expired)
  update(env, (s) =>
    assert.deepEqual(
      s.rentals.map((r) => r.status),
      ['Paid', 'Expired']
    )
  )
})
test('Google verification requires a matching verified email and sign-in nonce', async (t) => {
  const env = { ...envFor(), GOOGLE_CLIENT_ID: id() }
  const call = client(env, 'Renter')
  const email = 'renter@example.org'
  const { challenge, nonce } = await call({ type: 'register', email, password: id() })
  const key = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    false,
    ['sign', 'verify']
  )
  const jwk = await crypto.subtle.exportKey('jwk', key.publicKey)
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({ keys: [{ ...jwk, kid: 'test-key' }] })
  })
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  async function prove(overrides, status) {
    const header = part({ alg: 'RS256', kid: 'test-key' })
    const payload = part({
      aud: env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      email,
      email_verified: true,
      nonce,
      exp: Math.floor(Date.now() / 1000) + 120,
      ...overrides
    })
    const data = header + '.' + payload
    const signature = Buffer.from(
      await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, Buffer.from(data))
    ).toString('base64url')
    return call({ type: 'email', email, challenge, googleToken: data + '.' + signature }, status)
  }
  await prove({ email: 'other@example.org' }, 400)
  await prove({ nonce: 'different' }, 400)
  await prove({ email_verified: false }, 400)
  assert.equal((await prove({}, 200)).verifiedEmail, true)
})
