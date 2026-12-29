import { expect, test } from '@playwright/test'
import { mockApi } from './api-fixture.js'
import { readFile } from 'node:fs/promises'

const button = (page, name) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page, baseURL }) => {
  await page.clock.setFixedTime(new Date('2026-06-18T01:00:00Z'))
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort())
})

async function openAccount(page) {
  await page.goto('/login')
  await page.getByLabel('電子郵件').fill('ledger@example.invalid')
  await page.getByLabel('密碼').fill('test-password')
  await button(page, '登入').click()
  await expect(page.locator('.summaries')).toBeVisible()
}

test('新舊支出、圖表下鑽、上月交易再記一筆，僅在確認時新增', async ({ page }) => {
  const { calls } = await mockApi(page)
  await openAccount(page)
  await expect(page.locator('.big')).toContainText('19,840')
  await expect(page.locator('.diff')).toHaveText('+$40')
  await button(page, '篩選餐飲').click()
  await expect(page.locator('.line')).toHaveCount(1)
  await expect(page.locator('.big')).toContainText('-160')
  await button(page, '上一個月').click()
  await button(page, '再記一筆 上月餐費').click()
  await expect(page.getByLabel('日期', {exact:true})).toHaveValue('2026-06-18')
  await expect(page.getByRole('dialog').getByLabel(/金額/)).toHaveValue('120')
  await button(page, '取消').click()
  expect(calls.filter(c => c.method === 'POST')).toHaveLength(1)
  await button(page, '再記一筆 上月餐費').click()
  await button(page, '新增交易').click()
  await expect(page.locator('.line')).toHaveCount(3)
  expect(calls.at(-1)).toMatchObject({method:'POST',path:'/api/transactions',
    body:{amount:120, categoryId:1, description:'上月餐費', createDate:'2026-06-18'}})
  await button(page, '總覽').click()
  await expect(page.locator('.diff')).toHaveText('+$160')
})

test('日期、說明、金額與收支篩選取交集，所有頁的符合交易可一併匯出', async ({ page }) => {
  const fixture = await mockApi(page)
  for (let i=0; i<14; i++) fixture.transactions.push({
    ...fixture.transactions[0], transactionId:i+4, description:'午餐 '+i, amount:100+i,
  })
  await openAccount(page)
  await page.locator('.category').first().click()
  await page.getByRole('searchbox').fill('午餐')
  await button(page, '篩選').click()
  await page.getByLabel('開始日期').fill('2026-06-18')
  await page.getByLabel('結束日期').fill('2026-06-18')
  await page.getByRole('combobox',{name:'類型', exact:true}).selectOption('Expense')
  await page.getByLabel('最低金額').fill('101')
  await page.getByLabel('最高金額').fill('112')
  await expect(page.locator('.ledger h2')).toContainText('12 筆')
  await expect(page.locator('.line')).toHaveCount(10)
  await button(page, '下一頁').click()
  await expect(page.locator('.line')).toHaveCount(2)
  const download = page.waitForEvent('download')
  await button(page, '匯出 Excel').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Chi-交易明細-2026-06-18_2026-06-18.xlsx')
  expect((await readFile(await file.path())).subarray(0,2).toString()).toBe('PK')
  await expect(page.locator('#notice')).toHaveText('已匯出 12 筆交易')
  await page.getByLabel('最低金額').fill('200')
  await expect(button(page, '匯出 Excel')).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('最低金額不能大於最高金額')
  await button(page, '重設').click()
  await expect(page.locator('.ledger h2')).toContainText('16 筆')
  await expect(page.getByRole('searchbox')).toHaveValue('')
})

test('更多類別可取消、舊交易類型不明須重新選擇、未來日期可見', async ({ page }) => {
  const {categories,transactions} = await mockApi(page)
  for (const title of ['購物','娛樂','交通']) categories.push({title,categoryId:categories.length+1,categoryType:'Expense'})
  categories.push({title:'舊資料',categoryId:6,categoryType:null})
  transactions.push({...transactions[0],transactionId:4,categoryId:6,categoryName:'舊資料',categoryType:null,description:'未分類的餐費'})
  await openAccount(page)
  await button(page,'交易').click()
  await page.getByLabel('更多類別').selectOption('5')
  await expect(page.locator('.line')).toHaveCount(0)
  await page.getByLabel('更多類別').selectOption('')
  await expect(page.locator('.line')).toHaveCount(3)
  await button(page, '編輯 未分類的餐費').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox')).toHaveValue('')
  await button(dialog,'儲存變更').click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('combobox').selectOption('1')
  await dialog.getByLabel('日期').fill('2026-06-19')
  await button(dialog,'儲存變更').click()
  await expect(page.locator('h1')).toHaveText('自訂期間')
  await expect(page.locator('.line').first()).toContainText('06/19')
})

test('示範帳本不混用登入資料，跨寬度顯示總覽、明細與編輯器', async ({ page }) => {
  const {calls} = await mockApi(page)
  await openAccount(page)
  const count = calls.length
  await page.goto('/Login.html')
  await button(page,'體驗示範帳本').click()
  await expect(page.locator('.big')).toContainText('31,900')
  for (const width of [320,390,640,768,1280]) {
    await page.setViewportSize({width,height:820})
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await fits()
    await page.locator('.category').nth(1).click()
    await button(page,'篩選').click()
    await fits()
    await page.locator('.repeat').first().click()
    await fits()
    await page.keyboard.press('Escape')
    await button(page,'總覽').click()
  }
  await page.reload()
  await expect(page.getByRole('heading', {name:'登入帳本'})).toBeVisible()
  expect(calls).toHaveLength(count)
})
