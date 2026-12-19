import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { api } from '../worker/api.js'
import { otp } from '../worker/auth.js'
import { catalogSizes, eventsOf, plusDay, phDate, rentalTotal, stock } from '../app/shared.js'
import { google, ics } from '../app/calendar.js'
import { localDB } from '../scripts/local-db.mjs'
import { paymentResult, createSession } from '../worker/payment.js'
const uploads = Array.from(
  { length: 6 },
  (_, i) =>
    'data:image/webp;base64,' + readFileSync('public/images/outfit-' + i + '.webp').toString('base64')
)
const origin = 'https://rent-a-cos.example'
const roleKey = randomBytes(32).toString('hex')
const env = {
  RENT_A_COS_DEMO: 'true',
  RENT_A_COS_ADMIN_SETUP_HASH: createHash('sha256').update(roleKey).digest('base64'),
  RENT_A_COS_MFA_KEY: randomBytes(32).toString('base64'),
  DB: localDB()
}
const password = randomBytes(24).toString('base64')
function client(role, email) {
  return {
    role,
    email,
    token: '',
    async call(data, status = 200, as = role) {
      const response = await api(
        new Request(origin + '/api/shop?role=' + as, {
          method: data ? 'POST' : 'GET',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            'X-Rent-A-Cos-Auth': this.token
          },
          body: data ? JSON.stringify(data) : undefined
        }),
        env
      )
      const v = await response.json()
      assert.equal(response.status, status, v.error || data?.type || 'GET')
      return v
    },
    async signup() {
      const admin = role === 'Admin'
      const reg = await this.call({
        type: admin ? 'login' : 'register',
        email,
        password,
        setup: admin ? roleKey : null
      })
      const challenge = reg.challenge
      if (!admin) {
        assert.match(reg.demoCode, /^[0-9]{6}$/)
        await this.call({ type: 'begin', email, challenge }, 400)
        await this.call({ type: 'email', email, challenge, proof: '000000' }, 400)
        await this.call({ type: 'email', email, challenge, proof: reg.demoCode })
      }
      const begin = await this.call({ type: 'begin', email, challenge })
      assert.match(begin.secret, /^[A-Z2-7]{32}$/)
      await this.call({ type: 'unlock', email, challenge, code: 'invalid' }, 400)
      const code = await otp(begin.secret, Math.floor(Date.now() / 30000))
      const success = await this.call({ type: 'unlock', email, challenge, code })
      assert.ok(success.access && success.authenticated)
      this.token = success.access
      this.recoveryCodes = success.recoveryCodes || []
      await this.call({ type: 'unlock', email, challenge, code }, 400)
      const view = await this.call()
      assert.ok(view.authenticated)
      assert.equal(view.secret, undefined)
      assert.equal(view.access, undefined)
    }
  }
}
const renter = client('Renter', 'mika@lotus.test'),
  owner = client('Owner', 'store@lotus.test'),
  admin = client('Admin', 'admin')
