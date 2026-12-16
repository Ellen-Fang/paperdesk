# Caddy HTTPS 與反向代理

## mitc 既有 Caddy

mitc 的 `compose-caddy-1` 已連接 `compose_webnet`，Caddyfile 的 Paperdesk 上游為 `paperdesk-app:8092`。使用以下部署指令，將 app 同時加入專案內部網路和既有代理網路；資料庫只保留於內部網路。

```bash
git pull --ff-only
docker compose -f compose.yaml -f compose.server.yaml up -d --build --wait app
docker exec compose-caddy-1 wget -qO- http://paperdesk-app:8092/api/health
curl -f https://paperdesk.duckdns.org/api/health
```

既有 Caddyfile 不需修改。後續更新需繼續使用這兩個 Compose 檔案，確保 app 重建後仍加入 `compose_webnet`。此模式不使用 `compose.caddy.yaml`，避免和既有 Caddy 搶占連接埠。

若需先恢復現有容器連線，可執行 `docker network connect --alias paperdesk-app compose_webnet paperdesk-app-1`；若已連接則不必重複。此命令只影響現有容器，仍需套用上述 Compose 設定以持久保存。

先完成 [Docker 部署](docker.md)。`compose.caddy.yaml` 在同一個 Compose 網路加入 Caddy，將公開 HTTPS 流量轉送至 `app:8092`；前端與 API 共用網域。PostgreSQL 僅供內部 app 連線，不經過 Caddy，也不發布公開連接埠。

## 網域與連接埠

準備自己可管理的網域，將 A 記錄指向伺服器公開 IPv4；只有可正常連線的 IPv6 才設定 AAAA。防火牆與路由器須允許 TCP 80、443；UDP 443 可供 HTTP/3 使用。80、443 不可被其他服務佔用。

以下範例假設網域為 `paperdesk.example.com`，請替換成實際網域。Caddy 會自動申請與續期憑證，並將 HTTP 導向 HTTPS。伺服器也需能對外連線至憑證服務。

## 設定並啟動

編輯根目錄 `.env`：

```dotenv
PAPERDESK_DOMAIN=paperdesk.example.com
PUBLIC_BASE_URL=https://paperdesk.example.com
COOKIE_SECURE=true
```

`PAPERDESK_DOMAIN` 只填網域，不含協定、路徑或結尾斜線。`PUBLIC_BASE_URL` 用於驗證信連結，必須與使用者開啟的公開網址一致。另填入可用的 SMTP 設定。

```powershell
docker compose -f compose.yaml -f compose.caddy.yaml up -d --build
docker compose -f compose.yaml -f compose.caddy.yaml ps
curl.exe -f https://paperdesk.example.com/api/health
```

開啟 `https://paperdesk.example.com/frontend/`，確認登入 Cookie 具有 Secure 屬性，並實際測試註冊、驗證信、PDF 上傳與讀取。啟用 Secure Cookie 後，請透過 HTTPS 網域登入。

## Caddyfile 與代理行為

根目錄 `Caddyfile`：

```caddyfile
{$PAPERDESK_DOMAIN} {
    encode zstd gzip
    reverse_proxy app:8092
}
```

整站代理保留 `/frontend/`、`/api/` 與 `/docs` 路徑；不要移除 `/api` 前綴。HTTP 上游預設保留公開 Host，符合後端對 Origin 與 Host 的同源檢查，無需改成 `app:8092`。Caddy 不直接掛載或公開資料 volume。

這份設定用於 Caddy 容器；`app` 是 Compose 服務名稱。如果 Caddy 安裝在主機上，上游應改成 `127.0.0.1:8092`，並將站台網域直接寫入主機 Caddyfile，或自行設定其環境變數。

後端僅將 8092 發布於主機 loopback，外部透過 Caddy 存取。Uvicorn 明確停用代理標頭信任；目前應用使用 `PUBLIC_BASE_URL` 產生信件網址，也未以代理提供的客戶端 IP 做存取判斷。日後若加入 IP 速率限制，需另外設計可信代理設定。

## 驗證設定、重新載入與紀錄

```powershell
docker compose -f compose.yaml -f compose.caddy.yaml exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose -f compose.yaml -f compose.caddy.yaml exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose -f compose.yaml -f compose.caddy.yaml logs --tail 100 -f caddy
```

修改 `.env` 的網域後，應重新執行帶兩個 `-f` 的 `up -d`，使 Caddy 與 app 取得新環境變數。後續部署、停止與查詢也使用相同兩個檔案。Caddy 的 `/data` 與 `/config` 各有持久化 volume；保留它們可避免重建時遺失憑證狀態，不要例行執行 `down -v`。

## 常見問題

| 現象 | 檢查方式 |
| --- | --- |
| 憑證申請失敗 | 檢查 DNS、AAAA、TCP 80/443、防火牆、NAT 與 Caddy 紀錄。 |
| 502 | 確認 app 健康狀態與 app 紀錄；容器內的 `localhost` 指向 Caddy 自己，上游應為 `app:8092`。 |
| 登入後無法保持狀態 | 確認使用 HTTPS，且 `COOKIE_SECURE=true`。 |
| API 回傳「請從本站操作」 | 前端與 API 應使用相同網域；檢查是否另有代理改寫 Host。 |
| 驗證信導向本機或舊網域 | 修正 `PUBLIC_BASE_URL` 後重建 app 容器，再寄新信。 |

參考：[Caddy 自動 HTTPS](https://caddyserver.com/docs/automatic-https)、[reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)、[Caddyfile 環境變數](https://caddyserver.com/docs/caddyfile/concepts#environment-variables)。
