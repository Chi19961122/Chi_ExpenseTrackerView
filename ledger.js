const pad = (value) => String(value).padStart(2, "0");
const dayOf = (row) => row.createDate.slice(0, 10);
const clean = (value) => String(value ?? "").trim();

// 舊版把支出存成負數，新版一律傳正數。收支方向以類別為準，計算用整數分。
const cents = (row) => Math.round(Math.abs(row.amount) * 100);

export function localDate(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 只有月份進退使用 UTC 日期運算。交易日期直接用原始年月日，不做時區轉換。
function monthDate(month, offset, day) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset, day);
  return date.toISOString().slice(0, 10);
}

export function moveMonth(month, offset) {
  return monthDate(month, offset, 1).slice(0, 7);
}

export function monthRange(month, today = localDate()) {
  return {
    from: `${month}-01`,
    to: month === today.slice(0, 7) ? today : monthDate(month, 1, 0),
  };
}

export function normalizeType(type) {
  switch (clean(type).toLowerCase()) {
    case "income":
      return "Income";
    case "expense":
    case "expenses":
      return "Expense";
    default:
      return "Unknown";
  }
}

export function summary(rows) {
  let income = 0;
  let expense = 0;
  let unknownCount = 0;
  for (const row of rows) {
    const type = normalizeType(row.categoryType);
    if (type === "Income") income += cents(row);
    else if (type === "Expense") expense += cents(row);
    else unknownCount++;
  }
  return {
    income: income / 100,
    expense: expense / 100,
    balance: (income - expense) / 100,
    unknownCount,
  };
}

function newestFirst(a, b) {
  const left = dayOf(a);
  const right = dayOf(b);
  if (left === right) return b.transactionId - a.transactionId;
  return left > right ? -1 : 1;
}

export function filterTransactions(rows, filters = {}) {
  const from = clean(filters.from);
  const to = clean(filters.to);
  const type = clean(filters.type) ? normalizeType(filters.type) : "";
  const category = clean(filters.categoryId);
  const query = clean(filters.query).toLowerCase();
  const min = clean(filters.min) ? Number(filters.min) : -Infinity;
  const max = clean(filters.max) ? Number(filters.max) : Infinity;

  return rows.filter((row) => {
    const day = dayOf(row);
    if ((from && day < from) || (to && day > to)) return false;
    if (type && normalizeType(row.categoryType) !== type) return false;
    if (category && String(row.categoryId) !== category) return false;
    const amount = Math.abs(row.amount);
    if (amount < min || amount > max) return false;
    return !query || clean(row.description).toLowerCase().includes(query)
      || clean(row.categoryName).toLowerCase().includes(query);
  }).sort(newestFirst);
}

export function overview(rows, month, today = localDate()) {
  const { from, to } = monthRange(month, today);
  const previousMonth = moveMonth(month, -1);
  const previousFrom = `${previousMonth}-01`;
  const previousEnd = monthDate(month, 0, 0);
  // 當月只比相同天數，碰到較短的上月就停在月底。已結束的月份一律比整月。
  const sameDay = `${previousMonth}-${today.slice(8, 10)}`;
  const previousTo = month === today.slice(0, 7) && sameDay < previousEnd
    ? sameDay
    : previousEnd;
  const transactions = filterTransactions(rows, { from, to });
  const previous = new Map();
  for (const row of rows) {
    const day = dayOf(row);
    if (day < previousFrom || day > previousTo || normalizeType(row.categoryType) !== "Expense") continue;
    const id = row.categoryId;
    previous.set(id, (previous.get(id) ?? 0) + cents(row));
  }

  const current = new Map();
  for (const row of transactions) {
    if (normalizeType(row.categoryType) !== "Expense") continue;
    const { categoryId, categoryName } = row;
    if (!current.has(categoryId)) {
      current.set(categoryId, { categoryId, categoryName, total: 0 });
    }
    current.get(categoryId).total += cents(row);
  }
  const groups = Array.from(current.values(), ({ categoryId, categoryName, total }) => {
    const prior = previous.get(categoryId) ?? 0;
    return {
      categoryId,
      categoryName,
      amount: total / 100,
      previous: prior / 100,
      difference: (total - prior) / 100,
    };
  }).sort((a, b) => b.amount - a.amount || a.categoryId - b.categoryId);

  return { ...summary(transactions), from, to, previousFrom, previousTo, transactions, groups };
}
