import hashlib
import hmac
import secrets
import time
from fastapi import HTTPException, Request
from app.db.session import connect

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
    return salt + ':' + digest

def verify(password, stored):
    return hmac.compare_digest(hash_password(password, stored.split(':')[0]), stored)

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def current_user(request: Request):
    with connect() as db:
        user = db.execute('SELECT users.id,users.email,users.name FROM users JOIN sessions ON users.id=sessions.user_id WHERE sessions.token=%s AND expires>%s AND users.verified=1', (digest(request.cookies.get('session', '')), int(time.time()))).fetchone()
    if not user:
        raise HTTPException(401, '請先登入')
    return dict(user)
