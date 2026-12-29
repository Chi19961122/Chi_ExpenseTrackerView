import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

// A single file for portfolio demos, including icons and the Excel module.
const portfolio = process.argv.includes('--portfolio')
const { output } = await build({
  configFile: false,
  mode: 'demo',
  // Keep the API client, credentials and session storage out of the public artifact.
  resolve: { alias: [{ find: /^\.\/api\.js$/, replacement: resolve('scripts/demo-session.js') }] },
  envDir: false,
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
  .replace('<title>', '<meta name="description" content="試用 Chi.ExpenseTracker，查看每月收支、比較支出分類與匯出 Excel。示範帳本免登入，重整即還原。">\n    <title>')
  .replace('/chi.svg', await image('chi.svg'))
  .replace('<script type="module" src="/app.js"></script>',
    '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; object-src \'none\'; img-src data: blob:">' +
    '<style>' + css.replace('/wave.svg', await image('wave.svg')) + '</style>')
  .replace('</body>', () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script></body>')
  .replace('</html>', () => '<!-- ' + licenses.replaceAll('--', '—') + ' -->\n</html>')
const directory = portfolio ? 'dist-portfolio' : 'dist-demo'
await mkdir(directory, { recursive: true })
await writeFile(directory + (portfolio ? '/index.html' : '/Chi.ExpenseTracker.html'), content)
