import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Server } from 'node:http'
import { Readable } from 'node:stream'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, cpSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { otp } from '../worker/auth.js'
const site = 'https://rentals.example.org'
const expected = new URL(site).host

// Pass the public host and browser Origin through the actual Node adapter, without opening a port.
test('Hosted signup and admin setup accept only the matching origin', async (t) => {
  const cwd = realpathSync(process.cwd()),
    tmp = mkdtempSync(join(tmpdir(), 'rental-host-'))
  cpSync('drizzle', join(tmp, 'drizzle'), { recursive: true })
  cpSync('dist/server', join(tmp, 'dist/server'), { recursive: true })
  process.chdir(tmp)
  t.after(() => process.chdir(cwd))
  for (const k of Object.keys(process.env))
    if (
      /^(SUPABASE_|LOTUS_|RENT_A_COS_|PAYMONGO_|RESEND_|GOOGLE_|CLOUDINARY_|PUBLIC_ORIGIN|RENDER|PORT|HOST)/.test(
        k
      )
    )
      delete process.env[k]
  process.env.RENT_A_COS_DEMO = 'true'
  let handle
  t.mock.method(Server.prototype, 'listen', function () {
    handle = this.listeners('request')[0]
    return this
  })
  await import('../scripts/server.mjs')
  const setup = JSON.parse(readFileSync('.local/server.json')).setup
  async function post(role, data, origin = site, host = expected) {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]), {
      url: '/api/shop?role=' + role,
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, host }
    })
    let status, value
    await handle(req, {
      writeHead(s) {
        status = s
      },
      end(b) {
        value = JSON.parse(b.toString())
      }
    })
    return { status, ...value }
  }
  const password = randomBytes(18).toString('hex')
  const sample = { type: 'register', email: 'store@lotus.test', password }
  assert.equal((await post('Owner', sample, 'https://other.example.org')).status, 403)
  for (const [role, email] of [
    ['Owner', sample.email],
    ['Renter', 'new@lotus.test'],
    ['Admin', 'admin']
  ]) {
    const admin = role === 'Admin'
    const start = await post(role, {
      type: admin ? 'login' : 'register',
      email,
      password,
      setup: admin ? setup : null
    })
    assert.equal(start.status, 200, role + ' / ' + start.error)
    const challenge = start.challenge
    if (!admin) {
      assert.match(start.demoCode, /^\d{6}$/)
      assert.equal(
        (await post(role, { type: 'email', email, challenge, proof: start.demoCode })).status,
        200
      )
    }
    const mfa = await post(role, { type: 'begin', email, challenge })
    assert.ok(mfa.secret)
    const code = await otp(mfa.secret, Math.floor(Date.now() / 30000))
    assert.ok((await post(role, { type: 'unlock', email, challenge, code })).authenticated)
  }
  assert.equal(
    (await post('Owner', { ...sample, type: 'login' }, 'http://127.0.0.1:3000', '127.0.0.1:3000'))
      .status,
    200
  )
  process.env.RENDER_EXTERNAL_URL = site
  await import('../scripts/server.mjs?render')
  assert.equal(
    (await post('Owner', { ...sample, type: 'login' }, site, 'render-private:10000')).status,
    200
  )
  process.env.RENDER_EXTERNAL_URL = 'https://other.onrender.com'
  process.env.PUBLIC_ORIGIN = site + '/'
  await import('../scripts/server.mjs?explicit')
  assert.equal((await post('Owner', { ...sample, type: 'login' }, site, 'internal:3000')).status, 200)
  assert.equal(
    (await post('Owner', { ...sample, type: 'login' }, 'https://other.example.org', 'internal:3000'))
      .status,
    403
  )
})
