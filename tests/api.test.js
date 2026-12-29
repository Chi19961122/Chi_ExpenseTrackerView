import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'sessionStorage', { value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
} });
globalThis.window = new EventTarget();
const { api } = await import('../api.js');

const user = { userId: 1, userName: '測試', email: 'test@example.invalid' };
const credentials = { email: user.email, password: 'mock-password' };
const category = { categoryType: 'Expense', title: '餐飲', icon: '🍽' };
const transaction = { categoryId: 2, amount: 150, description: '午餐', createDate: '2026-01-20' };
function auth(seconds = 3600) {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  const payload = Buffer.from(JSON.stringify({ name: user.userName, exp })).toString('base64url');
  return { user, token: 'header.' + payload + '.signature' };
}

let requests, responses, expired;
window.addEventListener('chi:expired', () => expired++);
beforeEach(() => {
  storage.clear();
  api.logout();
  requests = [];
  responses = [];
  expired = 0;
  globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options });
    const next = responses.shift();
    assert.ok(next, 'Unexpected request: ' + url);
    return typeof next === 'function' ? next(options) : next;
  };
});

async function login(seconds) {
  const response = auth(seconds);
  responses.push(Response.json(response));
  assert.deepEqual(await api.login(credentials), response);
  assert.deepEqual(api.user(), user);
  return response;
}

test('註冊、登入與登出只處理自己的工作階段，重整後可還原登入', async () => {
  storage.set('other', 'keep');
  responses.push(Response.json(user, { status: 201 }));
  const params = { ...credentials, userName: user.userName };
  assert.deepEqual(await api.register(params), user);
  assert.equal(api.user(), null);
  await login();
  assert.ok(requests[0].url.endsWith('/api/auth/register'));
  assert.ok(requests[1].url.endsWith('/api/auth/login'));
  assert.deepEqual(JSON.parse(requests[0].body), params);
  assert.deepEqual(JSON.parse(requests[1].body), credentials);
  assert.equal(requests[1].headers.Authorization, undefined);
  assert.ok(![...storage.values()].join('').includes(credentials.password));
  const reloaded = await import('../api.js?reloaded');
  assert.deepEqual(reloaded.api.user(), user);
  api.logout();
  assert.equal(api.user(), null);
  assert.deepEqual([...storage], [['other', 'keep']]);
  assert.equal(expired, 0);
});

test('交易與類別使用 REST 路由、JWT 與原始回傳值', async () => {
  const { token } = await login();
  for (const [name, path, body] of [
    ['Transaction', 'transactions', transaction], ['Category', 'categories', category],
  ]) {
    responses.push(Response.json([body]), Response.json(body, { status: 201 }),
      Response.json(body), new Response(null, { status: 204 }));
    const plural = name === 'Category' ? 'Categories' : 'Transactions';
    assert.deepEqual(await api['list' + plural](), [body]);
    assert.deepEqual(await api['create' + name](body), body);
    assert.deepEqual(await api['update' + name](7, body), body);
    await api['delete' + name](7);
    const calls = requests.slice(-4);
    assert.deepEqual(calls.map(c => [c.method, c.url.split('/api/')[1]]), [
      ['GET', path], ['POST', path], ['PUT', path + '/7'], ['DELETE', path + '/7'],
    ]);
    for (const call of calls) assert.equal(call.headers.Authorization, 'Bearer ' + token);
    assert.deepEqual(JSON.parse(calls[1].body), body);
    assert.deepEqual(JSON.parse(calls[2].body), body);
  }
});

test('快到期的並行請求共用一次換發，新增交易只送一次', async () => {
  const old = await login(45);
  const next = auth();
  responses.push(Response.json(next), Response.json(transaction), Response.json([]));
  await Promise.all([api.createTransaction(transaction), api.listCategories()]);
  assert.deepEqual(requests.slice(1).map(c => c.url.split('/api/')[1]),
    ['auth/refresh', 'transactions', 'categories']);
  assert.equal(requests[1].headers.Authorization, 'Bearer ' + old.token);
  assert.equal(requests[1].method, 'POST');
  for (const call of requests.slice(2)) assert.equal(call.headers.Authorization, 'Bearer ' + next.token);
});

test('過期後不送出交易，亦不嘗試用失效的 JWT 換發', async t => {
  await login(30);
  const later = Date.now() + 60000;
  t.mock.method(Date, 'now', () => later);
  await assert.rejects(api.createTransaction(transaction), { status: 401 });
  assert.equal(api.user(), null);
  assert.equal(storage.size, 0);
  assert.equal(expired, 1);
  assert.equal(requests.length, 1);
});

test('登入 401 不觸發逾期，已登入的 401 清除狀態且不重送', async () => {
  responses.push(new Response(null, { status: 401 }));
  await assert.rejects(api.login(credentials), { status: 401, message: /帳號或密碼/ });
  assert.equal(expired, 0);
  await login();
  responses.push(new Response('Unauthorized', { status: 401 }));
  await assert.rejects(api.createTransaction(transaction), { status: 401 });
  assert.equal(expired, 1);
  assert.equal(storage.size, 0);
  assert.equal(requests.length, 3);
});

test('並行換發遭拒只通知一次，兩個原始請求都不送出', async () => {
  await login(35);
  responses.push(new Response(null, { status: 401 }));
  await Promise.all([api.listCategories(), api.createTransaction(transaction)]
    .map(promise => assert.rejects(promise, { status: 401 })));
  assert.equal(requests.length, 2);
  assert.equal(expired, 1);
  assert.equal(api.user(), null);
});

test('登出後才完成的換發不可恢復舊工作階段或送出交易', async () => {
  await login(30);
  const pending = Promise.withResolvers();
  responses.push(pending.promise);
  const saving = api.createTransaction(transaction);
  api.logout();
  pending.resolve(Response.json(auth()));
  await assert.rejects(saving);
  assert.equal(api.user(), null);
  assert.equal(storage.size, 0);
  assert.equal(requests.length, 2);
});

test('舊請求的 401 不影響新登入', async () => {
  await login();
  const pending = Promise.withResolvers();
  responses.push(pending.promise);
  const stale = api.listTransactions();
  api.logout();
  await login();
  pending.resolve(new Response(null, { status: 401 }));
  await assert.rejects(stale);
  assert.deepEqual(api.user(), user);
  assert.equal(expired, 0);
});

test('轉換 .NET 的欄位驗證，避免曝露 HTML 錯誤頁', async () => {
  await login();
  const message = '金額必須大於 0';
  responses.push(Response.json({ errors: { Amount: [message] } }, { status: 400 }),
    new Response('<html>Maintenance</html>', { status: 503 }), new Response('invalid'));
  await assert.rejects(api.createTransaction(transaction), {
    status: 400, message, errors: { amount: [message] }, fields: { amount: message },
  });
  await assert.rejects(api.listCategories(), { status: 503, message: /服務|伺服器/ });
  await assert.rejects(api.listTransactions(), { message: /格式/ });
});

test('逾時中止送出，不自動重試', async t => {
  await login();
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  responses.push(({ signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  await assert.rejects(api.createCategory(category), { status: 0, message: /逾時/ });
  assert.equal(requests.length, 2);
});
