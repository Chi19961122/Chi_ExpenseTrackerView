import './style.css'
import { html, render, nothing } from 'lit-html'
import { api } from './api.js'
import { localDate, monthRange, moveMonth } from './ledger.js'
import { brand, day, icon, notify } from './ui.js'
import { authPage } from './auth.js'
import { dashboard } from './Index.js'
import { transactions } from './Transaction.js'
import { categoryPage } from './Category.js'
import { editCategory, editTransaction, closeEditor } from './editor.js'
import { demoData } from './demo.js'

const app = document.querySelector('#app')
const routes = { index:'Index', transaction:'Transaction', report:'Transaction', category:'Category', login:'Login', signup:'SignUp' }
const standalone = import.meta.env.MODE === 'demo'
function currentPage() {
  const page = standalone ? location.hash.slice(1) : location.pathname.split('/').pop().replace(/\.html$/i, '')
  const key = page.toLowerCase()
  return Object.hasOwn(routes, key) ? routes[key] : 'Index'
}
const pageNames = { Index:'總覽', Transaction:'交易', Category:'類別管理', Login:'登入', SignUp:'註冊' }
let model
let generation = 0

function path(page, replace = false) {
  const title = standalone && ['Login','SignUp'].includes(page) ? '示範帳本' : pageNames[page]
  document.title = title + ' · Chi.ExpenseTracker'
  if (location.protocol === 'file:') return
  if (standalone) {
    // 靜態作品集只有一個 HTML。重整交易或類別頁時，主機只會收到根路徑。
    const hash = page === 'Index' ? '' : '#' + page.toLowerCase()
    if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState'](null, '', location.pathname + hash)
    return
  }
  const name = '/' + page + '.html'
  if (location.pathname !== name) {
    history[replace ? 'replaceState' : 'pushState'](null, '', name)
  }
}

function auth(signup = false, message = '') {
  generation++
  model = null
  closeEditor()
  path(signup ? 'SignUp' : 'Login', true)
  render(nothing, app)
  render(authPage(signup, actions, message), app)
}

function resetFilters() {
  model.filters = monthRange(model.month, model.today)
  model.page = 0
  model.customRange = false
  model.showFilters = false
}

async function start(demo, view = 'Index') {
  if (demo) api.logout()
  const run = ++generation
  const user = demo ? { userName:'示範帳本' } : api.user()
  if (!user) return auth()
  render(html`<main class="status" role="status">載入帳本中…</main>`, app)
  try {
    const { transactions, categories } = demo ? demoData() : await fetchLedger()
    if (run !== generation) return
    if (!Array.isArray(categories) || !Array.isArray(transactions)) throw new Error('帳本資料格式不符，請確認 API 版本。')
    const today = localDate()
    model = { user, view, demo, transactions, categories, today, month:today.slice(0,7) }
    resetFilters()
    path(view, true)
    draw()
  } catch (error) {
    if (run !== generation) return
    render(html`<main class="status">
      ${brand}<p role="alert">${error.message}</p>
      <button class="primary" @click=${() => start(demo,view)}>重新載入</button>
      <button class="link" @click=${logout}>返回登入</button>
    </main>`, app)
  }
}

async function fetchLedger() {
  const [transactions, categories] = await Promise.all([api.listTransactions(), api.listCategories()])
  return { transactions, categories }
}

function navigate(view) {
  closeEditor()
  model.view = view
  path(view)
  draw()
  window.scrollTo(0,0)
}

function logout() {
  api.logout()
  auth()
}

function updateMonth(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < '1753-01' || month > '9999-12') return
  model.month = month
  model.today = localDate()
  resetFilters()
  draw()
}

function monthHeader() {
  const { month, today, filters, customRange, view, demo } = model
  const [year, m] = month.split('-')
  const custom = view === 'Transaction' && customRange
  const range = monthRange(month,today)
  const go = offset => updateMonth(moveMonth(month,offset))
  return html`<div class="title">
    <div class="month">
      <button class="square" aria-label="上一個月" ?disabled=${month === '1753-01'} @click=${() => go(-1)}>${icon('ChevronLeft')}</button>
      <label class="picker"><h1>${custom ? '自訂期間' : year + ' 年 ' + Number(m) + ' 月'}</h1>
        ${icon('ChevronDown',15)}
        <input aria-label="選擇月份" type="month" min="1753-01" max="9999-12" .value=${month}
          @click=${e => e.target.showPicker?.()} @change=${e => updateMonth(e.target.value)}>
      </label>
      <button class="square" aria-label="下一個月" ?disabled=${month === '9999-12'} @click=${() => go(1)}>${icon('ChevronRight')}</button>
    </div>
    <span class="muted date-range">
      ${custom ? (filters.from || '不限') + ' – ' + (filters.to || '不限') : day(range.from) + ' – ' + day(range.to)}
      ${demo ? ' · 示範資料' : ''}${standalone ? '，重整即還原' : ''}
    </span>
  </div>`
}

