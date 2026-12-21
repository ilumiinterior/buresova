import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

// Keep the list local to each tour. No probing or downloading variant images on mobile.
function tourImages() {
  const root = 'public/tours'
  const folders = () => readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name)
  const list = folder => JSON.stringify(readdirSync(join(root, folder), { recursive: true })
    .filter(file => /\.(webp|png|jpe?g|avif|gif|svg)$/i.test(file))
    .map(file => file.replaceAll('\\', '/')))
  return {
    name: 'tour-images',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/tours\/([^/]+)\/tour-images\.json$/.exec(req.url.split('?')[0])
        if (!match) return next()
        const folder = folders().find(name => encodeURIComponent(name) === match[1])
        if (!folder) return next()
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(list(folder))
      })
    },
    generateBundle() {
      for (const folder of folders()) {
        this.emitFile({ type: 'asset', fileName: `tours/${folder}/tour-images.json`, source: list(folder) })
      }
    },
  }
}

// base: './' = relatívne cesty k buildnutým súborom.
// Vďaka tomu ten istý build funguje aj na Verceli (koreň "/")
// aj na GitHub Pages (podpriečinok "/<repo>/").
// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tourImages()],
})
