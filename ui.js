import { html } from 'lit-html'
import {
  createElement, Plus, Copy, ChevronLeft, ChevronRight, ChevronDown, ArrowRight,
  Utensils, TrainFront, House, Wallet, Coffee, ReceiptText, ShoppingBag, X, Check,
  HeartPulse, Gamepad2, GraduationCap, Search, SlidersHorizontal, Download,
  Pencil, Trash2, LogOut, Tags, UserRound, CalendarDays, ArrowLeft, RotateCcw, Eye, EyeOff,
} from 'lucide'
import { normalizeType } from './ledger.js'

const icons = { Plus, Copy, ChevronLeft, ChevronRight, ChevronDown, ArrowRight,
  Utensils, TrainFront, House, Wallet, Coffee, ReceiptText, ShoppingBag, X, Check,
  HeartPulse, Gamepad2, GraduationCap, Search, SlidersHorizontal, Download,
  Pencil, Trash2, LogOut, Tags, UserRound, CalendarDays, ArrowLeft, RotateCcw, Eye, EyeOff }

export function icon(name, size = 17) {
  return createElement(icons[name], {
    width: size, height: size, 'stroke-width': 1.8, 'aria-hidden': 'true',
  })
}

const amountFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 })
export const number = value => amountFormat.format(value)
export const cash = value => '$' + number(Math.abs(value))
export const day = value => value.slice(5, 10).replace('-', '/')
export const typeName = type => ({ Expense: '支出', Income: '收入', Unknown: '未分類' })[normalizeType(type)]
export const brand = html`<div class="brand">
  <svg viewBox="0 0 28 28" width="29" height="29" fill="none" aria-hidden="true">
    <path d="M23 6a11 11 0 1 0 0 16M14 10h10M14 17h7" stroke="currentColor" stroke-width="3.3" stroke-linecap="round"/>
  </svg><span><b>Chi.</b>ExpenseTracker</span></div>`

const marks = [
  [/餐|食|飲|午飯/, 'Utensils'], [/通|車|捷運|高鐵/, 'TrainFront'],
  [/居|房|租|家/, 'House'], [/咖啡|茶/, 'Coffee'], [/健康|藥|醫/, 'HeartPulse'],
  [/娛樂|遊戲/, 'Gamepad2'], [/教育|學/, 'GraduationCap'], [/購|衣|買/, 'ShoppingBag'],
]
export function categoryIcon(category) {
  if (category?.icon) return category.icon
  if (normalizeType(category?.categoryType) === 'Income') return icon('Wallet')
  const match = marks.find(([pattern]) => pattern.test(category?.title))
  return icon(match?.[1] || 'ReceiptText')
}

export function empty(message, action, label) {
  return html`<div class="empty"><span>${message}</span>
    ${action ? html`<button class="light" @click=${action}>${label}</button>` : ''}</div>`
}

let noticeTimer
export function notify(message) {
  const notice = document.querySelector('#notice')
  clearTimeout(noticeTimer)
  notice.textContent = message
  noticeTimer = setTimeout(() => { notice.textContent = '' }, 3200)
}

export function summaryCard(totals, label = '本月結餘') {
  return html`<div class="money">
    <div class="amount"><span>${label}</span>
      <div class="big"><small>NT$</small>${number(totals.balance)}</div>
    </div>
    <div class="stats">
      <div><span>收入</span><strong>${cash(totals.income)}</strong></div>
      <div><span>支出</span><strong>${cash(totals.expense)}</strong></div>
    </div>
  </div>`
}

export function unknownNotice(totals) {
  return totals.unknownCount ? html`<p class="warning">有 ${totals.unknownCount} 筆交易的收支類型不明，未納入合計。請到類別管理確認。</p>` : ''
}
