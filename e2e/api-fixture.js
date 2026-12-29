export async function mockApi(page, { empty = false } = {}) {
  // 以測試瀏覽器的時區和時鐘為準，避免跨時區執行時落在不同月份。
  const [today, previous] = await page.evaluate(() => {
    const date = new Date()
    const local = () => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    const day = local()
    date.setMonth(date.getMonth() - 1, 1)
    return [day, local()]
  })
  const calls = []
  const categories = empty ? [] : [
    { categoryId: 1, title: '餐飲', categoryType: 'expenses', icon: '' },
    { categoryId: 2, title: '薪資', categoryType: 'Income', icon: '' },
  ]
  const categoryInfo = category => ({ categoryName: category.title, categoryType: category.categoryType })
  const transactions = empty ? [] : [
    [3, 1, -160, '午餐', today], [2, 2, 20000, '六月薪資', today], [1, 1, -120, '上月餐費', previous],
  ].map(([transactionId, categoryId, amount, description, createDate]) => ({
    transactionId, categoryId, amount, description, createDate, ...categoryInfo(categories[categoryId - 1]),
  }))
  const user = { userId: 1, userName: '測試者', role: 'User' }
  let token, serial = 0, nextTransaction = transactions.length + 1, nextCategory = categories.length + 1

  await page.route('**/api/**', async route => {
    const request = route.request()
    const method = request.method()
    const { pathname: path, searchParams } = new URL(request.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' }
    const reply = (status, json) => route.fulfill({ status, headers, json })
    if (method === 'OPTIONS') return reply(204)
    const body = request.postData() ? request.postDataJSON() : null
    const authorization = request.headers().authorization ?? null
    calls.push({ method, path, body, authorization })
    if ([...searchParams.keys(), ...Object.keys(body ?? {})].some(key => /^userId$/i.test(key))) return reply(400)

    if (method === 'POST' && path === '/api/auth/register') {
      Object.assign(user, { email: body.email, userName: body.userName })
      return reply(201, user)
    }
    const login = method === 'POST' && path === '/api/auth/login'
    if (!login && (!token || authorization !== 'Bearer ' + token)) return reply(401)
    if (login || (method === 'POST' && path === '/api/auth/refresh')) {
      if (login && body.email === 'wrong@example.invalid') return reply(401)
      if (login) user.email = body.email
      const now = await page.evaluate(() => Date.now())
      const payload = { exp: Math.floor(now / 1000) + 3600, jti: ++serial }
      token = 'header.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature'
      return reply(200, { token, user })
    }

    const match = /^\/api\/(categories|transactions)(?:\/(\d+))?$/.exec(path)
    if (!match) return reply(404)
    const isCategory = match[1] === 'categories'
    const rows = isCategory ? categories : transactions
    const key = isCategory ? 'categoryId' : 'transactionId'
    const index = rows.findIndex(row => row[key] === Number(match[2]))
    if (match[2] && index < 0) return reply(404)
    if (method === 'GET') return reply(200, match[2] ? rows[index] : rows)
    if (method === 'DELETE' && match[2]) {
      if (isCategory && transactions.some(row => row.categoryId === rows[index].categoryId)) return reply(409)
      rows.splice(index, 1)
      return reply(204)
    }
    const creating = method === 'POST' && !match[2]
    if (!creating && !(method === 'PUT' && match[2])) return reply(405)
    const row = { ...body }
    if (!isCategory) {
      const category = categories.find(row => row.categoryId === body.categoryId)
      if (!category) return reply(404)
      if (!(body.amount > 0 && body.createDate)) return reply(400)
      Object.assign(row, categoryInfo(category))
    }
    const id = creating ? (isCategory ? nextCategory++ : nextTransaction++) : Number(match[2])
    row[key] = id
    if (isCategory) {
      for (const transaction of transactions) {
        if (transaction.categoryId === id) Object.assign(transaction, categoryInfo(row))
      }
    }
    if (creating) rows.unshift(row)
    else rows[index] = row
    return reply(creating ? 201 : 200, row)
  })
  return { calls, transactions, categories }
}
