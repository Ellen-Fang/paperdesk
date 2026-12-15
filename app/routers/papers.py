import json
import secrets
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from app.config import STORAGE, MAX_PDF
from app.crud.papers import serialize
from app.db.session import connect
from app.schemas.papers import PaperUpdate
from app.services.security import current_user

router=APIRouter(prefix='/api/papers')

def owned(db,paper_id,user_id):
    row=db.execute('SELECT * FROM papers WHERE id=%s AND user_id=%s',(paper_id,user_id)).fetchone()
    if not row:
        raise HTTPException(404,'找不到論文')
    return row

@router.get('')
def list_papers(user=Depends(current_user)):
    with connect() as db:
        return [serialize(r) for r in db.execute('SELECT * FROM papers WHERE user_id=%s ORDER BY created_order DESC',(user['id'],))]

@router.post('',status_code=201)
async def upload(request:Request,title:str='未命名論文',user=Depends(current_user)):
    content=bytearray()
    async for chunk in request.stream():
        content.extend(chunk)
        if len(content)>MAX_PDF:
            raise HTTPException(413,'PDF 大小不得超過 30 MB')
    if not content.startswith(b'%PDF-'):
        raise HTTPException(400,'請上傳有效的 PDF 文件')
    if not title.strip() or len(title)>250:
        raise HTTPException(400,'論文標題需為 1 至 250 個字元')
    paper_id=secrets.token_hex(16)
    directory=STORAGE/'papers'
    directory.mkdir(parents=True,exist_ok=True)
    path=directory/(paper_id+'.pdf')
    path.write_bytes(content)
    try:
        with connect() as db:
            db.execute('INSERT INTO papers (id,user_id,title,date) VALUES (%s,%s,%s,%s)',(paper_id,user['id'],title.strip(),datetime.now(timezone.utc).date().isoformat()))
            return serialize(owned(db,paper_id,user['id']))
    except Exception:
        path.unlink(missing_ok=True)
        raise

@router.get('/{paper_id}/file')
def file(paper_id:str,user=Depends(current_user)):
    with connect() as db:
        owned(db,paper_id,user['id'])
    path=STORAGE/'papers'/(paper_id+'.pdf')
    if not path.is_file():
        raise HTTPException(404,'找不到 PDF 檔案')
    return FileResponse(path,media_type='application/pdf',headers={'Cache-Control':'private, no-store'})

@router.put('/{paper_id}')
def update(paper_id:str,data:PaperUpdate,user=Depends(current_user)):
    with connect() as db:
        owned(db,paper_id,user['id'])
        db.execute('UPDATE papers SET notes=%s,notes_html=%s,annotations=%s,star=%s,progress=%s,last_opened=%s WHERE id=%s AND user_id=%s',(data.notes,data.notes_html,json.dumps([a.model_dump() for a in data.annotations]),int(data.star),data.progress,data.lastOpened,paper_id,user['id']))
        return serialize(owned(db,paper_id,user['id']))
