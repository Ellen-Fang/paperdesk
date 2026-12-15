import DOMPurify from './vendor/dompurify/purify.mjs';
import {PdfReader} from './js/reader.js?v=20261215-more-shapes';
const $ = s => document.querySelector(s);
const Font=Quill.import('formats/font');Font.whitelist=['kai','sans','serif'];Quill.register(Font,true);const Size=Quill.import('attributors/style/size');Size.whitelist=['12px','14px','16px','20px','24px','32px'];Quill.register(Size,true);
const notesEditor=new Quill('#notes',{theme:'snow',placeholder:'輸入論文筆記…',modules:{toolbar:'#notes-toolbar',history:{userOnly:true}},formats:['font','size','bold','italic','underline','color','background','list','align']});
function loadNotes(p){if(p.notes_html){notesEditor.clipboard.dangerouslyPasteHTML(DOMPurify.sanitize(p.notes_html), 'silent');}else{notesEditor.setText(p.notes||'','silent');}notesEditor.history.clear();}
const key = 'paperdesk-v1';
const seeds = [
 {id:'attention',title:'Attention Is All You Need',author:'Ashish Vaswani et al.',year:'2017',tag:'機器學習',progress:33,date:'2026-12-12',star:true,demo:true},
 {id:'bert',title:'BERT: Pre-training of Deep Bidirectional Transformers',author:'Jacob Devlin et al.',year:'2018',tag:'機器學習',progress:0,date:'2026-12-11',star:false,demo:true},
 {id:'interaction',title:'Human–AI Interaction: A Research Perspective',author:'示範論文 · 工作空間預覽',year:'2024',tag:'人機互動',progress:0,date:'2026-12-10',star:false,demo:true}
];
let papers=[]; let authenticated=false;
const demoPaper={...seeds[0],notes:'',annotations:[]};
let filter='all', current=null, tool='select', selection='', selectionRange=null;
const files = new Map();
async function api(path,options={}){const response=await fetch('/api'+path,{...options,headers:{...(options.body instanceof Blob?{}:{'Content-Type':'application/json'}),...options.headers}});if(!response.ok){let error;try{error=await response.json();}catch{}throw new Error(error?.detail||'服務暫時無法使用，請稍後再試');}return response.json();}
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
 document.querySelectorAll('.sidebar > [data-filter],.nav-heading').forEach(e=>e.hidden=true);
 const recent=[...papers].filter(p=>p.lastOpened).sort((a,b)=>b.lastOpened-a.lastOpened)[0];
 $('.continue').hidden=!recent;
 if(recent){$('.continue-info h3').textContent=recent.title;$('.continue-info .pill').textContent=recent.tag;$('.continue-info p').textContent=recent.author;$('.progress-row').hidden=true;$('.continue-action > span').textContent='最近開啟';$('#continue-button').onclick=()=>openPaper(recent);}
 $('#metric-papers').textContent=String(papers.length).padStart(2,'0');$('#metric-reading').textContent=String(papers.filter(p=>p.progress>0&&p.progress<100).length).padStart(2,'0');$('#metric-notes').textContent=String(papers.filter(p=>p.notes?.trim()).length).padStart(2,'0');
 $('#count').textContent=papers.length;$('#total').textContent=String(papers.length).padStart(2,'0');
 const query=$('#search').value.toLowerCase(); let list=papers.filter(p=>(filter==='all'||filter==='recent'&&p.progress>0||filter==='star'&&p.star||p.tag===filter)&&`${p.title} ${p.author} ${p.tag}`.toLowerCase().includes(query));
 list=[...list].sort((a,b)=>$('#sort').value==='title'?a.title.localeCompare(b.title):b.date.localeCompare(a.date));
 $('#paper-list').replaceChildren(); $('#empty').hidden=!!list.length;$('#empty').textContent=filter==='star'?'尚無收藏的論文。':filter==='recent'?'尚無閱讀紀錄。':'沒有符合的論文，試試其他關鍵字。';
 for(const p of list){const row=node('div','paper-row');const title=node('button','paper-title');title.append(node('span','pdf-icon','PDF'));const info=node('span');info.append(node('strong','',p.title),node('small','',`${p.author} · ${p.year}${p.demo?' · 示範':''}`));title.append(info);title.onclick=()=>openPaper(p);const star=node('button',`star ${p.star?'on':''}`,p.star?'★':'☆');star.setAttribute('aria-label',p.star?'取消收藏':'收藏');star.onclick=()=>{p.star=!p.star;persist();render();};row.append(title,node('span','pill',p.tag),node('span','row-progress',p.progress?`已閱讀 ${p.progress}%`:'尚未開始'),node('span','date',p.date),star);$('#paper-list').append(row);}
}
$('#search').oninput=render;$('#sort').onchange=render;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));$('#list-title').firstChild.textContent=(filter==='all'?'所有論文':filter==='recent'?'最近閱讀':filter==='star'?'已收藏':filter)+' ';render();});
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
async function openPaper(p){current=p;selection='';selectionRange=null;$('#selected-quote').textContent='尚未選取原文';$('#ai-result').textContent='僅會傳送引用原文與你的問題，不會自動上傳整篇 PDF。';$('#library').hidden=true;$('#reader').hidden=false;$('#reader-title').textContent=p.title;loadNotes(p);$('#selection-actions').hidden=true;$('#demo-paper').hidden=!p.demo;$('#pdf-frame').hidden=p.demo;$('#reader-hint').textContent='選取文字可加註解；手寫模式使用滑鼠或觸控筆';document.querySelectorAll('[data-tool],#ink-undo').forEach(b=>b.disabled=p.demo);setInkTool('select');$('#pdf-workspace').hidden=p.demo;$('#pdf-frame').hidden=true;if(!p.demo){await pdfReader.open(p);}else{$('#demo-paper h1').textContent=p.title;document.querySelectorAll('#demo-paper mark').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));}if(!p.progress)p.progress=1;p.lastOpened=Date.now();persist();renderAnnotations();setTab('notes');}
$('#open-demo').onclick=()=>openPaper(demoPaper);
$('#back').onclick=()=>{$('#reader').hidden=true;$('#library').hidden=false;render();};
let noteTimer;notesEditor.on('text-change',()=>{if(!current)return;current.notes=notesEditor.getText().trimEnd();current.notes_html=DOMPurify.sanitize(notesEditor.getSemanticHTML());$('#save-state').textContent=current.demo?'示範筆記':'儲存中…';clearTimeout(noteTimer);noteTimer=setTimeout(()=>persist(),500);});

