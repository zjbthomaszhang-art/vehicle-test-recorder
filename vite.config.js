import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'

const ocrAssets = {
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
}
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'local-vin-ocr',
      configureServer(server) {
        server.middlewares.use('/ocr', (req, res, next) => {
          const name = req.url.split('?')[0].slice(1)
          if (!Object.hasOwn(ocrAssets, name)) return next()
          res.setHeader('Content-Type', name.endsWith('.js') ? 'application/javascript' : 'application/gzip')
          res.end(readFileSync(ocrAssets[name]))
        })
      },
      generateBundle() {
        for (const [name, file] of Object.entries(ocrAssets)) {
          this.emitFile({ type: 'asset', fileName: 'ocr/' + name, source: readFileSync(file) })
        }
      }
    },
  ],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/db-api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      }
    }
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          charts: ['recharts'],
          icons: ['lucide-react']
        }
      }
    }
  }
})
