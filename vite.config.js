import { defineConfig } from 'vite'
import { copyFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Keep existing bookmarks, including the original mixed-case static files.
const pages = ['Index', 'Login', 'SignUp', 'Transaction', 'Category', 'Report']
function aliases(server) {
  server.middlewares.use((req, _, next) => {
    const url = new URL(req.url, 'http://localhost')
    const name = url.pathname.slice(1).replace(/\.html$/i, '').toLowerCase() || 'index'
    const page = pages.find(p => p.toLowerCase() === name)
    if (page) req.url = '/' + page + '.html' + url.search
    next()
  })
}

export default defineConfig({
  plugins: [{
    name: 'chi-page-aliases',
    configureServer: aliases,
    configurePreviewServer: aliases,
    writeBundle({ dir }) {
      const home = resolve(dir, 'Index.html')
      const entry = resolve(dir, 'index.html')
      if (!existsSync(entry)) copyFileSync(home, entry)
    },
  }],
  build: {
    license: { fileName: 'licenses.txt' },
    rolldownOptions: { input: pages.map(page => page + '.html') },
  },
})
