import {setupReaderSplit} from './js/reader-split.js?v=20261216-resizable-reader';
import {createNotesEditor} from './js/notes.js?v=20261216-collapsible-sidebar';
import DOMPurify from './vendor/dompurify/purify.mjs';
import {PdfReader} from './js/reader.js?v=20261216-resizable-reader';
const $ = s => document.querySelector(s);
const notesUI=createNotesEditor();
const notesEditor=notesUI.editor;
function loadNotes(p){notesUI.load(p);}
const key = 'paperdesk-v1';
const seeds = [
 {id:'attention',title:'Attention Is All You Need',author:'Ashish Vaswani et al.',year:'2017',tag:'機器學習',progress:33,date:'2026-12-12',star:true,demo:true},
 {id:'bert',title:'BERT: Pre-training of Deep Bidirectional Transformers',author:'Jacob Devlin et al.',year:'2018',tag:'機器學習',progress:0,date:'2026-12-11',star:false,demo:true},
 {id:'interaction',title:'Human–AI Interaction: A Research Perspective',author:'示範論文 · 工作空間預覽',year:'2024',tag:'人機互動',progress:0,date:'2026-12-10',star:false,demo:true}
];
let papers=[]; let folders=[]; let authenticated=false;
const demoPaper={...seeds[0],notes:'',annotations:[]};
let highlightColor='#f3cd45';let aiScope='paper',aiBusy=false,aiRequest=0;
let filter='all', current=null, selection='', selectionRange=null;
const files = new Map();
async function api(path,options={}){const response=await fetch('/api'+path,{...options,headers:{...(options.body instanceof Blob?{}:{'Content-Type':'application/json'}),...options.headers}});if(!response.ok){let error;try{error=await response.json();}catch{}const failure=new Error(error?.detail||'服務暫時無法使用，請稍後再試');failure.status=response.status;throw failure;}return response.json();}
let saving=Promise.resolve();
function persist(){if(!authenticated)return;for(const p of papers){const body=JSON.stringify({notes:p.notes||'',notes_html:p.notes_html||'',annotations:p.annotations||[],star:p.star,progress:p.progress,lastOpened:p.lastOpened||0});saving=saving.catch(()=>{}).then(()=>api('/papers/'+p.id,{method:'PUT',body})).then(()=>{$('#save-state').textContent='已儲存';}).catch(error=>{$('#save-state').textContent='儲存失敗';toast(error.message);});}}
let toastTimer; function toast(message){$('#toast').textContent=message;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',4000);}
function node(tag,cls,text){const e=document.createElement(tag);e.className=cls||'';if(text!==undefined)e.textContent=text;return e;}
function render(){
 const hasPapers=papers.length>0;
 document.querySelectorAll('.metric').forEach(e=>e.hidden=!hasPapers);
 $('.archive-section').hidden=!hasPapers;
 $('#dropzone').classList.toggle('first-upload',!hasPapers);
 $('#dropzone b').textContent=hasPapers?'匯入論文':'尚未加入論文';
 $('#first-use').hidden=hasPapers;
 renderFolders();
 const recent=[...papers].filter(p=>p.lastOpened).sort((a,b)=>b.lastOpened-a.lastOpened)[0];
 $('.continue').hidden=!recent;
 if(recent){$('.continue-info h3').textContent=recent.title;$('.continue-info .pill').textContent=folderName(recent);$('.continue-info p').textContent=recent.author;$('.progress-row').hidden=true;$('.continue-action > span').textContent='最近開啟';$('#continue-button').onclick=()=>openPaper(recent);}
 $('#metric-papers').textContent=String(papers.length).padStart(2,'0');$('#metric-reading').textContent=String(papers.filter(p=>p.progress>0&&p.progress<100).length).padStart(2,'0');$('#metric-notes').textContent=String(papers.filter(p=>p.notes?.trim()).length).padStart(2,'0');
 $('#count').textContent=papers.length;$('#total').textContent=String(papers.length).padStart(2,'0');
 const query=$('#search').value.toLowerCase(); let list=papers.filter(p=>(filter==='all'||filter==='recent'&&p.lastOpened||filter==='unfiled'&&!p.folder_id||filter.startsWith('folder:')&&p.folder_id===filter.slice(7))&&`${p.title} ${p.author} ${folderName(p)}`.toLowerCase().includes(query));
 list=[...list].sort((a,b)=>$('#sort').value==='title'?a.title.localeCompare(b.title):b.date.localeCompare(a.date));
 $('#paper-list').replaceChildren(); $('#empty').hidden=!!list.length;$('#empty').textContent=filter==='recent'?'尚無閱讀紀錄。':'此分類沒有符合的論文。';
 for(const p of list){const row=node('div','paper-row');const title=node('button','paper-title');title.append(node('span','pdf-icon','PDF'));const info=node('span');info.append(node('strong','',p.title),node('small','',`${p.author} · ${p.year}${p.demo?' · 示範':''}`));title.append(info);title.onclick=()=>openPaper(p);const folder=node('select','paper-folder');folder.setAttribute('aria-label',p.title+' 的專案資料夾');folder.append(new Option('未分類',''),...folders.map(f=>new Option(f.name,f.id)));folder.value=p.folder_id||'';folder.onchange=async()=>{folder.disabled=true;try{const result=await api('/papers/'+p.id+'/folder',{method:'PATCH',body:JSON.stringify({folder_id:folder.value||null})});p.folder_id=result.folder_id;render();}catch(error){folder.value=p.folder_id||'';toast(error.message);}finally{folder.disabled=false;}};row.append(title,folder,node('span','row-progress',p.progress?`已閱讀 ${p.progress}%`:'尚未開始'),node('span','date',p.date),node('span'));$('#paper-list').append(row);}
}
$('#search').oninput=render;$('#sort').onchange=render;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));
$('#settings-open').onclick=()=>openSettings();$('#settings').addEventListener('close',()=>{ $('#settings input[type=password]').value=''; });
$('#browse').onclick=$('#upload-button').onclick=()=>$('#file-input').click();
$('#first-upload-button').onclick=()=>$('#file-input').click();
async function upload(items){if(!authenticated){toast('請先登入再上傳論文');return;}let added=0;for(const file of items){try{const p=await api('/papers?title='+encodeURIComponent(file.name.replace(/\.pdf$/i,'')),{method:'POST',body:file,headers:{'Content-Type':'application/pdf'}});papers.unshift(p);added++;}catch(error){toast(error.message);}}render();if(added)toast(`已加入 ${added} 篇論文`);$('#file-input').value='';}
$('#file-input').onchange=e=>upload(e.target.files);
const drop=$('#dropzone');['dragenter','dragover'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.add('dragging');}));['dragleave','drop'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.remove('dragging');}));drop.ondrop=e=>{e.preventDefault();upload(e.dataTransfer.files);};
function db(){return new Promise((resolve,reject)=>{const req=indexedDB.open('paperdesk-files',1);req.onupgradeneeded=()=>req.result.createObjectStore('pdfs');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function storePdf(id,file){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('pdfs','readwrite');tx.objectStore('pdfs').put(file,id);tx.oncomplete=()=>{database.close();resolve();};tx.onerror=()=>{database.close();reject(tx.error);};});}
async function getPdf(id){if(files.has(id))return files.get(id);const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('pdfs');const req=tx.objectStore('pdfs').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>database.close();});}
let pdfUrl;
const pdfReader=new PdfReader($('#pdf-workspace'),{save:()=>{persist();renderAnnotations();},quote:text=>{selection=text;$('#selected-quote').textContent=text;showSelectionActions();},comment:()=>requestComment()});
async function openPaper(p){document.body.classList.add('reading-view');setReaderSidebar(true);current=p;selection='';selectionRange=null;$('#selected-quote').textContent='尚未選取原文';aiRequest++;setAIScope('paper');$('#ai-question').value='';$('#library').hidden=true;$('#reader').hidden=false;$('#reader-title').textContent=p.title;loadNotes(p);$('#notion-result').hidden=true;$('#selection-actions').hidden=true;$('#demo-paper').hidden=!p.demo;$('#pdf-frame').hidden=p.demo;$('#reader-hint').textContent='選取文字可畫重點、新增註解或詢問 AI';$('#annotation-undo').disabled=p.demo;$('#reader-pagination').hidden=p.demo;$('#pdf-workspace').hidden=p.demo;$('#pdf-frame').hidden=true;if(!p.demo){await pdfReader.open(p);}else{$('#demo-paper h1').textContent=p.title;document.querySelectorAll('#demo-paper mark').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));}if(!p.progress)p.progress=1;p.lastOpened=Date.now();persist();renderAnnotations();setTab('notes');}
$('#open-demo').onclick=()=>openPaper(demoPaper);
$('#back').onclick=()=>{setReaderSidebar(false);document.body.classList.remove('reading-view');$('#reader').hidden=true;$('#library').hidden=false;render();};
let noteTimer;notesEditor.on('text-change',()=>{if(!current)return;current.notes=notesEditor.getText().trimEnd();current.notes_html=DOMPurify.sanitize(notesEditor.getSemanticHTML());$('#save-state').textContent=current.demo?'示範筆記':'儲存中…';clearTimeout(noteTimer);noteTimer=setTimeout(()=>persist(),500);});

