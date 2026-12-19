import { environment } from '../environment.mjs'
export function sites() {
  return {
    name: 'rent-a-cos-api',
    async configureServer(server) {
      const env = await environment()
      server.httpServer?.once('close', () => env.DB.close?.())
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next()
        try {
          const { api } = await server.ssrLoadModule('/worker/api.js')
          const buffers = []
          for await (const buf of req) buffers.push(buf)
          const headers = new Headers(req.headers)
          const origin = headers.get('origin') || 'http://localhost'
          const response = await api(
            new Request(origin + req.url, {
              headers,
              method: req.method,
              body: req.method === 'POST' ? Buffer.concat(buffers) : undefined
            }),
            env
          )
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          next(e)
        }
      })
    }
  }
}
