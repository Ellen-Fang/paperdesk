import os
import json
import httpx
from fastapi import HTTPException

VERSION='2025-09-03'

def configuration():
    values=[os.getenv(name,'').strip() for name in ('NOTION_CLIENT_ID','NOTION_CLIENT_SECRET','NOTION_REDIRECT_URI')]
    if not all(values):
        raise HTTPException(503,'Notion 連接尚未開放')
    return values

async def token_request(body):
    client_id,secret,_=configuration()
    return await request('POST','oauth/token',body=body,auth=(client_id,secret))

async def request(method,path,token=None,body=None,auth=None):
    headers={'Notion-Version':VERSION}
    if token:
        headers['Authorization']='Bearer '+token
    try:
        async with httpx.AsyncClient(timeout=30,follow_redirects=False,trust_env=False) as client:
            response=await client.request(method,'https://api.notion.com/v1/'+path,headers=headers,json=body,auth=auth)
        if response.status_code>=400:
            message={401:'Notion 授權已失效，請重新連接',403:'Notion 權限不足，請重新授權目的頁面',404:'找不到 Notion 頁面，請確認已授權',429:'Notion 請求過於頻繁，請稍後再試'}.get(response.status_code,'Notion 操作失敗，請稍後再試')
            raise HTTPException(502,message)
        return response.json()
    except (httpx.HTTPError,ValueError):
        raise HTTPException(502,'暫時無法連接 Notion，請稍後再試')

def text_blocks(text,kind='paragraph'):
    return [{'object':'block','type':kind,kind:{'rich_text':[{'type':'text','text':{'content':text[i:i+1800]}}]}} for i in range(0,len(text),1800)]

def export_blocks(paper):
    blocks=text_blocks('論文筆記','heading_1')+text_blocks(paper['title'])
    blocks+=text_blocks('筆記','heading_2')+text_blocks(paper['notes'] or '尚無筆記')
    annotations=json.loads(paper['annotations'])
    for annotation in annotations:
        if annotation.get('type')=='ink':
            continue
        blocks+=text_blocks(f"第 {annotation.get('page',1)} 頁",'heading_3')
        blocks+=text_blocks(annotation.get('text',''),'quote')
        blocks+=text_blocks(annotation.get('comment',''))
    return blocks
