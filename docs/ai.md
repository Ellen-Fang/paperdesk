# 個人 AI 串接

支援 OpenAI Chat Completions、Google Gemini generateContent、Anthropic Messages。使用者選擇供應商並輸入 API 金鑰，載入帳號模型清單後選擇模型。模型 ID 需在供應商帳號可用；平台不自動選擇付費模型。測試會產生一則短請求，成功後才儲存。供應商變更時需重新輸入金鑰。同供應商可留空沿用既有金鑰。

金鑰使用 Fernet 認證加密，資料庫只保存密文，不回傳金鑰。部署建議使用 AI_ENCRYPTION_KEY 環境變數；本機預設自動建立 storage/.ai-encryption-key，需妥善保管並隨資料備份。金鑰遺失將無法解密既有設定。storage 不公開、不提交 Git。正式部署需限制該檔案與資料庫的存取權限，並使用 HTTPS。

API：GET/PUT/DELETE /api/ai/settings；POST /api/ai/models 載入模型；POST /api/ai/ask。所有路由需登入並通過信箱驗證；問答檢查論文擁有者。提供整篇論文與選取片段兩種模式。全文模式由瀏覽器的 PDF.js 擷取每頁文字（最多 24 萬字元），加上頁碼後送到後端。長篇先逐段摘要，再整合回答，所有文字區塊都會處理，可能產生多次 API 用量；不會默默截斷全文。掃描頁／空白頁會顯示未涵蓋範圍，沒有任何可用文字時需先進行 OCR；圖表影像不在分析範圍。片段模式只傳選取原文與問題。兩者都需使用者按下提問才送出資料，不傳送 PDF 檔案，不保存對話。目前是單輪問答，不含自訂 API 網址或工具操作。

來源：
- https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create
- https://ai.google.dev/api/generate-content
- https://platform.claude.com/docs/en/api/messages/create

測試使用模擬供應商回應，未使用真實使用者金鑰或產生付費請求。實際模型可用性與費用由供應商決定。

