from typing import Literal
from pydantic import BaseModel,Field,SecretStr
from fastapi import APIRouter,Depends,HTTPException
from app.db.session import connect
from app.services.security import current_user
from app.services.ai import generate,encrypt,decrypt,list_models,answer_paper
from app.routers.papers import owned

router=APIRouter(prefix='/api/ai')

class Settings(BaseModel):
    provider:Literal['openai','gemini','anthropic']
    model:str=Field(min_length=1,max_length=150,pattern=r'^[a-zA-Z0-9._:-]+$')
    api_key:SecretStr|None=None

class Question(BaseModel):
    paper_id:str=Field(min_length=1,max_length=100)
    question:str=Field(min_length=1,max_length=4000)
    context:str=Field(default='',max_length=20000)
    scope:Literal['selection','paper']='selection'
    paper_context:str=Field(default='',max_length=240000)

class ModelRequest(BaseModel):
    provider:Literal['openai','gemini','anthropic']
    api_key:SecretStr|None=None

@router.post('/models')
async def models(data:ModelRequest,user=Depends(current_user)):
    key=data.api_key.get_secret_value().strip() if data.api_key else ''
    if not key:
        row=saved(user['id'])
        if not row or row['provider']!=data.provider:
            raise HTTPException(400,'請先貼上此供應商的 API 金鑰')
        key=decrypt(row['encrypted_key'])
    if len(key)>4096 or any(c.isspace() for c in key):
        raise HTTPException(400,'API 金鑰格式不正確')
    return {'models':await list_models(data.provider,key)}

def saved(user_id):
    with connect() as db:
        return db.execute('SELECT * FROM ai_settings WHERE user_id=%s',(user_id,)).fetchone()

@router.get('/settings')
def settings(user=Depends(current_user)):
    row=saved(user['id'])
    return {'connected':bool(row),'provider':row['provider'] if row else None,'model':row['model'] if row else None}

@router.put('/settings')
async def save_settings(data:Settings,user=Depends(current_user)):
    old=saved(user['id'])
    key=data.api_key.get_secret_value().strip() if data.api_key else ''
    if not key:
        if not old or old['provider']!=data.provider:
            raise HTTPException(400,'請填入 API 金鑰')
        key=decrypt(old['encrypted_key'])
    if len(key)>4096 or any(c.isspace() for c in key):
        raise HTTPException(400,'API 金鑰格式不正確')
    await generate(data.provider,data.model,key,'',test=True)
    with connect() as db:
        db.execute('''INSERT INTO ai_settings (user_id,provider,model,encrypted_key) VALUES (%s,%s,%s,%s)
            ON CONFLICT (user_id) DO UPDATE SET provider=EXCLUDED.provider,model=EXCLUDED.model,encrypted_key=EXCLUDED.encrypted_key''',
            (user['id'],data.provider,data.model,encrypt(key)))
    return {'connected':True,'provider':data.provider,'model':data.model,'message':'連線成功，設定已儲存'}

@router.delete('/settings')
def remove(user=Depends(current_user)):
    with connect() as db:
        db.execute('DELETE FROM ai_settings WHERE user_id=%s',(user['id'],))
    return {'message':'已移除 AI 串接設定'}

@router.post('/ask')
async def ask(data:Question,user=Depends(current_user)):
    with connect() as db:
        owned(db,data.paper_id,user['id'])
    row=saved(user['id'])
    if not row:
        raise HTTPException(400,'請先在串接設定連接 AI 模型')
    key=decrypt(row['encrypted_key'])
    if data.scope=='paper':
        if not data.paper_context.strip():
            raise HTTPException(400,'尚未取得論文文字；掃描圖片需先進行 OCR')
        answer,parts=await answer_paper(row['provider'],row['model'],key,data.question,data.paper_context)
    else:
        if not data.context.strip():
            raise HTTPException(400,'請先選取要深入提問的原文')
        answer=await generate(row['provider'],row['model'],key,data.question,data.context)
        parts=1
    return {'answer':answer,'provider':row['provider'],'model':row['model'],'scope':data.scope,'parts':parts}
