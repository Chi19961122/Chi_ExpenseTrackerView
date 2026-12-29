import { expect, test } from '@playwright/test'
import { mockApi } from './api-fixture.js'

const email = 'account@example.invalid'
const password = 'test-password'
const button = (scope, name) => scope.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page, baseURL }) => {
  // 先攔截非本機連線。後註冊的 mockApi 優先處理所有 /api/ 請求。
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort())
})

async function login(page, account = email) {
  await page.getByLabel('電子郵件').fill(account)
  await page.getByLabel('密碼', { exact: true }).fill(password)
  await button(page, '登入').click()
}

async function menu(page, label) {
  await page.getByLabel('帳本選單').click()
  await button(page, label).click()
}

test('註冊比對密碼、登入錯誤、重整與登出後的頁面保護', async ({ page }) => {
  const { calls } = await mockApi(page)
  await page.goto('/Login.html')
  await page.getByRole('button', { name: /立即註冊/ }).click()
  await page.getByLabel('顯示名稱').fill(' 記帳測試 ')
  await page.getByLabel('電子郵件').fill(email)
  await page.getByLabel('密碼', { exact: true }).fill(password)
  await page.getByLabel('確認密碼').fill('mismatch')
  await button(page, '建立帳號').click()
  await expect(page.getByRole('alert')).toContainText('密碼不一致')
  expect(calls).toHaveLength(0)
  await page.getByLabel('確認密碼').fill(password)
  await button(page, '建立帳號').click()
  await expect(page.getByText('帳號已建立，請登入。')).toBeVisible()
  expect(calls[0]).toEqual({ method: 'POST', path: '/api/auth/register',
    body: { email, password, userName: '記帳測試' }, authorization: null })

  await login(page, 'wrong@example.invalid')
  await expect(page.getByRole('alert')).toContainText('帳號或密碼錯誤')
  await login(page)
  await expect(page).toHaveURL(/\/Index\.html$/)
  await page.reload()
  await expect(button(page, '編輯 午餐')).toBeVisible()
  await page.getByLabel('帳本選單').click()
  await expect(page.getByText('記帳測試')).toBeVisible()
  await button(page, '登出').click()
  await expect(page).toHaveURL(/\/Login\.html$/)
  const count = calls.length
  await page.goto('/Index.html')
  await expect(page.getByRole('heading', { name: '登入帳本' })).toBeVisible()
  expect(calls).toHaveLength(count)
})

test('空帳本從建立類別接續記帳，編輯後依序確認刪除交易與類別', async ({ page }) => {
  const { calls, categories, transactions } = await mockApi(page, { empty: true })
  await page.goto('/Login.html')
  await login(page)
  await button(page.getByRole('main'), '記一筆').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('新增類別')
  await dialog.getByLabel('類別名稱').fill('交通')
  await button(dialog, '儲存').click()
  await expect(dialog).toHaveAccessibleName('記一筆')
  await expect(dialog.getByRole('combobox')).toHaveValue(String(categories[0].categoryId))
  await dialog.getByLabel(/金額/).fill('35.5')
  await dialog.getByLabel(/說明/).fill('捷運通勤')
  await button(dialog, '新增交易').click()
  const entry = button(page, '編輯 捷運通勤')
  await expect(entry).toContainText('−$35.5')
  expect(transactions[0]).toMatchObject({ amount: 35.5, categoryName: '交通', categoryType: 'Expense' })
  const date = transactions[0].createDate
  await entry.click()
  await dialog.getByLabel(/金額/).fill('40')
  await button(dialog, '儲存變更').click()
  await expect(entry).toContainText('−$40')
  expect(transactions[0]).toMatchObject({ amount: 40, createDate: date })

  await menu(page, '類別管理')
  await page.getByRole('button', { name: /交通.*1 筆/ }).click()
  await expect(dialog).toContainText('已有交易使用這個類別')
  await expect(button(dialog, '刪除')).toHaveCount(0)
  await dialog.getByLabel('類別名稱').fill('公共運輸')
  await button(dialog, '儲存').click()
  await expect(page.getByRole('button', { name: /公共運輸.*1 筆/ })).toBeVisible()
  await button(page, '總覽').click()
  await expect(entry).toContainText('公共運輸')
  await entry.click()
  await button(dialog, '刪除').click()
  await expect(dialog).toContainText('確定刪除「捷運通勤')
  await button(dialog, '返回').click()
  await expect(dialog).toHaveAccessibleName('編輯交易')
  expect(transactions).toHaveLength(1)
  await button(dialog, '刪除').click()
  await button(dialog, '確認刪除').click()
  await expect(page.getByText('這個月還沒有交易。')).toBeVisible()
  expect(transactions).toHaveLength(0)
  await menu(page, '類別管理')
  await page.getByRole('button', { name: /公共運輸.*0 筆/ }).click()
  await button(dialog, '刪除').click()
  await expect(dialog).toContainText('確定刪除「公共運輸」')
  await button(dialog, '確認刪除').click()
  await expect(page.getByText('尚無支出類別')).toBeVisible()
  expect(categories).toHaveLength(0)

  for (const call of calls.slice(1)) {
    expect(call.authorization).toMatch(/^Bearer .+/)
    expect(call.body || {}).not.toHaveProperty('userId')
  }
  expect(calls.slice(1).filter(c => c.method !== 'GET').map(c => c.method + ' ' + c.path)).toEqual([
    'POST /api/categories', 'POST /api/transactions', 'PUT /api/transactions/1',
    'PUT /api/categories/1', 'DELETE /api/transactions/1', 'DELETE /api/categories/1',
  ])
})

test('儲存途中收到 401 時關閉編輯器、回到登入頁，不重送交易', async ({ page }) => {
  const { transactions } = await mockApi(page)
  await page.goto('/Login.html')
  await login(page)
  await button(page, '編輯 午餐').click()
  let attempts = 0
  await page.route('**/api/transactions/*', route => {
    if (route.request().method() !== 'PUT') return route.fallback()
    attempts++
    return route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' } })
  })
  await page.getByLabel(/金額/).fill('220')
  await button(page, '儲存變更').click()
  await expect(page.getByText('登入已逾期，請重新登入。')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('/Index.html')
  await expect(page).toHaveURL(/\/Login\.html$/)
  expect(attempts).toBe(1)
  expect(transactions[0].amount).toBe(-160)
})