function setTab(tab){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));['notes','annotations','ai'].forEach(t=>$('#'+t+'-panel').hidden=t!==tab);}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
function setInkTool(mode){tool=mode;$('#shape-menu').hidden=true;$('#shape-menu-toggle').setAttribute('aria-expanded','false');const shapes={"line": "直線", "dashed": "虛線", "arrow": "箭頭", "double-arrow": "雙向箭頭", "rectangle": "矩形", "square": "正方形", "ellipse": "橢圓", "circle": "正圓", "triangle": "三角形", "diamond": "菱形", "star": "星形", "bubble": "對話框"};$('#shape-menu-toggle').textContent=(shapes[mode]||'◇ 線條與圖形')+' ⌄';$('#shape-menu-toggle').classList.toggle('selected',!!shapes[mode]);document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('selected',b.dataset.tool===mode));if(current&&!current.demo)pdfReader.setMode(mode);const preset=mode==='marker'?inkPresets.marker:inkPresets.pen;$('#ink-color').value=preset.color;$('#ink-width').replaceChildren(...(mode==='marker'?[['0.012','細'],['0.022','中'],['0.035','粗']]:[['0.002','細'],['0.004','中'],['0.008','粗']]).map(([v,t])=>new Option(t,v)));$('#ink-width').value=preset.width;}
const inkPresets={pen:{color:'#315f9f',width:'0.004'},marker:{color:'#f3cd45',width:'0.022'}};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setInkTool(pdfReader.mode===b.dataset.tool?'select':b.dataset.tool));
$('#ink-color').oninput=e=>{const preset=tool==='marker'?'marker':'pen';inkPresets[preset].color=e.target.value;pdfReader.brushes[preset].color=e.target.value;};
$('#ink-width').onchange=e=>{const preset=tool==='marker'?'marker':'pen';inkPresets[preset].width=e.target.value;pdfReader.brushes[preset].width=Number(e.target.value);};
$('#ink-undo').onclick=()=>pdfReader.undo();

