import { html, nothing } from 'lit-html'
import { live } from 'lit-html/directives/live.js'
import { filterTransactions, normalizeType, summary } from './ledger.js'
import { cash, categoryIcon, day, empty, icon, notify, summaryCard, typeName, unknownNotice } from './ui.js'

export function transactionList(rows, model, actions) {
  return html`<ul class="lines">${rows.map(row => {
    const type = normalizeType(row.categoryType)
    const sign = type === 'Income' ? '+' : type === 'Expense' ? '−' : ''
    const category = model.byId.get(row.categoryId)
    const name = row.description || row.categoryName || '未命名'
    const date = row.createDate.slice(0, 10)
    const dateLabel = date.slice(0,4) === model.today.slice(0,4) ? day(date) : date.replaceAll('-', '/')
    return html`<li class="line">
      <button class="detail" @click=${() => actions.transaction(row)} aria-label=${'編輯 ' + name}>
        <span class="coin">${categoryIcon(category)}</span>
        <span class="name truncate" title=${name}>${name}</span>
        <span class="kind truncate">${row.categoryName}</span>
        <time datetime=${date}>${dateLabel}</time>
        <strong class=${type === 'Income' ? 'earn' : ''}>${sign}${cash(row.amount)}</strong>
      </button>
      <button class="repeat" title="再記一筆" aria-label=${'再記一筆 ' + name}
        @click=${() => actions.transaction(row, true)}>${icon('Copy', 16)}<span>再記一筆</span></button>
    </li>`
  })}</ul>`
}

function advancedFilters(model, actions) {
  const f = model.filters
  const field = (name, label, type) => html`<label>${label}
    <input type=${type} name=${name} min=${type === 'number' ? '0' : '1753-01-01'}
      max=${type === 'number' ? nothing : '9999-12-31'}
      step=${type === 'number' ? '0.01' : '1'}
      .value=${live(f[name] || '')} @input=${e => actions.filter({[name]: e.target.value})}>
  </label>`
  return html`<div class="advanced" id="advanced" ?hidden=${!model.showFilters}>
    ${field('from', '開始日期', 'date')}${field('to', '結束日期', 'date')}
    <label>類型<select .value=${live(f.type || '')} @change=${e => actions.filter({type: e.target.value})}>
      <option value="">全部</option><option value="Expense">支出</option>
      <option value="Income">收入</option><option value="Unknown">未分類</option>
    </select></label>
    ${field('min', '最低金額', 'number')}${field('max', '最高金額', 'number')}
  </div>`
}

async function download(event, rows) {
  const button = event.currentTarget
  button.disabled = true
  try {
    const { exportTransactions } = await import('./excel.js')
    const start = rows.at(-1).createDate.slice(0,10)
    const end = rows[0].createDate.slice(0,10)
    await exportTransactions(rows, 'Chi-交易明細-' + start + '_' + end + '.xlsx')
    notify('已匯出 ' + rows.length + ' 筆交易')
  } catch {
    notify('無法匯出 Excel，請稍後再試。')
  } finally {
    if (button.isConnected) button.disabled = !rows.length
  }
}

function validation(f) {
  if (f.from && f.to && f.from > f.to) return '開始日期不能晚於結束日期。'
  if (Number(f.min) < 0 || Number(f.max) < 0) return '金額不能小於 0。'
  if (f.min && f.max && Number(f.min) > Number(f.max)) return '最低金額不能大於最高金額。'
  return ''
}

export function transactions(model, actions) {
  const f = model.filters
  const error = validation(f)
  const rows = error ? [] : filterTransactions(model.transactions, f)
  const totals = summary(rows)
  const size = 10
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(model.page, pages - 1)
  const selected = model.byId.get(Number(f.categoryId))
  const visibleCategories = model.categories.slice(0, 4)
  const moreCategories = model.categories.slice(4)
  const extra = moreCategories.find(c => c === selected)
  const filterCategory = id => actions.filter({ categoryId: id })
  const chip = (id, label) => html`<button aria-pressed=${id === (f.categoryId || '')}
    @click=${() => filterCategory(id)}>${label}</button>`
  const narrowed = Boolean(f.query || f.categoryId || f.type || f.min || f.max || model.customRange)
  return html`
    ${summaryCard(totals, narrowed ? '篩選結餘' : '當月結餘')}
    ${unknownNotice(totals)}
    <section class="ledger">
      <div class="listhead">
        <h2>交易明細 <small aria-live="polite">${rows.length} 筆</small></h2>
        <button class="secondary" ?disabled=${!rows.length} @click=${e => download(e, rows)}>
          ${icon('Download',16)}匯出 Excel</button>
      </div>
      <div class="toolbar">
        <div class="search">${icon('Search')}
          <input type="search" aria-label="搜尋交易" placeholder="搜尋說明或類別"
            .value=${live(f.query || '')} @input=${e => actions.filter({query:e.target.value})}>
        </div>
        <button class="secondary" aria-expanded=${model.showFilters} aria-controls="advanced"
          @click=${actions.toggleFilters}>${icon('SlidersHorizontal',16)}篩選</button>
        ${narrowed ? html`<button class="link" @click=${actions.reset}>${icon('RotateCcw',15)}重設</button>` : ''}
      </div>
      ${advancedFilters(model, actions)}
      ${!model.showFilters && (f.type || f.min || f.max) ? html`<div class="active-filters">
        ${f.type ? typeName(f.type) : '收支不限'} · ${f.min ? '至少 ' + cash(f.min) : '無下限'} · ${f.max ? '至多 ' + cash(f.max) : '無上限'}
      </div>` : ''}
      <div class="filters">
        <div class="chips">
          ${chip('', '全部')}${visibleCategories.map(c => chip(c.categoryId, c.title))}
          ${moreCategories.length ? html`<select aria-label="更多類別" class=${extra ? 'active' : ''}
            @change=${e => filterCategory(e.target.value ? Number(e.target.value) : '')}>
            <option value="" ?selected=${!extra}>更多類別</option>
            ${moreCategories.map(c => html`<option value=${c.categoryId} ?selected=${c === extra}>${c.title} · ${typeName(c.categoryType)}</option>`)}
          </select>` : ''}
        </div>
        ${pages > 1 ? html`<div class="paging">
          <button aria-label="上一頁" ?disabled=${!page} @click=${() => actions.setPage(page-1)}>${icon('ChevronLeft')}</button>
          ${page+1} / ${pages}
          <button aria-label="下一頁" ?disabled=${page+1===pages} @click=${() => actions.setPage(page+1)}>${icon('ChevronRight')}</button>
        </div>` : ''}
      </div>
      ${error ? html`<div class="error" role="alert">${error}</div>`
        : rows.length ? transactionList(rows.slice(page*size, (page+1)*size), model, actions)
        : empty('沒有符合條件的交易。', actions.reset, '重設篩選')}
    </section>`
}
