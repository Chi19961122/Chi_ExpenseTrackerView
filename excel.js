import writeExcelFile from "write-excel-file/browser";
import { normalizeType } from "./ledger.js";

const columns = [
  ["交易日期", 17],
  ["類型", 12],
  ["類別", 23],
  ["金額（NT$）", 21],
  ["備註", 46],
];
const types = { Expense: "支出", Income: "收入", Unknown: "未分類" };

// 保留原文與前置零，包含以 = 或 + 開頭的內容也只寫入文字儲存格。
function textCell(value) {
  return { type: String, value: value ?? "", format: "@", wrap: true };
}

function transactionCells(row) {
  const type = normalizeType(row.categoryType);
  let amount = Number(row.amount);
  if (type === "Expense") amount = -Math.abs(amount);
  if (type === "Income") amount = Math.abs(amount);

  return [
    { type: Date, value: new Date(row.createDate.slice(0, 10)), format: "yyyy-mm-dd" },
    { value: types[type], align: "center" },
    textCell(row.categoryName),
    {
      type: Number,
      value: amount,
      format: type === "Unknown" ? "#,##0.00" : "+#,##0.00;-#,##0.00;0.00",
      textColor: type === "Income" ? "#037759" : "#202022",
    },
    textCell(row.description),
  ];
}

export function transactionSheet(rows) {
  const header = columns.map(([value]) => ({
    value,
    height: 24,
    alignVertical: "center",
    backgroundColor: "#232426",
    textColor: "#FFFFFF",
    fontWeight: "bold",
  }));
  return {
    sheet: "交易明細",
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
    autoFilter: {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: columns.length },
    },
    data: [header, ...rows.map(transactionCells)],
  };
}

export async function exportTransactions(rows, filename) {
  await writeExcelFile([transactionSheet(rows)]).toFile(filename);
}
