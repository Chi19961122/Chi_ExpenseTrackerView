import { html } from 'lit-html'
import { categoryIcon, empty, icon, typeName } from './ui.js'
import { normalizeType } from './ledger.js'

export function categoryPage(model, actions) {
  const usage = new Map()
  for (const {categoryId} of model.transactions) {
    usage.set(categoryId, (usage.get(categoryId) || 0) + 1)
  }
  const groups = ['Expense','Income','Unknown'].map(type => ({
    type, categories: model.categories.filter(c => normalizeType(c.categoryType) === type),
  }))
  return html`
    <div class="title"><h1>類別管理</h1>
      <button class="secondary" @click=${() => actions.category()}>${icon('Plus')}新增類別</button>
    </div>
    <div class="category-grid">${groups.map(({type, categories}) =>
      type === 'Unknown' && !categories.length ? '' : html`
        <section class="panel">
          <div class="listhead"><h2>${typeName(type)} <small>${categories.length} 個類別</small></h2>
            <button class="square" aria-label=${'新增' + typeName(type) + '類別'}
              @click=${() => actions.category(null, type)}>${icon('Plus')}</button></div>
          ${categories.length ? categories.map(c => html`
            <button class="category-row" @click=${() => actions.category(c)}>
              <span class="coin">${categoryIcon(c)}</span>
              <span class="truncate">${c.title}</span>
              <span class="muted">${usage.get(c.categoryId) || 0} 筆</span>
              ${icon('Pencil',16)}
            </button>`) : empty('尚無' + typeName(type) + '類別', () => actions.category(null, type), '新增類別')}
        </section>`)}
    </div>`
}
