# 後端

FastAPI 分層：routers 處理路由、schemas 驗證、db/migrations 定義資料表、crud 整理資料、services 處理密碼與工作階段、db 管理 PostgreSQL 連線池、交易與版本化 migrations。

安裝 `pip install -r requirements.txt`，執行 `python -m uvicorn app.main:app --host 127.0.0.1 --port 8092`。前端和 API 同源，請開啟 http://127.0.0.1:8092/frontend/ 。API 文件位於 /docs。

帳號使用 scrypt 密碼雜湊；工作階段 token 以雜湊存入資料庫，HttpOnly、SameSite=Strict Cookie 保存七天。HTTPS 部署須設定環境變數 COOKIE_SECURE=true。帳號與文件資訊存入 PostgreSQL，PDF 與預設 AI 金鑰位於 storage，不公開掛載。每個論文操作檢查擁有者。

支援註冊、登入、登出、查詢個人帳號、上傳 PDF（30 MB 上限）、讀取個人書庫與 PDF、儲存筆記／註記／收藏／閱讀狀態。上傳檢查 PDF 檔頭，尚未進行完整文件解析。

已支援電子郵件驗證：30 分鐘有效的一次性連結、60 秒重寄間隔、未驗證帳號禁止登入與使用資料 API。舊帳號預設未驗證。設定 SMTP_HOST、SMTP_PORT、SMTP_FROM、SMTP_USERNAME、SMTP_PASSWORD 及 PUBLIC_BASE_URL 環境變數後啟動；啟動時會自動載入專案根目錄 .env，既有環境變數優先。SMTP 使用 STARTTLS，不會將憑證或連結寫入紀錄。未設定寄件服務時註冊回傳暫時不可用。寄送失敗後可使用電子郵件地址重新寄送。

尚未支援密碼重設、登入速率限制、分類管理。對外部署前需補上帳號防濫用與備份；本機啟動預設只綁定 loopback。前端已使用 PDF.js 提供文字層註記、翻頁與閱讀進度保存。

測試與舊資料搬移見 [資料庫文件](database.md)。本機啟動前需設定 DATABASE_URL 並啟動 PostgreSQL。

Notion OAuth 與匯出程式已加入，平台設定與目前限制見 [Notion 文件](notion.md)。尚未完成真實 OAuth 授權驗收。
