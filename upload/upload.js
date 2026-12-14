const board=document.querySelector('#board'),canvas=document.querySelector('#drawing'),layers=document.querySelector('#layers');
const names={408:'数字',407:'字母',402:'相机',405:'绿色手掌',406:'橡皮',409:'彩色圆环',395:'画笔',398:'印章',397:'形状工具',388:'方块',389:'球体',390:'多面体',391:'星星',392:'长条'};
let carried=null,drag=null,mode=null,selected=null,resize=null;
const frame=document.createElement('div');
frame.className='selection-frame';
frame.hidden=true;
board.append(frame);
for(const corner of ['nw','ne','sw','se']){
 const grip=document.createElement('span');
 grip.dataset.corner=corner;
 frame.append(grip);
 const turn=document.createElement('span');
 turn.dataset.rotate=corner;
 turn.setAttribute('aria-label','拖动旋转，Shift 按 15 度吸附');
 turn.title='拖动旋转 · Shift 按 15° 吸附';
 frame.append(turn);
}
function syncFrame(){
 frame.hidden=!selected;
 if(!selected)return;
 const r=selected.getBoundingClientRect(),base=board.getBoundingClientRect();
 const width=selected.offsetWidth,height=selected.offsetHeight;
 box(frame,r.left+r.width/2-base.left-width/2,r.top+r.height/2-base.top-height/2,width,height);
 frame.style.transform='rotate('+(Number(selected.dataset.angle)||0)+'deg)';
}
function selectSticker(el){selected=el;syncFrame()}
function setMode(next){
 mode=next;
 swatch.hidden=mode!=='paint';
 hand.style.display=mode==='paint'?'none':'';
 hand.classList.toggle('editing',!!mode);
 document.querySelectorAll('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.mode===mode)));
 press(false);
}
const historyStates=[''];let historyIndex=0;
function updateHistoryButtons(){document.querySelector('[data-history=undo]')?.toggleAttribute('disabled',historyIndex===0);document.querySelector('[data-history=redo]')?.toggleAttribute('disabled',historyIndex===historyStates.length-1)}
function remember(){const state=canvas.innerHTML;if(state===historyStates[historyIndex])return;historyStates.splice(historyIndex+1);historyStates.push(state);historyIndex++;updateHistoryButtons()}
function step(delta){cancel();historyIndex=Math.max(0,Math.min(historyStates.length-1,historyIndex+delta));canvas.innerHTML=historyStates[historyIndex];updateHistoryButtons()}
function cancel(){if(resize||drag)remember();resize=null;drag=null;document.body.classList.remove('rotating-cursor');selectSticker(null);setMode(null);carried?.remove();carried=null;document.body.classList.remove('carrying')}
function pick(src,name,x,y){
 cancel();carried=document.createElement('img');carried.id='carried';carried.src=src;carried.alt=name;
 carried.style.width=Math.max(50,board.clientWidth*.075)+'px';carried.style.height=Math.max(50,board.clientWidth*.075)+'px';
 document.body.append(carried);document.body.classList.add('carrying');move(x,y);
}
function move(x,y){
 if(mode==='paint')swatch.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)';
 if(carried){carried.style.left=x+'px';carried.style.top=y+'px'}}
