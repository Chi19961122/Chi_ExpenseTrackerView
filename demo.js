// A self-contained portfolio walkthrough. These rows never leave this tab.
import { moveMonth, localDate } from './ledger.js'

export function demoData() {
  const today = localDate()
  const month = today.slice(0, 7)
  const previous = moveMonth(month, -1)
  const categories = ['居住', '餐飲', '交通', '薪資'].map((title, index) => ({
    categoryId: index + 1, title, categoryType: index === 3 ? 'Income' : 'Expense', icon: '',
  }))
  const sample = [
    [18, '午餐', 2, 160], [18, '悠遊卡加值', 3, 500], [17, '手沖咖啡', 2, 120],
    [16, '接案收入', 4, 3800], [15, '家庭聚餐', 2, 1680], [12, '高鐵來回', 3, 2200],
    [9, '超市採買', 2, 1240], [5, '房租', 1, 12000], [5, '薪水', 4, 48000], [1, '食材採購', 2, 2000],
  ]
  const last = [[16, '生鮮採買', 2, 4720], [13, '高鐵來回', 3, 3000], [5, '房租', 1, 12000], [5, '薪水', 4, 48000]]
  let seq = 0
  const makeRows = (m, rows) => rows.slice().reverse().map(([d, description, categoryId, amount]) => {
    const dd = Math.min(d, Number(today.slice(-2)))
    const category = categories[categoryId - 1]
    return { transactionId: ++seq, categoryId, description, amount, categoryName: category.title,
      categoryType: category.categoryType, createDate: m + '-' + String(dd).padStart(2, '0') }
  })
  return { categories, transactions: [...makeRows(previous, last), ...makeRows(month, sample)] }
}
