import { html, nothing } from 'lit-html'
import { api } from './api.js'
import { brand, icon } from './ui.js'

export function authPage(signup, actions, message = '') {
  async function submit(event) {
    event.preventDefault()
    if (import.meta.env.MODE === 'demo') return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    const errors = form.querySelector('.error')
    errors.textContent = ''
    const fields = form.querySelector('fieldset')
    fields.disabled = true
    const submitButton = form.querySelector('[type=submit]')
    submitButton.textContent = signup ? '註冊中…' : '登入中…'
    try {
      data.email = data.email.trim()
      if (signup) {
        if (!data.userName.trim()) throw new Error('請輸入顯示名稱。')
        if (data.confirm !== data.password) throw new Error('兩次輸入的密碼不一致。')
        await api.register({...data, userName:data.userName.trim()})
        actions.auth(false, '帳號已建立，請登入。')
      } else {
        await api.login(data)
        await actions.start(false)
      }
    } catch (error) {
      fields.disabled = false
      submitButton.textContent = signup ? '建立帳號' : '登入'
      errors.textContent = error.message
      form.elements[Object.keys(error.fields || {})[0]]?.focus()
    }
  }
  return html`<main class="auth">
    <div class="auth-brand">${brand}</div>
    <div class="auth-panel">
      <div class="auth-art">
        <span>Chi.ExpenseTracker</span>
        <h2>日常收支，<br>一目瞭然。</h2>
        <small>個人記帳本</small>
      </div>
      <form @submit=${submit}>
        <fieldset>
          ${import.meta.env.MODE === 'demo' ? html`
            <h1>示範帳本</h1>
            <p>使用範例資料體驗記帳。重新整理後，試用時的變更會重置。</p>
            <button type="button" class="primary" @click=${() => actions.start(true)}>體驗示範帳本 ${icon('ArrowRight',16)}</button>
          ` : html`
          <h1>${signup ? '建立帳號' : '登入帳本'}</h1>
          ${message ? html`<p role="status">${message}</p>` : nothing}
          ${signup ? html`<label>顯示名稱<input name="userName" autocomplete="nickname" maxlength="50" required></label>` : nothing}
          <label>電子郵件<input name="email" type="email" maxlength="100" autocomplete="username" required></label>
          <label>密碼<input name="password" type="password" autocomplete=${signup ? 'new-password' : 'current-password'}
            minlength=${signup ? 6 : nothing} maxlength=${signup ? 72 : nothing} placeholder=${signup ? '6 至 72 個字元' : ''} required></label>
          ${signup ? html`<label>確認密碼<input name="confirm" type="password" autocomplete="new-password" required></label>` : nothing}
          <p class="error" role="alert"></p>
          <button class="primary" type="submit">${signup ? '建立帳號' : '登入'}</button>
          ${signup ? '' : html`<button type="button" class="secondary" @click=${() => actions.start(true)}>
            體驗示範帳本 ${icon('ArrowRight',16)}</button>`}
          <button type="button" class="link" @click=${() => actions.auth(!signup)}>
            ${signup ? '已有帳號？返回登入' : '還沒有帳號？立即註冊'}</button>
          `}
        </fieldset>
      </form>
    </div>
  </main>`
}
