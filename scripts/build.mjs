import { build } from 'vite'
import { cp, readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
await build()
const types = {
  '.zip': 'application/zip',
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml'
}
const files = {}
for (const f of await readdir('dist/client', { recursive: true })) {
  if (types[extname(f)])
    files['/' + f.replaceAll('\\', '/')] = [types[extname(f)], (await readFile('dist/client/' + f)).toString('base64')]
}
await build({
  configFile: false,
  publicDir: false,
  plugins: [
    {
      name: 'assets',
      resolveId(id) {
        if (id === 'virtual:assets') return id
      },
      load(id) {
        if (id === 'virtual:assets') return 'export default ' + JSON.stringify(files)
      }
    }
  ],
  build: {
    lib: { entry: 'worker/index.js', formats: ['es'], fileName: () => 'index.js' },
    outDir: 'dist/server',
    minify: true
  }
})
await cp('drizzle', 'dist/drizzle', { recursive: true })
