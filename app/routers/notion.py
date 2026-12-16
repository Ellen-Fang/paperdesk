import secrets
import time
from urllib.parse import urlencode
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from app.db.session import connect
from app.services.security import current_user,digest
from app.services.ai import encrypt,decrypt
from app.services import notion
from app.routers.papers import owned

router=APIRouter(prefix='/api/notion')

def connection(user_id):
    with connect() as db:
        row=db.execute('SELECT * FROM notion_connections WHERE user_id=%s',(user_id,)).fetchone()
    if not row:
        raise HTTPException(400,'請先連接 Notion')
    return row

@router.get('/status')
def status(user=Depends(current_user)):
    try:
        notion.configuration()
        available=True
    except HTTPException:
        available=False
    with connect() as db:
        row=db.execute('SELECT workspace_name,parent_page_id,parent_page_title FROM notion_connections WHERE user_id=%s',(user['id'],)).fetchone()
    return {'available':available,'connected':bool(row),**(dict(row) if row else {})}

@router.post('/authorize')
def authorize(user=Depends(current_user)):
    client_id,_,redirect=notion.configuration()
    state=secrets.token_urlsafe(32)
    browser=secrets.token_urlsafe(32)
    with connect() as db:
        db.execute('DELETE FROM notion_oauth_states WHERE expires<%s OR user_id=%s',(int(time.time()),user['id']))
        db.execute('INSERT INTO notion_oauth_states VALUES (%s,%s,%s,%s)',(digest(state),user['id'],digest(browser),int(time.time())+600))
    from fastapi.responses import JSONResponse
    response=JSONResponse({'url':'https://api.notion.com/v1/oauth/authorize?'+urlencode({'client_id':client_id,'redirect_uri':redirect,'response_type':'code','owner':'user','state':state})})
    response.set_cookie('notion_oauth',browser,httponly=True,secure=redirect.startswith('https://'),samesite='lax',max_age=600,path='/api/notion/callback')
    return response

@router.get('/callback')
async def callback(request:Request,state:str='',code:str='',error:str=''):
    response=RedirectResponse('/frontend/#notion=error',status_code=303)
    response.delete_cookie('notion_oauth',path='/api/notion/callback')
    if not state or not request.cookies.get('notion_oauth'):
        return response
    with connect() as db:
        row=db.execute('DELETE FROM notion_oauth_states WHERE state_hash=%s AND browser_hash=%s AND expires>%s RETURNING user_id',(digest(state),digest(request.cookies['notion_oauth']),int(time.time()))).fetchone()
    if not row or error or not code:
        return response
    try:
        _,_,redirect=notion.configuration()
        data=await notion.token_request({'grant_type':'authorization_code','code':code,'redirect_uri':redirect})
        if not data.get('access_token'):
            return response
        with connect() as db:
            db.execute('''INSERT INTO notion_connections (user_id,encrypted_token,encrypted_refresh,workspace_name) VALUES (%s,%s,%s,%s)
                ON CONFLICT (user_id) DO UPDATE SET encrypted_token=EXCLUDED.encrypted_token,encrypted_refresh=EXCLUDED.encrypted_refresh,workspace_name=EXCLUDED.workspace_name,parent_page_id=NULL,parent_page_title=NULL''',
                (row['user_id'],encrypt(data['access_token']),encrypt(data['refresh_token']) if data.get('refresh_token') else None,data.get('workspace_name') or 'Notion'))
        response.headers['location']='/frontend/#notion=connected'
    except HTTPException:
        pass
    return response

@router.get('/pages')
async def pages(cursor:str|None=None,query:str='',user=Depends(current_user)):
    row=connection(user['id'])
    body={'filter':{'value':'page','property':'object'},'page_size':100,'query':query[:200]}
    if cursor:
        body['start_cursor']=cursor
    data=await notion.request('POST','search',decrypt(row['encrypted_token']),body)
    result=[]
    for page in data.get('results',[]):
        title=next((v.get('title',[]) for v in page.get('properties',{}).values() if v.get('type')=='title'),[])
        result.append({'id':page['id'],'title':''.join(t.get('plain_text',t.get('text',{}).get('content','')) for t in title) or '未命名頁面'})
    return {'pages':result,'next_cursor':data.get('next_cursor')}

class Destination(BaseModel):
    page_id:UUID

@router.put('/destination')
async def destination(data:Destination,user=Depends(current_user)):
    row=connection(user['id'])
    page=await notion.request('GET','pages/'+str(data.page_id),decrypt(row['encrypted_token']))
    title=next((v.get('title',[]) for v in page.get('properties',{}).values() if v.get('type')=='title'),[])
    name=''.join(t.get('plain_text',t.get('text',{}).get('content','')) for t in title) or '未命名頁面'
    with connect() as db:
        db.execute('UPDATE notion_connections SET parent_page_id=%s,parent_page_title=%s WHERE user_id=%s',(str(data.page_id),name,user['id']))
    return {'message':'已設定筆記存放位置','title':name}

@router.delete('/connection')
def disconnect(user=Depends(current_user)):
    with connect() as db:
        db.execute('DELETE FROM notion_connections WHERE user_id=%s',(user['id'],))
        db.execute('DELETE FROM notion_oauth_states WHERE user_id=%s',(user['id'],))
    return {'message':'已移除平台保存的 Notion 連接；完整撤銷授權可至 Notion 連接設定操作'}

@router.post('/export/{paper_id}')
async def export(paper_id:str,user=Depends(current_user)):
    with connect() as db:
        paper=dict(owned(db,paper_id,user['id']))
    row=connection(user['id'])
    if not row['parent_page_id']:
        raise HTTPException(400,'請先在設定中選擇 Notion 存放頁面')
    blocks=notion.export_blocks(paper)
    if len(blocks)>100:
        raise HTTPException(400,'筆記內容過長，請先使用 Markdown 匯出；目前 Notion 匯出最多支援 100 個內容區塊')
    token=decrypt(row['encrypted_token'])
    data=await notion.request('POST','pages',token,{'parent':{'page_id':row['parent_page_id']},'properties':{'title':{'type':'title','title':[{'type':'text','text':{'content':paper['title'][:250]}}]}},'children':blocks})
    return {'url':data.get('url'),'message':'已在 Notion 建立論文筆記頁面'}
