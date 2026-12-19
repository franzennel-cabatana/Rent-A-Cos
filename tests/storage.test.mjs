import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { poolSettings } from '../scripts/supabase.mjs'
import { environment } from '../scripts/environment.mjs'
import { tmpdir } from 'node:os'
import { mkdtempSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const example = {
  SUPABASE_DB_HOST: 'aws-0-example.pooler.supabase.com',
  SUPABASE_DB_USER: 'postgres.projectid',
  SUPABASE_DB_PASSWORD: randomBytes(16).toString('hex') + '#/@?%',
  RENT_A_COS_ADMIN_SETUP: randomBytes(24).toString('hex'),
  RENT_A_COS_MFA_KEY: randomBytes(32).toString('base64')
}
test('Session pooler accepts an unescaped password and enforces verified TLS', () => {
  const settings = poolSettings(example)
  assert.equal(settings.password, example.SUPABASE_DB_PASSWORD)
  assert.equal(settings.ssl.rejectUnauthorized, true)
  assert.equal(settings.port, 5432)
  assert.equal(settings.prepare, false)
  assert.equal(settings.database, 'postgres')
})
test('Incomplete or malformed settings stop before opening a connection', () => {
  for (const key of Object.keys(example)) {
    assert.throws(() => poolSettings({ ...example, [key]: '' }), new RegExp(key))
  }
  for (const host of [
    'other.example.org',
    'example.pooler.supabase.com.fake.org',
    'https://example.pooler.supabase.com',
    'db.example.supabase.co',
    'a.pooler.supabase.com:6543'
  ]) {
    assert.throws(() => poolSettings({ ...example, SUPABASE_DB_HOST: host }), /HOST/)
  }
  assert.throws(() => poolSettings({ ...example, RENT_A_COS_MFA_KEY: 'wrong' }), /MFA_KEY/)
  assert.throws(() => poolSettings({ ...example, SUPABASE_DB_USER: 'postgres' }), /pooler user/)
})
test('Render never silently starts an empty local shop on missing cloud settings', async (t) => {
  const old = process.cwd(),
    oldEnv = process.env
  const dir = mkdtempSync(join(tmpdir(), 'rental-storage-'))
  process.chdir(dir)
  t.after(() => {
    process.chdir(old)
    process.env = oldEnv
  })
  process.env = { RENDER: 'true' }
  await assert.rejects(environment(), /temporary/)
  process.env.SUPABASE_DB_HOST = example.SUPABASE_DB_HOST
  await assert.rejects(environment(), /SUPABASE_DB_USER/)
  assert.equal(existsSync('.local'), false)
})
