import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

// A single file for portfolio demos, including icons and the Excel module.
const { output } = await build({
  configFile: false,
  mode: 'demo',
  define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  build: {
    write: false,
    cssCodeSplit: false,
    license: { fileName: 'licenses.txt' },
    rolldownOptions: { input: 'app.js', output: { codeSplitting: false } },
  },
})
const script = output.find(file => file.type === 'chunk').code
const css = output.find(file => file.fileName.endsWith('.css')).source
const licenses = output.find(file => file.fileName === 'licenses.txt').source
const image = async name => 'data:image/svg+xml;base64,' + await readFile('public/' + name, 'base64')
const content = (await readFile('Index.html', 'utf8'))
  .replace('/chi.svg', await image('chi.svg'))
  .replace('<script type="module" src="/app.js"></script>',
    '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; object-src \'none\'; img-src data: blob:">' +
    '<style>' + css.replace('/wave.svg', await image('wave.svg')) + '</style>')
  .replace('</body>', () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script></body>')
  .replace('</html>', () => '<!-- ' + licenses.replaceAll('--', '—') + ' -->\n</html>')
await mkdir('dist-demo', { recursive: true })
await writeFile('dist-demo/Chi.ExpenseTracker.html', content)
