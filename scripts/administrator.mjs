import { readFileSync } from 'node:fs'
import { environment } from './environment.mjs'
const env = environment()
const state = env.DB.prepare("SELECT content FROM shops WHERE id='main'").first()
const set = state && JSON.parse(state.content).members.some((x) => x.role === 'Admin')
const url = (env.PUBLIC_ORIGIN || 'http://localhost:' + (env.PORT || 3000)) + '/?admin=1'
if (set) console.log('Administrator already created. Sign in at ' + url)
else
  console.log(
    'Private first-time administrator setup link. Do not share this link or commit .local/ to source control.\n' +
      url +
      '#setup=' +
      encodeURIComponent(
        env.RENT_A_COS_ADMIN_SETUP ||
          env.LOTUS_ADMIN_SETUP ||
          JSON.parse(readFileSync('.local/server.json')).setup
      )
  )
