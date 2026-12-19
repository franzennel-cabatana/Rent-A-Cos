import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { reveal } from '../worker/auth.js'
import { connectSupabase, poolSettings } from './supabase.mjs'

if (existsSync('.env')) process.loadEnvFile('.env')
if (process.argv[2] !== '--import-into-empty-project') {
  throw Error('Read SUPABASE.md before importing. The destination must be empty.')
}
const env = process.env
poolSettings(env)
const file = join(env.RENT_A_COS_DATA_DIR || '.local', 'lotus.sqlite')
if (!existsSync(file))
  throw Error('No SQLite backup found. Copy your saved database into .local first.')
const source = new DatabaseSync(file, { readOnly: true })
try {
  const shop = source.prepare("SELECT version,content FROM shops WHERE id='main'").get()
  if (!shop) throw Error('The SQLite backup contains no shop.')
  const state = JSON.parse(shop.content)
  if (!Array.isArray(state.members) || !Array.isArray(state.rentals) || !Array.isArray(state.items))
    throw Error('The source is not a Rent-A-Cos shop.')
  for (const member of state.members) {
    try {
      if (member.seed) await reveal(env, member.seed, member.uid)
      if (member.calendar?.refresh) await reveal(env, member.calendar.refresh, 'calendar:' + member.uid)
    } catch {
      throw Error('The saved authenticator key does not match. Use the original RENT_A_COS_MFA_KEY.')
    }
    // Require a fresh login in the new location.
    for (const k of ['token', 'challenge', 'resetChallenge', 'proof', 'calendarConsent'])
      delete member[k]
  }
  const photos = source.prepare('SELECT id,photo FROM photos').iterate()
  const db = await connectSupabase(env, {
    shop: { version: shop.version, content: JSON.stringify(state) },
    photos
  })
  await db.close()
  console.log(
    'Import complete. Accounts: ' + state.members.length + '. Rentals: ' + state.rentals.length + '.'
  )
} finally {
  source.close()
}
