import assert from "node:assert/strict";
import test from "node:test";
import writeExcelFile from "write-excel-file/browser";
import { transactionSheet } from "../excel.js";

const sample = {
  createDate: "2024-02-29T23:30:00-07:00",
  categoryType: "Expense",
  categoryName: "餐飲",
  amount: 1234.56,
  description: "晚餐",
};

test("匯出全部傳入明細，保留順序、原帳務日期與可加總的收支金額", () => {
  const rows = Array.from({ length: 27 }, (_, i) => ({ ...sample, description: String(i) }));
  rows[1].categoryType = "expenses";
  rows[1].amount = -99;
  rows[2].categoryType = "income";
  rows[2].amount = -500;
  rows[3].categoryType = null;
  rows[3].amount = -12;

  const [header, ...data] = transactionSheet(rows).data;
  assert.equal(header.length, 5);
  assert.deepEqual(data.map(row => row[4].value), rows.map(row => row.description));
  assert.equal(data[0][0].value.toISOString(), "2024-02-29T00:00:00.000Z");
  assert.deepEqual(data.slice(0, 4).map(row => [row[1].value, row[3].value]), [
    ["支出", -1234.56], ["支出", -99], ["收入", 500], ["未分類", -12],
  ]);
  assert.equal(data[0][3].type, Number);
  assert.equal(rows[0].amount, 1234.56);
});

test("類別和備註以文字儲存，公式符號、換行與空白不會被改寫", () => {
  for (const text of ["=1+2", "+123", "-4", "@SUM(A1)", "  <中文>&\n🍵  "]) {
    const row = transactionSheet([{ ...sample, categoryName: text, description: text }]).data[1];
    for (const cell of [row[2], row[4]]) {
      assert.equal(cell.value, text);
      assert.equal(cell.type, String);
      assert.equal(cell.formula, undefined);
    }
  }
});

test("瀏覽器匯出套件能以實際工作表產生 XLSX", async () => {
  const sheet = transactionSheet([sample, { ...sample, description: null }]);
  const file = await writeExcelFile([sheet]).toArrayBuffer();
  assert.deepEqual([...new Uint8Array(file).slice(0, 4)], [0x50, 0x4b, 3, 4]);
});
