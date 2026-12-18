import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sites } from './scripts/vite/sites.mjs'
export default defineConfig({
  plugins: [react(), sites()],
  build: { outDir: 'dist/client' },
  server: {
    fs: {
      deny: ['.env', '.env.*', '**/.local/**', '**/.git/**', '**/.sites-runtime/**', '*.{crt,pem}']
    }
  }
})
