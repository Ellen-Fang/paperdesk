# PostgreSQL 與 SQLite 搬移

Paperdesk 現在使用 PostgreSQL 17。帳號、工作階段、驗證 token、論文資訊、筆記、註記與加密 AI 設定存入資料庫；PDF 和預設加密金鑰檔仍在 `PAPERDESK_STORAGE`，不存入資料庫。

## 連線與版本管理

`DATABASE_URL` 是必要設定，使用 `postgresql://使用者:密碼@主機:連接埠/資料庫`。有特殊字元的帳密需要 URL 編碼；內建 Compose 使用十六進位密碼可避免編碼問題。外部代管資料庫請依供應商要求設定 TLS（例如 URL 加上 `?sslmode=verify-full` 與相應憑證設定）。

以 Psycopg 3 的連線池處理連線，每個程序最多 `DB_POOL_MAX_SIZE` 條（預設 10）。交易在成功時提交、錯誤時回滾。多個 app 程序的連線上限會相加，應配合資料庫容量設定。

`app/db/migrations/` 保存依檔名排序的 SQL migration；`schema_migrations` 記錄已套用版本與 SHA-256。啟動時在交易與 PostgreSQL advisory lock 內套用；並行啟動不會重複建表。已套用檔案不得修改，新增變更請加入下一個編號的 `.sql`。版本較新或 checksum 不符時拒絕啟動。也可以先獨立執行：

```powershell
python -m app.db.session
```

目前採向前 migration，沒有自動降版。正式更新先備份，失敗時依備份及相容程式版本還原。

## 將舊 SQLite 搬到 PostgreSQL

搬移前停止舊版服務，備份整個 `storage/` 與 `.env`。來源目錄必須包含 `paperdesk.sqlite`、`papers/` 與原加密金鑰檔（若使用檔案金鑰）。若原本設定 `AI_ENCRYPTION_KEY`，新環境必須保留相同值。

匯入工具只讀來源，且僅接受空的目標資料庫；不覆蓋、不合併。保留密碼雜湊、token、PDF ID、筆記、註記、毫秒閱讀時間與舊書庫順序。舊版缺少 `verified` 時預設未驗證，缺少 `notes_html` 時預設空字串。

### Docker 搬移（建議）

依 [Docker 文件](docker.md) 填好 `.env` 的 PostgreSQL 密碼與郵件設定後，在 PowerShell 執行：

```powershell
docker compose build app
docker compose up -d db
docker compose run --rm --volume "${PWD}/storage:/legacy-storage:ro" app python -m app.db.import_sqlite --source-storage /legacy-storage --target-storage /data
docker compose up -d app
```

來源 `storage/` 只讀掛載；工具將資料列匯入 PostgreSQL，並將 PDF 與金鑰複製至 app 的持久化 volume。舊版已在 Docker volume 裡的資料，也可直接使用原 `/data`：

```powershell
docker compose run --rm app python -m app.db.import_sqlite --source-storage /data --target-storage /data
```

同一目錄不重複複製檔案，原 SQLite 會保留。啟動新 app 前先確認匯入命令成功；不要同時運行舊 app 與匯入程序。

### 直接用 Python 搬移

設定 `DATABASE_URL` 並啟動 PostgreSQL 後：

```powershell
python -m app.db.import_sqlite --source-storage ./storage --target-storage ./storage
```

如果缺 PDF、金鑰不能解密、目標檔案內容衝突或資料列匯入失敗，工具會回滾資料庫並移除此次新建立的檔案；既有來源和目標檔案保持原狀。來源有加密 AI 設定時會先檢查解密能力。中斷電源等程序無法處理的事故仍需用備份恢復。

## 搬移驗收

確認匯入數量、用原帳號密碼登入、檢查書庫與筆記、開啟 PDF、檢查收藏與註記，並確認能沿用原 AI 設定。只在驗收與備份都完成後，才自行決定何時封存舊 SQLite；工具不會刪除它。

## 測試

建議使用 `compose.test.yaml` 執行完整測試。直接執行 unittest 時，必須明確設定 `TEST_DATABASE_URL` 指向專用測試資料庫；測試會建立隨機 schema 並在結束時刪除，需要建立 schema 權限。不要指向正式資料庫。

```powershell
$env:TEST_DATABASE_URL='postgresql://paperdesk:測試密碼@127.0.0.1:5433/paperdesk_test'
python -m unittest discover -s app/tests -v
```

測試涵蓋實際 PostgreSQL 交易回滾、migration 重入、並行驗證連結、SQLite 資料／PDF／金鑰匯入、衝突保護與失敗回滾，以及原帳號與 AI 隔離流程。
