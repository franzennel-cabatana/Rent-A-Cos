import { environment } from './environment.mjs'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
if (!existsSync('dist/server/index.js')) await import('./build.mjs')
const { default: app } = await import('../dist/server/index.js')
const env = environment(),
  port = Number(env.PORT || 3000),
  origin = env.PUBLIC_ORIGIN || 'http://localhost:' + port
const server = createServer(async (req, res) => {
  try {
    const buffers = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 2800000) {
        res.writeHead(413)
        res.end()
        return
      }
      buffers.push(chunk)
    }
    const url = new URL(req.url, origin)
    if (url.origin !== origin) {
      res.writeHead(400)
      res.end()
      return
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
    res.writeHead(500)
    res.end('Could not complete this request.')
  }
})
server.listen(port, env.HOST || '127.0.0.1', () => console.log('Rent-A-Cos is running at ' + origin))