$('#demo-paper').addEventListener('mouseup',()=>{const s=window.getSelection();if(s.isCollapsed||!$('#demo-paper').contains(s.anchorNode)||!$('#demo-paper').contains(s.focusNode))return;selection=s.toString().trim();selectionRange=s.getRangeAt(0).cloneRange();$('#selected-quote').textContent=selection;showSelectionActions();if(tool==='highlight')addAnnotation('highlight');});
function addAnnotation(type,commentValue=null){if(!selection||!selectionRange){toast('請先選取示範文件中的一段文字。');return;}let comment='';if(type==='comment'){if(commentValue===null){requestComment();return;}comment=commentValue;if(comment===null)return;if(!comment.trim())return;}const id=crypto.randomUUID();current.annotations??=[];current.annotations.push({id,text:selection,comment,type});if(type==='highlight'){try{const mark=document.createElement('mark');mark.dataset.id=id;mark.append(selectionRange.extractContents());selectionRange.insertNode(mark);}catch{toast('已儲存重點，可在註記側欄查看。');}}persist();renderAnnotations();window.getSelection().removeAllRanges();selectionRange=null;setTab('annotations');}

function removeAnnotation(id){current.annotations=(current.annotations||[]).filter(a=>a.id!==id);document.querySelectorAll('mark').forEach(m=>{if(m.dataset.id===id)m.replaceWith(document.createTextNode(m.textContent));});if(current&&!current.demo)pdfReader.paint();persist();renderAnnotations();}
$('#demo-paper').onclick=e=>{const mark=e.target.closest('mark');if(mark&&tool==='erase')removeAnnotation(mark.dataset.id);};
function renderAnnotations(){const box=$('#annotations-list');box.replaceChildren();if(!current.annotations?.length)box.append(node('p','muted','尚無註記。選取示範文件文字，畫下第一個重點。'));for(const a of current.annotations||[]){const item=node('div','annotation');item.append(node('small','muted',a.type==='ink'?`第 ${a.page} 頁 · ${{line:'直線',arrow:'箭頭',rectangle:'矩形',ellipse:'圓形'}[a.shape]||(a.brush==='marker'?'手繪螢光筆':'手寫')}`:a.type==='highlight'?`第 ${a.page||1} 頁 · 螢光筆`:`第 ${a.page||1} 頁 · 註解`),node('p','',a.text));if(a.comment)item.append(node('p','',a.comment));const del=node('button','','移除');del.onclick=()=>removeAnnotation(a.id);item.append(del);box.append(item);}}
$('#export').onclick=()=>{const lines=[`# ${current.title}`,'',current.notes||'（尚無筆記）','','## 重點與註解',...(current.annotations||[]).flatMap(a=>[`> ${a.text}`,'',a.comment||'',''])];const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=current.title.replace(/[<>:"/\\|?*]/g,'_')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#notion-export').onclick=()=>toast('Notion 尚未串接，目前可先匯出 Markdown 筆記。');
document.querySelectorAll('[data-question]').forEach(b=>b.onclick=()=>$('#ai-question').value=b.dataset.question);
$('#ask-ai').onclick=async()=>{if(!authenticated){toast('請先登入並設定 AI 模型');return;}if(!current||current.demo){toast('請先開啟自己的論文');return;}const question=$('#ai-question').value.trim();if(!question){toast('請輸入問題');return;}const button=$('#ask-ai');const paper=current;button.disabled=true;$('#ai-result').textContent='正在取得回應…';try{const result=await api('/ai/ask',{method:'POST',body:JSON.stringify({paper_id:paper.id,question,context:selection||''})});if(current===paper)$('#ai-result').textContent=result.answer;}catch(error){if(current===paper)$('#ai-result').textContent=error.message;}finally{button.disabled=false;}};
async function openSettings(){if(!authenticated){toast('請先登入以設定個人串接');return;}$('#settings').showModal();updateProviderGuide();$('#ai-key').value='';$('#ai-settings-feedback').textContent='';try{const state=await api('/ai/settings');$('#ai-connection-status').textContent=state.connected?`已連接 · ${state.provider} / ${state.model}`:'尚未連接';$('#ai-disconnect').hidden=!state.connected;if(state.connected){$('#ai-provider').value=state.provider;$('#ai-model').replaceChildren(new Option(state.model,state.model));$('#ai-model').value=state.model;$('#ai-key').placeholder='已儲存，留空可沿用金鑰';updateProviderGuide();}}catch(error){$('#ai-settings-feedback').textContent=error.message;}}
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
$('#auth-form').onsubmit=async e=>{e.preventDefault();if(authMode==='success'){authStep('login');$('#auth-feedback').textContent='';return;}const button=$('#auth-submit');button.disabled=true;$('#auth-feedback').textContent='';try{if(authMode==='setup'){const result=await api('/auth/complete-registration',{method:'POST',body:JSON.stringify({token:setupToken,password:$('#auth-password').value,confirm_password:$('#auth-confirm').value})});setupToken='';$('#auth-password').value='';$('#auth-confirm').value='';authStep('success');$('#auth-feedback').textContent=result.message;return;}const user=await api('/auth/'+(authMode==='register'?'register':'login'),{method:'POST',body:JSON.stringify({email:$('#auth-email').value,...(authMode==='register'?{name:$('#auth-name').value.trim()}:{password:$('#auth-password').value})})});if(user.verification_required){authStep('waiting');$('#auth-feedback').textContent='驗證信已寄出，請開啟信中的連結以設定密碼。';return;}papers=await api('/papers');authenticated=true;enterWorkspace(user.name);}catch(error){$('#auth-feedback').textContent=error.message;}finally{button.disabled=false;}};
$('#guest-entry').onclick=()=>{authenticated=false;papers=[];enterWorkspace('示範訪客');openPaper(demoPaper);};
const profile=$('.profile');function toggleAccount(){const menu=$('#account-menu');menu.hidden=!menu.hidden;profile.setAttribute('aria-expanded',String(!menu.hidden));}
profile.onclick=toggleAccount;profile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleAccount();}};
$('#account-settings').onclick=()=>{$('#account-menu').hidden=true;profile.setAttribute('aria-expanded','false');openSettings();};
$('#sign-out').onclick=async()=>{try{await saving;if(authenticated)await api('/auth/logout',{method:'POST'});}catch(error){toast(error.message);return;}authenticated=false;papers=[];document.body.classList.add('auth-view');$('#account-menu').hidden=true;profile.setAttribute('aria-expanded','false');$('#reader').hidden=true;$('#library').hidden=false;$('#pdf-frame').src='about:blank';if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}current=null;$('#auth-form').reset();$('#auth-email').focus();};
render();

