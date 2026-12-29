import { html, render, nothing } from 'lit-html'
import { localDate, normalizeType } from './ledger.js'
import { cash, icon, typeName } from './ui.js'

const dialog = document.querySelector('#editor')

export function closeEditor() {
  if (dialog.open) dialog.close()
  render(nothing, dialog)
}

// Use the same confirmation and pending state for both kinds of record.
function edit({ title, body, save, remove, label, primary, note }) {
  let confirming = false
  let busy = false
  let error = ''
  const cancel = () => {
    if (confirming) { confirming = false; error = ''; draw() }
    else closeEditor()
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(event.currentTarget))
    busy = true
    error = ''
    draw()
    try {
      if (confirming) await remove()
      else await save(data)
      closeEditor()
    } catch (err) {
      error = err.message
    } finally {
      busy = false
      if (dialog.open) draw()
    }
  }
  function draw() {
    render(html`<form @submit=${submit}>
      <fieldset ?disabled=${busy}>
        <div class="listhead">
          <h2 id="dialog-title">${confirming ? '確認刪除' : title}</h2>
          <button class="square" type="button" aria-label="關閉" @click=${closeEditor}>${icon('X')}</button>
        </div>
        <fieldset ?hidden=${confirming} ?disabled=${confirming}>${body(draw)}</fieldset>
        ${note && !confirming ? html`<p class="muted">${note}</p>` : ''}
        ${confirming ? html`<p class="confirm">確定刪除「${label}」？刪除後無法復原。</p>` : ''}
        ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
        <div class="actions">
          ${remove && !confirming ? html`<button type="button" class="remove" @click=${() => {
            confirming = true; error = ''; draw()
            dialog.querySelector('.cancel').focus()
          }}>${icon('Trash2',16)}刪除</button>` : ''}
          <button type="button" class="cancel secondary" @click=${cancel}>${confirming ? '返回' : '取消'}</button>
          <button class=${confirming ? 'danger' : 'primary'} type="submit">
            ${busy ? '處理中…' : confirming ? '確認刪除' : primary || '儲存'}</button>
        </div>
      </fieldset>
    </form>`, dialog)
  }
  dialog.oncancel = event => { event.preventDefault(); if (!busy) cancel() }
  draw()
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('input')?.focus()
}

function typeSwitch(type, choose) {
  return html`<div class="switch" role="group" aria-label="收支類型">
    ${['Expense','Income'].map(t => html`
      <button type="button" aria-pressed=${t === type} @click=${() => choose(t)}>${typeName(t)}</button>`)}
  </div>`
}

export function editCategory(model, actions, category, initial = 'Expense', afterSave) {
  const id = category?.categoryId
  const original = normalizeType(category?.categoryType)
  let type = category ? original : initial
  if (type === 'Unknown') type = 'Expense'
  const used = category && model.transactions.some(t => t.categoryId === id)
  edit({
    title: category ? '編輯類別' : '新增類別',
    label: category?.title,
    note: used ? '已有交易使用這個類別，請先將交易移至其他類別才能刪除。' : '',
    remove: category && !used ? () => actions.removeCategory(id) : null,
    body: draw => html`
      ${typeSwitch(type, t => { type = t; draw() })}
      <label>類別名稱<input name="title" maxlength="50" required .value=${category?.title || ''} placeholder="例如餐飲、交通"></label>
      <label>圖示（選填）<input name="icon" maxlength="5" .value=${category?.icon || ''} placeholder="可輸入一個表情符號"></label>
      ${used && original !== type ? html`<label class="risk"><input type="checkbox" required>
        我了解變更收支類型會影響這個類別的所有歷史統計。</label>` : ''}`,
    save: async data => {
      if (!data.title.trim()) throw new Error('請輸入類別名稱。')
      const result = await actions.saveCategory(id, { title:data.title.trim(), categoryType:type, icon:data.icon.trim() })
      if (afterSave) setTimeout(() => afterSave(result), 0)
    },
  })
}

export function editTransaction(model, actions, row, repeat = false, prefill) {
  const id = repeat ? null : row?.transactionId
  const fallback = model.categories.find(c => normalizeType(c.categoryType) === 'Expense') || model.categories[0]
  const source = model.byId.get(prefill || row?.categoryId)
  const needsChoice = row && !prefill && normalizeType(source?.categoryType) === 'Unknown'
  let type = normalizeType((source || fallback)?.categoryType)
  if (type === 'Unknown') type = 'Expense'
  let selected = needsChoice ? undefined : prefill || row?.categoryId
  const options = () => model.categories.filter(c => normalizeType(c.categoryType) === type)
  if (!model.categories.some(c => normalizeType(c.categoryType) !== 'Unknown')) {
    return editCategory(model, actions, null, type, c => editTransaction(model, actions, row, repeat, c.categoryId))
  }
  const date = id ? row.createDate.slice(0,10) : localDate()
  edit({
    title: id ? '編輯交易' : repeat ? '再記一筆' : '記一筆',
    label: row && (row.description || row.categoryName) + '　' + cash(row.amount),
    primary: id ? '儲存變更' : '新增交易',
    remove: id ? () => actions.removeTransaction(id) : null,
    body: draw => html`
      ${typeSwitch(type, t => { if (t !== type) { type = t; selected = undefined; draw() } })}
      <label>金額（NT$）<input type="number" name="amount" class="amount-input" required placeholder="0"
        min="0.01" step="0.01" max="90071992547409" inputmode="decimal"
        .value=${row ? String(Math.abs(row.amount)) : ''}></label>
      <div class="pair">
        <label>類別<select name="categoryId" required @change=${e => { selected = +e.target.value }}>
          ${!options().length ? html`<option value="">尚無${typeName(type)}類別</option>` :
            needsChoice ? html`<option value="">請重新選擇類別</option>` : ''}
          ${options().map(c => html`<option value=${c.categoryId}
            ?selected=${selected === c.categoryId}>${c.title}</option>`)}
        </select></label>
        <label>日期<input type="date" name="createDate" required min="1753-01-01" max="9999-12-31" .value=${date}></label>
      </div>
      ${!options().length ? html`<p class="muted">請先到類別管理新增${typeName(type)}類別。</p>` :
        needsChoice ? html`<p class="muted">原類別的收支類型不明，請確認類別後再儲存。</p>` : ''}
      <label>說明（選填）<input name="description" maxlength="250" placeholder="這筆錢用在哪裡？"
        .value=${row?.description || ''}></label>`,
    save: data => actions.saveTransaction(id, {
      categoryId: Number(data.categoryId), createDate:data.createDate,
      amount:Number(data.amount), description:data.description.trim(),
    }),
  })
}
