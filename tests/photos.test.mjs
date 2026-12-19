import { test } from 'node:test'
import assert from 'node:assert/strict'
import app from '../dist/server/index.js'
import { defaultBanner, stock } from '../app/shared.js'
import { updateSamples } from '../worker/sample-upgrade.js'
import { localDB } from '../scripts/local-db.mjs'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

test('All photo, logo and banner URLs resolve to the correct local image', async () => {
  const gallery = stock.flatMap((item) => item.photos)
  assert.equal(gallery.length, 38)
  const paths = new Set([...gallery, '/images/rent-a-cos.webp', '/images/rent-a-cos-icon.webp'])
  assert.equal(paths.size, 40)
  for (const path of paths) {
    const result = await app.fetch(new Request('https://store.test' + path))
    assert.equal(result.status, 200)
    assert.equal(result.headers.get('content-type'), 'image/webp')
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), readFileSync('public' + path))
  }
  for (const slide of defaultBanner.slides) {
    assert.ok(stock.find((item) => slide.item === item.id).photos.includes(slide.day))
  }
})

const legacy = {
  id: 'costume-0',
  name: 'Raiden Shogun',
  owner: 'studio',
  status: 'Open to Rent',
  photo: '/images/outfit-0.webp',
  photos: ['/images/outfit-0.webp', '/images/garment-0.webp', '/images/detail-0.webp']
}
const original = {
  id: 'garden',
  alt: 'Yae Miko in a lotus garden',
  day: '/images/garden-day.webp',
  night: '/images/garden.webp',
  item: 'costume-4'
}
test('Catalog refresh leaves saved custom listings, current rentals and uploaded slides in place', () => {
  const edited = {
    ...legacy,
    id: 'costume-1',
    name: 'Satoru Gojo',
    condition: 'Good',
    photo: '/images/outfit-1.webp',
    price: 290
  }
  const booked = {
    ...legacy,
    id: 'costume-2',
    name: 'Yor Forger',
    photo: '/images/outfit-2.webp',
    photos: undefined
  }
  const owner = { ...legacy, owner: 'u123', id: 'custom-4', photo: '/api/photos/abc' }
  const custom = { ...original, day: '/api/photos/custom', night: '/api/photos/custom', item: owner.id }
  const shop = {
    items: [legacy, edited, booked, owner],
    rentals: [{ item: booked.id, status: 'Approved' }],
    banner: { seconds: 9, slides: [{ ...original }, custom] }
  }
  const before = structuredClone(shop)
  assert.equal(updateSamples(shop), true)
  assert.deepEqual(shop.items.slice(0, 3), before.items.slice(1))
  assert.deepEqual(shop.items.slice(3), stock)
  assert.deepEqual(shop.rentals, before.rentals)
  assert.deepEqual(shop.banner, {
    seconds: 9,
    slides: [defaultBanner.slides[0], before.banner.slides[1]]
  })
  shop.items.pop()
  assert.equal(updateSamples(shop), false)
  assert.equal(shop.items.length, 14)
})

test('The existing shops row upgrades once and does not recreate deleted listings', async () => {
  const DB = localDB()
  const env = { DB, RENT_A_COS_DEMO: 'true', RENT_A_COS_MFA_KEY: randomBytes(32).toString('base64') }
  const load = async () =>
    await (await app.fetch(new Request('https://store.test/api/shop?role=Renter'), env)).json()
  const row = () => DB.prepare("SELECT version, content FROM shops WHERE id='main'").first()
  await load()
  const state = JSON.parse((await row()).content)
  delete state.photoCatalog
  state.items = [legacy]
  state.banner = { seconds: 8, slides: [original] }
  await DB.prepare("UPDATE shops SET content=? WHERE id='main'").bind(JSON.stringify(state)).run()
  const fresh = await load()
  assert.equal(fresh.items.length, 12)
  assert.equal(fresh.items[0].photo, stock[0].photo)
  assert.deepEqual(fresh.banner.slides[0], defaultBanner.slides[0])
  assert.equal(fresh.banner.seconds, 8)
  const first = await row()
  const current = JSON.parse(first.content)
  assert.equal(current.photoCatalog, 1)
  current.items.shift()
  await DB.prepare("UPDATE shops SET content=? WHERE id='main'").bind(JSON.stringify(current)).run()
  assert.equal((await load()).items.length, 11)
  assert.equal((await row()).version, first.version)
})
