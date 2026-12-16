import * as pdfjs from '../vendor/pdfjs/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
const NS='http://www.w3.org/2000/svg';
export class PdfReader{
 constructor(host,{save,quote,comment}){this.comment=comment;this.host=host;this.save=save;this.quote=quote;this.page=1;this.zoom=1;this.generation=0;this.history=[];this.build();}
 build(){this.host.innerHTML='<div class="pdf-controls"><button data-action="prev" aria-label="上一頁">←</button><span class="pdf-page-label"></span><button data-action="next" aria-label="下一頁">→</button><select aria-label="縮放"><option value="0.75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option><option value="1.5">150%</option></select></div><div class="pdf-message" role="status"></div><div class="pdf-sheet"><canvas></canvas><div class="textLayer"></div><svg class="ink-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg></div>';
 this.controls=this.host.querySelector('.pdf-controls');document.querySelector('#reader-pagination').replaceChildren(this.controls);
 this.sheet=this.host.querySelector('.pdf-sheet');this.svg=this.host.querySelector('svg');this.text=this.host.querySelector('.textLayer');
 this.controls.querySelector('[data-action=prev]').onclick=()=>this.go(-1);this.controls.querySelector('[data-action=next]').onclick=()=>this.go(1);
 this.controls.querySelector('select').onchange=e=>{this.zoom=Number(e.target.value);this.render();};
 this.resizeObserver=new ResizeObserver(()=>{clearTimeout(this.resizeTimer);this.resizeTimer=setTimeout(()=>{if(this.doc&&!this.host.hidden&&this.host.getClientRects().length)this.render();},120);});this.resizeObserver.observe(this.host.parentElement);
 this.text.addEventListener('mouseup',()=>this.capture());this.text.addEventListener('touchend',()=>setTimeout(()=>this.capture(),100));
 }
 async open(paper){
  const reuse=this.paper?.id===paper.id?this.doc:null,previous=this.doc,generation=++this.generation;
  this.doc=reuse||null;this.renderTask?.cancel();this.textTask?.cancel();
  this.paper=paper;this.page=1;this.fullText=null;this.history=[];this.selection=null;
  this.host.querySelector('.pdf-message').textContent='載入 PDF…';this.sheet.hidden=true;
  try{
   if(reuse){await this.render();return;}
   await previous?.destroy();
   const doc=await pdfjs.getDocument({url:'/api/papers/'+paper.id+'/file',isEvalSupported:false}).promise;
   if(generation!==this.generation){await doc.destroy();return;}
   this.doc=doc;await this.render();
  }catch{if(generation===this.generation)this.host.querySelector('.pdf-message').textContent='無法開啟 PDF，請確認文件有效且已登入。';}
 }
 async extractFullText(onProgress=()=>{}){
  if(this.fullText)return this.fullText;
  const doc=this.doc,generation=this.generation;
  if(!doc||this.sheet.hidden)throw new Error('論文尚未載入完成，請稍後重試');
  const pages=[],blankPages=[];let length=0;
  for(let number=1;number<=doc.numPages;number++){
   if(generation!==this.generation)throw new Error('論文已切換，請在目前論文重新提問');
   onProgress(number,doc.numPages);
   let text;
   try{const page=await doc.getPage(number);const content=await page.getTextContent();text=content.items.filter(item=>typeof item.str==='string').map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim();}
   catch{throw new Error('第 '+number+' 頁文字擷取失敗，未送出不完整的全文，請稍後重試');}
   if(!text){blankPages.push(number);continue;}
   const section='[第 '+number+' 頁]\n'+text;length+=section.length+2;
   if(length>240000)throw new Error('全文文字超過目前 24 萬字元上限，請改用選取片段提問；沒有送出截斷的全文。');
   pages.push(section);
  }
  if(!pages.length)throw new Error('這份 PDF 沒有可擷取的文字，可能是掃描圖片；請先進行 OCR 再使用全文問答。');
  if(generation!==this.generation)throw new Error('論文已切換，請重新提問');
  this.fullText={text:pages.join('\n\n'),totalPages:doc.numPages,textPages:pages.length,blankPages};return this.fullText;
 }
 async go(delta){if(!this.doc||this.busy)return;const page=Math.max(1,Math.min(this.doc.numPages,this.page+delta));if(page===this.page)return;this.page=page;this.selection=null;this.paper.progress=Math.round(this.page/this.doc.numPages*100);this.save();await this.render();}
 async render(){
  if(!this.doc||!this.host.getClientRects().length)return;
  if(this.busy){this.renderPending=true;return;}
  const doc=this.doc,generation=this.generation,pageNumber=this.page;
  this.busy=true;this.sheet.hidden=true;
  try{
   const page=await doc.getPage(pageNumber);if(generation!==this.generation)return;
   const base=page.getViewport({scale:1}),available=Math.max(1,this.host.parentElement.clientWidth);
   const viewport=page.getViewport({scale:available/base.width*this.zoom});
   const canvas=this.host.querySelector('canvas'),ratio=Math.min(devicePixelRatio||1,2);
   canvas.width=viewport.width*ratio;canvas.height=viewport.height*ratio;
   canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
   this.sheet.style.width=viewport.width+'px';this.sheet.style.height=viewport.height+'px';this.sheet.style.setProperty('--scale-factor',viewport.scale);
   this.renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[ratio,0,0,ratio,0,0]});
   await this.renderTask.promise;if(generation!==this.generation)return;
   const content=await page.getTextContent();if(generation!==this.generation)return;
   this.text.replaceChildren();this.textTask=new pdfjs.TextLayer({textContentSource:content,container:this.text,viewport});
   await this.textTask.render();if(generation!==this.generation)return;
   this.controls.querySelector('.pdf-page-label').textContent=pageNumber+' / '+doc.numPages;
   this.controls.querySelector('[data-action=prev]').disabled=pageNumber===1;
   this.controls.querySelector('[data-action=next]').disabled=pageNumber===doc.numPages;
   this.host.querySelector('.pdf-message').textContent='';this.paint();this.sheet.hidden=false;
  }catch{if(generation===this.generation)this.host.querySelector('.pdf-message').textContent='此頁無法顯示，請嘗試其他頁。';}
  finally{this.busy=false;this.renderTask=null;this.textTask=null;if(this.renderPending){this.renderPending=false;this.render();}}
 }
 capture(){const selection=window.getSelection();if(!selection.rangeCount||selection.isCollapsed)return;const range=selection.getRangeAt(0);if(!this.text.contains(range.startContainer)||!this.text.contains(range.endContainer))return;const box=this.sheet.getBoundingClientRect();const clamp=v=>Math.max(0,Math.min(1,v));this.selection={text:selection.toString(),rects:[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>({x:clamp((r.x-box.x)/box.width),y:clamp((r.y-box.y)/box.height),width:clamp(r.width/box.width),height:clamp(r.height/box.height)}))};this.quote(this.selection.text);}
 annotate(type,commentValue=null,color='#f3cd45'){this.captureGuard=true;const selected=this.selection;if(!selected?.text){alert('請先選取 PDF 文字；掃描文件可能沒有可選取的文字。');return;}if(type==='comment'&&commentValue===null){this.comment();return;}const comment=type==='comment'?commentValue:'';if(comment===null||type==='comment'&&!comment.trim())return;this.snapshot();this.paper.annotations??=[];this.paper.annotations.push({id:crypto.randomUUID(),type,page:this.page,text:selected.text,comment,rects:selected.rects,color:/^#[0-9a-fA-F]{6}$/.test(color)?color:'#f3cd45'});this.selection=null;window.getSelection().removeAllRanges();this.commit();}
 undo(){const previous=this.history.pop();if(previous){this.paper.annotations=previous;this.commit();}}
 removeSelected(){if(!this.selection)return 0;const rects=this.selection.rects;const hits=(this.paper.annotations||[]).filter(a=>a.page===this.page&&a.type!=='ink'&&(a.rects||[]).some(r=>rects.some(q=>r.x<q.x+q.width&&r.x+r.width>q.x&&r.y<q.y+q.height&&r.y+r.height>q.y)));if(!hits.length)return 0;this.snapshot();const ids=new Set(hits.map(a=>a.id));this.paper.annotations=this.paper.annotations.filter(a=>!ids.has(a.id));this.commit();return hits.length;}
 snapshot(){this.history.push(structuredClone(this.paper.annotations||[]));if(this.history.length>20)this.history.shift();}
 commit(){this.paint();this.save();}
 paint(){this.svg.replaceChildren();for(const a of (this.paper.annotations||[]).filter(a=>a.page===this.page)){const group=document.createElementNS(NS,'g');group.dataset.id=a.id;if(a.type==='ink'){if(a.brush==='marker')group.setAttribute('opacity','.3');for(let i=1;i<a.points.length;i++){const p=a.points[i-1],q=a.points[i];const line=document.createElementNS(NS,'line');for(const [k,v] of Object.entries({x1:p.x*1000,y1:p.y*1000,x2:q.x*1000,y2:q.y*1000,stroke:a.color,'stroke-width':a.width*1000*(a.brush==='marker'?1:(.5+q.pressure)),'stroke-linecap':'round',...(a.shape==='dashed'?{'stroke-dasharray':`${a.width*3000} ${a.width*2000}`}:{})}))line.setAttribute(k,v);group.append(line);}}else for(const r of a.rects||[]){const rect=document.createElementNS(NS,'rect');for(const[k,v]of Object.entries({x:r.x*1000,y:r.y*1000,width:r.width*1000,height:r.height*1000,fill:a.color||'#f3cd45',opacity:a.type==='comment'?.25:.4}))rect.setAttribute(k,v);group.append(rect);}this.svg.append(group);}}
}