function draw() {
  model.byId = new Map(model.categories.map(c => [c.categoryId,c]))
  const { view, user, demo } = model
  const tab = page => html`<button aria-pressed=${view === page} @click=${() => navigate(page)}>${pageNames[page]}</button>`
  render(html`<div class=${view === 'Transaction' ? 'book' : ''}>
    <header><div class="wrap top">
      ${brand}
      <nav aria-label="主要頁面">${tab('Index')}${tab('Transaction')}</nav>
      <div class="tools">
        <button class="primary" @click=${() => actions.transaction()}>${icon('Plus',18)}記一筆</button>
        <details class="account">
          <summary aria-label="帳本選單" title="帳本選單">${icon('UserRound',19)}</summary>
          <div class="popover">
            <strong class="truncate">${user.userName}</strong>
            ${demo ? html`<p class="muted">重新整理會重置示範資料</p>` : ''}
            <button @click=${() => navigate('Category')}>${icon('Tags')}類別管理</button>
            <button @click=${logout}>${icon('LogOut')}${demo ? '離開示範' : '登出'}</button>
          </div>
        </details>
      </div>
    </div></header>
    <main class="wrap">
      ${view === 'Category' ? categoryPage(model,actions) : html`
        ${monthHeader()}
        ${view === 'Index' ? dashboard(model,actions) : transactions(model,actions)}`}
    </main>
  </div>`, app)
  app.querySelector('details').open = false
}

const nextId = (rows, key) => rows.reduce((max, row) => Math.max(max, row[key]), 0) + 1

async function saveTransaction(id, payload) {
  const { transactions, byId, demo } = model
  const category = byId.get(payload.categoryId)
  if (!category) throw new Error('請選擇類別。')
  const row = demo ? { ...payload, transactionId:id || nextId(transactions,'transactionId') }
    : id ? await api.updateTransaction(id, payload) : await api.createTransaction(payload)
  row.categoryName = category.title
  row.categoryType = category.categoryType
  if (id) transactions[transactions.findIndex(t => t.transactionId === id)] = row
  else transactions.unshift(row)
  model.today = localDate()
  const month = row.createDate.slice(0,7)
  if (month !== model.month || !id) {
    model.month = month
    resetFilters()
  }
  // 當月總覽只結算到今天。預記的交易改用自訂區間顯示，避免誤以為沒記到。
  if (month === model.today.slice(0, 7) && row.createDate.slice(0, 10) > model.today) {
    resetFilters()
    model.filters.to = row.createDate.slice(0, 10)
    model.customRange = true
    navigate('Transaction')
  } else if (!id && model.view === 'Category') navigate('Index')
  else draw()
  notify((id ? '已更新交易' : '已新增交易') + (demo ? ' · 僅供示範' : ''))
}

async function saveCategory(id, payload) {
  const { categories, transactions, demo } = model
  const item = demo ? { ...payload, categoryId:id || nextId(categories, 'categoryId') }
    : id ? await api.updateCategory(id, payload) : await api.createCategory(payload)
  if (id) {
    categories[categories.findIndex(c => c.categoryId === id)] = item
    for (const row of transactions) {
      if (row.categoryId === id) {
        row.categoryName = item.title
        row.categoryType = item.categoryType
      }
    }
  } else categories.push(item)
  draw()
  notify(id ? '已更新類別' : '已新增類別')
  return item
}

const actions = {
  start, auth, saveTransaction, saveCategory,
  transaction: (row, repeat) => editTransaction(model, actions, row, repeat),
  category: (category, type) => editCategory(model, actions, category, type),
  async removeTransaction(id) {
    if (!model.demo) await api.deleteTransaction(id)
    model.transactions = model.transactions.filter(t => t.transactionId !== id)
    model.page = 0
    draw()
    notify('交易已刪除')
  },
  async removeCategory(id) {
    if (!model.demo) await api.deleteCategory(id)
    model.categories = model.categories.filter(c => c.categoryId !== id)
    if (model.filters.categoryId === id) resetFilters()
    draw()
    notify('類別已刪除')
  },
  drill(id) {
    resetFilters()
    model.filters.categoryId = id || ''
    navigate('Transaction')
  },
  filter(changes) {
    Object.assign(model.filters, changes)
    model.page = 0
    const { from, to } = monthRange(model.month,model.today)
    model.customRange = from !== model.filters.from || to !== model.filters.to
    draw()
  },
  reset() { resetFilters(); draw() },
  toggleFilters() { model.showFilters = !model.showFilters; draw() },
  setPage(page) { model.page = page; draw() },
}

window.addEventListener('chi:expired', () => auth(false, '登入已逾期，請重新登入。'))
window.addEventListener('focus', () => { if (model && !model.demo) api.user() })
window.addEventListener('popstate', () => {
  const page = currentPage()
  if (standalone && !model && !['Login','SignUp'].includes(page)) return start(true, page)
  if (!model) return auth(page === 'SignUp')
  navigate(['Login','SignUp'].includes(page) ? 'Index' : page)
})
document.addEventListener('click', event => {
  const menu = app.querySelector('.account[open]')
  if (menu && !menu.contains(event.target)) menu.open = false
})
document.addEventListener('keydown', event => {
  const menu = app.querySelector('.account[open]')
  if (event.key === 'Escape' && menu) { menu.open = false; menu.querySelector('summary').focus() }
})
const initialPage = currentPage()
if (initialPage === 'Login' || initialPage === 'SignUp') auth(initialPage === 'SignUp')
else if (standalone) start(true, initialPage)
else if (api.user()) start(false, initialPage)
else auth()
