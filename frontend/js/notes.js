import {noteIcons} from './note-icons.js';
import DOMPurify from '../vendor/dompurify/purify.mjs';

export function createNotesEditor(){
 const $=selector=>document.querySelector(selector);
 const Font=Quill.import('formats/font');Font.whitelist=['kai','sans','serif','ming','arial','mono'];Quill.register(Font,true);
 const Size=Quill.import('attributors/style/size');Size.whitelist=['12px','14px','16px','18px','20px','24px','28px','32px'];Quill.register(Size,true);
 const Embed=Quill.import('blots/block/embed');
 class Divider extends Embed{static blotName='divider';static tagName='hr';}
 Quill.register(Divider,true);
 const editor=new Quill('#notes',{theme:'snow',placeholder:'寫下筆記，或輸入 / 選擇區塊…',modules:{toolbar:false,history:{userOnly:true}},formats:['font','size','bold','italic','underline','strike','code','color','background','list','align','header','blockquote','code-block','link','indent','divider']});
 editor.root.setAttribute('aria-label','論文筆記內容');editor.root.setAttribute('role','textbox');editor.root.setAttribute('aria-multiline','true');
 const documentArea=$('#notes').closest('.notes-document');
 const placeholder='寫下筆記，或輸入 / 選擇區塊…';
 function hideWritingHint(){documentArea.classList.add('is-writing');editor.root.dataset.placeholder='';$('#notes-inline-hint').hidden=true;}
 function syncWritingHint(){
  const hasContent=!!editor.getText().replace(/[\s\uFEFF\u200B]/g,'')||editor.getContents().ops.some(op=>typeof op.insert==='object');
  documentArea.classList.toggle('is-writing',hasContent);editor.root.dataset.placeholder=hasContent?'':placeholder;$('#notes-inline-hint').hidden=hasContent;
 }
 editor.root.addEventListener('beforeinput',e=>{if(e.inputType?.startsWith('insert'))hideWritingHint();});
 editor.root.addEventListener('compositionstart',hideWritingHint);
 editor.root.addEventListener('compositionend',()=>queueMicrotask(syncWritingHint));
 editor.on('text-change',()=>queueMicrotask(syncWritingHint));
 const menu=$('#notes-block-menu'),formatMenu=$('#notes-format-menu'),options=$('#notes-block-options');
 // Fixed popovers must escape the sidebar's backdrop-filter containing block.
 document.body.append(menu);
 const blocks=[
  {name:'文字',hint:'開始寫下一段想法',icon:'Aa',key:'text paragraph'},
  {name:'標題 1',hint:'主要章節',icon:'H1',key:'h1 heading'},
  {name:'標題 2',hint:'次要章節',icon:'H2',key:'h2 heading'},
  {name:'標題 3',hint:'小節標題',icon:'H3',key:'h3 heading'},
  {name:'項目清單',hint:'整理重點',icon:'•',key:'bullet list'},
  {name:'編號清單',hint:'依序列出步驟',icon:'1.',key:'number ordered list'},
  {name:'待辦清單',hint:'可勾選的研究任務',icon:'☑',key:'todo task checklist'},
  {name:'引用',hint:'摘錄原文或重要觀點',icon:'❝',key:'quote blockquote'},
  {name:'程式碼',hint:'保留程式碼與縮排',icon:'</>',key:'code'},
  {name:'分隔線',hint:'分開不同段落',icon:'—',key:'divider hr'}
 ];
 let slash=null,range=null,filtered=blocks,active=0,linkRange=null,insertAfter=false;
 function hideBlocks(){menu.hidden=true;slash=null;insertAfter=false;$('#notes-insert').setAttribute('aria-expanded','false');editor.root.removeAttribute('aria-controls');}
 function position(popover,index){
  const bounds=editor.getBounds(index);if(!bounds)return;
  const box=editor.container.getBoundingClientRect();
  const left=box.left+bounds.left,top=box.top+bounds.bottom+8;
  popover.style.left=Math.max(8,Math.min(left,innerWidth-popover.offsetWidth-8))+'px';
  popover.style.top=Math.max(8,Math.min(top,innerHeight-popover.offsetHeight-8))+'px';
 }
 function drawOptions(query=''){
  filtered=blocks.filter(b=>(b.name+' '+b.key).toLowerCase().includes(query.toLowerCase()));active=0;options.replaceChildren();
  for(const block of filtered){
   const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');
   const icon=document.createElement('span');icon.className='notes-block-icon';const iconKey={'項目清單':'bullet','編號清單':'ordered','待辦清單':'todo','引用':'quote','程式碼':'code','分隔線':'divider'}[block.name];if(iconKey)icon.innerHTML=noteIcons[iconKey];else icon.textContent=block.icon;
   const copy=document.createElement('span'),title=document.createElement('strong'),hint=document.createElement('small');title.textContent=block.name;hint.textContent=block.hint;copy.append(title,hint);button.append(icon,copy);
   button.onclick=()=>applyBlock(block);options.append(button);
  }
  if(!filtered.length){const empty=document.createElement('p');empty.className='notes-menu-empty';empty.textContent='沒有符合的區塊';options.append(empty);}
  highlightOption();
 }
 function highlightOption(){[...options.querySelectorAll('button')].forEach((button,i)=>{button.classList.toggle('active',i===active);if(i===active){const top=button.offsetTop,bottom=top+button.offsetHeight;if(top<menu.scrollTop)menu.scrollTop=top;else if(bottom>menu.scrollTop+menu.clientHeight)menu.scrollTop=bottom-menu.clientHeight;}});}
 function openBlocks(index,query=''){
  range={index,length:0};menu.querySelector('.notes-menu-caption').textContent=insertAfter?'新增至目前段落下方 · 選擇區塊類型':'將目前段落轉為 · ↑ ↓ 選擇，Enter 套用';menu.hidden=false;drawOptions(query);position(menu,index);$('#notes-insert').setAttribute('aria-expanded','true');editor.root.setAttribute('aria-controls','notes-block-menu');
 }
 function applyBlock(block){
  const target=range||editor.getSelection()||{index:editor.getLength()-1,length:0};
  editor.history.cutoff();let index=target.index;
  if(insertAfter&&slash===null){const [line,offset]=editor.getLine(index);const start=index-offset,end=start+line.length()-1;if(editor.getText(start,line.length()).trim()||line.domNode.tagName==='HR'){editor.insertText(end,'\n','user');index=end+1;}}
  if(slash!==null){editor.deleteText(slash,target.index-slash,'user');index=slash;}
  hideBlocks();
  editor.formatLine(index,1,{'header':false,'list':false,'blockquote':false,'code-block':false},'user');
  const values={'標題 1':['header',1],'標題 2':['header',2],'標題 3':['header',3],'項目清單':['list','bullet'],'編號清單':['list','ordered'],'待辦清單':['list','unchecked'],'引用':['blockquote',true],'程式碼':['code-block',true]};
  if(block.name==='分隔線'){
   const [line,offset]=editor.getLine(index);const end=index-offset+line.length()-1;
   editor.insertText(end,'\n','user');editor.insertEmbed(end+1,'divider',true,'user');index=end+2;
   if(index>=editor.getLength()-1)editor.insertText(index,'\n','user');
  }else if(values[block.name]){const [name,value]=values[block.name];editor.formatLine(index,1,name,value,'user');}
  range={index,length:0};editor.setSelection(index,0,'silent');editor.focus();syncToolbar();editor.history.cutoff();
 }
 $('#notes-insert').onmousedown=e=>e.preventDefault();
 $('#notes-insert').onclick=()=>{if(!menu.hidden){hideBlocks();return;}slash=null;insertAfter=true;const selected=editor.getSelection()||range||{index:editor.getLength()-1};openBlocks(selected.index);};
 menu.addEventListener('mousedown',e=>e.preventDefault());
 editor.root.addEventListener('keydown',e=>{
  if(menu.hidden||e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();hideBlocks();}
  else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(filtered.length)active=(active+(e.key==='ArrowDown'?1:-1)+filtered.length)%filtered.length;highlightOption();}
  else if(e.key==='Enter'&&filtered.length){e.preventDefault();e.stopImmediatePropagation();applyBlock(filtered[active]);}
 },true);
 function inspectSlash(){
  const selected=editor.getSelection();if(!selected||selected.length){hideBlocks();return;}
  const [line,offset]=editor.getLine(selected.index);if(!line)return;
  const start=selected.index-offset,prefix=editor.getText(start,offset);
  if(/^\/[\p{L}\p{N} _-]*$/u.test(prefix)&&!editor.getFormat(selected.index)['code-block']){insertAfter=false;slash=start;openBlocks(selected.index,prefix.slice(1));}
  else if(slash!==null)hideBlocks();
 }
 editor.on('text-change',(_delta,_old,source)=>{if(source==='user')queueMicrotask(inspectSlash);});

 function syncToolbar(){
  const target=range||{index:0,length:0};const formats=editor.getFormat(target);$('#notes-link-open').disabled=!target.length;$('#notes-clear-format').disabled=!target.length;
  formatMenu.querySelectorAll('[data-note-format]').forEach(button=>button.setAttribute('aria-pressed',String(!!formats[button.dataset.noteFormat])));
  $('#notes-size').value=formats.size||'16px';$('#notes-font').value=formats.font||'kai';
  $('#notes-block-style').value=formats.header?'標題 '+formats.header:formats.blockquote?'引用':formats['code-block']?'程式碼':'文字';
  formatMenu.querySelectorAll('[data-note-color]').forEach(button=>button.setAttribute('aria-pressed',String((formats.color||'')===button.dataset.noteColor)));
  formatMenu.querySelectorAll('[data-note-background]').forEach(button=>button.setAttribute('aria-pressed',String((formats.background||'')===button.dataset.noteBackground)));
 }
 editor.on('selection-change',selected=>{
  if(!selected)return;range={...selected};syncToolbar();
  if(selected.length)hideBlocks();else if(slash!==null)inspectSlash();
 });
 // Keep the selection when toolbar controls take focus, including native selects.
 formatMenu.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});
 function applyInline(name,value){
  const target={...(range||{index:editor.getLength()-1,length:0})};
  editor.history.cutoff();
  if(target.length)editor.formatText(target.index,target.length,name,value,'user');
  else{editor.setSelection(target,'silent');editor.format(name,value,'user');}
  range=target;editor.setSelection(target,'silent');editor.focus();syncToolbar();editor.history.cutoff();
 }
 formatMenu.querySelectorAll('[data-note-format]').forEach(button=>button.onclick=()=>{
  const name=button.dataset.noteFormat;applyInline(name,!editor.getFormat(range||{index:editor.getLength()-1,length:0})[name]);
 });
 $('#notes-font').onchange=e=>applyInline('font',e.target.value==='kai'?false:e.target.value);
 $('#notes-size').onchange=e=>applyInline('size',e.target.value==='16px'?false:e.target.value);
 $('#notes-block-style').onchange=e=>{slash=null;insertAfter=false;const block=blocks.find(b=>b.name===e.target.value);if(block)applyBlock(block);syncToolbar();};
 formatMenu.querySelectorAll('[data-note-block]').forEach(button=>button.onclick=()=>{slash=null;insertAfter=false;applyBlock(blocks.find(b=>b.name===button.dataset.noteBlock));syncToolbar();});
 const colors=[['預設','', ''],['灰色','#787774','#f1f1ef'],['棕色','#956b52','#f4eeee'],['橙色','#c77830','#fbecdd'],['黃色','#aa8b24','#fff3bf'],['綠色','#448361','#e4f2e9'],['藍色','#3476a5','#e1effa'],['紫色','#9065b0','#f0e7f6'],['粉紅色','#b75987','#f9e5ef'],['紅色','#c4554d','#fce6e3']];
 for(const [name,color,background] of colors){
  for(const [target,property,value] of [['#notes-text-colors','color',color],['#notes-background-colors','background',background]]){
   const button=document.createElement('button');button.type='button';button.textContent=property==='color'?'A':'';button.setAttribute('aria-label',name+(property==='color'?'文字':'底色'));button.title=name;button.dataset[property==='color'?'noteColor':'noteBackground']=value;
   button.style.color=color||'#37352f';button.style.backgroundColor=property==='background'?background||'white':'white';
   button.onclick=()=>{applyInline(property,value||false);$('#notes-colors').open=false;};$(target).append(button);
  }
 }
 $('#notes-clear-format').onclick=()=>{if(range?.length){const target={...range};editor.removeFormat(target.index,target.length,'user');range=target;editor.setSelection(target,'silent');editor.focus();syncToolbar();}};
 $('#notes-link-open').onclick=()=>{if(!range?.length){$('#notes-link-error').textContent='';editor.focus();return;}linkRange={...range};$('#notes-link-url').value=editor.getFormat(range).link||'';$('#notes-link-error').textContent='';$('#notes-link-dialog').showModal();$('#notes-link-url').focus();};
 $('#notes-link-cancel').onclick=()=>$('#notes-link-dialog').close();
 $('#notes-link-form').onsubmit=e=>{e.preventDefault();const url=$('#notes-link-url').value.trim();if(!/^https?:\/\//i.test(url)){$('#notes-link-error').textContent='請使用 http:// 或 https:// 網址';return;}if(linkRange)editor.formatText(linkRange.index,linkRange.length,'link',url,'user');$('#notes-link-dialog').close();if(linkRange)editor.setSelection(linkRange,'silent');};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#notes-block-menu,#notes-insert,#notes'))hideBlocks();if(!e.target.closest('#notes-format-menu'))$('#notes-colors').open=false;});
 const closePopovers=()=>{hideBlocks();};
 window.addEventListener('resize',closePopovers);document.querySelector('.reader-panel').addEventListener('scroll',()=>{if(!menu.hidden&&range)position(menu,range.index);});
 document.querySelectorAll('[data-tab],#back,#sign-out,#reader-sidebar-toggle').forEach(button=>button.addEventListener('click',closePopovers));
 return {editor,load(paper){closePopovers();range=null;linkRange=null;if(paper.notes_html)editor.clipboard.dangerouslyPasteHTML(DOMPurify.sanitize(paper.notes_html),'silent');else editor.setText(paper.notes||'','silent');editor.history.clear();syncToolbar();syncWritingHint();}};
}