const swatch=document.createElement('span');
swatch.id='color-swatch';
swatch.hidden=true;
document.body.append(swatch);
let ink;
function pixels(src){
 const image=new Image(),surface=document.createElement('canvas');
 const ctx=surface.getContext('2d',{willReadFrequently:true});
 image.onload=()=>{
  surface.width=image.naturalWidth;
  surface.height=image.naturalHeight;
  ctx.drawImage(image,0,0);
 };
 image.src=src;
 return (x,y)=>ctx.getImageData(Math.floor(x*surface.width),Math.floor(y*surface.height),1,1).data;
}
const framePixel=pixels('assets/ai-frame-left.png');
const ringPixel=pixels('assets/409-copy.png');
function pickColor(e){
 const rect=e.currentTarget.getBoundingClientRect(),rail=leftRail.getBoundingClientRect();
 const x=e.clientX,y=e.clientY;
 const [, , ,alpha]=ringPixel((x-rect.left)/rect.width,(y-rect.top)/rect.height);
 const [r,g,b]=framePixel((x-rail.left)/rail.width,(y-rail.top)/rail.height);
 const low=Math.min(r,g,b),range=Math.max(r,g,b)-low;
 if(alpha<128||range<12)return;
 cancel();
 ink=[r,g,b].map(c=>(c-low)/range);
 swatch.style.backgroundColor='rgb('+[r,g,b].join(',')+')';
 setMode('paint');
 move(x,y);
}
const originals=new Map();
function paint(target){
 const source=target.dataset.original||target.getAttribute('src');
 const original=originals.get(source);
 if(!original&&!target.naturalWidth)return;
 const color=swatch.style.backgroundColor;
 if(target.dataset.color===color)return;
 target.dataset.color=color;
 const surface=document.createElement('canvas');
 surface.width=original?.width||target.naturalWidth;
 surface.height=original?.height||target.naturalHeight;
 const ctx=surface.getContext('2d');
 if(original)ctx.putImageData(original,0,0);
 else ctx.drawImage(target,0,0);
 if(!originals.has(source))originals.set(source,ctx.getImageData(0,0,surface.width,surface.height));
 const data=ctx.getImageData(0,0,surface.width,surface.height),px=data.data;
 // Replace hue while preserving the original HSL lightness, saturation and alpha.
 for(let i=0;i<px.length;i+=4){
  if(!px[i+3])continue;
  const lo=Math.min(px[i],px[i+1],px[i+2]),span=Math.max(px[i],px[i+1],px[i+2])-lo;
  for(let c=0;c<3;c++)px[i+c]=lo+span*ink[c];
 }
 ctx.putImageData(data,0,0);
 target.dataset.original=source;
 // Keep history snapshots small: store a blob URL instead of embedding the PNG in every step.
 const bytes=atob(surface.toDataURL().split(',')[1]);
 const png=Uint8Array.from(bytes,ch=>ch.charCodeAt(0));
 target.src=URL.createObjectURL(new Blob([png],{type:'image/png'}));
 remember();
}
let layoutItems=[];
fetch('assets/layout.json').then(r=>r.json()).then(items=>{
 layoutItems=items;
 for(const {xref,box:[x,y,r,b]} of items){
  if(xref==='toolbar')continue;
  if(xref===403||xref===410)continue;
  const control=xref==='undo'||xref==='redo';
  const name=names[xref],el=document.createElement(name||control?'button':'img');
  el.className='layer';el.dataset.layout=xref;el.style.cssText=`left:${(x-27.799)/739.579*100}%;top:${(y-54.395)/410.054*100}%;width:${(r-x)/739.579*100}%;height:${(b-y)/410.054*100}%`;
  const src='assets/'+xref+'.png';
  if(control){el.type='button';el.classList.add('history-control');el.dataset.history=xref;el.setAttribute('aria-label',xref==='undo'?'撤销上一步':'重做');el.onclick=()=>step(xref==='undo'?-1:1);}
  else if(name){
   el.type='button';el.setAttribute('aria-label','复制'+name);el.dataset.tool=xref;
   const img=new Image();img.src=src;img.alt=name;el.append(img);
   if(xref===409){
    el.dataset.mode='paint';
    el.setAttribute('aria-label','调色盘：点击圆环取色，再点击图案换色');
    el.setAttribute('aria-pressed','false');
    el.onclick=pickColor;
   }else if(xref===405||xref===406){
    el.dataset.mode=xref===405?'resize':'erase';
    el.setAttribute('aria-label',xref===405?'绿色手掌：调整图案大小':'橡皮：删除图案');
    el.setAttribute('aria-pressed','false');
    el.onclick=()=>{cancel();setMode(el.dataset.mode)};
   }else el.onclick=e=>pick('assets/'+xref+'-copy.png',name,e.clientX,e.clientY);
  }else {el.src=src;el.alt='';el.draggable=false}
  const parent=control?handleRail:y-54.395>338?toolStrip:layers;
  parent.append(el);
 }
 alignRails();
 updateHistoryButtons();
});
document.addEventListener('pointermove',e=>{
 move(e.clientX,e.clientY);
 if(drag&&drag.id===e.pointerId){const r=canvas.getBoundingClientRect();drag.el.style.left=Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100))+'%';drag.el.style.top=Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100))+'%';syncFrame()}
});
canvas.addEventListener('click',e=>{
 if(mode){
  const target=e.target.closest('.sticker');
  if(mode==='paint'&&target)paint(target);
  if(mode==='erase'&&target){target.remove();remember()}
  if(mode==='resize')selectSticker(target);
  return;
 }
 if(!carried)return;
 const r=canvas.getBoundingClientRect(),el=carried.cloneNode();el.removeAttribute('id');el.className='sticker';
 el.style.width='9.2%';el.style.height='auto';el.style.left=(e.clientX-r.left)/r.width*100+'%';el.style.top=(e.clientY-r.top)/r.height*100+'%';
 el.draggable=false;
 canvas.append(el);cancel();remember();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()});