(async()=>{try{const user=await api("/auth/me");papers=await api("/papers");authenticated=true;enterWorkspace(user.name);}catch{}})();

$('#resend-verification').onclick=async()=>{if(!$('#auth-form').reportValidity())return;const b=$('#resend-verification');b.disabled=true;try{const result=await api('/auth/resend-verification',{method:'POST',body:JSON.stringify({email:$('#auth-email').value})});authStep('waiting');$('#auth-feedback').textContent=result.message;}catch(error){$('#auth-feedback').textContent=error.message;}finally{b.disabled=false;}};
(async()=>{if(!location.hash.startsWith('#verify='))return;const token=location.hash.slice(8);history.replaceState(null,'',location.pathname);try{const result=await api('/auth/verify-email',{method:'POST',body:JSON.stringify({token})});setupToken=result.setup_token;authStep('setup');$('#auth-feedback').textContent=result.message;}catch(error){authStep('register');$('#auth-feedback').textContent=error.message;}})();

authStep('login');

function updateProviderGuide(){const guides={openai:['https://platform.openai.com/api-keys','登入 OpenAI 開發者平台，在 API keys 建立新的 Secret key，再複製到下方。ChatGPT 訂閱與 API 用量分開計費。'],gemini:['https://aistudio.google.com/apikey','登入 Google AI Studio，在 API keys 建立金鑰，選擇或建立專案後複製。可用模型與額度依帳號而定。'],anthropic:['https://platform.claude.com/settings/keys','登入 Claude 開發者平台，在 API keys 建立金鑰，再複製到下方。Claude 聊天訂閱與 API 用量分開計費。']};const [url,text]=guides[$('#ai-provider').value];$('#provider-guide').textContent=text;$('#provider-key-link').href=url;}
$('#ai-load-models').onclick=async()=>{const button=$('#ai-load-models');const provider=$('#ai-provider').value;button.disabled=true;$('#ai-settings-feedback').textContent='正在讀取模型清單…';try{const result=await api('/ai/models',{method:'POST',body:JSON.stringify({provider,api_key:$('#ai-key').value||null})});if(provider!==$('#ai-provider').value)return;$('#ai-model').replaceChildren(new Option('請選擇模型',''),...result.models.map(m=>new Option(m.name,m.id)));$('#ai-settings-feedback').textContent=result.models.length?'請選擇模型後，按「儲存並測試連線」。':'此帳號沒有列出可用的文字模型，請確認供應商權限。';}catch(error){$('#ai-settings-feedback').textContent=error.message;}finally{button.disabled=false;}};

