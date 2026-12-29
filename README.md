# Chi.ExpenseTracker

[開啟作品集](https://chi-expense-tracker.pingchi-f.chatgpt.site/) · [直接查看交易](https://chi-expense-tracker.pingchi-f.chatgpt.site/#transaction)

公開版免登入，使用虛構資料。可以試記交易、調整類別、查帳、匯出 Excel。操作只保留在目前分頁，重整就會還原。請勿輸入真實帳務資料。

個人記帳前端。總覽用石墨黑灰的結餘卡、分類差額和最近交易，交易頁則把同一份資料排成連續明細。點分類列或比例條，能直接查看該月的對應交易。

[原有 ASP.NET Core 後端](https://github.com/Chi19961122/Chi_ExpenseTracker/tree/75882cb084d7d98c994eb29eaee90c8fcf258a90) 負責使用者驗證、權限、交易和類別。這個儲存庫只處理畫面、API 呼叫、統計與匯出。沒有資料庫結構變更。

## 本機執行

使用 Node.js 22.12 以上。安裝後可以在登入頁選「體驗示範帳本」，試用期間只修改分頁記憶體中的範例資料。重新整理會清除試用變更。

```sh
npm ci
npm run dev
```

開啟 [本機前端](http://localhost:5173/)。要連接本機後端，在本目錄建立 `.env.local`，填入含 `/api` 的 API 根網址，再重啟前端。

```dotenv
VITE_API_BASE_URL=https://localhost:7291/api
```

網址需與後端的啟動設定一致。本機 HTTPS 需信任開發憑證。未設定時使用同源的 `/api`。若前後端分開部署，請將 `VITE_API_BASE_URL` 指向新版 API 並確認前端來源已列入後端 `Cors:AllowedOrigins`。所有 `VITE_*` 值都會出現在瀏覽器端，請勿放入密碼、金鑰或連線字串。

## 操作

- **記帳**　新帳號可由「記一筆」先建立第一個類別。其他類別可從右上角帳本選單管理。點交易列可編輯或刪除。右側的「再記一筆」複製類別、金額和說明，日期改成今天，確認後才新增。
- **比較**　當月從第一天計算至今日，與上月相同天數比較，遇到較短月份就比到上月底。已結束的月份比較完整月份。圖表只列選定期間有支出的分類。
- **查帳**　交易頁支援類別、說明關鍵字、日期、收支類型和金額交集篩選。清空開始和結束日期可跨所有月份查詢。篩選後的結餘與 Excel 均取所有符合的交易，包含其他分頁。
- **相容性**　舊版的負數支出和 `expenses` 可繼續讀取。新版寫入正數金額，以類別區別收支。日期保留原帳務日，合計以整數分計算。類型不明的交易會提示且不計入結餘。
- **試用**　執行 `npm run build:demo` 可產生單一檔案 `dist-demo/Chi.ExpenseTracker.html`。這份展示檔內含範例帳本、樣式和 Excel 功能，停用網路連線，不需真實帳密。

## 程式結構

| 模組 | 用途 |
| --- | --- |
| app.js、ui.js、style.css | 頁面切換、共用狀態、元件及響應式版面 |
| api.js、sessionManager.js、auth.js | 登入、註冊、請求錯誤、權杖更新與分頁工作階段 |
| Index.js、Transaction.js、Category.js、editor.js | 總覽、交易、類別、輸入與確認對話框 |
| ledger.js、excel.js | 純函式統計、查詢與按需載入的 .xlsx 匯出 |
| demo.js | 與 API 帳本分離的示範資料 |

JavaScript 模組搭配 lit-html，動態文字以文字節點呈現。Vite 打包靜態檔案，使用 Lucide 圖示與 write-excel-file。原 `Report.html` 入口會顯示可篩選與匯出的交易明細。

### API 約定

- `POST /api/auth/register` 建立帳號，`POST /api/auth/login` 取得 `{ token, user }`。JWT 僅存於 sessionStorage。剩餘效期五分鐘內的下一筆受保護請求，先以有效權杖呼叫 `POST /api/auth/refresh`。過期時要求重新登入，不自動重送寫入。
- 對 `/api/categories` 和 `/api/transactions` 使用 GET、POST，對 `/{id}` 使用 PUT、DELETE。前端不傳 userId。交易只送 categoryId、amount、createDate、description。
- 目前後端依登入者回傳全部交易，前端在分頁記憶體內完成統計、排序和篩選。資料量增加時，首次載入和查詢成本也會增加。

## 驗證與建置

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run preview
```

已有 Chromium 時可改設環境變數 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向執行檔。瀏覽器測試使用本機攔截的範例 API。瀏覽器測試也會先建置作品集，驗證訪客操作時沒有額外的網路請求。

## 發布方式

| 指令 | 產物 | 使用方式 |
| --- | --- | --- |
| `npm run build:portfolio` | `dist-portfolio/index.html` | ChatGPT Sites 公開作品集。單檔內含虛構帳本，雜湊網址支援重新整理。 |
| `npm run build:demo` | `dist-demo/Chi.ExpenseTracker.html` | 下載後直接以瀏覽器開啟。 |
| `npm run build` | `dist/` | 連接 ASP.NET Core 的完整前端，變更 API 網址後要重新建置。 |

作品集的建置流程排除登入工作階段與 API 用戶端，並透過 `connect-src 'none'` 禁止頁面連線。更新時只將 `dist-portfolio/index.html` 放入 Sites 專案的 `dist/`，保留站台識別和存取設定，再發布新版本。GitHub 的推送不會自動更新 Sites。

舊的 Azure Static Web Apps 工作流程已改成手動觸發，需要指定 API 網址。Netlify 設定會略過 Git 自動建置，避免同步覆蓋舊站。