const hand=document.querySelector('#custom-cursor');
addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;hand.style.setProperty('--cursor-x',e.clientX+'px');hand.style.setProperty('--cursor-y',e.clientY+'px');hand.classList.add('is-visible')});
function press(on){if(mode==='paint')return;if(mode){hand.src='assets/'+(mode==='resize'?405:406)+'-copy.png';hand.classList.remove('is-pressed');return}hand.src=on?'/cursor-closed.png':'/cursor-open.png';hand.classList.toggle('is-pressed',on)}
addEventListener('pointerdown',()=>press(true),true);addEventListener('pointerup',()=>press(false),true);addEventListener('blur',()=>press(false));document.addEventListener('pointerout',e=>{if(!e.relatedTarget)hand.classList.remove('is-visible')});
document.querySelectorAll('.word-trigger').forEach(b=>b.onclick=()=>{
 const expanded=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!expanded));if(!expanded)return;
 if(b.dataset.word==='BACK'){if(carried)cancel();else if(document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1)history.back();else location.assign('/')}
 if(b.dataset.word==='FABLE')location.assign('/story/index.html');
});
canvas.addEventListener('pointerdown',event=>{
 const el=event.target.closest('.sticker');if(!el||carried||mode==='paint'||mode==='erase')return;
 if(mode==='resize')selectSticker(el);
 event.preventDefault();el.setPointerCapture(event.pointerId);drag={el,id:event.pointerId};
});
function endDrag(event){if(!drag||drag.id!==event.pointerId)return;drag=null;remember()}
canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
frame.addEventListener('pointerdown',e=>{
 const corner=e.target.dataset.corner||e.target.dataset.rotate;
 if(!corner||!selected||resize)return;
 e.preventDefault();
 const r=selected.getBoundingClientRect();
 const angle=Number(selected.dataset.angle)||0, radians=angle*Math.PI/180;
 const sx=corner.endsWith('e')?1:-1,sy=corner.startsWith('s')?1:-1;
 const width=selected.offsetWidth,height=selected.offsetHeight;
 const cx=r.left+r.width/2,cy=r.top+r.height/2;
 resize={id:e.pointerId,el:selected,turn:!!e.target.dataset.rotate,
  width,height,sx,sy,startX:e.clientX,startY:e.clientY,angle,radians,cx,cy,
  pointerAngle:Math.atan2(e.clientY-cy,e.clientX-cx),rotation:angle,
  anchorX:cx-(sx*width*Math.cos(radians)-sy*height*Math.sin(radians))/2,
  anchorY:cy-(sx*width*Math.sin(radians)+sy*height*Math.cos(radians))/2};
 e.target.setPointerCapture(e.pointerId);
});
frame.addEventListener('pointermove',e=>{
 if(resize?.id!==e.pointerId)return;
 const state=resize,{el,sx,sy,radians,cx,cy,anchorX,anchorY}=state;
 if(state.turn){
  const next=Math.atan2(e.clientY-cy,e.clientX-cx);
  const delta=Math.atan2(Math.sin(next-state.pointerAngle),Math.cos(next-state.pointerAngle));
  state.rotation+=delta*180/Math.PI;
  state.pointerAngle=next;
  const angle=e.shiftKey?Math.round(state.rotation/15)*15:state.rotation;
  el.dataset.angle=angle;
  el.style.transform='translate(-50%,-50%) rotate('+angle+'deg)';
 }else{
  const dx=e.clientX-state.startX,dy=e.clientY-state.startY;
  const localX=dx*Math.cos(radians)+dy*Math.sin(radians);
  const localY=-dx*Math.sin(radians)+dy*Math.cos(radians);
  const delta=localX*sx*state.width+localY*sy*state.height;
  const factor=Math.max(Math.min(1,18/Math.max(state.width,state.height)),1+delta/(state.width**2+state.height**2));
  const width=state.width*factor,height=state.height*factor;
  const bounds=canvas.getBoundingClientRect();
  el.style.width=width/bounds.width*100+'%';
  el.style.left=(anchorX+(sx*width*Math.cos(radians)-sy*height*Math.sin(radians))/2-bounds.left)/bounds.width*100+'%';
  el.style.top=(anchorY+(sx*width*Math.sin(radians)+sy*height*Math.cos(radians))/2-bounds.top)/bounds.height*100+'%';
 }
 syncFrame();
});
frame.addEventListener('pointerover',e=>{
 if(e.target.dataset.rotate)document.body.classList.add('rotating-cursor');
});
frame.addEventListener('pointerout',()=>{
 if(!resize)document.body.classList.remove('rotating-cursor');
});
function finishResize(e){if(resize?.id===e.pointerId){resize=null;document.body.classList.remove('rotating-cursor');remember()}}
frame.addEventListener('pointerup',finishResize);
frame.addEventListener('lostpointercapture',finishResize);
const help=document.querySelector('.help-toggle');
help.onclick=()=>{const open=document.body.classList.toggle('show-help');help.setAttribute('aria-expanded',String(open));help.setAttribute('aria-label',open?'收起操作指引':'展开操作指引')};