function setTab(tab){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));['notes','annotations','ai'].forEach(t=>$('#'+t+'-panel').hidden=t!==tab);}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
$('#annotation-undo').onclick=()=>pdfReader.undo();

$('#demo-paper').addEventListener('mouseup',()=>{const s=window.getSelection();if(s.isCollapsed||!$('#demo-paper').contains(s.anchorNode)||!$('#demo-paper').contains(s.focusNode))return;selection=s.toString().trim();selectionRange=s.getRangeAt(0).cloneRange();$('#selected-quote').textContent=selection;showSelectionActions();});
function addAnnotation(type,commentValue=null){if(!selection||!selectionRange){toast('請先選取示範文件中的一段文字。');return;}let comment='';if(type==='comment'){if(commentValue===null){requestComment();return;}comment=commentValue;if(comment===null)return;if(!comment.trim())return;}const id=crypto.randomUUID();current.annotations??=[];current.annotations.push({id,text:selection,comment,type,color:highlightColor});if(type==='highlight'){try{const mark=document.createElement('mark');mark.dataset.id=id;mark.style.backgroundColor=highlightColor+'66';mark.append(selectionRange.extractContents());selectionRange.insertNode(mark);}catch{toast('已儲存重點，可在註記側欄查看。');}}persist();renderAnnotations();window.getSelection().removeAllRanges();selectionRange=null;setTab('annotations');}

