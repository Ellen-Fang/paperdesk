export const shapeTools=['line','dashed','arrow','double-arrow','rectangle','square','ellipse','circle','triangle','diamond','star','bubble'];
export function shapePoints(kind,start,end,aspect=1){
 const p=(x,y)=>({x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y)),pressure:.5});
 if(kind==='square'||kind==='circle'){const size=Math.min(Math.abs(end.x-start.x),Math.abs(end.y-start.y)*aspect);end=p(start.x+Math.sign(end.x-start.x)*size,start.y+Math.sign(end.y-start.y)*size/aspect);kind=kind==='square'?'rectangle':'ellipse';}
 const left=Math.min(start.x,end.x),right=Math.max(start.x,end.x),top=Math.min(start.y,end.y),bottom=Math.max(start.y,end.y),cx=(left+right)/2,cy=(top+bottom)/2;
 if(kind==='triangle')return [p(cx,top),p(right,bottom),p(left,bottom),p(cx,top)];
 if(kind==='diamond')return [p(cx,top),p(right,cy),p(cx,bottom),p(left,cy),p(cx,top)];
 if(kind==='star'){const vertices=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?.43:1;return p(cx+Math.cos(a)*(right-left)/2*r,cy+Math.sin(a)*(bottom-top)/2*r);});return [...vertices,vertices[0]];}
 if(kind==='bubble')return [p(left,top),p(right,top),p(right,top+(bottom-top)*.75),p(cx+(right-left)*.1,top+(bottom-top)*.75),p(cx-(right-left)*.12,bottom),p(cx-(right-left)*.12,top+(bottom-top)*.75),p(left,top+(bottom-top)*.75),p(left,top)];
 if(kind==='rectangle')return [start,p(end.x,start.y),end,p(start.x,end.y),start];
 if(kind==='ellipse'){
  const cx=(start.x+end.x)/2,cy=(start.y+end.y)/2,rx=Math.abs(end.x-start.x)/2,ry=Math.abs(end.y-start.y)/2;
  return Array.from({length:65},(_,i)=>p(cx+rx*Math.cos(i*Math.PI/32),cy+ry*Math.sin(i*Math.PI/32)));
 }
 if(kind==='arrow'||kind==='double-arrow'){
  const dx=end.x-start.x,dy=(end.y-start.y)*aspect,length=Math.hypot(dx,dy),head=Math.min(.025,length*.3),angle=Math.atan2(dy,dx);
  const wing=offset=>p(end.x-head*Math.cos(angle+offset),end.y-head*Math.sin(angle+offset)/aspect);
  const points=[start,end,wing(.5),end,wing(-.5)];if(kind==='double-arrow'){const back=offset=>p(start.x+head*Math.cos(angle+offset),start.y+head*Math.sin(angle+offset)/aspect);points.push(end,start,back(.5),start,back(-.5));}return points;
 }
 return [start,end];
}
