import { environment } from './environment.mjs'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
if (!existsSync('dist/server/index.js')) await import('./build.mjs')
const { default: app } = await import('../dist/server/index.js')
const env = await environment()
console.log(env.DB.close ? 'Storage ready: Supabase PostgreSQL' : 'Storage ready: local SQLite')
const port = Number(env.PORT || 3000)
const configured = env.PUBLIC_ORIGIN?.trim() || env.RENDER_EXTERNAL_URL?.trim()
const publicOrigin = configured ? new URL(configured).origin : ''
const localOrigin = 'http://localhost:' + port
const host =
  env.HOST || (env.RENDER || env.RENDER_EXTERNAL_URL || publicOrigin ? '0.0.0.0' : '127.0.0.1')

// Pin PUBLIC_ORIGIN when set. Otherwise use the host the server actually received.
// Never use the browser's Origin header as the expected value.
function requestOrigin(req) {
  if (publicOrigin) return publicOrigin
  const authority = req.headers.host || ''
  if (!/^(?:[a-z0-9.-]+|\[::1\])(?::\d{1,5})?$/i.test(authority)) return null
  const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(authority)
  const protocol = loopback && !req.socket?.encrypted ? 'http:' : 'https:'
  return new URL(protocol + '//' + authority).origin
}
const server = createServer(async (req, res) => {
  function reject(status, error) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ error }))
  }
  try {
    const origin = requestOrigin(req)
    if (!origin || !req.url?.startsWith('/') || req.url.startsWith('//'))
      return reject(400, 'Invalid request URL.')
    const url = new URL(req.url, origin)
    if (url.origin !== origin) return reject(400, 'Invalid request origin.')
    if (req.method === 'POST' && req.headers.origin !== origin)
      return reject(
        403,
        'This address does not match the website configuration. Ask the operator to check PUBLIC_ORIGIN.'
      )
    const buffers = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 2800000) return reject(413, 'Please select smaller photos.')
      buffers.push(chunk)
    }
    const response = await app.fetch(
      new Request(url, {
        headers: req.headers,
        method: req.method,
        body: req.method === 'POST' ? Buffer.concat(buffers) : undefined
      }),
      env
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    reject(500, 'Could not complete this request.')
  }
})
server.listen(port, host, () =>
  console.log('Rent-A-Cos is running at ' + (publicOrigin || localOrigin))
)

// While the Node service is awake, process reminders and provider updates without a browser tab.
let running = false
setInterval(async () => {
  if (running) return
  running = true
  try {
    const result = await app.fetch(
      new Request((publicOrigin || localOrigin) + '/api/shop?role=Renter'),
      env
    )
    if (!result.ok && result.status !== 409) console.warn('Scheduled rental update will retry.')
  } catch {
    console.warn('Scheduled rental update will retry.')
  } finally {
    running = false
  }
}, 60000).unref()
