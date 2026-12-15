# 個人 AI 串接

支援 OpenAI Chat Completions、Google Gemini generateContent、Anthropic Messages。使用者選擇供應商並輸入 API 金鑰，載入帳號模型清單後選擇模型。模型 ID 需在供應商帳號可用；平台不自動選擇付費模型。測試會產生一則短請求，成功後才儲存。供應商變更時需重新輸入金鑰。同供應商可留空沿用既有金鑰。

金鑰使用 Fernet 認證加密，資料庫只保存密文，不回傳金鑰。部署建議使用 AI_ENCRYPTION_KEY 環境變數；本機預設自動建立 storage/.ai-encryption-key，需妥善保管並隨資料備份。金鑰遺失將無法解密既有設定。storage 不公開、不提交 Git。正式部署需限制該檔案與資料庫的存取權限，並使用 HTTPS。

API：GET/PUT/DELETE /api/ai/settings；POST /api/ai/models 載入模型；POST /api/ai/ask。所有路由需登入並通過信箱驗證；問答檢查論文擁有者。僅送出引用文字與問題，不傳送 PDF，不保存對話。目前是單輪問答，不含全文搜尋、自訂 API 網址或工具操作。

來源：
- https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create
- https://ai.google.dev/api/generate-content
- https://platform.claude.com/docs/en/api/messages/create

測試使用模擬供應商回應，未使用真實使用者金鑰或產生付費請求。實際模型可用性與費用由供應商決定。

