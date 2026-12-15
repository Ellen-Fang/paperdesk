import os
import smtplib
import ssl
from email.message import EmailMessage
from fastapi import HTTPException

def configuration():
    host=os.getenv('SMTP_HOST','')
    sender=os.getenv('SMTP_FROM','')
    base=os.getenv('PUBLIC_BASE_URL','').rstrip('/')
    if not host or not sender or not base.startswith(('http://','https://')):
        raise HTTPException(503,'驗證信服務尚未就緒，請稍後再試')
    return host,sender,base

def send_verification(email,token):
    host,sender,base=configuration()
    message=EmailMessage()
    message['Subject']='驗證你的 Paperdesk 電子郵件'
    message['From']=sender
    message['To']=email
    message.set_content('請開啟以下連結驗證電子郵件，連結將於 30 分鐘後失效：\n\n'+base+'/frontend/#verify='+token+'\n\n若非本人操作，請忽略此信。')
    try:
        with smtplib.SMTP(host,int(os.getenv('SMTP_PORT','587')),timeout=15) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            if os.getenv('SMTP_USERNAME'):
                smtp.login(os.environ['SMTP_USERNAME'],os.getenv('SMTP_PASSWORD',''))
            smtp.send_message(message)
    except smtplib.SMTPResponseException as error:
        reason=error.smtp_error.decode('utf-8',errors='replace').lower() if isinstance(error.smtp_error,bytes) else str(error.smtp_error).lower()
        if 'testing emails' in reason or 'own email' in reason or 'verify a domain' in reason or 'domain is not verified' in reason:
            raise HTTPException(503,'寄信服務目前僅限測試收件信箱；開放其他信箱前需完成寄件網域驗證')
        if error.smtp_code in (534,535):
            raise HTTPException(503,'寄信服務授權失敗，請聯絡平台管理者')
        raise HTTPException(503,'寄信服務拒絕此次寄送，請稍後再試或聯絡平台管理者')
    except smtplib.SMTPRecipientsRefused:
        raise HTTPException(503,'寄信服務拒絕收件地址；目前測試寄件者僅可寄至 Resend 帳號信箱')
    except (OSError,smtplib.SMTPException):
        raise HTTPException(503,'驗證信暫時無法寄送，請稍後重新寄送')
