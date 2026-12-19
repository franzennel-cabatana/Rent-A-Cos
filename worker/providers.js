import { seal, reveal } from './auth.js'
import { eventsOf, phDate } from '../app/shared.js'

const tokenURL = 'https://oauth2.googleapis.com/token'
const calendarScope = 'https://www.googleapis.com/auth/calendar.events.owned'
const api = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const timed = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(9000) })
export const canSync = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
export const hasCloud = (env) =>
  !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)
export const canMail = (env) => !!(env.RESEND_API_KEY && env.RENT_A_COS_SENDER)
export function beginCalendar(m, env, origin) {
  const state = crypto.randomUUID()
  m.calendarConsent = { state, until: Date.now() + 600000, origin }
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    scope: calendarScope,
    prompt: 'consent',
    access_type: 'offline',
    response_type: 'code',
    redirect_uri: origin + '/',
    state
  })
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params
}
async function getToken(env, params) {
  const res = await timed(tokenURL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      ...params
    })
  })
  if (!res.ok) throw Error('Google authorization failed')
  return res.json()
}
export async function finishCalendar(m, env, code, origin) {
  const token = await getToken(env, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: origin + '/'
  })
  if (!token.refresh_token || !token.scope?.split(' ').includes(calendarScope))
    throw Error('Calendar access declined')
  m.calendar = { refresh: await seal(env, token.refresh_token, 'calendar:' + m.uid), synced: [] }
  delete m.calendarConsent
}
async function calendarBatch(m, s, env) {
  const q = m.calendar
  const events = eventsOf(
    s.rentals.filter((r) => r[m.role.toLowerCase()] === m.id && r.status !== 'Returned'),
    m.role
  )
    .filter((e) => e.date >= phDate() && !q.synced.includes(e.id))
    .slice(0, 5)
  if (!events.length) return false
  try {
    const { access_token } = await getToken(env, {
      grant_type: 'refresh_token',
      refresh_token: await reveal(env, q.refresh, 'calendar:' + m.uid)
    })
    if (!access_token) throw Error('Reconnect calendar')
    for (const e of events) {
      const hour = e.type === 'Return' ? '17' : '10'
      const time = (minutes) => ({
        dateTime: e.date + 'T' + hour + ':' + minutes + ':00+08:00',
        timeZone: 'Asia/Manila'
      })
      // A stable Google event ID makes a retried insert safe, including concurrent refreshes.
      const id =
        'ac' +
        e.booking.id.replaceAll('-', '') +
        (m.role === 'Owner' ? '1' : '0') +
        (hour === '17' ? '1' : '0')
      const res = await timed(api, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          summary: e.type + ' • ' + e.booking.name + ' | Rent-A-Cos',
          location: e.booking.location,
          start: time('00'),
          end: time('30')
        })
      })
      if (!res.ok && res.status !== 409) throw Error('Calendar insert failed')
      q.synced.push(e.id)
    }
    q.lastSync = Date.now()
    delete q.retry
  } catch {
    q.retry = Date.now() + 300000
  }
  return true
}
export function queueReminder(s, person, key, message, booking, env) {
  if (
    !canMail(env) ||
    !person?.email ||
    person.email.endsWith('@lotus.test') ||
    person.suspended ||
    person.banned ||
    person.mailOff
  )
    return
  s.outbox ||= []
  s.outbox.push({
    id: booking + '-' + person.id + '-' + key,
    to: person.id,
    message,
    created: Date.now(),
    attempts: 0
  })
}
export async function dispatch(s, env, now = Date.now()) {
  let changed = false
  if (canMail(env) && s.outbox?.length) {
    for (const job of s.outbox.filter((x) => !x.next || x.next <= now).slice(0, 4)) {
      const p = s.people.find((p) => p.id === job.to)
      if (p && !p.mailOff && !p.suspended && !p.banned && now - job.created < 86400000) {
        try {
          const res = await timed('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + env.RESEND_API_KEY,
              'Content-Type': 'application/json',
              'Idempotency-Key': job.id
            },
            body: JSON.stringify({
              from: env.RENT_A_COS_SENDER,
              to: [p.email],
              subject: 'Rent-A-Cos rental reminder',
              text: job.message + ' Open your rental for the meetup details.'
            })
          })
          if (!res.ok) throw Error('Mail unavailable')
        } catch {
          job.next = now + 300000
          changed = true
          if (++job.attempts < 5) continue
        }
      }
      s.outbox = s.outbox.filter((x) => x !== job)
      changed = true
    }
  }
  if (canSync(env)) {
    let batches = 0
    for (const m of s.members) {
      if (
        m.calendar &&
        !m.suspended &&
        !m.banned &&
        (!m.calendar.retry || m.calendar.retry <= now) &&
        (await calendarBatch(m, s, env))
      ) {
        changed = true
        if (++batches === 2) break
      }
    }
  }
  return changed
}

// Only public listing images are eligible. Evidence and profile data stay in the rental database.
export async function publishCostumePhoto(file, env) {
  const cloud = env.CLOUDINARY_CLOUD_NAME
  if (!/^[a-zA-Z0-9_-]+$/.test(cloud)) throw Error('Invalid cloud name')
  const timestamp = String(Math.floor(Date.now() / 1000))
  const public_id = 'rent-a-cos/' + file.key
  const bytes = new TextEncoder().encode(
    'public_id=' + public_id + '&timestamp=' + timestamp + env.CLOUDINARY_API_SECRET
  )
  const signature = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0')
  ).join('')
  const body = new FormData()
  body.set('file', new Blob([file.bytes], { type: 'image/webp' }), 'costume.webp')
  for (const [k, v] of Object.entries({
    timestamp,
    public_id,
    signature,
    api_key: env.CLOUDINARY_API_KEY
  }))
    body.set(k, v)
  const res = await timed('https://api.cloudinary.com/v1_1/' + cloud + '/image/upload', {
    method: 'POST',
    body
  })
  if (!res.ok) throw Error('Unable to store listing image')
  const info = await res.json()
  if (info.public_id !== public_id || !Number.isInteger(info.version))
    throw Error('Invalid storage response')
  return (
    'https://res.cloudinary.com/' +
    cloud +
    '/image/upload/f_auto,q_auto/v' +
    info.version +
    '/' +
    public_id +
    '.webp'
  )
}