function removeAnnotation(id){current.annotations=(current.annotations||[]).filter(a=>a.id!==id);document.querySelectorAll('mark').forEach(m=>{if(m.dataset.id===id)m.replaceWith(document.createTextNode(m.textContent));});if(current&&!current.demo)pdfReader.paint();persist();renderAnnotations();}
function renderAnnotations(){const box=$('#annotations-list');box.replaceChildren();if(!current.annotations?.length)box.append(node('p','muted','尚無註記。選取文件文字，畫下第一個重點。'));for(const a of current.annotations||[]){const item=node('div','annotation');if(a.type==='highlight'){item.style.borderLeft='4px solid '+(a.color||'#f3cd45');item.style.paddingLeft='10px';}item.append(node('small','muted',a.type==='ink'?`第 ${a.page} 頁 · ${{line:'直線',arrow:'箭頭',rectangle:'矩形',ellipse:'圓形'}[a.shape]||(a.brush==='marker'?'手繪螢光筆':'手寫')}`:a.type==='highlight'?`第 ${a.page||1} 頁 · 螢光筆`:`第 ${a.page||1} 頁 · 註解`),node('p','',a.text));if(a.comment)item.append(node('p','',a.comment));const del=node('button','','移除');del.onclick=()=>removeAnnotation(a.id);item.append(del);box.append(item);}}
$('#export').onclick=()=>{const lines=[`# ${current.title}`,'',current.notes||'（尚無筆記）','','## 重點與註解',...(current.annotations||[]).flatMap(a=>[`> ${a.text}`,'',a.comment||'',''])];const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=current.title.replace(/[<>:"/\\|?*]/g,'_')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#notion-export').onclick=async()=>{if(!authenticated||!current||current.demo){toast('請先登入並開啟自己的論文');return;}const button=$('#notion-export');const paper=current;button.disabled=true;$('#notion-result').hidden=true;try{await saving;await api('/papers/'+paper.id,{method:'PUT',body:JSON.stringify({notes:paper.notes||'',notes_html:paper.notes_html||'',annotations:paper.annotations||[],star:paper.star,progress:paper.progress,lastOpened:paper.lastOpened||0})});const result=await api('/notion/export/'+paper.id,{method:'POST'});toast(result.message);if(result.url&&current===paper){const url=new URL(result.url);if(url.protocol==='https:'&&(url.hostname==='notion.so'||url.hostname.endsWith('.notion.so')||url.hostname.endsWith('.notion.site'))){$('#notion-result').href=url.href;$('#notion-result').hidden=false;}}}catch(error){toast(error.message);}finally{button.disabled=false;}};
document.querySelectorAll('[data-question]').forEach(b=>b.onclick=()=>$('#ai-question').value=b.dataset.question);
$('#ask-ai').onclick=()=>runAI();
async function openSettings(){if(!authenticated){toast('請先登入以設定個人串接');return;}$('#settings').showModal();loadNotionStatus();updateProviderGuide();$('#ai-key').value='';$('#ai-settings-feedback').textContent='';try{const state=await api('/ai/settings');$('#ai-connection-status').textContent=state.connected?`已連接 · ${state.provider} / ${state.model}`:'尚未連接';$('#ai-disconnect').hidden=!state.connected;if(state.connected){$('#ai-provider').value=state.provider;$('#ai-model').replaceChildren(new Option(state.model,state.model));$('#ai-model').value=state.model;$('#ai-key').placeholder='已儲存，留空可沿用金鑰';updateProviderGuide();}}catch(error){$('#ai-settings-feedback').textContent=error.message;}}
$('#settings-close').onclick=()=>$('#settings').close();
$('#ai-provider').onchange=()=>{$('#ai-key').value='';$('#ai-model').replaceChildren(new Option('請先載入模型',''));$('#ai-key').placeholder='貼上此供應商的 API 金鑰';updateProviderGuide();};
$('#ai-settings-form').onsubmit=async e=>{e.preventDefault();const button=$('#ai-save');button.disabled=true;$('#ai-settings-feedback').textContent='正在測試連線…';try{const result=await api('/ai/settings',{method:'PUT',body:JSON.stringify({provider:$('#ai-provider').value,model:$('#ai-model').value.trim(),api_key:$('#ai-key').value||null})});$('#ai-key').value='';$('#ai-connection-status').textContent=`已連接 · ${result.provider} / ${result.model}`;$('#ai-settings-feedback').textContent=result.message;$('#ai-disconnect').hidden=false;}catch(error){$('#ai-settings-feedback').textContent=error.message;}finally{button.disabled=false;}};
$('#ai-disconnect').onclick=async()=>{try{await api('/ai/settings',{method:'DELETE'});$('#ai-key').value='';$('#ai-model').value='';$('#ai-connection-status').textContent='尚未連接';$('#ai-disconnect').hidden=true;$('#ai-settings-feedback').textContent='已移除 AI 串接設定';}catch(error){$('#ai-settings-feedback').textContent=error.message;}};
let authMode='login', setupToken='';
function authStep(mode){authMode=mode;const register=mode==='register',setup=mode==='setup',waiting=mode==='waiting',success=mode==='success';$('#registration-steps').hidden=mode==='login';$('#name-label').hidden=!register;$('#auth-name').required=register;$('#auth-email').parentElement.hidden=setup||success;$('#auth-email').required=!setup&&!success;$('#password-label').hidden=register||waiting||success;$('#auth-password').required=mode==='login'||setup;$('#auth-password').autocomplete=setup?'new-password':'current-password';$('#confirm-label').hidden=!setup;$('#auth-confirm').required=setup;$('#auth-submit').hidden=waiting;$('#auth-submit').textContent=register?'寄送驗證信 →':setup?'完成註冊 →':success?'前往登入 →':'登入 →';$('#auth-title').textContent=register?'建立帳號':waiting?'請驗證電子郵件':setup?'設定帳號密碼':success?'註冊成功':'登入工作空間';$('#resend-verification').hidden=!(waiting||register);document.querySelectorAll('[data-auth]').forEach(b=>b.classList.toggle('active',b.dataset.auth===(mode==='login'?'login':'register')));}
document.querySelectorAll('[data-auth]').forEach(button=>button.onclick=()=>{
 authStep(button.dataset.auth);$('#auth-feedback').textContent='';
});
function enterWorkspace(name){document.body.classList.remove('auth-view');const profile=$('.profile');profile.querySelector('.avatar').textContent=name.slice(0,1).toUpperCase();profile.querySelector('div').firstChild.textContent=name;$('#auth-form').reset();render();}
$('#auth-form').onsubmit=async e=>{e.preventDefault();if(authMode==='success'){authStep('login');$('#auth-feedback').textContent='';return;}const button=$('#auth-submit');button.disabled=true;$('#auth-feedback').textContent='';try{if(authMode==='setup'){const result=await api('/auth/complete-registration',{method:'POST',body:JSON.stringify({token:setupToken,password:$('#auth-password').value,confirm_password:$('#auth-confirm').value})});setupToken='';$('#auth-password').value='';$('#auth-confirm').value='';authStep('success');$('#auth-feedback').textContent=result.message;return;}const user=await api('/auth/'+(authMode==='register'?'register':'login'),{method:'POST',body:JSON.stringify({email:$('#auth-email').value,...(authMode==='register'?{name:$('#auth-name').value.trim()}:{password:$('#auth-password').value})})});if(user.verification_required){authStep('waiting');$('#auth-feedback').textContent='驗證信已寄出，請開啟信中的連結以設定密碼。';return;}authenticated=true;enterWorkspace(user.name);try{await loadLibrary();render();}catch(error){toast('已登入，但書庫暫時載入失敗：'+error.message);}}catch(error){$('#auth-feedback').textContent=error.message;}finally{button.disabled=false;}};
$('#guest-entry').onclick=()=>{authenticated=false;papers=[];folders=[];filter='all';enterWorkspace('示範訪客');openPaper(demoPaper);};
const profile=$('.profile');function toggleAccount(){const menu=$('#account-menu');menu.hidden=!menu.hidden;profile.setAttribute('aria-expanded',String(!menu.hidden));}
profile.onclick=toggleAccount;profile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleAccount();}};
$('#account-settings').onclick=()=>{$('#account-menu').hidden=true;profile.setAttribute('aria-expanded','false');openSettings();};
$('#sign-out').onclick=async()=>{try{await saving;if(authenticated)await api('/auth/logout',{method:'POST'});}catch(error){toast(error.message);return;}authenticated=false;papers=[];folders=[];setReaderSidebar(false);document.body.classList.remove('reading-view');document.body.classList.add('auth-view');$('#account-menu').hidden=true;profile.setAttribute('aria-expanded','false');$('#reader').hidden=true;$('#library').hidden=false;$('#pdf-frame').src='about:blank';if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}current=null;$('#auth-form').reset();$('#auth-email').focus();};
render();



