import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { localDB } from '../scripts/local-db.mjs'
import { otp } from '../worker/auth.js'
import app from '../dist/server/index.js'
test('Light and dark themes, slideshow playback, signup, email, authenticator and profile', async (t) => {
  const url = 'https://shop.test/'
  const env = {
    DB: localDB(),
    RENT_A_COS_DEMO: 'true',
    RENT_A_COS_MFA_KEY: randomBytes(32).toString('base64')
  }
  const html = await (await app.fetch(new Request(url), env)).text()
  const doc = new JSDOM(html, { url, pretendToBeVisual: true })
  const { window } = doc
  for (const k of [
    'document',
    'location',
    'history',
    'sessionStorage',
    'localStorage',
    'HTMLElement',
    'HTMLButtonElement',
    'MutationObserver',
    'HTMLInputElement',
    'Element',
    'Node'
  ])
    globalThis[k] = window[k]
  globalThis.window = window
  window.scrollTo = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  window.HTMLCanvasElement.prototype.getContext = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    clearRect() {},
    putImageData() {}
  })
  window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AA=='
  const timers = new Map()
  let sequence = 0
  t.mock.method(globalThis, 'setInterval', (callback, ms) => {
    const key = ++sequence
    timers.set(key, { callback, ms })
    return key
  })
  t.mock.method(globalThis, 'clearInterval', (key) => timers.delete(key))
  const slideshowTimer = () => Array.from(timers.values()).find((t) => t.ms === 5000)
  t.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    if (path === '/api/rates') return Response.json({ error: 'Offline test' })
    const req = new Request(new URL(path, url), {
      ...options,
      headers: { ...options.headers, Origin: location.origin }
    })
    return app.fetch(req, env)
  })
  const { fireEvent, waitFor, within } = await import('@testing-library/react')
  const main = readdirSync('dist/client/assets').find((x) => x.endsWith('.js'))
  await import('../dist/client/assets/' + main)
  const el = (selector) => document.querySelector(selector)
  const poll = async (f) =>
    waitFor(() => assert.ok(f()), {
      timeout: 4500,
      showOriginalStackTrace: true,
      onTimeout: () =>
        Error(
          'Interface check failed, visible heading: ' +
            el('dialog h2')?.textContent +
            ' / ' +
            el('.error')?.textContent +
            ' / ' +
            el('.photoCounter')?.textContent +
            ' / ' +
            String(f)
        )
    })
  await poll(() => el('.rentQuick'))
  assert.equal(document.title, 'Rent-A-Cos • Cosplay Rentals')
  assert.equal(el('header .brand img').alt, 'Rent-A-Cos')
  assert.equal(el('footer .brand img').alt, 'Rent-A-Cos')
  assert.equal(document.querySelectorAll('.costume').length, 12)
  assert.equal(el('link[rel=icon]').getAttribute('href'), '/images/rent-a-cos-icon.webp')
  assert.equal(el('header .brand img').getAttribute('src'), '/images/rent-a-cos.webp')
  assert.equal(el('footer .brand img').getAttribute('src'), '/images/rent-a-cos.webp')
  const themeButton = el('button[role=switch]')
  assert.equal(document.documentElement.dataset.theme, 'light')
  assert.equal(el('.heroSlide.showing').getAttribute('src'), '/images/cosplay/nicole-3.webp')
  fireEvent.click(themeButton)
  await poll(() => document.documentElement.dataset.theme === 'dark')
  assert.equal(localStorage.getItem('rent-a-cos-theme'), 'dark')
  assert.equal(el('.heroSlide.showing').getAttribute('src'), '/images/cosplay/nicole-3.webp')
  await poll(() => !!slideshowTimer())
  slideshowTimer().callback()
  await poll(() => el('.heroSlide.showing').getAttribute('src') === '/images/cosplay/frieren-2.webp')
  fireEvent.click(el('button[aria-label="Pause slideshow"]'))
  await poll(() => !slideshowTimer())
  fireEvent.click(el('button[aria-label="Next slide"]'))
  await poll(() => el('.heroSlide.showing').getAttribute('src') === '/images/cosplay/rengoku-2.webp')
  fireEvent.click(themeButton)
  await poll(() => el('.heroSlide.showing').getAttribute('src') === '/images/cosplay/rengoku-2.webp')
  assert.equal(localStorage.getItem('rent-a-cos-theme'), 'light')
  fireEvent.click(el('button[aria-label="Play slideshow"]'))
  await poll(() => !!slideshowTimer())
  fireEvent.click(el('.tools .outline'))
  await poll(() => el('dialog .sizeList'))
  assert.match(el('dialog .sizeList').textContent, /M-L/)
  assert.equal(el('dialog .sizeList').textContent.includes('One size'), false)
  fireEvent.click(el('dialog .close'))
  await poll(() => !el('dialog'))
  fireEvent.click(el('.costume .card'))
  await poll(() => el('dialog .galleryRail'))
  assert.equal(document.querySelectorAll('dialog .galleryRail button').length, 3)
  fireEvent.click(el('dialog .nextPhoto'))
  await poll(() => el('dialog .portrait').getAttribute('src') === '/images/cosplay/nicole-2.webp')
  fireEvent.keyDown(el('dialog .nextPhoto'), { key: 'ArrowRight' })
  await poll(() => el('dialog .portrait').getAttribute('src') === '/images/cosplay/nicole-3.webp')
  fireEvent.click(el('dialog .galleryRail button'))
  await poll(() => el('dialog .portrait').getAttribute('src') === '/images/cosplay/nicole-1.webp')
  fireEvent.click(el('dialog .close'))
  await poll(() => !el('dialog'))
  for (const card of document.querySelectorAll('.card')) {
    const name = card.querySelector('h3').textContent
    fireEvent.click(card)
    await poll(() => el('dialog .galleryRail'))
    const rail = document.querySelectorAll('dialog .galleryRail button')
    assert.equal(rail.length, ['Reze', 'Burnice'].includes(name) ? 4 : 3)
    assert.equal(el('dialog .portrait').src, card.querySelector('img').src)
    for (const thumb of rail) {
      fireEvent.click(thumb)
      await poll(() => el('dialog .portrait').src === thumb.querySelector('img').src)
      assert.match(el('dialog .portrait').getAttribute('src'), /^\/images\/cosplay\//)
    }
    if (name === 'Nick Wilde') assert.match(el('dialog .photoNumber').textContent, /Detail/)
    fireEvent.click(el('dialog .close'))
    await poll(() => !el('dialog'))
  }
  fireEvent.click(el('.rentQuick'))
  await poll(() => el('dialog[open]'))
  assert.match(el('dialog').textContent, /before renting Nicole Demara/)
  await poll(() => !slideshowTimer())
  const click = (name) => fireEvent.click(within(el('dialog')).getByRole('button', { name }))
  const fill = (selector, value) => fireEvent.change(el('dialog ' + selector), { target: { value } })
  click('Sign up')
  await poll(() => el('dialog input[type=email]'))
  fill('input[type=email]', 'renter@lotus.test')
  fill('input[type=password]', randomBytes(20).toString('hex'))
  await poll(() => !el('dialog .primary').disabled)
  click('Sign up')
  await poll(() => el('dialog details p'))
  const code = el('dialog details p').textContent.match(/\d{6}/)[0]
  fill('input', code)
  click('Verify email')
  await poll(() => el('dialog code'))
  fill('input', await otp(el('dialog code').textContent, Math.floor(Date.now() / 30000)))
  click('Verify and log in')
  await poll(() => el('dialog .recoveryCodes code'))
  fireEvent.click(el('dialog .primary'))
  await poll(() => el('dialog input[type=tel]'))
  fill('input', 'Test Renter')
  fill('input[type=tel]', '09000000001')
  fill('.two label:nth-child(2) input', 'Manila')
  click('Submit for verification')
  await poll(() => el('dialog .banner')?.textContent.includes('pending'))
  click('Close')
  await poll(() => !el('dialog'))
  fireEvent.click(el('.profile'))
  await poll(() => el('.roles'))
  assert.ok(!el('.roles').textContent.includes('Admin'))
  assert.equal(el('button[role=switch]').getAttribute('aria-checked'), 'false')
  await t.test(
    'Owner posts a multi-photo costume with custom measurements and edits its cover',
    async () => {
      const setup = randomBytes(32).toString('hex')
      env.RENT_A_COS_ADMIN_SETUP_HASH = createHash('sha256').update(setup).digest('base64')
      async function account(role, email) {
        let token = ''
        async function post(data) {
          const resp = await fetch('/api/shop?role=' + role, {
            method: 'POST',
            headers: { 'X-Rent-A-Cos-Auth': token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...data, email })
          })
          const result = await resp.json()
          assert.ok(resp.ok, result.error)
          return result
        }
        const owner = role === 'Owner'
        const { challenge, demoCode } = await post({
          type: owner ? 'register' : 'login',
          setup: owner ? undefined : setup,
          password: randomBytes(20).toString('hex')
        })
        if (owner) await post({ type: 'email', proof: demoCode, challenge })
        const { secret } = await post({ type: 'begin', challenge })
        const code = await otp(secret, Math.floor(Date.now() / 30000))
        token = (await post({ type: 'unlock', code, challenge })).access
        if (owner) sessionStorage.setItem('lotusMFAOwner', token)
        return post
      }
      const owner = await account('Owner', 'owner@lotus.test')
      const admin = await account('Admin', 'admin')
      const { profile } = await owner({
        type: 'submit',
        values: {
          name: 'Erin Test',
          phone: '09000000002',
          city: 'Makati',
          store: 'Test store',
          bio: 'Game costumes'
        }
      })
      await admin({
        type: 'review',
        id: profile.id,
        verificationCode: profile.verificationCode,
        approve: true,
        identity: true,
        legitimacy: true
      })
      fireEvent.click(within(el('.roles')).getByText('Owner'))
      await poll(() => el('.profile')?.textContent.includes('Owner'))
      fireEvent.click(within(el('nav')).getByText('My Store'))
      await poll(() => el('.listhead .primary'))
      fireEvent.click(el('.listhead .primary'))
      await poll(() => el('.ownerPhotos'))
      const upload = el('dialog input[type=file]')
      assert.equal(upload.multiple, true)
      assert.equal(el('dialog .primary').disabled, true)
      globalThis.createImageBitmap = async (file) => ({
        width: 400,
        height: 600,
        close() {},
        id: file.id
      })
      window.HTMLCanvasElement.prototype.getContext = function () {
        return { drawImage: (bitmap) => (this.id = bitmap.id) }
      }
      window.HTMLCanvasElement.prototype.toDataURL = function () {
        return (
          'data:image/webp;base64,' +
          readFileSync('public/images/outfit-' + this.id + '.webp').toString('base64')
        )
      }
      function pick(...ids) {
        fireEvent.change(upload, { target: { files: ids.map((id) => ({ id, size: 150000 })) } })
      }
      pick(0, 1, 2, 3, 4, 5)
      await poll(() => el('.ownerPhotos .error'))
      pick(0, 1)
      await poll(() => el('.photoCounter').textContent === '2 / 5')
      assert.equal(el('dialog .primary').disabled, true)
      pick(2, 3, 4)
      await poll(() => el('.photoCounter').textContent === '5 / 5')
      click('Remove photo 5')
      click('Remove photo 4')
      await poll(() => el('.photoCounter').textContent === '3 / 5')
      const third = el('.ownerPhoto:nth-child(3) img').src
      click('Make photo 3 the cover')
      await poll(() => el('.ownerPhoto img').src === third)
      const cover = el('.ownerPhoto img').src
      assert.equal(
        cover,
        'data:image/webp;base64,' + readFileSync('public/images/outfit-2.webp').toString('base64')
      )
      for (const [label, value] of [
        ['Character', 'Moon fairy'],
        ['Series', 'Fantasy'],
        ['Daily price (PHP)', '450'],
        ['Custom size', 'Waist 70–75 cm'],
        ['Fit and measurements (optional)', 'Adjustable belt'],
        ['What’s included', 'Dress and wings'],
        ['Pickup and return location', 'Makati'],
        ['Rental rules', 'Keep dry.']
      ]) {
        fireEvent.change(within(el('dialog')).getByLabelText(label), { target: { value } })
      }
      await poll(() => !el('.customSize button').disabled)
      click('Add size')
      await poll(() => el('.ownerSizes .sizeList').textContent.includes('Waist 70–75 cm'))
      assert.equal(el('dialog .primary').disabled, false)
      assert.ok(el('dialog form').checkValidity())
      click('Post costume')
      await poll(() => el('.row small')?.textContent.includes('Waist 70–75 cm'))
      fireEvent.click(el('button[aria-label="Edit Moon fairy"]'))
      await poll(() => el('.photoCounter')?.textContent === '3 / 5')
      assert.equal(el('textarea').value, 'Adjustable belt')
      const newCover = el('.ownerPhoto:nth-child(2) img').getAttribute('src')
      click('Make photo 2 the cover')
      await poll(() => el('.ownerPhoto img').getAttribute('src') === newCover)
      click('Save changes')
      await poll(() => el('.row img')?.getAttribute('src') === newCover)
      fireEvent.click(within(el('nav')).getByText('Explore'))
      await poll(() => el('.tools .outline'))
      fireEvent.click(el('.tools .outline'))
      await poll(() => el('dialog .sizeList')?.textContent.includes('Waist 70–75 cm'))
      click('Waist 70–75 cm')
      await poll(() => el('.sizeList [aria-pressed=true]'))
      click('Apply filters')
      await poll(() => document.querySelectorAll('.costume').length === 1)
      assert.equal(el('.costume h3').textContent, 'Moon fairy')
    }
  )
  doc.window.close()
})