function showSelectionActions(){const menu=$('#selection-actions');const s=window.getSelection();if(!s.rangeCount||!selection)return;const r=s.getRangeAt(0).getBoundingClientRect();menu.hidden=false;const width=Math.min(390,window.innerWidth-24);menu.style.width=width+'px';menu.style.left=Math.max(12,Math.min(window.innerWidth-width-12,r.left))+'px';menu.style.top=Math.min(window.innerHeight-65,Math.max(10,r.bottom+9))+'px';}
function requestComment(){if(current&&!current.demo)selection=pdfReader.selection?.text||selection;if(!selection?.trim()){toast('請先選取論文原文');return;}$('#selection-actions').hidden=true;$('#comment-quote').textContent=selection;$('#comment-input').value='';$('#comment-dialog').showModal();$('#comment-input').focus();}
$('#comment-cancel').onclick=()=>$('#comment-dialog').close();
$('#comment-form').onsubmit=e=>{e.preventDefault();const text=$('#comment-input').value.trim();if(!text)return;if(current.demo)addAnnotation('comment',text);else pdfReader.annotate('comment',text);$('#comment-dialog').close();setTab('annotations');};
$('#selection-comment').onclick=requestComment;
$('#selection-highlight').onclick=()=>{if(current.demo)addAnnotation('highlight');else pdfReader.annotate('highlight');$('#selection-actions').hidden=true;};
$('#selection-ai').onclick=()=>{$('#selection-actions').hidden=true;setTab('ai');$('#ai-question').focus();};
$('#selection-actions').addEventListener('pointerdown',e=>e.preventDefault());
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#selection-actions')&&!e.target.closest('.textLayer')&&!e.target.closest('#demo-paper'))$('#selection-actions').hidden=true;});



$('#selection-remove').onclick=()=>{if(!current)return;if(current.demo){const matching=(current.annotations||[]).filter(a=>a.type!=='ink'&&(a.text.includes(selection)||selection.includes(a.text)));if(!matching.length){toast('選取範圍內沒有文字標記');return;}matching.forEach(a=>removeAnnotation(a.id));}else{const count=pdfReader.removeSelected();if(!count)toast('選取範圍內沒有文字標記');}$('#selection-actions').hidden=true;};


$('#ruler-toggle').onclick=()=>{if(!current||current.demo){toast('請開啟已上傳的 PDF 使用尺規');return;}const visible=pdfReader.ruler.toggle();$('#ruler-toggle').classList.toggle('selected',visible);$('#ruler-toggle').setAttribute('aria-pressed',String(visible));};

$('#shape-menu-toggle').onclick=()=>{const menu=$('#shape-menu');menu.hidden=!menu.hidden;$('#shape-menu-toggle').setAttribute('aria-expanded',String(!menu.hidden));};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.shape-picker')){$('#shape-menu').hidden=true;$('#shape-menu-toggle').setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#shape-menu').hidden){$('#shape-menu').hidden=true;$('#shape-menu-toggle').setAttribute('aria-expanded','false');$('#shape-menu-toggle').focus();}});
