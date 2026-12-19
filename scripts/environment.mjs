import { randomBytes, createHash } from 'node:crypto'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { localDB } from './local-db.mjs'
export function environment() {
  if (existsSync('.env')) process.loadEnvFile('.env')
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const file = '.local/server.json'
  if (!existsSync(file))
    writeFileSync(
      file,
      JSON.stringify({
        key: randomBytes(32).toString('base64'),
        setup: randomBytes(24).toString('hex')
      }),
      { mode: 0o600 }
    )
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const setup = process.env.RENT_A_COS_ADMIN_SETUP || process.env.LOTUS_ADMIN_SETUP || data.setup
  const env = {
    ...process.env,
    RENT_A_COS_DEMO: process.env.RENT_A_COS_DEMO ?? process.env.LOTUS_DEMO ?? 'true',
    DB: localDB('.local/lotus.sqlite'),
    RENT_A_COS_MFA_KEY: process.env.RENT_A_COS_MFA_KEY || process.env.LOTUS_MFA_KEY || data.key,
    RENT_A_COS_SENDER: process.env.RENT_A_COS_SENDER || process.env.LOTUS_SENDER,
    RENT_A_COS_ADMIN_SETUP_HASH: createHash('sha256').update(setup).digest('base64')
  }
  return env
}
