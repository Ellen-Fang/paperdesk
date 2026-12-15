# Docker 部署

專案根目錄的 `Dockerfile` 將 FastAPI 與 `frontend/` 包成同一個映像；不需要 Node.js。以下指令都在專案根目錄執行，需先安裝 Docker Engine 或 Docker Desktop（Linux containers），以及 Docker Compose v2。

## 本機啟動

PowerShell：

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
curl.exe -f http://127.0.0.1:8092/api/health
```

Linux/macOS 複製檔案可用 `cp .env.example .env`。若已有 `.env`，直接編輯，避免覆蓋既有金鑰。

開啟 <http://127.0.0.1:8092/frontend/>；API 文件在 `/docs`。本機 HTTP 使用 `COOKIE_SECURE=false`。註冊需要有效的 SMTP 設定，請參考 [驗證信設定](email-setup.md)。`.env.example` 的空密碼只是佔位值。

Compose 的 `env_file` 將 `.env` 注入容器；單靠 Compose 自動讀取 `.env` 供變數替換，並不代表所有值都會進入容器。`PAPERDESK_STORAGE` 在 Compose 中固定為 `/data`。

## 資料與金鑰

`paperdesk_data` named volume 保存 SQLite、PDF 與自動產生的 `.ai-encryption-key`，不會自動匯入主機既有的 `storage/`。容器以 UID 10001 執行。若改用主機目錄掛載，須先讓此使用者可讀寫目錄。

如需沿用既有 `storage/`，先停止原本的後端，啟動一次 Compose 建立 volume，然後執行：

```powershell
docker compose stop app
docker compose cp ./storage/. app:/data/
docker compose run --rm --no-deps --user 0 app chown -R 10001:10001 /data
docker compose start app
```

只在全新的目標 volume 匯入，避免混合兩套資料。若原服務設定了 `AI_ENCRYPTION_KEY`，新環境必須使用相同值；若原服務使用金鑰檔，須連同隱藏檔一起複製。遺失金鑰將無法解密既有 AI 設定。

`.dockerignore` 只允許程式、前端與依賴清單進入建置內容；`.env`、本機資料與紀錄不會被包入映像。`.gitignore` 排除機密與執行資料；既有已追蹤檔案仍需另行處理。

## 日常操作

```powershell
docker compose logs --tail 100 -f app
docker compose up -d --build
docker compose down
```

修改 `.env` 後執行 `docker compose up -d --force-recreate app` 重新建立容器。`down` 保留 named volumes；`down -v` 會刪除資料，勿用於一般更新。

## 備份與還原

為了同時保存一致的資料庫、PDF 與金鑰，停止寫入後再複製完整 `/data`。PowerShell 範例：

```powershell
New-Item -ItemType Directory -Force backups
docker compose stop app
docker compose cp app:/data ./backups/data
docker compose start app
```

每次備份使用新的目的路徑，避免覆蓋或形成巢狀目錄。另將 `.env` 存放於受保護的備份位置；若設定 `AI_ENCRYPTION_KEY`，它也必須保存。備份包含個人文件與金鑰，應限制存取。

還原到全新 volume：先 `docker compose create app`，再 `docker compose cp ./backups/data/. app:/data/`，執行前述 `chown` 指令後 `docker compose up -d app`。先在獨立環境確認能登入、讀取 PDF 與載入 AI 設定，再替換正式資料。

## HTTPS 與限制

對外提供 HTTPS 請接續 [Caddy 部署](caddy.md)。目前只有單一 app 與 SQLite，不提供多主機共用資料或自動備份。帳號尚缺登入速率限制與密碼重設；正式開放註冊前需規劃防濫用措施。

參考：[Compose 環境變數](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/)、[Compose 容器設定](https://docs.docker.com/reference/compose-file/services/)。
