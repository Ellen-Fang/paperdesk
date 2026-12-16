# Notion 串接設定

平台管理者在 Notion Developer tools 建立 OAuth connection，允許 Any workspace，啟用讀取與新增內容權限。Redirect URI 填 `https://你的公開網域/api/notion/callback`。

在根目錄 .env 填入 NOTION_CLIENT_ID、NOTION_CLIENT_SECRET、NOTION_REDIRECT_URI，重啟服務。未設定時連接按鈕停用，不需現在申請。正式環境使用 HTTPS，Client Secret 不可放入前端。

使用者授權後，在串接設定載入授權頁面並儲存目的頁面，再從閱讀頁匯出。建立的新頁面包含純文字筆記、引用文字與文字註解，不含 PDF、手寫筆跡或筆記格式；每次匯出建立新頁面，非同步更新。最多 100 區塊，超出時明確提示而不截斷。網路逾時請先至 Notion 確認是否已建立，避免重複匯出。

OAuth state 一次性、10 分鐘有效並綁定使用者與 HttpOnly/SameSite=Lax Cookie，主登入 Cookie 保持 Strict。token 及 refresh token 使用現有 Fernet 密鑰加密。此版授權失效時需重新連接。移除連接會刪除平台憑證，不刪除已匯出頁面；完整撤銷請至 Notion 連接設定操作。

固定 API 版本 2025-09-03。
參考：https://developers.notion.com/guides/authorization/overview 、https://developers.notion.com/reference/post-page