$('#resend-verification').onclick=async()=>{if(!$('#auth-form').reportValidity())return;const b=$('#resend-verification');b.disabled=true;try{const result=await api('/auth/resend-verification',{method:'POST',body:JSON.stringify({email:$('#auth-email').value})});authStep('waiting');$('#auth-feedback').textContent=result.message;}catch(error){$('#auth-feedback').textContent=error.message;}finally{b.disabled=false;}};
(async()=>{if(!location.hash.startsWith('#verify='))return;const token=location.hash.slice(8);history.replaceState(null,'',location.pathname);try{const result=await api('/auth/verify-email',{method:'POST',body:JSON.stringify({token})});setupToken=result.setup_token;authStep('setup');$('#auth-feedback').textContent=result.message;}catch(error){authStep('register');$('#auth-feedback').textContent=error.message;}})();

authStep('login');

function updateProviderGuide(){const guides={openai:['https://platform.openai.com/api-keys','登入 OpenAI 開發者平台，在 API keys 建立新的 Secret key，再複製到下方。ChatGPT 訂閱與 API 用量分開計費。'],gemini:['https://aistudio.google.com/apikey','登入 Google AI Studio，在 API keys 建立金鑰，選擇或建立專案後複製。可用模型與額度依帳號而定。'],anthropic:['https://platform.claude.com/settings/keys','登入 Claude 開發者平台，在 API keys 建立金鑰，再複製到下方。Claude 聊天訂閱與 API 用量分開計費。']};const [url,text]=guides[$('#ai-provider').value];$('#provider-guide').textContent=text;$('#provider-key-link').href=url;}
$('#ai-load-models').onclick=async()=>{const button=$('#ai-load-models');const provider=$('#ai-provider').value;button.disabled=true;$('#ai-settings-feedback').textContent='正在讀取模型清單…';try{const result=await api('/ai/models',{method:'POST',body:JSON.stringify({provider,api_key:$('#ai-key').value||null})});if(provider!==$('#ai-provider').value)return;$('#ai-model').replaceChildren(new Option('請選擇模型',''),...result.models.map(m=>new Option(m.name,m.id)));$('#ai-settings-feedback').textContent=result.models.length?'請選擇模型後，按「儲存並測試連線」。':'此帳號沒有列出可用的文字模型，請確認供應商權限。';}catch(error){$('#ai-settings-feedback').textContent=error.message;}finally{button.disabled=false;}};

