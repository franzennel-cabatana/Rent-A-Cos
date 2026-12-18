import { api } from './api.js'
import files from 'virtual:assets'
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/api/')) return api(request, env)
    const entry = files[path === '/' ? '/index.html' : path]
    if (!entry) return new Response('Page not found', { status: 404 })
    const [type, b64] = entry
    const bytes = typeof Uint8Array.fromBase64 === 'function' ? Uint8Array.fromBase64(b64) : decode(b64)
    return new Response(bytes, {
      headers: {
        'Content-Type': type,
        ...(type === 'application/zip'
          ? { 'Content-Disposition': 'attachment; filename="Rent-A-Cos.zip"' }
          : {}),
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control':
          type === 'application/zip' || type.startsWith('text/html')
            ? 'private, no-cache'
            : 'private, max-age=86400'
      }
    })
  }
}
function decode(b64) {
  const value = atob(b64),
    bytes = new Uint8Array(value.length)
  for (let i = 0; i < value.length; i++) bytes[i] = value.charCodeAt(i)
  return bytes
}
