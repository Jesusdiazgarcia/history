import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

// Tesseract solicita nombres fijos. Sirve los mismos archivos locales en dev y producción.
function campaignOcr() {
  const files = new Map([
    ['worker.min.js', 'tesseract.js/dist/worker.min.js'],
    ...['', '-simd', '-relaxedsimd'].map(variant => {
      const filename = 'tesseract-core' + variant + '-lstm.wasm.js'
      return [filename, 'tesseract.js-core/' + filename]
    }),
    ...['spa', 'eng'].map(lang => [lang + '.traineddata.gz',
      '@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz']),
  ])
  const read = path => readFileSync(new URL('./node_modules/' + path, import.meta.url))
  return {
    name: 'campaign-ocr',
    configureServer(server) {
      server.middlewares.use('/ocr', (req, res, next) => {
        const name = req.url.slice(1)
        if (!files.has(name)) return next()
        res.setHeader('Content-Type', name.endsWith('.js') ? 'application/javascript' : 'application/gzip')
        res.end(read(files.get(name)))
      })
    },
    generateBundle() {
      for (const [name, path] of files) {
        this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: read(path) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), campaignOcr()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')
          if (normalizedId.includes('/node_modules/react/')
            || normalizedId.includes('/node_modules/react-dom/')
            || normalizedId.includes('/node_modules/react-router')
            || normalizedId.includes('/node_modules/scheduler/')) {
            return 'react-vendor'
          }
          if (normalizedId.includes('/node_modules/@supabase/')) {
            return 'supabase-vendor'
          }
          return undefined
        },
      },
    },
  },
})
