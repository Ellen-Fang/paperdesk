export function projectToLine(point,center,angle){
 const dx=Math.cos(angle),dy=Math.sin(angle),t=(point.x-center.x)*dx+(point.y-center.y)*dy;
 return {x:center.x+t*dx,y:center.y+t*dy};
}
export class Ruler{
 constructor(sheet){this.sheet=sheet;this.x=.5;this.y=.5;this.angle=0;this.visible=false;
 this.element=document.createElement('div');this.element.className='page-ruler';this.element.hidden=true;this.element.innerHTML='<div class="ruler-ticks"></div><span class="ruler-label">拖曳移動 · 上緣吸附畫線</span><button class="ruler-turn" aria-label="旋轉尺規">⟳</button>';
 sheet.append(this.element);
 this.element.onpointerdown=e=>{e.preventDefault();e.stopPropagation();this.element.setPointerCapture(e.pointerId);this.drag={id:e.pointerId,turn:!!e.target.closest('button'),x:e.clientX,y:e.clientY,startX:this.x,startY:this.y};};
 this.element.onpointermove=e=>{e.stopPropagation();if(this.drag?.id!==e.pointerId)return;const r=sheet.getBoundingClientRect();if(this.drag.turn){this.angle=Math.atan2(e.clientY-r.top-this.y*r.height,e.clientX-r.left-this.x*r.width)*180/Math.PI;}else{this.x=Math.max(.1,Math.min(.9,this.drag.startX+(e.clientX-this.drag.x)/r.width));this.y=Math.max(.1,Math.min(.9,this.drag.startY+(e.clientY-this.drag.y)/r.height));}this.update();};
 this.element.onpointerup=e=>{e.stopPropagation();this.drag=null;};this.element.onpointercancel=()=>this.drag=null;
 }
 update(){this.element.style.left=this.x*100+'%';this.element.style.top=this.y*100+'%';this.element.style.transform=`translate(-50%,0) rotate(${this.angle}deg)`;this.element.querySelector('.ruler-turn').textContent=Math.round(this.angle)+'°';}
 toggle(){this.visible=!this.visible;this.element.hidden=!this.visible;this.update();return this.visible;}
 edge(){return {center:{x:this.x*this.sheet.clientWidth,y:this.y*this.sheet.clientHeight},angle:this.angle*Math.PI/180};}
 snap(point,locked=false){if(!this.visible)return null;const width=this.sheet.clientWidth,height=this.sheet.clientHeight,edge=this.edge(),pixel={x:point.x*width,y:point.y*height};const projected=projectToLine(pixel,edge.center,edge.angle);if(!locked&&Math.hypot(pixel.x-projected.x,pixel.y-projected.y)>35)return null;return{x:Math.max(0,Math.min(1,projected.x/width)),y:Math.max(0,Math.min(1,projected.y/height)),pressure:point.pressure};}
}
