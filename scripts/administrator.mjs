import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { environment } from './environment.mjs'
const env = await environment()
const state = await env.DB.prepare("SELECT content FROM shops WHERE id='main'").first()
await env.DB.close?.()
const set = state && JSON.parse(state.content).members.some((x) => x.role === 'Admin')
const url =
  new URL(env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL || 'http://localhost:' + (env.PORT || 3000))
    .origin + '/?admin=1'
if (set) console.log('Administrator already created. Sign in at ' + url)
else
  console.log(
    'Private first-time administrator setup link. Do not share this link or commit .local/ to source control.\n' +
      url +
      '#setup=' +
      encodeURIComponent(
        env.RENT_A_COS_ADMIN_SETUP ||
          env.LOTUS_ADMIN_SETUP ||
          JSON.parse(readFileSync(join(env.RENT_A_COS_DATA_DIR || '.local', 'server.json'))).setup
      )
  )