test('TOTP agrees with the standard test vector', async () => {
  assert.equal(await otp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082')
})
test('Browse without login, reject unauthorized actions, protect initial admin setup', async () => {
  const guest = await renter.call()
  assert.equal(guest.items.length, 12)
  assert.equal(guest.authenticated, false)
  assert.equal(guest.people.length, 0)
  await renter.call({ type: 'request', item: guest.items[0].id }, 401)
  await admin.call({ type: 'register', email: 'admin', password, setup: 'wrong' }, 400)
  await client('Renter', 'invalid@example.org').call(
    { type: 'register', email: 'invalid@example.org', password },
    400
  )
})
test('Require email confirmation and MFA on signup, then enforce role boundaries', async () => {
  await admin.signup()
  await owner.signup()
  await renter.signup()
  for (const actor of [renter, owner]) {
    assert.equal((await actor.call(undefined, 200, 'Admin')).people.length, 0)
    await actor.call({ type: 'review', id: 'studio', approve: true }, 401, 'Admin')
    await actor.call({ type: 'review', id: 'studio', approve: true }, 403)
  }
  await owner.call({ type: 'save', values: stock[0] }, 403)
  await renter.call({ type: 'request' }, 403)
})
test('Administrator must verify identity and eligibility for both profiles', async () => {
  for (const actor of [owner, renter]) {
    const values = {
      name: actor.role + ' Test',
      phone: '09000000000',
      city: 'Manila',
      store: 'Sora Atelier',
      bio: 'Test profile'
    }
    let v = await actor.call({ type: 'submit', values })
    const id = v.profile.id
    assert.equal(v.profile.verification, 'Pending')
    assert.ok((await admin.call()).notes.length)
    await admin.call({ type: 'review', id, approve: true }, 400)
    await admin.call({
      type: 'review',
      id,
      verificationCode: v.profile.verificationCode,
      approve: true,
      identity: true,
      legitimacy: true
    })
    assert.equal((await actor.call()).profile.verification, 'Verified')
    v = await actor.call({ type: 'profile', values: { ...values, bio: 'Changed bio' } })
    assert.equal(v.profile.verification, 'Verified')
    assert.equal(v.profile.bio, 'Changed bio')
  }
})
test('Owner store CRUD, rental rules, favorites, and all three statuses', async () => {
  const values = {
    ...stock[0],
    photos: uploads.slice(0, 3),
    name: 'Custom costume',
    rules: 'Keep dry.'
  }
  await renter.call({ type: 'save', values }, 403)
  const x = (await owner.call({ type: 'save', values })).items[0]
  assert.equal(x.name, values.name)
  const item = x.id
  const edited = await owner.call({
    type: 'save',
    item,
    values: { ...values, photos: x.photos, price: 490 }
  })
  assert.equal(edited.items[0].price, 490)
  assert.ok((await renter.call({ type: 'favorite', item, save: true })).favorites.includes(item))
  for (const status of ['Rented', 'Unavailable', 'Open to Rent']) {
    await owner.call({ type: 'toggle', item, status })
    assert.equal((await renter.call()).items[0].status, status)
  }
  await owner.call({ type: 'delete', item })
  assert.equal((await renter.call()).favorites.length, 0)
})
test('Owners must provide 3–5 distinct photos, can reorder the cover, and cannot reuse another listing’s private keys', async () => {
  for (const listing of (await renter.call()).items) {
    assert.equal(listing.photos.length, ['Reze', 'Burnice'].includes(listing.name) ? 4 : 3)
    assert.equal(listing.photos[0], listing.photo)
    for (const src of listing.photos) assert.ok(readFileSync('public' + src).length > 0)
  }
  const save = (photos, item, status = 200) =>
    owner.call({ type: 'save', item, values: { ...stock[1], photos } }, status)
  for (const photos of [
    undefined,
    [],
    uploads.slice(0, 1),
    uploads.slice(0, 2),
    uploads,
    [uploads[0], uploads[0], uploads[1]],
    stock[0].photos,
    [...uploads.slice(0, 2), 'bad image']
  ]) {
    await save(photos, undefined, 400)
  }
  const created = (await save(uploads.slice(0, 5))).items[0]
  const { id: item, photos } = created
  const get = async (src) => api(new Request(origin + src), env)
  assert.equal(photos.length, 5)
  for (const [i, url] of photos.entries()) {
    const image = await get(url)
    assert.equal(image.headers.get('Content-Type'), 'image/webp')
    assert.equal(
      'data:image/webp;base64,' + Buffer.from(await image.arrayBuffer()).toString('base64'),
      uploads[i]
    )
  }
  await save(photos.slice(0, 2), item, 400)
  await save(photos, undefined, 400)
  await save([photos[0], photos[1], uploads[1]], item, 400)
  assert.deepEqual((await renter.call()).items[0].photos, photos)
  const edited = (await save([photos[2], photos[0], uploads[5]], item)).items[0]
  assert.equal(edited.photo, photos[2])
  assert.equal(edited.photos.length, 3)
  assert.deepEqual((await renter.call()).items[0].photos, edited.photos)
  assert.equal((await get(photos[1])).status, 404)
  await owner.call({ type: 'delete', item })
  for (const url of edited.photos) assert.equal((await get(url)).status, 404)
})
test('Custom size labels and measurements stay with each listing and are checked again on approval', async () => {
  const values = {
    ...stock[1],
    photos: uploads.slice(0, 3),
    sizes: [' One size ', '3XL', '3xl', 'Waist  28–30 in'],
    fitNotes: ' Adjustable. ',
    condition: 'Excellent',
    deposit: 300,
    lateFeePerDay: 75,
    cleaningBufferDays: 1
  }
  for (const sizes of [[], [' '], ['hello'.repeat(17)]])
    await owner.call({ type: 'save', values: { ...values, sizes } }, 400)
  const listing = (await owner.call({ type: 'save', values })).items[0]
  const { id: item, photos } = listing
  assert.deepEqual(listing.sizes, ['One size', '3XL', 'Waist 28–30 in'])
  assert.equal(listing.fitNotes, 'Adjustable.')
  assert.equal(listing.condition, 'Excellent')
  assert.equal(listing.deposit, 300)
  assert.equal(listing.lateFeePerDay, 75)
  assert.equal(listing.cleaningBufferDays, 1)
  assert.ok(catalogSizes((await renter.call()).items).includes('Waist 28–30 in'))
  const request = {
    type: 'request',
    item,
    size: '3XL',
    deposit: 300,
    lateFeePerDay: 75,
    cleaningBufferDays: 1,
    from: plusDay(phDate(), 2),
    to: plusDay(phDate(), 5),
    price: values.price,
    rules: values.rules,
    agreed: true
  }
  await renter.call({ ...request, size: 'M' }, 400)
  const id = (await renter.call(request)).rentals[0].id
  const rental = (await renter.call()).rentals.find((entry) => entry.id === id)
  assert.equal(rental.deposit, 300)
  assert.equal(rental.cleaningBufferDays, 1)
  await owner.call({ type: 'save', item, values: { ...values, photos, sizes: ['One size'] } })
  await owner.call({ type: 'approve', id }, 400)
  await renter.call({ ...request, id, size: 'One size' })
  await owner.call({ type: 'approve', id })
  await renter.call(
    {
      ...request,
      from: plusDay(request.to, 1),
      to: plusDay(request.to, 2)
    },
    400
  )
  await renter.call({ type: 'cancel', id })
  await owner.call({ type: 'delete', item })
  assert.equal((await api(new Request(origin + photos[0]), env)).status, 200)
})
test('Requests, overlap protection, owner notification, approvals, all methods and both calendars', async () => {
  for (const [i, method] of ['Card', 'E-wallet', 'Bank transfer'].entries()) {
    const x = stock[i],
      from = plusDay(phDate(), i + 1),
      to = plusDay(from, 3)
    const request = {
      type: 'request',
      item: x.id,
      from,
      to,
      size: x.sizes[0],
      price: x.price,
      rules: x.rules,
      agreed: true
    }
    await renter.call({ ...request, from: to }, 400)
    await renter.call({ ...request, agreed: false }, 400)
    await renter.call({ ...request, rules: 'not accepted' }, 400)
    const v = await renter.call(request)
    const id = v.rentals[0].id
    assert.equal((await owner.call()).notes[0].booking, id)
    assert.equal((await renter.call({ ...request, id, note: 'See you!' })).rentals[0].note, 'See you!')
    await renter.call({ type: 'approve', id }, 403)
    await renter.call({ type: 'pay', id, method, demo: true }, 400)
    await owner.call({ type: 'approve', id })
    await owner.call({ type: 'delete', item: x.id }, 400)
    await renter.call(request, 400)
    const before = await renter.call()
    assert.ok(!eventsOf(before.rentals, 'Renter').some((e) => e.booking.id === id))
    await renter.call({ type: 'pay', id, method, demo: true })
    const repeat = await renter.call({ type: 'pay', id, method, demo: true })
    assert.equal(repeat.rentals[0].method, method)
    for (const actor of [owner, renter]) {
      const events = eventsOf((await actor.call()).rentals, actor.role).filter(
        (e) => e.booking.id === id
      )
      assert.deepEqual(
        events.map((e) => e.date),
        [from, to]
      )
      assert.equal(events[0].type, actor === owner ? 'Hand off' : 'Pickup')
      assert.equal(ics(events).match(/BEGIN:VEVENT/g).length, 2)
      assert.match(ics(events), /PRODID:-\/\/Rent-A-Cos\/\/Rentals\/\/EN/)
      assert.ok(new URL(google(events[0])).searchParams.get('text').endsWith(' | Rent-A-Cos'))
      assert.equal(new URL(google(events[0])).hostname, 'calendar.google.com')
    }
    const hand = await owner.call({ type: 'handoff', id })
    assert.equal(hand.items[i].status, 'Rented')
    await owner.call({ type: 'return', id })
    assert.equal((await renter.call()).rentals[0].status, 'Returned')
  }
})
test('Cancellation, decline, logout and revoked sessions', async () => {
  for (const type of ['cancel', 'decline']) {
    const x = stock[4]
    const v = await renter.call({
      type: 'request',
      item: x.id,
      from: plusDay(phDate(), 2),
      to: plusDay(phDate(), 3),
      size: x.sizes[0],
      price: x.price,
      rules: x.rules,
      agreed: true
    })
    const actor = type === 'cancel' ? renter : owner
    const next = await actor.call({ type, id: v.rentals[0].id })
    assert.equal(next.rentals[0].status, type === 'cancel' ? 'Cancelled' : 'Declined')
  }
  await renter.call({ type: 'logout' })
  assert.equal((await renter.call()).authenticated, false)
  await renter.call({ type: 'read' }, 401)
})
test('MFA recovery codes are one-time and a verified email can reset a password', async (t) => {
  const code = renter.recoveryCodes.shift()
  assert.match(code, /^[A-F0-9]{16}$/)
  const next = randomBytes(24).toString('base64')
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + 60000)
  const started = await renter.call({ type: 'reset-start', email: renter.email })
  assert.match(started.demoCode, /^[0-9]{6}$/)
  await renter.call({ type: 'begin', email: renter.email, challenge: started.challenge }, 400)
  const reset = await renter.call({
    type: 'reset-finish',
    email: renter.email,
    challenge: started.challenge,
    proof: started.demoCode,
    password: next
  })
  assert.equal(reset.resetComplete, true)
  await renter.call({ type: 'login', email: renter.email, password }, 400)
  const login = await renter.call({ type: 'login', email: renter.email, password: next })
  const success = await renter.call({
    type: 'unlock',
    email: renter.email,
    challenge: login.challenge,
    code
  })
  renter.token = success.access
  assert.equal(success.authenticated, true)
  await renter.call({ type: 'logout' })
  const relogin = await renter.call({ type: 'login', email: renter.email, password: next })
  await renter.call({ type: 'unlock', email: renter.email, challenge: relogin.challenge, code }, 400)
  const restored = await renter.call({
    type: 'unlock',
    email: renter.email,
    challenge: relogin.challenge,
    code: renter.recoveryCodes.shift()
  })
  renter.token = restored.access
})
test('Rental messages, verified reviews and photo-backed reports stay participant-scoped', async () => {
  const values = {
    ...stock[3],
    photos: uploads.slice(0, 3),
    name: 'Trust flow costume',
    deposit: 300,
    cleaningBufferDays: 0
  }
  const listing = (await owner.call({ type: 'save', values })).items[0]
  const request = {
    type: 'request',
    item: listing.id,
    deposit: 300,
    from: plusDay(phDate(), 5),
    to: plusDay(phDate(), 7),
    size: values.sizes[0],
    price: values.price,
    rules: values.rules,
    agreed: true
  }
  const booking = (await renter.call(request)).rentals[0]
  const id = booking.id
  await renter.call({ type: 'message', id, message: 'Please confirm the accessory set.' })
  assert.equal(
    (await owner.call()).rentals.find((r) => r.id === id).messages[0].body,
    'Please confirm the accessory set.'
  )
  await owner.call({ type: 'message', id, message: 'All listed pieces are included.' })
  await owner.call({ type: 'approve', id })
  await renter.call({ type: 'pay', id, method: 'Card', demo: true })
  const before = (await owner.call({ type: 'conditionPhoto', when: 'before', id, image: uploads[0] }))
    .rentals[0].evidence[0].src
  const readPrivate = async (actor) =>
    api(
      new Request(origin + before + '?role=' + (actor?.role || 'Renter'), {
        headers: { 'X-Rent-A-Cos-Auth': actor?.token || '' }
      }),
      env
    )
  assert.equal((await readPrivate()).status, 403)
  for (const actor of [owner, renter, admin]) assert.equal((await readPrivate(actor)).status, 200)
  await owner.call({ type: 'conditionPhoto', when: 'before', id, image: uploads[1] }, 400)
  await owner.call({ type: 'handoff', id })
  await owner.call({ type: 'return', id })
  await renter.call({ type: 'conditionPhoto', when: 'after', id, image: uploads[1] })
  assert.equal((await owner.call()).rentals[0].evidence.length, 2)
  let rental = (await renter.call()).rentals.find((r) => r.id === id)
  assert.deepEqual(
    rental.history.map((entry) => entry.status),
    ['Pending', 'Approved', 'Paid', 'Picked up', 'Returned']
  )
  assert.equal(rental.depositRefund, 300)
  await renter.call({ type: 'reviewRental', id, rating: 4, body: 'Too early' }, 400)
  await owner.call({
    type: 'report',
    kind: 'rental',
    target: id,
    id,
    reason: 'One item appeared damaged after return.',
    images: uploads.slice(0, 2)
  })
  const report = (await admin.call()).reports[0]
  assert.equal(report.photos.length, 2)
  await owner.call({ type: 'complete', id, confirmed: true }, 400)
  await admin.call({
    type: 'resolveReport',
    id: report.id,
    resolution: 'Inspection confirmed a partial deposit deduction.',
    depositAdjustment: 100
  })
  rental = (await renter.call()).rentals.find((r) => r.id === id)
  assert.equal(rental.damageDeduction, 100)
  assert.equal(rental.depositRefund, 200)
  assert.equal((await admin.call()).reports[0].status, 'Resolved')
  await renter.call({ type: 'complete', id, confirmed: true }, 403)
  await owner.call({ type: 'complete', id, confirmed: true })
  assert.equal((await owner.call()).rentals[0].history.at(-1).status, 'Completed')
  await renter.call({ type: 'reviewRental', id, rating: 4, body: 'Clean and exactly as described.' })
  await renter.call(
    { type: 'reviewRental', id, rating: 4, body: 'A second review is not allowed.' },
    400
  )
  await owner.call({ type: 'reviewRental', id, rating: 5, body: 'Returned in good condition.' })
  assert.equal((await renter.call()).items.find((item) => item.id === listing.id).rating, 4)
})
test('Approved reservations expire after one day and administrators can suspend accounts', async () => {
  const listing = (
    await owner.call({
      type: 'save',
      values: { ...stock[2], photos: uploads.slice(0, 3), name: 'Expiration flow costume' }
    })
  ).items[0]
  const request = await renter.call({
    type: 'request',
    item: listing.id,
    from: plusDay(phDate(), 2),
    to: plusDay(phDate(), 4),
    size: listing.sizes[0],
    price: listing.price,
    rules: listing.rules,
    agreed: true
  })
  const id = request.rentals[0].id
  await owner.call({ type: 'approve', id })
  const row = env.DB.prepare("SELECT content FROM shops WHERE id='main'").first()
  const state = JSON.parse(row.content)
  state.rentals.find((r) => r.id === id).approvedAt = Date.now() - 86400001
  env.DB.prepare("UPDATE shops SET content=? WHERE id='main'").bind(JSON.stringify(state)).run()
  assert.equal((await renter.call()).rentals.find((r) => r.id === id).status, 'Expired')
  const person = (await admin.call()).people.find((entry) => entry.email === renter.email)
  await admin.call({ type: 'suspend', id: person.id, suspend: true })
  await renter.call({ type: 'login', email: renter.email, password }, 400)
  assert.ok((await admin.call()).audit.some((entry) => entry.action === 'Account suspended'))
  await admin.call({ type: 'suspend', id: person.id, suspend: false })
  assert.equal((await renter.call()).authenticated, false)
  await owner.call({ type: 'ban', id: person.id }, 403)
  await admin.call({ type: 'ban', id: person.id })
  assert.match(
    (await renter.call({ type: 'login', email: renter.email, password }, 400)).error,
    /banned/
  )
  await admin.call({ type: 'suspend', id: person.id, suspend: false })
})
test('Mock PayMongo verifies amount, reference, currency and paid status', async (t) => {
  const env = { PAYMONGO_SECRET_KEY: 'sk_test_placeholder' },
    r = { name: 'Test', price: 700, from: '2030-01-01', to: '2030-01-04', id: 'order-id' }
  let amount = 20
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'POST') {
      assert.equal(JSON.parse(options.body).data.attributes.line_items[0].amount, rentalTotal(r) * 100)
      return Response.json({
        data: { id: 'cs_demo', attributes: { checkout_url: 'https://checkout.paymongo.com/demo' } }
      })
    }
    return Response.json({
      data: {
        id: 'cs_demo',
        attributes: {
          reference_number: r.id,
          payments: [{ id: 'receipt', attributes: { amount, status: 'paid', currency: 'PHP' } }]
        }
      }
    })
  })
  r.checkout = await createSession(env, r, 'Bank transfer', origin)
  assert.equal(await paymentResult(env, r), null)
  amount = 210000
  assert.equal(await paymentResult(env, r), 'receipt')
  r.deposit = 250
  await createSession(env, r, 'Bank transfer', origin)
})

