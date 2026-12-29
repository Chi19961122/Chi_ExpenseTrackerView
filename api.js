import { clearSession, restoreSession, saveSession } from './sessionManager.js';

const BASE = (import.meta.env?.VITE_API_BASE_URL ||
  'https://chiexpensetrackerservice.azurewebsites.net/api').replace(/\/+$/, '');
const REFRESH_WINDOW = 5 * 60 * 1000;
const TIMEOUT = 30000;
let session = restoreSession();
let loginAttempt;

function apiError(status, message, errors = {}) {
  const fields = Object.fromEntries(Object.entries(errors).map(([key, values]) => [key, values[0]]));
  return Object.assign(new Error(Object.values(fields)[0] || message), { status, errors, fields });
}

function httpError(path, status, data) {
  const errors = {};
  if (status === 400 && data?.errors) {
    for (const [name, values] of Object.entries(data.errors)) {
      // .NET ValidationProblem 的欄位以 PascalCase 回傳。
      const key = name.replace(/^\$\./, '').replace(/^[A-Z]/, c => c.toLowerCase());
      const messages = Array.isArray(values) && values.filter(v => typeof v === 'string' && /[一-鿿]/.test(v));
      if (messages.length) errors[key] = messages;
    }
  }
  if (status === 409 && path === '/auth/register') errors.email = ['電子郵件已被註冊。'];
  const messages = {
    400: '請檢查輸入的資料。',
    401: path === '/auth/login' ? '帳號或密碼錯誤。' : '登入已逾期，請重新登入。',
    403: '沒有權限執行此操作。',
    404: '找不到這筆資料或類別，請重新整理後再試。',
    409: '資料有衝突，請重新整理後再試。',
    429: '操作過於頻繁，請稍後再試。',
  };
  return apiError(status, messages[status] || '服務暫時無法使用，請稍後再試。', errors);
}

async function request(path, method, body, token) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  let response, raw;
  try {
    response = await fetch(BASE + path, {
      method, headers, body: JSON.stringify(body), signal: controller.signal,
      cache: 'no-store', credentials: 'omit', redirect: 'error',
    });
    if (response.status === 204) return;
    if (response.status !== 401) raw = await response.text();
  } catch {
    const reason = controller.signal.aborted ? '連線逾時。' : '無法連線，請檢查網路。';
    const uncertain = token && method !== 'GET' && path !== '/auth/refresh';
    throw apiError(0, reason + (uncertain ? '請先重新整理確認結果，避免重複送出。' : ''));
  } finally {
    clearTimeout(timer);
  }

  let data;
  try {
    data = raw && JSON.parse(raw);
  } catch {
    // 主機或閘道錯誤可能只回傳 HTML，保留原 HTTP 狀態。
  }
  if (!response.ok) throw httpError(path, response.status, data);
  if (!data || typeof data !== 'object') throw apiError(0, '服務回傳格式異常，請稍後再試。');
  return data;
}

function logout() {
  loginAttempt = null;
  session = null;
  clearSession();
}

function expire() {
  logout();
  window.dispatchEvent(new Event('chi:expired'));
}

function currentSession() {
  if (session && session.expiresAt <= Date.now()) expire();
  return session;
}

async function login({ email, password }) {
  const attempt = loginAttempt = Symbol();
  const data = await request('/auth/login', 'POST', { email, password });
  if (attempt !== loginAttempt) throw apiError(0, '已取消這次登入。');
  session = saveSession(data);
  return data;
}

async function refresh(active) {
  const data = await request('/auth/refresh', 'POST', undefined, active.token);
  if (session !== active || active.user.userId !== data.user?.userId) throw httpError('', 401);
  Object.assign(active, saveSession(data));
}

// 只在請求送出前換發。登入狀態改變時捨棄過時回應，絕不重送交易。
async function authorized(path, method = 'GET', body) {
  const active = currentSession();
  if (!active) throw httpError(path, 401);
  let token = active.token;
  try {
    if (active.expiresAt - Date.now() <= REFRESH_WINDOW) {
      active.refreshing ??= refresh(active).finally(() => { active.refreshing = null; });
      await active.refreshing;
      if (active !== currentSession()) throw httpError(path, 401);
      token = active.token;
    }
    const result = await request(path, method, body, token);
    if (active !== session) throw httpError(path, 401);
    return result;
  } catch (error) {
    if (error.status === 401 && active === session && active.token === token) expire();
    throw error;
  }
}

export const api = {
  register: ({ email, userName, password }) => request('/auth/register', 'POST', { email, userName, password }),
  login,
  logout,
  user: () => currentSession()?.user ?? null,

  listTransactions: () => authorized('/transactions'),
  createTransaction: body => authorized('/transactions', 'POST', body),
  updateTransaction: (id, body) => authorized('/transactions/' + id, 'PUT', body),
  deleteTransaction: id => authorized('/transactions/' + id, 'DELETE'),

  listCategories: () => authorized('/categories'),
  createCategory: body => authorized('/categories', 'POST', body),
  updateCategory: (id, body) => authorized('/categories/' + id, 'PUT', body),
  deleteCategory: id => authorized('/categories/' + id, 'DELETE'),
};
