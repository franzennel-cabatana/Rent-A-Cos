import { updateSamples } from './sample-upgrade.js'
import {
  canSync,
  canMail,
  hasCloud,
  beginCalendar,
  finishCalendar,
  publishCostumePhoto,
  dispatch,
  queueReminder
} from './providers.js'
import { authenticate } from './auth.js'
import {
  stock,
  defaultBanner,
  phDate,
  plusDay,
  duration,
  overlaps,
  booked,
  rentalTotal,
  methods,
  categories,
  distinctSizes,
  photoCountOK,
  ratesURL,
  currencies
} from '../app/shared.js'
import { mode, createSession, paymentResult, expireSession } from './payment.js'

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
  photoCatalog: 1,
  rentals: [],
  favorites: [],
  notes: [],
  reviews: [],
  reports: [],
  audit: []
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
    mapsKey: env.GOOGLE_MAPS_BROWSER_KEY || '',
    cloudPhotos: hasCloud(env),
    canSync: canSync(env),
    calendarState: u
      ? {
          connected: !!auth.member.calendar,
          last: auth.member.calendar?.lastSync,
          retry: !!auth.member.calendar?.retry
        }
      : null,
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
    recoveryCodes: auth.recoveryCodes,
    resetComplete: auth.resetComplete,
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
    stores: [],
    reviews: [],
    reports: [],
    audit: []
  }
  if (!u && !admin && role === 'Admin') return base
  const visible = (i) =>
    photoCountOK(i.photos) &&
    !s.people.some((x) => x.id === i.owner && (x.suspended || x.banned)) &&
    ((i.owner === 'studio' && auth.demo) ||
      s.people.some((p) => p.id === i.owner && p.verification === 'Verified'))
  const items = s.items.filter((i) => admin || visible(i) || (role === 'Owner' && i.owner === u?.id))
  const rentals = s.rentals
    .filter((r) => admin || (u && r[role.toLowerCase()] === u.id))
    .map(({ checkout, messages, ...r }) => ({
      ...r,
      messages: admin ? undefined : messages,
      hasCheckout: !!checkout,
      disputed: (s.reports || []).some(
        (x) => x.kind === 'rental' && x.rental === r.id && x.status === 'Open'
      )
    }))
  const notes = s.notes.filter((n) => n.to === (admin ? 'admin' : u?.id) && n.role === role)
  const { uid, ...profile } = u || {}
  if (auth.member?.loginHistory) profile.loginHistory = auth.member.loginHistory.slice(0, 10)
  return {
    ...base,
    items: items.map((i) => ({
      ...i,
      ownerName: publicOwner(s.people.find((p) => p.id === i.owner)).name,
      demand: s.rentals.filter((r) => r.item === i.id && r.paidAt).length,
      ownerVerified: publicOwner(s.people.find((p) => p.id === i.owner)).verified,
      rating: averageRating(s.reviews, i.id),
      reviewCount: (s.reviews || []).filter(
        (review) => review.item === i.id && review.role === 'Renter'
      ).length
    })),
    rentals,
    profile,
    stores: s.people
      .filter((p) => p.role === 'Owner' && items.some((i) => i.owner === p.id))
      .map(publicOwner),
    holds:
      role !== 'Admin'
        ? s.rentals
            .filter(
              (r) =>
                booked(r) ||
                (r.status === 'Returned' && plusDay(r.to, r.cleaningBufferDays || 0) >= phDate())
            )
            .map((r) => ({
              item: r.item,
              end: r.to,
              from: r.from,
              to: plusDay(r.to, r.cleaningBufferDays || 0)
            }))
        : [],
    notes: notes.slice(0, 60),
    counts: { [role]: notes.filter((n) => !n.read).length },
    favorites: s.favorites.filter((f) => f.user === u?.id).map((f) => f.item),
    people: admin ? s.people.filter((p) => p.uid).map(({ uid, ...p }) => p) : [],
    reviews: (s.reviews || [])
      .filter(
        (review) =>
          admin ||
          rentals.some((r) => r.id === review.rental) ||
          (review.role === 'Renter' && items.some((item) => item.id === review.item))
      )
      .map((review) =>
        admin || rentals.some((r) => r.id === review.rental)
          ? review
          : {
              id: review.id,
              item: review.item,
              authorName: review.authorName.split(' ')[0],
              role: review.role,
              rating: review.rating,
              body: review.body,
              at: review.at
            }
      ),
    reports: admin ? s.reports || [] : u ? (s.reports || []).filter((x) => x.reporter === u.id) : [],
    audit: admin ? (s.audit || []).slice(0, 100) : [],
    name: admin ? 'Administrator' : u?.name || role
  }
}
function averageRating(reviews, item) {
  const rows = (reviews || []).filter((review) => review.item === item && review.role === 'Renter')
  return rows.length
    ? Math.round((rows.reduce((sum, review) => sum + review.rating, 0) / rows.length) * 10) / 10
    : 0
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
  const end = plusDay(r.to, r.cleaningBufferDays || 0)
  valid(
    !s.rentals.some((x) => {
      if (x.item !== r.item || x.id === r.id || (!booked(x) && x.status !== 'Returned')) return false
      return overlaps(
        { from: r.from, to: end },
        { from: x.from, to: plusDay(x.to, x.cleaningBufferDays || 0) }
      )
    }),
    'These dates are reserved. Please choose another date range.'
  )
}
function audit(s, action, actor, target) {
  s.audit ||= []
  s.audit.unshift({ id: id(), action, actor: actor.email || actor.id, target, at: Date.now() })
  s.audit = s.audit.slice(0, 500)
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
  if (
    !admin &&
    ![
      'read',
      'favorite',
      'profile',
      'submit',
      'report',
      'mail-reminders',
      'calendar-connect',
      'calendar-confirm',
      'calendar-disconnect'
    ].includes(a.type)
  )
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
      audit(s, 'Profile ' + p.verification.toLowerCase(), u, p.id)
      break
    }
    case 'calendar-connect':
    case 'calendar-confirm':
    case 'calendar-disconnect':
    case 'mail-reminders': {
      check(!admin)
      const m = s.members.find((x) => x.id === u.id && x.role === role)
      check(m)
      if (a.type === 'mail-reminders') {
        u.mailOff = !a.enabled
        break
      }
      if (a.type === 'calendar-disconnect') {
        delete m.calendar
        delete m.calendarConsent
        break
      }
      valid(canSync(env), 'Google Calendar is not configured.')
      if (a.type === 'calendar-connect') return { redirect: beginCalendar(m, env, origin) }
      const request = m.calendarConsent
      valid(
        request && a.state === request.state && request.origin === origin && Date.now() < request.until,
        'Calendar connection expired. Please connect again.'
      )
      const code = text(a.code, 3000)
      try {
        await finishCalendar(m, env, code, origin)
      } catch {
        throw new Problem('Google Calendar could not be connected. Check access and try again.')
      }
      break
    }
    case 'conditionPhoto': {
      check(!admin && r && r[role.toLowerCase()] === u.id)
      const before = a.when === 'before'
      valid(
        before
          ? ['Paid', 'Picked up'].includes(r.status)
          : a.when === 'after' && ['Picked up', 'Returned'].includes(r.status) && !r.completedAt,
        'Photo does not match the rental stage.'
      )
      r.evidence ||= []
      valid(
        !r.evidence.some((photo) => photo.when === a.when && photo.author === u.id),
        'You already added this photo.'
      )
      const src = stagePhoto(a.image, pending)
      r.evidence.push({ when: a.when, author: u.id, role, src, at: Date.now() })
      notify(
        s,
        owner ? r.renter : r.owner,
        owner ? 'Renter' : 'Owner',
        'New condition photo for ' + r.name + '.',
        r.id
      )
      break
    }
    case 'complete': {
      check(owner && r && r.owner === u.id)
      valid(
        r.status === 'Returned' && !r.completedAt,
        'Confirm the return before completing the rental.'
      )
      valid(
        !(s.reports || []).some((x) => x.kind === 'rental' && x.rental === r.id && x.status === 'Open'),
        'An administrator must resolve the dispute first.'
      )
      valid(a.confirmed === true, 'Confirm that the balance is settled.')
      r.completedAt = Date.now()
      r.history ||= []
      r.history.push({ status: 'Completed', at: r.completedAt })
      notify(
        s,
        r.renter,
        'Renter',
        'The owner marked ' + r.name + ' complete. Review the rental and any refund.',
        r.id
      )
      break
    }
    case 'ban':
    case 'suspend': {
      check(admin)
      const person = s.people.find((p) => p.id === a.id && p.uid)
      valid(person, 'Select a member account.')
      const member = s.members.find((m) => m.uid === person.uid && m.role === person.role)
      valid(member, 'The member account could not be found.')
      member.banned = person.banned = a.type === 'ban'
      member.suspended = person.suspended = !member.banned && a.suspend === true
      if (member.banned || member.suspended) {
        delete member.token
        delete member.challenge
        delete member.resetChallenge
        delete member.calendar
        delete member.calendarConsent
      }
      audit(
        s,
        member.banned
          ? 'Account banned'
          : member.suspended
            ? 'Account suspended'
            : 'Account reinstated',
        u,
        person.id
      )
      notify(
        s,
        person.id,
        person.role,
        member.banned
          ? 'Your account has been banned. Contact the administrator.'
          : member.suspended
            ? 'Your account has been suspended. Contact the administrator.'
            : 'Your account has been reinstated.'
      )
      break
    }
    case 'message': {
      valid(
        r && (r.renter === u.id || r.owner === u.id) && role !== 'Admin',
        'You cannot message participants in this rental.'
      )
      const body = text(a.message, 1000)
      r.messages ||= []
      const message = { id: id(), sender: u.id, name: u.name, role, body, at: Date.now() }
      r.messages.push(message)
      valid(r.messages.length <= 500, 'This conversation has reached its message limit.')
      const recipient = role === 'Owner' ? r.renter : r.owner
      notify(
        s,
        recipient,
        role === 'Owner' ? 'Renter' : 'Owner',
        'New message about ' + r.name + '.',
        r.id
      )
      break
    }
    case 'reviewRental': {
      valid(
        r && r.completedAt && role !== 'Admin' && (r.renter === u.id || r.owner === u.id),
        'Reviews are available once both sides have settled the rental.'
      )
      s.reviews ||= []
      valid(
        !s.reviews.some((review) => review.rental === r.id && review.author === u.id),
        'You have already reviewed this rental.'
      )
      valid(
        Number.isInteger(a.rating) && a.rating >= 1 && a.rating <= 5,
        'Choose a rating from 1 to 5.'
      )
      const body = text(a.body, 1000)
      valid(body.length >= 5, 'Write at least 5 characters in your review.')
      s.reviews.unshift({
        id: id(),
        rental: r.id,
        item: r.item,
        author: u.id,
        authorName: u.name,
        role,
        rating: a.rating,
        body,
        at: Date.now()
      })
      break
    }
    case 'report': {
      valid(role !== 'Admin' && ['Renter', 'Owner'].includes(role), 'Select a report type.')
      const target = text(a.target, 100)
      const kind = text(a.kind, 20)
      valid(['rental', 'costume', 'member'].includes(kind), 'Select a valid report type.')
      if (kind === 'rental')
        valid(r && (r.renter === u.id || r.owner === u.id), 'You cannot report this rental.')
      if (kind === 'costume') valid(item, 'This costume could not be found.')
      if (kind === 'member')
        valid(
          s.people.some((person) => person.id === target),
          'This member could not be found.'
        )
      s.reports ||= []
      const reason = text(a.reason, 500)
      valid(reason.length >= 8, 'Describe the issue in at least 8 characters.')
      s.reports.unshift({
        id: id(),
        kind,
        target: kind === 'rental' ? r.id : kind === 'costume' ? item.id : target,
        rental: kind === 'rental' ? r.id : '',
        item: kind === 'costume' ? item.id : r?.item || '',
        reporter: u.id,
        reporterName: u.name,
        reason,
        photos: a.uploads || [],
        status: 'Open',
        created: Date.now()
      })
      s.reports = s.reports.slice(0, 1000)
      notify(s, 'admin', 'Admin', 'A new ' + kind + ' report needs review.')
      break
    }
    case 'resolveReport': {
      check(admin)
      const report = (s.reports || []).find((entry) => entry.id === a.id && entry.status === 'Open')
      valid(report, 'This report is already resolved or unavailable.')
      report.status = 'Resolved'
      report.resolvedAt = Date.now()
      report.resolution = text(a.resolution, 500)
      const rental = s.rentals.find((entry) => entry.id === report.rental)
      const adjustment = Number(a.depositAdjustment || 0)
      valid(
        Number.isInteger(adjustment) && adjustment >= 0 && adjustment <= 99999,
        'Use a non-negative whole-peso deposit adjustment.'
      )
      if (adjustment) {
        valid(
          rental?.status === 'Returned' &&
            !rental.completedAt &&
            adjustment <= Math.max(0, (rental.deposit || 0) - (rental.lateFee || 0)),
          'Deductions require an unsettled return and cannot exceed the deposit left after late fees.'
        )
        rental.damageDeduction = adjustment
        rental.depositRefund = Math.max(0, (rental.deposit || 0) - (rental.lateFee || 0) - adjustment)
      }
      audit(s, 'Report resolved', u, report.id)
      notify(
        s,
        report.reporter,
        s.people.find((p) => p.id === report.reporter)?.role || 'Renter',
        'Report resolution · ' + report.resolution
      )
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
      const condition = v.condition === undefined ? 'Good' : v.condition
      valid(
        ['New', 'Excellent', 'Good', 'Fair'].includes(condition),
        'Choose a valid costume condition.'
      )
      const data = {
        name: text(v.name),
        series: text(v.series),
        category: v.category,
        price: v.price,
        sizes: distinctSizes(v.sizes),
        fitNotes: text(v.fitNotes || '', 400, true),
        condition,
        deposit: Number(v.deposit || 0),
        lateFeePerDay: Number(v.lateFeePerDay || 0),
        cleaningBufferDays: Number(v.cleaningBufferDays || 0),
        includes: text(v.includes, 500),
        location: text(v.location, 180),
        photos,
        photo: photos[0],
        rules: text(v.rules, 1500),
        status: v.status
      }
      valid(['Open to Rent', 'Rented', 'Unavailable'].includes(v.status), 'Choose a valid status.')
      valid(
        Number.isInteger(data.deposit) &&
          data.deposit >= 0 &&
          data.deposit <= 99999 &&
          Number.isInteger(data.lateFeePerDay) &&
          data.lateFeePerDay >= 0 &&
          data.lateFeePerDay <= 99999 &&
          Number.isInteger(data.cleaningBufferDays) &&
          data.cleaningBufferDays >= 0 &&
          data.cleaningBufferDays <= 3,
        'Use whole-peso deposit and late-fee amounts, and a 0–3 day cleaning buffer.'
      )
      if (item) Object.assign(item, data)
      else s.items.unshift({ ...data, id: id(), owner: admin ? 'studio' : u.id, created: Date.now() })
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
          !seller.suspended &&
          !seller.banned &&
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
      valid(
        ['deposit', 'lateFeePerDay', 'cleaningBufferDays'].every(
          (key) => (a[key] ?? 0) === (item[key] || 0)
        ),
        'The rental terms changed. Please check the deposit and fees again.'
      )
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
        condition: item.condition || 'Good',
        deposit: item.deposit || 0,
        lateFeePerDay: item.lateFeePerDay || 0,
        cleaningBufferDays: item.cleaningBufferDays || 0,
        acceptedAt: Date.now(),
        renter: u.id,
        renterName: u.name,
        from: a.from,
        to: a.to,
        size: a.size,
        note: text(a.note || '', 300, true),
        status: 'Pending',
        created: r?.created || Date.now(),
        history: r?.history || [{ status: 'Pending', at: Date.now() }]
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
      r.history ||= [{ status: 'Pending', at: r.created || Date.now() }]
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
        r.approvedAt = Date.now()
        r.history.push({ status: 'Approved', at: r.approvedAt })
        for (const x of s.rentals)
          if (
            x.status === 'Pending' &&
            x.item === r.item &&
            overlaps(
              { from: x.from, to: plusDay(x.to, x.cleaningBufferDays || 0) },
              { from: r.from, to: plusDay(r.to, r.cleaningBufferDays || 0) }
            )
          ) {
            x.status = 'Declined'
            x.history ||= [{ status: 'Pending', at: x.created }]
            x.history.push({ status: x.status, at: Date.now() })
            notify(s, x.renter, 'Renter', x.name + ' is no longer available for those dates.', x.id)
          }
      } else {
        r.status = 'Declined'
        r.history.push({ status: r.status, at: Date.now() })
      }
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
      r.history ||= [{ status: 'Pending', at: r.created }]
      r.history.push({ status: r.status, at: Date.now() })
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
          if (!r.checkout)
            r.checkout = {
              ...(await createSession(env, r, a.method, origin)),
              checkAt: Date.now() + 60000
            }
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
      confirmPayment(s, r, env)
      break
    }
    case 'handoff':
    case 'return': {
      check(owner && r && r.owner === u.id)
      const give = a.type === 'handoff'
      valid(r.status === (give ? 'Paid' : 'Picked up'), 'This booking has already changed.')
      r.status = give ? 'Picked up' : 'Returned'
      const changedAt = Date.now()
      r.history ||= [{ status: 'Pending', at: r.created }]
      r.history.push({ status: r.status, at: changedAt })
      if (give) r.pickedUpAt = changedAt
      else {
        r.returnedAt = changedAt
        const lateDays = Math.max(
          0,
          Math.ceil((changedAt - Date.parse(r.to + 'T17:00:00+08:00')) / 86400000)
        )
        r.lateDays = lateDays
        r.lateFee = lateDays * (r.lateFeePerDay || 0)
        r.depositRefund = Math.max(0, (r.deposit || 0) - r.lateFee)
        if (r.lateFee > (r.deposit || 0)) r.additionalLateFee = r.lateFee - (r.deposit || 0)
      }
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
function confirmPayment(s, r, env) {
  r.status = 'Paid'
  r.paidAt = Date.now()
  r.history ||= [{ status: 'Pending', at: r.created }]
  r.history.push({ status: 'Paid', at: r.paidAt })
  r.mode = mode(env)
  for (const [to, k] of [
    [r.owner, 'Owner'],
    [r.renter, 'Renter']
  ])
    notify(s, to, k, 'Payment confirmed for ' + r.name + '. Both dates are on your calendar.', r.id)
}
// Reconcile a hosted checkout before releasing the date. A timeout never means it is unpaid.
async function reconcile(s, env) {
  if (mode(env) === 'Demo') return false
  const now = Date.now()
  const list = s.rentals
    .filter(
      (r) => r.checkout && r.status === 'Approved' && (!r.checkout.checkAt || r.checkout.checkAt <= now)
    )
    .sort((a, b) => (a.checkout.checkAt || 0) - (b.checkout.checkAt || 0))
    .slice(0, 3)
  for (const r of list) {
    r.checkout.checkAt = now + 60000
    try {
      let result = await paymentResult(env, r)
      if (!result && r.approvedAt && now - r.approvedAt >= 86400000) {
        await expireSession(env, r)
        result = await paymentResult(env, r)
      }
      if (result === 'expired') {
        delete r.checkout
        continue
      }
      if (result) {
        r.reference = result
        r.method = r.checkout.method
        delete r.checkout
        confirmPayment(s, r, env)
      }
    } catch {
      r.checkout.checkAt = now + 120000
    }
  }
  return !!list.length
}
function maintain(s, env, now = Date.now()) {
  let changed = false
  for (const r of s.rentals) {
    r.reminders ||= []
    if (r.status === 'Approved' && !r.checkout && r.approvedAt && now - r.approvedAt >= 86400000) {
      r.status = 'Expired'
      r.history ||= [{ status: 'Pending', at: r.created }]
      r.history.push({ status: 'Expired', at: now })
      notify(s, r.renter, 'Renter', 'Your unpaid reservation for ' + r.name + ' expired.', r.id)
      notify(s, r.owner, 'Owner', 'The unpaid reservation for ' + r.name + ' expired.', r.id)
      changed = true
      continue
    }
    if (!['Paid', 'Picked up'].includes(r.status)) continue
    const today = phDate(now)
    for (const [key, date, label] of [
      ['pickup', r.from, 'pickup'],
      ['return', r.to, 'return']
    ]) {
      const days = duration(today, date)
      if (
        days >= 0 &&
        days <= 1 &&
        !(key === 'pickup' && r.status === 'Picked up') &&
        !r.reminders.includes(key)
      ) {
        r.reminders.push(key)
        const text = label === 'pickup' ? 'Pickup' : 'Return'
        for (const who of [r.renter, r.owner])
          queueReminder(
            s,
            s.people.find((p) => p.id === who),
            key,
            text +
              ' for ' +
              r.name +
              ' on ' +
              date +
              ' at ' +
              (key === 'pickup' ? '10 AM' : '5 PM') +
              ' Manila time.',
            r.id,
            env
          )
        notify(s, r.renter, 'Renter', text + ' reminder for ' + r.name + ' on ' + date + '.', r.id)
        notify(s, r.owner, 'Owner', text + ' reminder for ' + r.name + ' on ' + date + '.', r.id)
        changed = true
      }
    }
  }
  return changed
}
export async function api(req, env) {
  try {
    // Accept the original installation's environment names without changing any encrypted seeds.
    env = {
      ...env,
      DB: env.DB,
      RENT_A_COS_DEMO: env.RENT_A_COS_DEMO ?? env.LOTUS_DEMO,
      RENT_A_COS_SENDER: env.RENT_A_COS_SENDER || env.LOTUS_SENDER,
      RENT_A_COS_MFA_KEY: env.RENT_A_COS_MFA_KEY || env.LOTUS_MFA_KEY,
      RENT_A_COS_ADMIN_SETUP_HASH: env.RENT_A_COS_ADMIN_SETUP_HASH || env.LOTUS_ADMIN_SETUP_HASH
    }

    const url = new URL(req.url),
      path = url.pathname,
      post = req.method === 'POST'
    check(post || req.method === 'GET', 'Method not supported.', 405)
    if (post) {
      check(
        req.headers.get('Origin') === url.origin,
        'The website address does not match the server. Check PUBLIC_ORIGIN and restart the service.'
      )
      check(
        req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() === 'application/json',
        'Please send a JSON request.',
        415
      )
    }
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
      const row = await db.prepare("SELECT content FROM shops WHERE id='main'").first()
      if (!row) return new Response(null, { status: 404 })
      const state = JSON.parse(row.content)
      const isPublic =
        state.items.some((x) => x.photo === path || x.photos?.includes(path)) ||
        state.rentals.some((r) => r.photo === path) ||
        state.banner?.slides.some((x) => x.day === path || x.night === path)
      if (!isPublic) {
        const viewer = await authenticate(state, url.searchParams.get('role'), req, {}, env)
        check(viewer.authenticated)
        const m = viewer.member
        const admin = m.role === 'Admin'
        check(
          state.rentals.some(
            (r) =>
              (admin || r[m.role.toLowerCase()] === m.id) && r.evidence?.some((p) => p.src === path)
          ) ||
            (state.reports || []).some((x) => (admin || x.reporter === m.id) && x.photos.includes(path))
        )
      }

      return new Response(rec.photo, {
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': isPublic ? 'private, max-age=604800' : 'private, no-store',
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
      valid(
        a.type === 'save' || (a.type === 'report' ? raw.length < 1100000 : raw.length < 560000),
        'Please choose a smaller image.'
      )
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
    const samplesUpdated = updateSamples(s)
    const auth = await authenticate(s, role, req, a, env)
    // Upgrade bundled samples, and keep an owner's existing cover when editing older posts.
    const reconciled = !post && (await reconcile(s, env))
    const maintained = maintain(s, env) || reconciled
    if (auth.authenticated && role === 'Admin' && a.type === 'unlock')
      audit(s, 'Administrator signed in', { id: 'admin' }, 'Administration')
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
      post &&
      ![
        'begin',
        'unlock',
        'logout',
        'register',
        'email',
        'resend',
        'login',
        'reset-start',
        'reset-finish',
        'recovery-codes'
      ].includes(a.type)
    const dispatched = !post && (await dispatch(s, env))
    if (auth.changed || mutation || maintained || dispatched || samplesUpdated) {
      if (mutation) {
        check(!!u, 'Please unlock your profile with your authenticator.', 401)
        delete a.upload
        delete a.uploads
        const bannerUpload = a.type === 'banner' && ['add', 'edit'].includes(a.op)
        if (bannerUpload && a.image) {
          check(role === 'Admin')
          a.upload = stagePhoto(a.image, pending)
        }
        if (a.type === 'report' && Array.isArray(a.images)) {
          valid(a.images.length <= 2, 'Attach no more than two evidence photos.')
          a.uploads = a.images.map((image) => stagePhoto(image, pending))
        }
        delete a.images
        extra = await change(s, u, role, a, env, url.origin, pending)
        if (role === 'Admin' && ['banner', 'save', 'toggle', 'delete', 'cancel'].includes(a.type))
          audit(
            s,
            a.type === 'banner' ? 'Slideshow ' + a.op : 'Administrator ' + a.type,
            u,
            a.item || a.id || s.items[0]?.id || 'Site'
          )
        if (a.type === 'save' && hasCloud(env) && pending.length) {
          const listing = a.item ? s.items.find((x) => x.id === a.item) : s.items[0]
          const cloud = await Promise.all(pending.map((file) => publishCostumePhoto(file, env)))
          for (const [i, file] of pending.entries()) {
            const j = listing.photos.indexOf('/api/photos/' + file.key)
            listing.photos[j] = cloud[i]
          }
          listing.photo = listing.photos[0]
          pending.length = 0
        }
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