function showSelectionActions(){const menu=$('#selection-actions');const s=window.getSelection();if(!s.rangeCount||!selection)return;const r=s.getRangeAt(0).getBoundingClientRect();menu.hidden=false;const width=Math.min(430,window.innerWidth-24);menu.style.width=width+'px';menu.style.left=Math.max(12,Math.min(window.innerWidth-width-12,r.left))+'px';menu.style.top=Math.max(10,Math.min(window.innerHeight-menu.offsetHeight-12,r.bottom+9))+'px';}
function requestComment(){if(current&&!current.demo)selection=pdfReader.selection?.text||selection;if(!selection?.trim()){toast('請先選取論文原文');return;}$('#selection-actions').hidden=true;$('#comment-quote').textContent=selection;$('#comment-input').value='';$('#comment-dialog').showModal();$('#comment-input').focus();}
$('#comment-cancel').onclick=()=>$('#comment-dialog').close();
$('#comment-form').onsubmit=e=>{e.preventDefault();const text=$('#comment-input').value.trim();if(!text)return;if(current.demo)addAnnotation('comment',text);else pdfReader.annotate('comment',text);$('#comment-dialog').close();setTab('annotations');};
$('#selection-comment').onclick=requestComment;
$('#selection-highlight').onclick=()=>{if(current.demo)addAnnotation('highlight');else pdfReader.annotate('highlight',null,highlightColor);$('#selection-actions').hidden=true;};
$('#selection-ai').onclick=()=>{$('#selection-actions').hidden=true;setAIScope('selection');setTab('ai');$('#ai-question').focus();};
$('#selection-actions').addEventListener('pointerdown',e=>e.preventDefault());
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#selection-actions')&&!e.target.closest('.textLayer')&&!e.target.closest('#demo-paper'))$('#selection-actions').hidden=true;});