// Artwork coordinates are measured in the original Illustrator frame.
function rail(className,parent=layers){
 const el=document.createElement('div');
 el.className='rail '+className;
 parent.append(el);
 return el;
}
const leftRail=rail('rail-left');
const viewport=rail('rail-scroll');
const toolStrip=rail('rail-tools',viewport);
const handleRail=rail('rail-handle');
function box(el,x,y,w,h){
 Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
}
function alignRails(){
 const {width:w,height:h}=board.getBoundingClientRect();
 const gap=4,helpSize=Math.min(60,Math.max(32,w*.043));
 const available=w-helpSize-2*gap;
 // The left artwork is a single image. Only viewport height sets its scale.
 const leftScale=h/410;
 const leftWidth=h*382/1641;
 box(leftRail,0,0,leftWidth,h);
 // The two Illustrator objects overlap at the lower-left curve.
 const joint=74*leftScale;
 const scale=Math.min(leftScale,Math.max(.85,(available-joint)/(739.579-74)));
 const origin=joint-(74-25.579)*scale;
 const stripWidth=(668-25.579)*scale,handleWidth=71.579*scale;
 const visible=Math.max(0,Math.min(stripWidth,available-origin-handleWidth));
 const barHeight=72*scale,barTop=h-barHeight;
 const imageSize=714*scale+'px '+barHeight+'px';
 toolStrip.style.backgroundSize=handleRail.style.backgroundSize=imageSize;
 box(viewport,origin,barTop,visible,barHeight);
 box(toolStrip,0,0,stripWidth,barHeight);
 box(handleRail,origin+visible,barTop,handleWidth,barHeight);
 for(const {xref,box:[x,y,r,b]} of layoutItems){
  const el=layers.querySelector('[data-layout="'+xref+'"]');
  if(!el)continue;
  const bottom=el.parentNode!==layers;
  const offsetX=el.parentNode===handleRail?668:bottom?25.579:0;
  const factor=bottom?scale:leftScale;
  box(el,(x-27.799-offsetX)*factor,(y-54.395-(bottom?338.054:0))*factor,(r-x)*factor,(b-y)*factor);
 }
 box(help,origin+visible+handleWidth+gap,Math.min(h-helpSize,barTop+(barHeight-helpSize)/2),helpSize,helpSize);
 box(canvas,leftWidth,0,w-leftWidth,barTop);
 syncFrame();
 document.documentElement.style.setProperty('--rail-height',barHeight+'px');
}
new ResizeObserver(alignRails).observe(board);
alignRails();
