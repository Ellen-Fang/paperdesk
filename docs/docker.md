# Docker 部署

`Dockerfile` 將 FastAPI 與前端包成同一映像，不需要 Node.js。`compose.yaml` 另外啟動 PostgreSQL 17；需 Docker Engine／Docker Desktop（Linux containers）及 Compose v2。以下指令都在專案根目錄執行。

## 第一次啟動

```powershell
Copy-Item .env.example .env
```

已有 `.env` 時直接編輯。Linux/macOS 複製檔案可用 `cp .env.example .env`。

將 `POSTGRES_PASSWORD` 換成隨機十六進位密碼，例如用 `python -c "import secrets; print(secrets.token_hex(32))"` 產生，再把 `.env` 內 `DATABASE_URL` 的密碼改成相同值。Compose 會使用內部 `db` 位址覆寫 app 的 `DATABASE_URL`；`.env` 的 localhost 位址供直接執行 Python 時使用。範本密碼只供佔位，不應直接用於正式環境。另填入 SMTP 設定，見 [驗證信設定](email-setup.md)。

```powershell
docker compose up -d --build
docker compose ps
curl.exe -f http://127.0.0.1:8092/api/health
```

開啟 <http://127.0.0.1:8092/frontend/>；API 文件在 `/docs`。本機 HTTP 使用 `COOKIE_SECURE=false`。健康檢查同時確認資料庫可連線。

若有舊版 SQLite 資料，請先依 [資料庫搬移](database.md) 匯入，再啟動 app。

## 資料與金鑰

| Volume | 內容 |
| --- | --- |
| `paperdesk_data` | PDF 與自動產生的 `.ai-encryption-key`。 |
| `postgres_data` | PostgreSQL 資料目錄：帳號、論文資訊、筆記、註記與加密後的 AI 設定。 |

主機既有 `storage/` 不會自動匯入。app 以 UID 10001 執行；改用主機目錄掛載時需提供讀寫權限。PostgreSQL 預設不發布主機連接埠。直接用 Python 開發時，可透過 `docker compose -f compose.yaml -f compose.dev.yaml up -d db`，僅將資料庫發布到 `127.0.0.1:5433`。

`AI_ENCRYPTION_KEY` 若有設定，必須在更新與還原時維持相同值；未設定則保存 volume 裡的金鑰檔。遺失金鑰會使既有 AI 設定無法解密。

`.dockerignore` 排除 `.env`、本機資料與測試；`.gitignore` 排除機密、備份與執行資料。

## 更新與停止

```powershell
docker compose logs --tail 100 -f app db
docker compose up -d --build
docker compose down
```

啟動 app 時會自動套用版本化 SQL migrations，失敗時 app 不會開始服務。更新前先備份；升級後不能任意切回較舊的程式版本。修改 `.env` 後執行 `docker compose up -d --force-recreate app`。

`down` 保留 volumes；`down -v` 會刪除資料，勿用於一般更新。`POSTGRES_PASSWORD` 僅在空 volume 第一次初始化時建立資料庫密碼；之後只改 `.env` 不會修改資料庫內的密碼，變更時需同步使用 PostgreSQL 的角色管理程序。

## 備份

停止 app 寫入，同時備份資料庫及檔案。每次使用新的備份資料夾，PowerShell 範例：

```powershell
New-Item -ItemType Directory backups/2026-12-15
docker compose stop app
docker compose exec db pg_dump -U paperdesk -d paperdesk -Fc -f /tmp/paperdesk.dump
docker compose cp db:/tmp/paperdesk.dump ./backups/2026-12-15/paperdesk.dump
docker compose cp app:/data ./backups/2026-12-15/data
docker compose start app
```

確認前述步驟成功後才視為完成備份；失敗時檢查錯誤並恢復 app。另將 `.env` 存放於受保護的位置。備份包含個人文件及金鑰，應限制存取。不要在 PostgreSQL 運作時直接複製其資料目錄當作一般檔案備份。

## 還原

先在獨立環境、全新的 volumes 測試還原。使用與備份相容的 PostgreSQL 主版本及程式版本，不要將兩套資料混合：

```powershell
docker compose up -d db
docker compose cp ./backups/2026-12-15/paperdesk.dump db:/tmp/paperdesk.dump
docker compose exec db pg_restore -U paperdesk -d paperdesk --no-owner --no-privileges --exit-on-error --single-transaction /tmp/paperdesk.dump
docker compose create app
docker compose cp ./backups/2026-12-15/data/. app:/data/
docker compose run --rm --no-deps --user 0 app chown -R 10001:10001 /data
docker compose up -d app
```

先確認能登入、讀取 PDF 與使用原 AI 設定，再切換正式服務。若備份使用環境變數提供加密金鑰，須恢復原值。

## 測試與 HTTPS

獨立 PostgreSQL 整合測試：

```powershell
docker compose -f compose.test.yaml up --build --abort-on-container-exit --exit-code-from tests
docker compose -f compose.test.yaml down
```

測試資料庫使用 tmpfs，沒有發布連接埠、不讀正式 `.env`，移除容器後不保留測試資料。

對外提供 HTTPS 請接續 [Caddy 部署](caddy.md)。PDF 仍在單一主機 volume；若要多主機部署，還需要共享物件儲存。資料庫連線池不能取代書庫分頁、容量限制與備份規劃。

參考：[Compose 環境變數](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/)、[PostgreSQL 官方映像](https://hub.docker.com/_/postgres)。
