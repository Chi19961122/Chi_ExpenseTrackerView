import { html } from 'lit-html'
import { overview } from './ledger.js'
import { cash, day, empty, icon, summaryCard, unknownNotice } from './ui.js'
import { transactionList } from './Transaction.js'

function expenses(stats, actions) {
  const { groups, previousFrom, previousTo } = stats
  const shades = ['#202022', '#808187', '#bcbec2', '#525355', '#a5a5a6', '#68686b']
  const swatch = i => shades[i % shades.length]
  return html`<section class="panel breakdown">
    <div class="listhead">
      <h2>支出分類</h2>
      <span class="muted" title=${previousFrom + ' 至 ' + previousTo}>較上月同期</span>
    </div>
    ${groups.length ? html`
      <div class="segments" aria-label="各類別占本期支出比例">
        ${groups.map((g, i) => html`<button
          style=${'flex:' + g.amount + ';background:' + swatch(i)}
          title=${g.categoryName + ' ' + (g.amount * 100 / stats.expense).toFixed(1) + '%'}
          aria-label=${'篩選' + g.categoryName} @click=${() => actions.drill(g.categoryId)}></button>`)}
      </div>
      <div class="category-list">
        ${groups.map((g,i) => html`<button class="category" @click=${() => actions.drill(g.categoryId)}>
          <i style=${'background:' + swatch(i)}></i>
          <span class="truncate">${g.categoryName || '未命名'}</span>
          <span class="diff" title=${'上月 ' + day(previousFrom) + ' – ' + day(previousTo) + '　' + cash(g.previous)}>
            ${g.difference === 0 ? '持平' : (g.difference > 0 ? '+' : '−') + cash(g.difference)}
          </span>
          <b>${cash(g.amount)}</b>${icon('ChevronRight', 14)}
        </button>`)}
      </div>` : empty('這段期間還沒有支出')}
  </section>`
}

export function dashboard(model, actions) {
  const stats = overview(model.transactions, model.month)
  return html`<div class="summaries">
    ${summaryCard(stats, model.month === model.today.slice(0,7) ? '本月結餘' : '當月結餘')}
    ${expenses(stats, actions)}
  </div>
  ${unknownNotice(stats)}
  <section class="panel recent">
    <div class="listhead">
      <h2>最近交易</h2>
      <button class="link" @click=${() => actions.drill()}>查看全部 ${icon('ArrowRight', 16)}</button>
    </div>
    ${stats.transactions.length
      ? transactionList(stats.transactions.slice(0,4), model, actions)
      : empty('這個月還沒有交易。', () => actions.transaction(), '記一筆')}
  </section>`
}
