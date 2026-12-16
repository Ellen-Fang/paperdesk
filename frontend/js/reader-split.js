export function setupReaderSplit(){
 const layout=document.querySelector('.reader-layout');
 const handle=document.querySelector('#reader-splitter');
 const media=matchMedia('(max-width:760px)');
 const defaults={wide:.55,narrow:.35};
 let preferences={...defaults},dragging=null;
 try{const saved=JSON.parse(localStorage.getItem('paperdesk-reader-split')||'{}');for(const mode of ['wide','narrow'])if(Number.isFinite(saved[mode])&&saved[mode]>.1&&saved[mode]<.9)preferences[mode]=saved[mode];}catch{}
 function metrics(){
  const box=layout.getBoundingClientRect(),stacked=media.matches;
  const available=Math.max(0,(stacked?box.height:box.width)-10);
  const minimum=stacked?110:180,otherMinimum=stacked?170:300;
  return {box,stacked,available,mode:stacked?'narrow':'wide',min:available?Math.min(minimum,available*.3)/available:.2,max:available?1-Math.min(otherMinimum,available*.45)/available:.8};
 }
 function save(){try{localStorage.setItem('paperdesk-reader-split',JSON.stringify(preferences));}catch{}}
 function apply(value,persist=false){
  const m=metrics();if(!m.available)return;
  const ratio=Math.max(m.min,Math.min(m.max,value??preferences[m.mode]));
  layout.style.setProperty('--reader-split',Math.round(m.available*ratio)+'px');
  handle.setAttribute('aria-orientation',m.stacked?'horizontal':'vertical');
  handle.setAttribute('aria-valuemin',String(Math.round(m.min*100)));
  handle.setAttribute('aria-valuemax',String(Math.round(m.max*100)));
  handle.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
  handle.setAttribute('aria-valuetext','論文 '+Math.round(ratio*100)+'%，筆記 '+Math.round((1-ratio)*100)+'%');
  handle.title=m.stacked?'上下拖曳調整論文與筆記大小；按方向鍵微調，連按兩下恢復預設':'左右拖曳調整論文與筆記寬度；按方向鍵微調，連按兩下恢復預設';
  if(persist){preferences[m.mode]=ratio;save();}
 }
 handle.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;event.preventDefault();dragging=event.pointerId;handle.setPointerCapture(event.pointerId);document.body.classList.add('reader-resizing');
 });
 handle.addEventListener('pointermove',event=>{
  if(event.pointerId!==dragging)return;const m=metrics();const offset=m.stacked?event.clientY-m.box.top:event.clientX-m.box.left;
  apply(offset/m.available,true);
 });
 function stop(event){if(event.pointerId!==dragging)return;dragging=null;document.body.classList.remove('reader-resizing');if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId);}
 handle.addEventListener('pointerup',stop);handle.addEventListener('pointercancel',stop);handle.addEventListener('lostpointercapture',()=>{dragging=null;document.body.classList.remove('reader-resizing');});
 handle.addEventListener('keydown',event=>{
  const m=metrics(),previous=Number(handle.getAttribute('aria-valuenow'))/100;
  const backward=m.stacked?'ArrowUp':'ArrowLeft',forward=m.stacked?'ArrowDown':'ArrowRight';
  if(event.key===backward||event.key===forward){event.preventDefault();apply(previous+(event.key===forward?1:-1)*(event.shiftKey ? .1 : .02),true);}
  else if(event.key==='Home'||event.key==='End'){event.preventDefault();apply(event.key==='Home'?m.min:m.max,true);}
 });
 handle.addEventListener('dblclick',()=>apply(defaults[metrics().mode],true));
 new ResizeObserver(()=>apply()).observe(layout);media.addEventListener('change',()=>apply());apply();
}
