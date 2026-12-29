const SESSION_KEY = 'chi.expense.session';

// exp 只用於決定何時換發，驗證權杖與判斷使用者權限由 API 負責。
function parseSession({ token, user }) {
  if (typeof token !== 'string' || !user?.userId) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const { exp } = JSON.parse(atob(payload));
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) return null;
  return { token, user, expiresAt: exp * 1000 };
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // 瀏覽器可能停用網站儲存空間，仍須完成記憶體內的登出。
  }
}

export function restoreSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = parseSession(JSON.parse(raw));
    if (session) return session;
  } catch {
    // 無法讀取或格式已變更的舊工作階段一律視為未登入。
  }
  clearSession();
  return null;
}

export function saveSession(auth) {
  let session;
  try {
    session = parseSession(auth);
  } catch {
    session = null;
  }
  if (!session) throw Object.assign(new Error('登入資訊無效或已過期，請重新登入。'), { status: 0 });
  try {
    const { token, user } = session;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
  } catch {
    throw Object.assign(new Error('無法保存登入狀態，請允許網站使用瀏覽器儲存空間。'), { status: 0 });
  }
  return session;
}