$('#selection-remove').onclick=()=>{if(!current)return;if(current.demo){const matching=(current.annotations||[]).filter(a=>a.type!=='ink'&&(a.text.includes(selection)||selection.includes(a.text)));if(!matching.length){toast('選取範圍內沒有文字標記');return;}matching.forEach(a=>removeAnnotation(a.id));}else{const count=pdfReader.removeSelected();if(!count)toast('選取範圍內沒有文字標記');}$('#selection-actions').hidden=true;};




let notionCursor=null;
async function loadNotionStatus(){try{const state=await api('/notion/status');$('#notion-status').textContent=state.connected?`已連接 · ${state.workspace_name}${state.parent_page_title?' / '+state.parent_page_title:''}`:state.available?'尚未連接 Notion':'Notion 連接尚未開放';$('#notion-connect').disabled=!state.available;$('#notion-connect').textContent=state.connected?'重新授權 Notion ↗':'連接 Notion ↗';$('#notion-destination').hidden=!state.connected;$('#notion-parent').replaceChildren(new Option(state.parent_page_title||'請載入並選擇頁面',state.parent_page_id||''));notionCursor=null;$('#notion-more').hidden=true;}catch(error){$('#notion-status').textContent=error.message;}}
$('#notion-connect').onclick=async()=>{const b=$('#notion-connect');b.disabled=true;try{const result=await api('/notion/authorize',{method:'POST'});location.assign(result.url);}catch(error){$('#notion-feedback').textContent=error.message;b.disabled=false;}};
async function loadNotionPages(more=false){try{const result=await api('/notion/pages'+(more&&notionCursor?'?cursor='+encodeURIComponent(notionCursor):''));if(!more)$('#notion-parent').replaceChildren(new Option('選擇存放頁面',''));const existing=new Set([...$('#notion-parent').options].map(o=>o.value));for(const p of result.pages)if(!existing.has(p.id))$('#notion-parent').add(new Option(p.title,p.id));notionCursor=result.next_cursor;$('#notion-more').hidden=!notionCursor;$('#notion-feedback').textContent=result.pages.length?'請選擇頁面並儲存位置。':'沒有找到頁面，請重新授權並選擇可存放筆記的頁面。';}catch(error){$('#notion-feedback').textContent=error.message;}}
$('#notion-load').onclick=()=>loadNotionPages();$('#notion-more').onclick=()=>loadNotionPages(true);
$('#notion-save-parent').onclick=async()=>{if(!$('#notion-parent').value)return;try{const result=await api('/notion/destination',{method:'PUT',body:JSON.stringify({page_id:$('#notion-parent').value})});$('#notion-feedback').textContent=result.message;await loadNotionStatus();}catch(error){$('#notion-feedback').textContent=error.message;}};
$('#notion-disconnect').onclick=async()=>{try{const result=await api('/notion/connection',{method:'DELETE'});$('#notion-feedback').textContent=result.message;await loadNotionStatus();}catch(error){$('#notion-feedback').textContent=error.message;}};
if(location.hash.startsWith('#notion=')){const ok=location.hash==='#notion=connected';history.replaceState(null,'',location.pathname);toast(ok?'Notion 授權完成，請到串接設定選擇存放頁面':'Notion 授權未完成，請登入後重新連接');}

