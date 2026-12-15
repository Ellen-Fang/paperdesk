# Resend 驗證信設定

1. 到 https://resend.com 建立帳號。
2. 建立具寄信權限的 API Key，僅在本機 .env 的 SMTP_PASSWORD 填入。
3. 參照 根目錄的 .env.example，把 SMTP_HOST、SMTP_PORT、SMTP_USERNAME 與 SMTP_FROM 更新至根目錄 .env。
4. 測試寄件者 onboarding@resend.dev 僅能寄至 Resend 帳號自己的信箱。對其他使用者寄信前，需在 Domains 驗證自己可管理 DNS 的網域，並使用該網域的寄件地址。
5. 重新啟動後端，透過註冊或重新寄送驗證信測試。

PUBLIC_BASE_URL 必須是收件者可存取的平台網址；127.0.0.1 只適合同一台電腦測試。正式部署改成 HTTPS 公開網址並啟用 COOKIE_SECURE。

不需 Gmail 應用程式密碼。現有 SMTP 寄信程式可直接使用 Resend 的 STARTTLS 587。

