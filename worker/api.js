import { authenticate } from './auth.js'
import {
  stock,
  defaultBanner,
  phDate,
  plusDay,
  duration,
  overlaps,
  booked,
  methods,
  categories,
  distinctSizes,
  photoCountOK,
  ratesURL,
  currencies
} from '../app/shared.js'
import { mode, createSession, paymentResult } from './payment.js'

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const id = () => crypto.randomUUID()
class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
function check(test, message = 'You do not have access to this action.', status = 403) {
  if (!test) throw new Problem(message, status)
}
function valid(test, message) {
  check(test, message, 400)
}
function text(value, max = 80, optional = false) {
  valid(
    typeof value === 'string' && value.trim().length <= max && (optional || value.trim()),
    'Please check the required fields and their length.'
  )
  return value.trim()
}
const initial = () => ({
  members: [],
  people: [
    {
      id: 'studio',
      name: 'Sora Atelier',
      role: 'Owner',
      verification: 'Unverified',
      store: 'Sora Atelier',
      bio: 'Cosplay sets for conventions and studio shoots.',
      city: 'Mandaluyong'
    }
  ],
  items: stock,
  rentals: [],
  favorites: [],
  notes: []
})
const notify = (s, to, role, message, booking) => {
  s.notes.unshift({ id: id(), to, role, message, booking, at: Date.now(), read: false })
  s.notes = s.notes.slice(0, 1500)
}
const publicOwner = ({ id, name, store, city, bio, verification }) => ({
  id,
  name: store || name,
  city,
  bio,
  verified: verification === 'Verified'
})
function project(s, role, env, auth) {
  const u = auth.authenticated ? s.people.find((p) => p.id === auth.member.id) : null
  const admin = role === 'Admin' && auth.authenticated
  const base = {
    banner: s.banner || defaultBanner,
    demo: auth.demo,
    google: auth.google,
    challenge: auth.challenge,
    nonce: auth.nonce,
    delivery: auth.delivery,
    demoCode: auth.demoCode,
    emailOTP: auth.emailOTP,
    registered: !!(auth.registered || auth.member?.email),
    verifiedEmail: !!(auth.verifiedEmail || auth.member?.verifiedEmail),
    authenticated: auth.authenticated,
    enrolled: auth.enrolled,
    access: auth.access,
    secret: auth.secret,
    role,
    roles: role === 'Admin' ? ['Admin'] : ['Renter', 'Owner'],
    mode: mode(env),
    items: [],
    notes: [],
    holds: [],
    rentals: [],
    counts: {},
    people: [],
    favorites: [],
    stores: []
  }
  if (!u && !admin && role === 'Admin') return base
  const visible = (i) =>
    photoCountOK(i.photos) &&
    ((i.owner === 'studio' && auth.demo) ||
      s.people.some((p) => p.id === i.owner && p.verification === 'Verified'))
  const items = s.items.filter((i) => admin || visible(i) || (role === 'Owner' && i.owner === u?.id))
  const rentals = s.rentals
    .filter((r) => admin || (u && r[role.toLowerCase()] === u.id))
    .map(({ checkout, ...r }) => ({ ...r, hasCheckout: !!checkout }))
  const notes = s.notes.filter((n) => n.to === (admin ? 'admin' : u?.id) && n.role === role)
  const { uid, ...profile } = u || {}
  return {
    ...base,
    items: items.map((i) => ({
      ...i,
      ownerName: publicOwner(s.people.find((p) => p.id === i.owner)).name
    })),
    rentals,
    profile,
    stores: s.people
      .filter((p) => p.role === 'Owner' && items.some((i) => i.owner === p.id))
      .map(publicOwner),
    holds:
      role !== 'Admin'
        ? s.rentals.filter(booked).map(({ item, from, to }) => ({ item, from, to }))
        : [],
    notes: notes.slice(0, 60),
    counts: { [role]: notes.filter((n) => !n.read).length },
    favorites: s.favorites.filter((f) => f.user === u?.id).map((f) => f.item),
    people: admin ? s.people.filter((p) => p.uid).map(({ uid, ...p }) => p) : [],
    name: admin ? 'Administrator' : u?.name || role
  }
}
function verifyDates(r) {
  for (const d of [r.from, r.to])
    valid(
      typeof d === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        Number.isFinite(Date.parse(d)) &&
        plusDay(d, 0) === d,
      'Select valid dates.'
    )
  valid(
    r.from >= phDate() && duration(r.from, r.to) >= 1 && duration(r.from, r.to) <= 30,
    'Choose a future rental of 1–30 days.'
  )
}
function availability(s, r) {
  valid(
    !s.rentals.some((x) => x.item === r.item && x.id !== r.id && booked(x) && overlaps(x, r)),
    'These dates are reserved. Please choose another date range.'
  )
}
// Generate storage keys on the server. Keep large file data out of the shop document.
function stagePhoto(src, pending) {
  valid(
    typeof src === 'string' &&
      src.length < 530000 &&
      /^data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+$/.test(src),
    'Upload a valid WebP photo.'
  )
  let binary
  try {
    binary = atob(src.split(',')[1])
  } catch {
    throw new Problem('Invalid image data.')
  }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  valid(
    bytes.length > 20 &&
      binary.slice(8, 12) === 'WEBP' &&
      ['VP8 ', 'VP8L', 'VP8X'].includes(binary.slice(12, 16)) &&
      new DataView(bytes.buffer).getUint32(4, true) === bytes.length - 8,
    'Expected a WebP photo.'
  )
  const key = id()
  pending.push({ key, bytes })
  return '/api/photos/' + key
}
async function listingPhotos(sources, item, pending, db) {
  valid(photoCountOK(sources), 'Add 3 to 5 photos of this costume.')
  const message = 'Use a different picture for each photo.'
  valid(new Set(sources).size === sources.length, message)
  const existing = item?.photos || []
  const photos = sources.map((src) => (existing.includes(src) ? src : stagePhoto(src, pending)))
  if (pending.length) {
    const hashes = new Set()
    async function unique(bytes) {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).join('.')
      valid(!hashes.has(hash), message)
      hashes.add(hash)
    }
    for (const file of pending) await unique(file.bytes)
    for (const src of existing) {
      if (!src.startsWith('/api/photos/') || !photos.includes(src)) continue
      const record = await db.prepare('SELECT photo FROM photos WHERE id=?').bind(src.slice(12)).first()
      valid(record, 'One photo is missing. Replace it before saving.')
      await unique(new Uint8Array(record.photo))
    }
  }
  return photos
}
async function change(s, u, role, a, env, origin, pending) {
  const admin = role === 'Admin',
    owner = role === 'Owner',
    renter = role === 'Renter'
  const item = s.items.find((i) => i.id === a.item)
  const r = s.rentals.find((i) => i.id === a.id)
  const manage = admin || (owner && item?.owner === u.id)
  if (!admin && !['read', 'favorite', 'profile', 'submit'].includes(a.type))
    check(u.verification === 'Verified', 'Verify your profile before continuing.')

  switch (a.type) {
    case 'banner': {
      check(admin)
      const banner = (s.banner ||= structuredClone(defaultBanner))
      const rows = banner.slides
      const index = rows.findIndex((x) => x.id === a.id)
      const slide = rows[index]
      const linked = a.item || ''
      switch (a.op) {
        case 'interval':
          valid(
            Number.isInteger(a.seconds) && a.seconds >= 1 && a.seconds <= 60,
            'Choose a delay from 1 to 60 seconds.'
          )
          banner.seconds = a.seconds
          break
        case 'add':
        case 'edit': {
          valid(!linked || item, 'Choose a current listing or remove the link.')
          valid(a.op === 'add' ? !!a.upload : !!slide, 'Choose a photo and try again.')
          const image = a.upload ? { day: a.upload, night: a.upload } : {}
          const details = { alt: text(a.alt, 120), item: linked, ...image }
          if (a.op === 'add') rows.push({ id: id(), ...details })
          else Object.assign(slide, details)
          break
        }
        case 'move': {
          const target = index + a.direction
          valid(
            slide && [-1, 1].includes(a.direction) && target >= 0 && target < rows.length,
            'Cannot move this slide.'
          )
          rows.splice(index, 1)
          rows.splice(target, 0, slide)
          break
        }
        case 'remove':
          valid(slide && rows.length > 1, 'Keep at least one picture or restore the original slides.')
          rows.splice(index, 1)
          break
        case 'restore':
          s.banner = structuredClone(defaultBanner)
          break
        default:
          throw new Problem('Unknown banner action.')
      }
      break
    }
    case 'read':
      for (const n of s.notes) if (n.to === u.id && n.role === role) n.read = true
      break
    case 'profile':
    case 'submit': {
      check(!admin)
      const p = a.values
      const name = text(p.name),
        phone = text(p.phone, 24),
        city = text(p.city),
        bio = text(p.bio, 350, true)
      valid(
        name.length > 2 && /^[+0-9 ()-]{7,24}$/.test(phone) && phone.replace(/\D/g, '').length >= 7,
        'Enter a valid name and phone number.'
      )
      const changed = u.name !== name || u.phone !== phone
      if (changed && u.verification === 'Verified')
        valid(
          !s.rentals.some(
            (r) => r[role.toLowerCase()] === u.id && (r.status === 'Pending' || booked(r))
          ),
          'Finish open rentals before changing your identity details.'
        )
      if (changed) {
        u.verification = 'Unverified'
        delete u.reviewed
        delete u.reason
      }
      Object.assign(u, { name, phone, city, bio })
      if (owner) u.store = text(p.store)
      if (a.type === 'submit') {
        valid(
          u.verification !== 'Verified' && u.verification !== 'Pending',
          'A review is not needed right now.'
        )
        u.verification = 'Pending'
        u.verificationCode = id().slice(0, 8).toUpperCase()
        u.sent = Date.now()
        notify(s, 'admin', 'Admin', name + ' requested ' + role.toLowerCase() + ' verification.')
      }
      break
    }
    case 'review': {
      check(admin)
      const p = s.people.find((p) => p.id === a.id)
      valid(p && p.verification === 'Pending', 'This request is no longer pending.')
      if (a.approve)
        valid(
          a.identity === true && a.legitimacy === true && a.verificationCode === p.verificationCode,
          'Complete both identity and eligibility checks first.'
        )
      p.verification = a.approve ? 'Verified' : 'Declined'
      p.reviewed = Date.now()
      p.reason = a.approve ? '' : text(a.reason, 200)
      notify(s, p.id, p.role, 'Your profile was ' + p.verification.toLowerCase() + '. ' + p.reason)
      break
    }
    case 'favorite':
      check(renter)
      valid(item && item.owner !== u.id, 'This listing is unavailable.')
      s.favorites = s.favorites.filter((f) => f.user !== u.id || f.item !== item.id)
      if (a.save) s.favorites.push({ user: u.id, item: item.id })
      break
    case 'save': {
      check(admin || owner)
      if (a.item) check(item && manage)
      const v = a.values || {}
      valid(
        categories.includes(v.category) &&
          Number.isInteger(v.price) &&
          v.price >= 50 &&
          v.price <= 99999,
        'Enter a valid category and price between ₱50 and ₱99,999.'
      )
      valid(
        Array.isArray(v.sizes) &&
          v.sizes.length &&
          v.sizes.every((x) => typeof x === 'string' && x.trim() && x.trim().length <= 80),
        'Add at least one size. Each label can be up to 80 characters.'
      )
      const photos = await listingPhotos(v.photos, item, pending, env.DB)
      const data = {
        name: text(v.name),
        series: text(v.series),
        category: v.category,
        price: v.price,
        sizes: distinctSizes(v.sizes),
        fitNotes: text(v.fitNotes || '', 400, true),
        includes: text(v.includes, 500),
        location: text(v.location, 180),
        photos,
        photo: photos[0],
        rules: text(v.rules, 1500),
        status: v.status
      }
      valid(['Open to Rent', 'Rented', 'Unavailable'].includes(v.status), 'Choose a valid status.')
      if (item) Object.assign(item, data)
      else s.items.unshift({ ...data, id: id(), owner: admin ? 'studio' : u.id })
      break
    }
    case 'toggle':
      check(item && manage)
      valid(['Open to Rent', 'Rented', 'Unavailable'].includes(a.status), 'Invalid status.')
      valid(
        a.status !== 'Open to Rent' || photoCountOK(item.photos),
        'Edit this costume and add 3 to 5 photos before listing it.'
      )
      item.status = a.status
      break
    case 'delete':
      check(item && manage)
      valid(
        !s.rentals.some((x) => x.item === item.id && (x.status === 'Pending' || booked(x))),
        'This costume has an open rental. Finish or cancel it before deleting.'
      )
      s.items = s.items.filter((x) => x !== item)
      s.favorites = s.favorites.filter((f) => f.item !== item.id)
      break
    case 'request': {
      check(renter)
      const seller = s.people.find((p) => p.id === item?.owner)
      valid(
        item?.status === 'Open to Rent' &&
          photoCountOK(item.photos) &&
          seller?.verification === 'Verified' &&
          seller.email !== u.email,
        'Only available costumes from verified owners can be requested.'
      )
      valid(
        a.agreed === true && a.rules === item.rules,
        'Review and accept the current rental rules first.'
      )
      if (a.id) check(r && r.item === item.id && r.renter === u.id && r.status === 'Pending')
      valid(item.sizes.includes(a.size), 'Select a listed size.')
      valid(a.price === item.price, 'The price changed. Please reopen this listing.')
      const next = {
        id: r?.id || id(),
        item: item.id,
        name: item.name,
        photo: item.photo,
        location: item.location,
        price: item.price,
        owner: item.owner,
        ownerName: publicOwner(seller).name,
        rules: item.rules,
        acceptedAt: Date.now(),
        renter: u.id,
        renterName: u.name,
        from: a.from,
        to: a.to,
        size: a.size,
        note: text(a.note || '', 300, true),
        status: 'Pending',
        created: Date.now()
      }
      verifyDates(next)
      availability(s, next)
      valid(
        !s.rentals.some(
          (x) =>
            x.id !== next.id &&
            x.item === item.id &&
            x.renter === u.id &&
            x.status === 'Pending' &&
            overlaps(x, next)
        ),
        'You already requested this costume for those dates.'
      )
      if (r) Object.assign(r, next)
      else s.rentals.unshift(next)
      notify(
        s,
        item.owner,
        'Owner',
        u.name + (r ? ' updated a request for ' : ' requested ') + item.name + '.',
        next.id
      )
      break
    }
    case 'approve':
    case 'decline': {
      check(owner && r && r.owner === u.id && r.status === 'Pending')
      if (a.type === 'approve') {
        const listing = s.items.find((i) => i.id === r.item)
        valid(listing?.status === 'Open to Rent', 'Reopen this listing before approving.')
        valid(
          listing.sizes.includes(r.size),
          'The requested size is no longer listed. Restore it or ask the renter to update the request.'
        )
        verifyDates(r)
        availability(s, r)
        r.status = 'Approved'
        for (const x of s.rentals)
          if (x.status === 'Pending' && x.item === r.item && overlaps(x, r)) {
            x.status = 'Declined'
            notify(s, x.renter, 'Renter', x.name + ' is no longer available for those dates.', x.id)
          }
      } else r.status = 'Declined'
      notify(
        s,
        r.renter,
        'Renter',
        r.ownerName +
          ' ' +
          r.status.toLowerCase() +
          ' your request for ' +
          r.name +
          '.' +
          (r.status === 'Approved' ? ' Pay to confirm your dates.' : ''),
        r.id
      )
      break
    }
    case 'cancel':
      check(
        r &&
          (admin || (renter && r.renter === u.id)) &&
          ['Pending', 'Approved'].includes(r.status) &&
          !r.checkout
      )
      r.status = 'Cancelled'
      notify(s, r.owner, 'Owner', 'The request for ' + r.name + ' was cancelled.', r.id)
      if (admin)
        notify(
          s,
          r.renter,
          'Renter',
          'An administrator cancelled your request for ' + r.name + '.',
          r.id
        )
      break
    case 'pay':
    case 'verify': {
      check(r && ((renter && r.renter === u.id) || (a.type === 'verify' && owner && r.owner === u.id)))
      if (r.status === 'Paid') break
      valid(r.status === 'Approved', 'Owner approval is required before payment.')
      if (a.type === 'pay') {
        verifyDates(r)
        availability(s, r)
        valid(methods.includes(a.method), 'Select a payment method.')
        if (mode(env) !== 'Demo') {
          if (!r.checkout) r.checkout = await createSession(env, r, a.method, origin)
          return { redirect: r.checkout.url }
        }
        valid(!r.checkout && a.demo === true, 'Confirm the demo payment to proceed.')
        r.method = a.method
        r.reference = 'DEMO-' + id().slice(0, 8).toUpperCase()
      } else {
        check(r.checkout && mode(env) !== 'Demo')
        const result = await paymentResult(env, r)
        if (result === 'expired') {
          delete r.checkout
          return { notice: 'Checkout expired. Choose a payment method again.' }
        }
        valid(result, 'Waiting for PayMongo to confirm payment. Check again shortly.')
        r.method = r.checkout.method
        r.reference = result
        delete r.checkout
      }
      r.status = 'Paid'
      r.paidAt = Date.now()
      r.mode = mode(env)
      for (const [to, k] of [
        [r.owner, 'Owner'],
        [r.renter, 'Renter']
      ])
        notify(s, to, k, 'Payment confirmed for ' + r.name + '. Both dates are on your calendar.', r.id)
      break
    }
    case 'handoff':
    case 'return': {
      check(owner && r && r.owner === u.id)
      const give = a.type === 'handoff'
      valid(r.status === (give ? 'Paid' : 'Picked up'), 'This booking has already changed.')
      r.status = give ? 'Picked up' : 'Returned'
      const listing = s.items.find((i) => i.id === r.item)
      if (listing && listing.status !== 'Unavailable') listing.status = give ? 'Rented' : 'Open to Rent'
      notify(s, r.renter, 'Renter', r.name + ' was ' + r.status.toLowerCase() + '.', r.id)
      break
    }
    default:
      throw new Problem('Unknown action.')
  }
  return {}
}
export async function api(req, env) {
  try {
    const url = new URL(req.url),
      path = url.pathname,
      post = req.method === 'POST'
    check(post || req.method === 'GET', 'Method not supported.', 405)
    if (post)
      check(
        req.headers.get('Origin') === url.origin &&
          req.headers.get('Content-Type')?.startsWith('application/json')
      )
    if (path === '/api/rates' && !post) {
      try {
        const res = await fetch(ratesURL, { signal: AbortSignal.timeout(6000) }),
          v = await res.json()
        if (
          res.ok &&
          v.base === 'PHP' &&
          /^\d{4}-\d{2}-\d{2}$/.test(v.date) &&
          currencies.slice(1).every((k) => Number.isFinite(v.rates[k]) && v.rates[k] > 0)
        )
          return json(v)
      } catch {}
      return json({ error: 'Exchange rates are unavailable. All prices are in PHP.' }, 503)
    }
    const db = env.DB
    if (path.startsWith('/api/photos/') && !post) {
      const rec = await db.prepare('SELECT photo FROM photos WHERE id=?').bind(path.slice(12)).first()
      if (!rec) return new Response(null, { status: 404 })
      return new Response(rec.photo, {
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': 'private, max-age=604800',
          'X-Content-Type-Options': 'nosniff'
        }
      })
    }
    check(path === '/api/shop', 'Route not found.', 404)
    let a = {}
    if (post) {
      const raw = await req.text()
      valid(raw.length < 2750000, 'Please choose smaller photos.')
      try {
        a = JSON.parse(raw)
      } catch {
        throw new Problem('Invalid request.')
      }
      valid(typeof a?.type === 'string', 'Select an action.')
      valid(a.type === 'save' || raw.length < 560000, 'Please choose a smaller image.')
    }
    const role = url.searchParams.get('role') || 'Renter'
    check(['Renter', 'Owner', 'Admin'].includes(role))
    let row = await db.prepare("SELECT version, content FROM shops WHERE id='main'").first()
    if (!row) {
      await db
        .prepare("INSERT OR IGNORE INTO shops(id,version,content) VALUES('main',0,?)")
        .bind(JSON.stringify(initial()))
        .run()
      row = await db.prepare("SELECT version, content FROM shops WHERE id='main'").first()
    }
    const s = JSON.parse(row.content)
    const auth = await authenticate(s, role, req, a, env)
    // Upgrade bundled samples, and keep an owner's existing cover when editing older posts.
    for (const item of s.items) {
      if (!item.photos) {
        const sample = stock.find((x) => x.id === item.id && item.photo === x.photo)
        item.photos = sample?.photos || [item.photo]
      }
    }
    const replaced =
      a.type === 'banner'
        ? (s.banner?.slides || []).map((slide) => slide.day)
        : ['save', 'delete'].includes(a.type)
          ? s.items.find((i) => i.id === a.item)?.photos || []
          : []
    const pending = []
    const u = auth.authenticated
      ? role === 'Admin'
        ? { id: 'admin' }
        : s.people.find((p) => p.id === auth.member.id)
      : null
    let extra = {}
    const mutation =
      post && !['begin', 'unlock', 'logout', 'register', 'email', 'resend', 'login'].includes(a.type)
    if (auth.changed || mutation) {
      if (mutation) {
        check(!!u, 'Please unlock your profile with your authenticator.', 401)
        delete a.upload
        const bannerUpload = a.type === 'banner' && ['add', 'edit'].includes(a.op)
        if (bannerUpload && a.image) {
          check(role === 'Admin')
          a.upload = stagePhoto(a.image, pending)
        }
        extra = await change(s, u, role, a, env, url.origin, pending)
      }
      let result
      const inserted = []
      try {
        for (const file of pending) {
          await db
            .prepare('INSERT INTO photos(id,photo) VALUES(?,?)')
            .bind(file.key, file.bytes.buffer)
            .run()
          inserted.push(file.key)
        }
        result = await db
          .prepare("UPDATE shops SET content=?,version=version+1 WHERE id='main' AND version=?")
          .bind(JSON.stringify(s), row.version)
          .run()
      } finally {
        if (!result?.meta.changes) {
          for (const key of inserted) await db.prepare('DELETE FROM photos WHERE id=?').bind(key).run()
        }
      }
      check(
        result.meta.changes === 1,
        'A change was made in another tab. Please refresh and try again.',
        409
      )
    }
    for (const src of replaced) {
      if (
        src.startsWith('/api/photos/') &&
        !s.banner?.slides.some((x) => x.day === src || x.night === src) &&
        !s.items.some((x) => x.photos.includes(src)) &&
        !s.rentals.some((r) => r.photo === src)
      ) {
        await db.prepare('DELETE FROM photos WHERE id=?').bind(src.slice(12)).run()
      }
    }
    if (auth.error) return json({ error: auth.error }, 400)
    return json({ ...project(s, role, env, auth), ...extra })
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status)
    console.error('Rental service error:', e.message)
    return json({ error: 'The service could not finish that action. Please try again.' }, 502)
  }
}