function folderName(p){return folders.find(f=>f.id===p.folder_id)?.name||'未分類';}
async function loadLibrary(){const result=await Promise.all([api('/papers'),api('/papers/folders')]);papers=result[0];folders=result[1];filter='all';}
function setFilter(value){filter=value;render();}
function renderFolders(){
 const box=$('#folder-list');box.replaceChildren();
 for(const f of folders){
  const row=node('div','folder-row');const open=node('button','nav',f.name);open.dataset.filter='folder:'+f.id;open.onclick=()=>setFilter(open.dataset.filter);
  const rename=node('button','folder-action','✎');rename.setAttribute('aria-label','重新命名 '+f.name);rename.onclick=()=>openFolderDialog('rename',f);
  const del=node('button','folder-action','×');del.setAttribute('aria-label','刪除 '+f.name);del.onclick=()=>openFolderDialog('delete',f);
  row.append(open,rename,del);box.append(row);
 }
 document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));
 $('#list-title').firstChild.textContent=(filter==='all'?'所有論文':filter==='recent'?'最近閱讀':filter==='unfiled'?'未分類':folders.find(f=>'folder:'+f.id===filter)?.name||'所有論文')+' ';
 $('#folder-create').disabled=!authenticated;
}
$('#folder-create').onclick=()=>openFolderDialog('create');

let folderDialogState=null;
function openFolderDialog(action,folder=null){
 if(!authenticated){toast('請先登入以管理專案資料夾');return;}
 folderDialogState={action,folder};
 const deleting=action==='delete';
 $('#folder-dialog-title').textContent=deleting?'刪除專案資料夾':action==='rename'?'重新命名專案資料夾':'建立專案資料夾';
 $('#folder-dialog-description').textContent=deleting?'刪除「'+folder.name+'」後，論文與筆記會保留，並移至未分類。':'使用專案資料夾整理相關論文，每個名稱最多 80 字。';
 $('#folder-name-label').hidden=deleting;$('#folder-name').required=!deleting;$('#folder-name').value=folder?.name||'';$('#folder-name').setCustomValidity('');
 $('#folder-error').textContent='';$('#folder-submit').textContent=deleting?'刪除資料夾':action==='rename'?'儲存名稱':'建立資料夾';
 $('#folder-dialog').showModal();if(!deleting)$('#folder-name').focus();
}
$('#folder-cancel').onclick=()=>$('#folder-dialog').close();
$('#folder-name').oninput=()=>$('#folder-name').setCustomValidity('');
$('#folder-form').onsubmit=async e=>{
 e.preventDefault();if(!folderDialogState)return;
 const {action,folder}=folderDialogState;const name=$('#folder-name').value.trim();
 if(action!=='delete'&&!name){$('#folder-name').setCustomValidity('請輸入專案名稱');$('#folder-name').reportValidity();return;}
 const button=$('#folder-submit');button.disabled=true;$('#folder-error').textContent='';
 try{
  if(action==='create'){const created=await api('/papers/folders',{method:'POST',body:JSON.stringify({name})});folders.push(created);filter='folder:'+created.id;}
  else if(action==='rename'){const updated=await api('/papers/folders/'+folder.id,{method:'PUT',body:JSON.stringify({name})});folder.name=updated.name;}
  else{await api('/papers/folders/'+folder.id,{method:'DELETE'});folders=folders.filter(f=>f.id!==folder.id);for(const p of papers)if(p.folder_id===folder.id)p.folder_id=null;if(filter==='folder:'+folder.id)filter='unfiled';}
  render();$('#folder-dialog').close();toast(action==='create'?'已建立專案資料夾':action==='rename'?'已更新專案名稱':'已刪除資料夾，論文已移至未分類');
 }catch(error){$('#folder-error').textContent=error.message;}finally{button.disabled=false;}
};

document.querySelectorAll('[data-highlight-color]').forEach(button=>button.onclick=()=>{
 highlightColor=button.dataset.highlightColor;
 document.querySelectorAll('[data-highlight-color]').forEach(swatch=>swatch.setAttribute('aria-pressed',String(swatch===button)));
});

async function restoreSession(){
 document.body.classList.add('auth-loading');$('#session-retry').hidden=true;$('#session-message').textContent='正在恢復工作空間…';
 try{
  const user=await api('/auth/me');authenticated=true;
  enterWorkspace(user.name);
  try{await loadLibrary();render();}catch(error){toast('登入仍有效，書庫載入失敗，請重新整理重試：'+error.message);}
  document.body.classList.remove('auth-loading');
 }catch(error){
  if(error.status===401){authenticated=false;document.body.classList.add('auth-view');document.body.classList.remove('auth-loading');}
  else{$('#session-message').textContent='暫時無法連上伺服器，尚未確認登入狀態。';$('#session-retry').hidden=false;}
 }
}
$('#session-retry').onclick=restoreSession;
restoreSession();

