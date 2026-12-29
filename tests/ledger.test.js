import assert from "node:assert/strict";
import test from "node:test";
import {
  filterTransactions,
  localDate,
  monthRange,
  moveMonth,
  normalizeType,
  overview,
  summary,
} from "../ledger.js";

function tx(transactionId, createDate, amount, fields = {}) {
  return Object.freeze({
    transactionId,
    categoryId: 1,
    categoryName: "餐飲",
    categoryType: "Expense",
    createDate,
    description: null,
    amount,
    ...fields,
  });
}

test("今天依本地時間，月份進退跨年不受日數影響", () => {
  assert.equal(localDate(new Date(2026, 0, 2, 0, 1)), "2026-01-02");
  assert.equal(localDate(new Date(2026, 8, 9, 23, 59)), "2026-09-09");
  assert.equal(moveMonth("2025-12", 1), "2026-01");
  assert.equal(moveMonth("2026-01", -1), "2025-12");
  assert.equal(moveMonth("2024-02", 1), "2024-03");
});

test("月份範圍涵蓋平年、閏年、世紀例外、月初", () => {
  assert.deepEqual(monthRange("2026-06", "2026-06-01"), {
    from: "2026-06-01", to: "2026-06-01",
  });
  for (const [year, day] of [[2026, 28], [2024, 29], [2100, 28], [2000, 29]]) {
    assert.equal(monthRange(`${year}-02`, `${year}-03-01`).to, `${year}-02-${day}`);
  }
});

test("相容舊版 expenses、income，空白及未定義類型維持未知", () => {
  for (const type of ["Expense", "expenses", " EXPENSES ", "expense"]) {
    assert.equal(normalizeType(type), "Expense");
  }
  for (const type of ["Income", "income", "INCOME"]) {
    assert.equal(normalizeType(type), "Income");
  }
  for (const type of ["", " ", null, undefined, "Transfer"]) {
    assert.equal(normalizeType(type), "Unknown");
  }
});

test("新舊支出符號都以正數列計，未知項目不影響結餘，小數不累積誤差", () => {
  const day = "2026-06-12";
  assert.deepEqual(summary([
    tx(1, day, -0.1, { categoryType: "expenses" }),
    tx(2, day, 0.2),
    tx(3, day, 0.29, { categoryType: "income" }),
    tx(4, day, 300, { categoryType: null }),
    tx(5, day, 100, { categoryType: "transfer" }),
  ]), { income: 0.29, expense: 0.3, balance: -0.01, unknownCount: 2 });
});

test("當月依日曆日截斷、同日依數字 ID 排序，分類按 ID 對照，忽略只在上月出現的類別", () => {
  const travel = { categoryId: 2, categoryName: "交通" };
  const rows = Object.freeze([
    tx(1, "2026-05-18T23:59:59-12:00", -0.4, { categoryType: "expenses", categoryName: "舊名稱" }),
    tx(2, "2026-05-19", 10),
    tx(3, "2026-06-18T23:59:59Z", 0.1),
    tx(4, "2026-06-01T00:15:00+08:00", 0.2),
    tx(5, "2026-06-17", 60, travel),
    tx(6, "2026-06-19", 900),
    tx(7, "2026-05-01", 90, { categoryId: 4 }),
    tx(8, "2026-06-08", 10, { categoryType: "Income" }),
    tx(10, "2026-06-18T01:00:00+08:00", 5, { categoryType: null }),
  ]);
  const result = overview(rows, "2026-06", "2026-06-18");
  assert.deepEqual(result, {
    from: "2026-06-01",
    to: "2026-06-18",
    previousFrom: "2026-05-01",
    previousTo: "2026-05-18",
    income: 10,
    expense: 60.3,
    balance: -50.3,
    unknownCount: 1,
    transactions: [rows[8], rows[2], rows[4], rows[7], rows[3]],
    groups: [
      { ...travel, amount: 60, previous: 0, difference: 60 },
      { categoryId: 1, categoryName: "餐飲", amount: 0.3, previous: 0.4, difference: -0.1 },
    ],
  });
});

test("月底比較截斷較短的上月，完整歷史月比較整個上月，去年十二月亦適用", () => {
  for (const [month, today, expected] of [
    ["2024-03", "2024-03-31", "2024-02-29"],
    ["2026-03", "2026-03-30", "2026-02-28"],
    ["2026-02", "2026-02-28", "2026-01-28"],
    ["2026-02", "2026-03-01", "2026-01-31"],
    ["2026-01", "2026-01-01", "2025-12-01"],
    ["2026-04", "2026-05-04", "2026-03-31"],
  ]) {
    const result = overview([], month, today);
    assert.equal(result.previousTo, expected);
    assert.equal(result.previousFrom, expected.slice(0, 8) + "01");
    assert.deepEqual(result.transactions, []);
    assert.deepEqual(result.groups, []);
    assert.equal(result.balance, 0);
  }
});

const source = Object.freeze([
  tx(1, "2026-06-03", 10, { categoryType: "Income", description: "Coffee" }),
  tx(2, "2026-06-02", 20, { description: "早餐" }),
  tx(10, "2026-06-02", -10, { categoryType: "expenses", description: "Coffee" }),
  tx(4, "2026-06-01", 15, { categoryType: null, categoryId: 2, categoryName: "飲品" }),
  tx(5, "2026-06-03", 20, { description: "COFFEE" }),
]);
const ids = (filters) => filterTransactions(source, filters).map((row) => row.transactionId);

test("多條件採交集，金額、日期雙端點含在內，支出以絕對值篩選", () => {
  assert.deepEqual(ids({
    from: "2026-06-02", to: "2026-06-03", type: "Expense",
    min: "10", max: "20", categoryId: "1", query: " coFFee ",
  }), [5, 10]);
  assert.deepEqual(ids({ min: 20, max: 20 }), [5, 2]);
  assert.deepEqual(ids({ max: 0 }), []);
  assert.deepEqual(ids({ from: "2026-06-02", to: "2026-06-02" }), [10, 2]);
  assert.deepEqual(ids({ from: "2026-06-05", to: "2026-06-02" }), []);
});

test("可找類別及備註，可辨識舊型態與未知交易，空值不限制結果", () => {
  assert.deepEqual(ids({ query: "飲品" }), [4]);
  assert.deepEqual(ids({ query: "早餐" }), [2]);
  assert.deepEqual(ids({ categoryId: 2 }), [4]);
  assert.deepEqual(ids({ type: "Unknown" }), [4]);
  assert.deepEqual(ids({ type: "expenses" }), [5, 10, 2]);
  assert.deepEqual(ids({ type: "income" }), [1]);
  assert.deepEqual(ids({ from: null, to: "", type: "", categoryId: "", min: "", max: " ", query: " " }), [5, 1, 10, 2, 4]);
  assert.deepEqual(ids(), [5, 1, 10, 2, 4]);
});
