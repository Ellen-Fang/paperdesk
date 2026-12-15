import secrets
from psycopg.errors import UniqueViolation
import time
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from app.config import SECURE_COOKIE
from app.db.session import connect
from app.schemas.accounts import Credentials, Registration, EmailOnly
from app.services.security import current_user, digest, hash_password, verify
from app.services.mail import configuration, send_verification
from pydantic import BaseModel, Field

router = APIRouter(prefix='/api/auth')

def session(response, user):
    token = secrets.token_urlsafe(32)
    with connect() as db:
        db.execute('DELETE FROM sessions WHERE expires<%s', (int(time.time()),))
        db.execute('INSERT INTO sessions VALUES (%s,%s,%s)', (digest(token), user['id'], int(time.time())+604800))
    response.set_cookie('session', token, httponly=True, secure=SECURE_COOKIE, samesite='strict', max_age=604800, path='/')
    return {k: user[k] for k in ('id','email','name')}

@router.post('/register', status_code=201)
def register(data: Registration, response: Response):
    configuration()
    user = dict(id=secrets.token_hex(16), email=data.email, name=data.name)
    try:
        with connect() as db:
            db.execute('INSERT INTO users (id,email,name,password) VALUES (%s,%s,%s,%s)', (user['id'],data.email,data.name,hash_password(secrets.token_urlsafe(48))))
    except UniqueViolation:
        with connect() as db:
            existing=db.execute('SELECT * FROM users WHERE email=%s',(data.email,)).fetchone()
        if existing['verified']:
            raise HTTPException(409,'此電子郵件已註冊，請登入')
        user=dict(existing)
    issue_verification(user)
    return {'message':'驗證信已寄出，請檢查信箱並完成驗證後登入。','verification_required':True}

@router.post('/login')
def login(data: Credentials,response: Response):
    with connect() as db:
        user=db.execute('SELECT * FROM users WHERE email=%s',(data.email,)).fetchone()
    stored=user['password'] if user else hash_password('dummy-password')
    valid=verify(data.password,stored)
    if not user or not valid:
        raise HTTPException(401,'電子郵件或密碼不正確')
    if not user['verified']:
        raise HTTPException(403,'請先完成電子郵件驗證；若未收到信，請重新寄送驗證信')
    return session(response,user)

def issue_verification(user):
    configuration()
    now=int(time.time())
    token=secrets.token_urlsafe(32)
    with connect() as db:
        db.execute('SELECT id FROM users WHERE id=%s FOR UPDATE', (user['id'],))
        previous=db.execute('SELECT sent_at FROM email_verifications WHERE user_id=%s',(user['id'],)).fetchone()
        if previous and previous['sent_at']>now-60:
            raise HTTPException(429,'請等候 60 秒再重新寄送')
        db.execute('''INSERT INTO email_verifications (token,user_id,expires,sent_at) VALUES (%s,%s,%s,%s)
            ON CONFLICT (user_id) DO UPDATE SET token=EXCLUDED.token,expires=EXCLUDED.expires,sent_at=EXCLUDED.sent_at''',
            (digest(token),user['id'],now+1800,now))
    send_verification(user['email'],token)

@router.post('/resend-verification')
def resend(data:EmailOnly):
    with connect() as db:
        user=db.execute('SELECT * FROM users WHERE email=%s',(data.email,)).fetchone()
    if not user:
        return {'message':'若此信箱有待完成的註冊，將寄送驗證信。'}
    if user['verified']:
        return {'message':'此信箱已驗證，請直接登入。'}
    issue_verification(user)
    return {'message':'驗證信已重新寄出，請檢查信箱。'}

class Verification(BaseModel):
    token:str=Field(min_length=20,max_length=200)

@router.post('/verify-email')
def verify_email(data:Verification):
    with connect() as db:
        row=db.execute('DELETE FROM email_verifications WHERE token=%s AND expires>%s RETURNING user_id',
                       (digest(data.token),int(time.time()))).fetchone()
        if not row:
            raise HTTPException(400,'驗證連結已失效或已使用，請重新寄送驗證信')
        setup=secrets.token_urlsafe(32)
        db.execute('''INSERT INTO password_setups (token,user_id,expires) VALUES (%s,%s,%s)
            ON CONFLICT (user_id) DO UPDATE SET token=EXCLUDED.token,expires=EXCLUDED.expires''',
            (digest(setup),row['user_id'],int(time.time())+1800))
    return {'message':'信箱驗證完成，請設定密碼。','setup_token':setup}

class PasswordSetup(Verification):
    password:str=Field(min_length=8,max_length=128)
    confirm_password:str=Field(min_length=8,max_length=128)

@router.post('/complete-registration')
def complete_registration(data:PasswordSetup):
    if data.password!=data.confirm_password:
        raise HTTPException(400,'兩次輸入的密碼不一致')
    password=hash_password(data.password)
    with connect() as db:
        row=db.execute('DELETE FROM password_setups WHERE token=%s AND expires>%s RETURNING user_id',
                       (digest(data.token),int(time.time()))).fetchone()
        if not row:
            raise HTTPException(400,'密碼設定已失效，請重新驗證信箱')
        db.execute('UPDATE users SET password=%s,verified=1 WHERE id=%s',(password,row['user_id']))
        db.execute('DELETE FROM email_verifications WHERE user_id=%s',(row['user_id'],))
        db.execute('DELETE FROM sessions WHERE user_id=%s',(row['user_id'],))
    return {'message':'註冊成功，請使用新密碼登入。'}

@router.get('/me')
def me(user=Depends(current_user)):
    return user

@router.post('/logout')
def logout(request:Request,response:Response):
    with connect() as db:
        db.execute('DELETE FROM sessions WHERE token=%s',(digest(request.cookies.get('session','')),))
    response.delete_cookie('session',path='/')
    return {'ok':True}