function setAIScope(scope){
 aiScope=scope;aiRequest++;
 const full=scope==='paper';
 document.querySelectorAll('[data-ai-scope]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.aiScope===scope)));
 $('#selected-quote').hidden=full;$('#selected-quote').textContent=selection||'請在左側論文選取想深入了解的原文。';
 $('#ai-paper-prompts').hidden=!full;$('#ai-selection-prompts').hidden=full;
 $('#ai-scope-help').textContent=full?'擷取整篇 PDF 的文字，可總結研究目的、方法、結果與限制。':'只針對選取原文深入解釋、翻譯或拆解推理，不會送出全文。';
 $('#ai-data-notice').textContent=full?'按下提問才會將全文文字傳給你設定的 AI。長篇會分段整理，可能產生多次 API 用量；圖片與圖表影像不會送出。':'按下提問才會傳送選取原文與問題給你設定的 AI。';
 $('#ai-question').placeholder=full?'例如：這篇論文如何驗證研究假設？':'這段的哪個概念、公式或推論讓你困惑？';
 $('#ask-ai').textContent=full?'詢問整篇論文 ↑':'深入詢問這段 ↑';
 $('#ai-source-status').textContent='';$('#ai-result').textContent=full?'選擇「總結整篇論文」，或輸入你想了解的問題。':'選取原文，再輸入你想深入了解的問題。';
}
document.querySelectorAll('[data-ai-scope]').forEach(button=>button.onclick=()=>setAIScope(button.dataset.aiScope));
$('#ai-summarize').onclick=()=>{setAIScope('paper');$('#ai-question').value='請根據整篇論文，以研究目的、核心問題、研究方法與資料、主要發現、研究貢獻、限制與適用條件分段總結，最後給我三個閱讀重點。有頁碼的證據請標明出處。';runAI();};
async function runAI(){
 if(aiBusy)return;
 if(!authenticated){toast('請先登入並設定 AI 模型');return;}
 if(!current||current.demo){toast('請先開啟自己的論文');return;}
 const question=$('#ai-question').value.trim();if(!question){toast('請輸入問題');return;}
 const scope=aiScope,quote=selection||'',paper=current,request=++aiRequest;
 if(scope==='selection'&&!quote.trim()){toast('請先在論文中選取一段原文');return;}
 if(scope==='selection'&&quote.length>20000){toast('選取原文過長，請縮小範圍或改用整篇論文模式');return;}
 aiBusy=true;$('#ask-ai').disabled=true;$('#ai-summarize').disabled=true;
 $('#ai-result').textContent=scope==='paper'?'正在擷取論文各頁文字…':'正在針對選取原文深入分析…';
 try{
  const body={paper_id:paper.id,question,scope,context:scope==='selection'?quote:''};
  if(scope==='paper'){
   const extracted=await pdfReader.extractFullText((page,total)=>{if(request===aiRequest)$('#ai-source-status').textContent='正在擷取第 '+page+' / '+total+' 頁';});
   if(request!==aiRequest||current!==paper)return;
   body.paper_context=extracted.text;
   $('#ai-source-status').textContent='文字來源：'+extracted.textPages+' / '+extracted.totalPages+' 頁'+(extracted.blankPages.length?'。第 '+extracted.blankPages.join('、')+' 頁未擷取出文字，回答不涵蓋這些頁面。':'。')+'圖片與圖表影像不在分析範圍內。';
   $('#ai-result').textContent=extracted.text.length>18000?'正在分段整理全文，再整合回答；可能需要較長時間…':'正在閱讀全文文字並整理回答…';
  }else $('#ai-source-status').textContent='文字來源：目前選取原文（'+quote.length+' 字元），未傳送全文。';
  const result=await api('/ai/ask',{method:'POST',body:JSON.stringify(body)});
  if(request===aiRequest&&current===paper){$('#ai-result').textContent=result.answer;if(result.parts>1)$('#ai-source-status').textContent+=' 已處理全部 '+result.parts+' 個文字區塊後整合回答。';}
 }catch(error){if(request===aiRequest&&current===paper)$('#ai-result').textContent=error.message;}
 finally{aiBusy=false;$('#ask-ai').disabled=false;$('#ai-summarize').disabled=false;}
}

document.querySelectorAll('[data-sign-out]').forEach(button=>button.onclick=()=>$('#sign-out').click());

function setReaderSidebar(collapsed){
 document.body.classList.toggle('reader-sidebar-collapsed',collapsed);
 const button=$('#reader-sidebar-toggle'),label=collapsed?'展開書庫側欄':'收起書庫側欄';
 button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',label);button.title=label;button.querySelector('span').textContent=collapsed?'展開書庫':'收起書庫';
}
$('#reader-sidebar-toggle').onclick=()=>setReaderSidebar(!document.body.classList.contains('reader-sidebar-collapsed'));

setupReaderSplit();
