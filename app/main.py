from contextlib import asynccontextmanager
from urllib.parse import urlparse
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from app.config import ROOT
from app.db.session import initialize, connect, close_pool
from starlette.concurrency import run_in_threadpool
from app.routers import auth,papers,ai,notion

@asynccontextmanager
async def lifespan(app):
    await run_in_threadpool(initialize)
    try:
        yield
    finally:
        await run_in_threadpool(close_pool)

app=FastAPI(title='Paperdesk API',lifespan=lifespan)

@app.middleware('http')
async def protections(request:Request,call_next):
    if request.method not in ('GET','HEAD','OPTIONS'):
        origin=request.headers.get('origin')
        if origin and urlparse(origin).netloc!=request.headers.get('host'):
            return JSONResponse({'detail':'請從本站操作'},status_code=403)
        if request.headers.get('sec-fetch-site')=='cross-site':
            return JSONResponse({'detail':'請從本站操作'},status_code=403)
    response=await call_next(request)
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['Referrer-Policy']='same-origin'
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control']='no-store'
    elif request.url.path.startswith('/frontend/'):
        # Revalidate the HTML and its modules/styles together after deployments.
        response.headers['Cache-Control']='no-cache'
    return response

@app.exception_handler(RequestValidationError)
async def validation(request,error):
    return JSONResponse({'detail':'輸入格式不正確，請確認欄位內容與長度'},status_code=422)

app.include_router(auth.router)
app.include_router(papers.router)
app.include_router(ai.router)
app.include_router(notion.router)

@app.get('/api/health')
def health():
    with connect() as db:
        db.execute('SELECT 1')
    return {'status':'ok'}

@app.get('/')
def index():
    return RedirectResponse('/frontend/')

app.mount('/frontend',StaticFiles(directory=ROOT/'frontend',html=True),name='frontend')