test('Only admins can change banner timing, upload, link, reorder and restore pictures', async () => {
  const guest = client('Renter', '')
  const before = (await guest.call()).banner
  assert.equal(before.seconds, 5)
  assert.equal(before.slides.length, 3)
  for (const s of before.slides) {
    assert.equal(s.day, s.night)
    assert.ok(stock.find((x) => x.id === s.item).photos.includes(s.day))
    for (const link of [s.day, s.night]) assert.ok(readFileSync('public' + link).length > 0)
  }
  const interval = { type: 'banner', op: 'interval', seconds: 5 }
  await guest.call(interval, 401)
  await owner.call(interval, 403)
  await owner.call(interval, 401, 'Admin')
  const administrator = client('Admin', 'admin')
  administrator.token = admin.token
  await administrator.call({ ...interval, seconds: 0 }, 400)
  await administrator.call(interval)
  assert.equal((await guest.call()).banner.seconds, 5)
  const bytes = readFileSync('public/images/outfit-1.webp')
  const banner = {
    type: 'banner',
    op: 'add',
    alt: 'A custom photo',
    image: 'data:image/webp;base64,' + bytes.toString('base64'),
    item: stock[1].id
  }
  await administrator.call({ ...banner, image: 'not webp' }, 400)
  await owner.call(banner, 403)
  const res = await administrator.call(banner)
  const added = res.banner.slides.at(-1)
  assert.equal(added.item, stock[1].id)
  assert.equal(added.day, added.night)
  const photo = async (src) => api(new Request(origin + src), env)
  assert.deepEqual(Buffer.from(await (await photo(added.day)).arrayBuffer()), bytes)
  await administrator.call({ type: 'banner', op: 'move', id: added.id, direction: -1 })
  assert.equal((await guest.call()).banner.slides[2].alt, banner.alt)
  const updated = await administrator.call({
    ...banner,
    op: 'edit',
    id: added.id,
    alt: 'Spring at the pond'
  })
  assert.equal(updated.banner.slides[2].alt, 'Spring at the pond')
  assert.equal((await photo(added.day)).status, 404)
  await administrator.call({ type: 'banner', op: 'remove', id: added.id })
  assert.equal((await guest.call()).banner.slides.length, 3)
  await administrator.call({ type: 'banner', op: 'restore' })
  assert.deepEqual((await guest.call()).banner, before)
})
