# Paperdesk 論文小工具

Paperdesk 是以繁體中文介面閱讀 PDF、整理研究筆記與詢問 AI 的網頁工具。FastAPI 同時提供前端與 API，個人書庫、PDF、筆記與註記保存於伺服器的 PostgreSQL 與檔案儲存空間。

## 功能

- 帳號註冊、電子郵件驗證、設定密碼、登入與登出。
- 上傳 PDF（每份最多 30 MB）、搜尋書庫、專案資料夾分類與閱讀進度保存。
- PDF 分頁與縮放、選取文字、重點標記與文字註解，適合電腦閱讀操作。
- 富文字筆記、自動儲存與 Markdown 匯出。
- 使用自己的 OpenAI、Google Gemini 或 Anthropic API 金鑰，載入模型清單並針對選取段落提問。

AI 金鑰經加密保存；可選擇整篇論文文字問答／摘要，或只針對選取片段深入提問。按下提問才會將對應文字送到所選供應商；長篇會分段整理，不會傳送 PDF 檔案或圖表影像。連線測試與問答可能產生 API 費用，依供應商帳號計費。Notion 尚未串接。

## 本機啟動

建議使用 Python 3.12，於專案根目錄執行：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
docker compose -f compose.yaml -f compose.dev.yaml up -d db
python -m uvicorn app.main:app --host 127.0.0.1 --port 8092
```

若已有 `.env`，請直接編輯，避免覆蓋設定。macOS/Linux 啟用虛擬環境使用 `source .venv/bin/activate`，複製設定使用 `cp .env.example .env`。

開啟 <http://127.0.0.1:8092/frontend/>。API 文件位於 <http://127.0.0.1:8092/docs>，健康檢查位於 `/api/health`。安裝依賴後，Windows 也可用 `./scripts/start.ps1` 啟動。

### 註冊與環境變數

先設定 PostgreSQL：將 `.env` 的 `POSTGRES_PASSWORD` 改為隨機十六進位密碼，並同步更新 `DATABASE_URL` 的密碼。以上本機啟動方式使用 Docker 提供 PostgreSQL，Python 執行後端；也可連接自行管理的 PostgreSQL。

註冊需要能寄送驗證信的 SMTP 服務。填好 `.env` 後重新啟動；使用者先提供名稱與電子郵件，開啟驗證連結後才設定密碼並登入。Resend 設定請見 [驗證信說明](docs/email-setup.md)。

| 變數 | 用途 |
| --- | --- |
| `SMTP_HOST`、`SMTP_PORT` | SMTP 主機與 STARTTLS 連接埠，預設 587。 |
| `SMTP_FROM` | 寄件地址，須符合寄件服務的網域驗證規定。 |
| `SMTP_USERNAME`、`SMTP_PASSWORD` | SMTP 帳號與密碼／API 金鑰。 |
| `PUBLIC_BASE_URL` | 驗證信使用的網站網址，本機為 `http://127.0.0.1:8092`。 |
| `COOKIE_SECURE` | 本機 HTTP 設 `false`，正式 HTTPS 設 `true`。 |
| `PAPERDESK_STORAGE` | 本機預設為專案內 `storage/`；Compose 固定使用 `/data`。 |
| `AI_ENCRYPTION_KEY` | 選填 Fernet 金鑰；未設定會在儲存目錄產生 `.ai-encryption-key`。 |
| `DATABASE_URL` | 必填，PostgreSQL 連線網址。Compose 自動改用內部 db 主機。 |
| `POSTGRES_PASSWORD` | Compose 初始化 PostgreSQL 使用的密碼。 |
| `DB_POOL_MAX_SIZE` | 每個後端程序的最大資料庫連線數，預設 10。 |
| `PAPERDESK_DOMAIN` | Caddy 部署的公開網域，不含協定或路徑。 |

`.env` 會在啟動時載入，已存在的環境變數優先。不要將真實金鑰或個人資料提交至 Git。

## Docker 與 HTTPS 部署

```powershell
Copy-Item .env.example .env
docker compose up -d --build
```

先設定 `.env` 的 PostgreSQL 密碼與 SMTP。Compose 會啟動 app 與 PostgreSQL，資料庫不對外公開連接埠。本機容器服務同樣位於 <http://127.0.0.1:8092/frontend/>。

- [Docker 文件](docs/docker.md)：映像建置、資料持久化、既有資料匯入、更新與備份。
- [Caddy 文件](docs/caddy.md)：網域、公開 HTTPS、反向代理與故障排查。

## 資料與安全

帳號、筆記與註記放在 PostgreSQL；本機 PDF 與金鑰放在 `storage/`。Docker 分別使用 `postgres_data` 與 `paperdesk_data` volumes。備份須包含 PostgreSQL dump、PDF 與 AI 加密金鑰；若透過環境變數提供金鑰，也須另外保存。金鑰遺失會使既有 AI 設定無法解密。

後端檢查論文擁有者，密碼使用 scrypt 雜湊，登入使用 HttpOnly、SameSite=Strict Cookie。正式部署應啟用 HTTPS、限制資料存取並定期備份。尚未實作密碼重設與登入速率限制。上傳只檢查 PDF 檔頭與大小；掃描文件未提供 OCR，可能無法選取文字。

## 測試

目前使用 Python 內建的 `unittest`，未加入 pytest 依賴：

```powershell
docker compose -f compose.test.yaml up --build --abort-on-container-exit --exit-code-from tests
docker compose -f compose.test.yaml down
```

測試涵蓋註冊與驗證、工作階段、帳號資料隔離、PDF 與筆記儲存，以及 AI 金鑰加密與設定隔離。測試使用獨立的真實 PostgreSQL 容器並模擬寄信及 AI 回應，不會實際寄信或呼叫付費模型；不包含瀏覽器介面與真實 HTTPS 部署驗證。

## 專案結構

```text
app/                 FastAPI 路由、資料庫、模型、服務與測試
frontend/            網頁介面、PDF 閱讀器與本地第三方套件
scripts/             本機啟動腳本
docs/                後端、AI、郵件與部署說明
Dockerfile           Python 應用映像
compose.yaml         本機容器與持久化資料
compose.caddy.yaml   HTTPS 代理服務
compose.dev.yaml     本機開發資料庫連接埠
compose.test.yaml    獨立 PostgreSQL 整合測試
Caddyfile            Caddy 網站設定
.env.example         不含機密的環境設定範本
```

舊 SQLite 資料請依 [資料庫搬移文件](docs/database.md) 匯入；工具保留來源資料，並檢查 PDF 與加密金鑰。

進一步閱讀：[後端說明](docs/backend.md)、[AI 串接](docs/ai.md)。第三方前端套件的授權檔保留於各自的 `frontend/vendor/` 目錄。
