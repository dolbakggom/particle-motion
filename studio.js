'use strict';
const {Scene, specs, clamp}=ParticleMotion;
const $=id=>document.getElementById(id);
const scene=new Scene();
const canvas=$('stage');
const ctx=canvas.getContext('2d',{alpha:false});
const controls=new Map();
const modes=[...document.querySelectorAll('[data-mode]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let width=1, height=1, dpr=1, previous=0, pointer=null, noticeTimer;
const help={
  count:'전체 입자 수. Model에서는 여러 입자가 한 꼭짓점에 겹칩니다.',
  link:'이웃 연결 범위와 선의 밝기',
  scatter:'구 표면에서 벗어나는 정도. Float와 Gather에 각각 저장됩니다.',
  min:'가장 작은 입자 크기', max:'가장 큰 입자 크기',
  float:'개별 입자의 부유 진폭', radius:'구의 기준 반경', model:'골격의 기준 반경'
};
function sync() {
  for (const b of modes) b.setAttribute('aria-pressed',String(scene.mode===b.dataset.mode));
  for (const [key,{slider,num,row,decimals}] of controls) {
    const inactive=scene.mode==='Model'?['scatter','radius','float'].includes(key):key==='model';
    slider.disabled=num.disabled=inactive;
    row.classList.toggle('off',inactive);
    const val=scene.params[key];
    slider.value=val;
    slider.style.setProperty('--pos',((val-slider.min)/(slider.max-slider.min)*100)+'%');
    if (document.activeElement!==num) num.value=val.toFixed(decimals);
  }
}
function change(key, value) {
  scene.set(key,value);
  sync();
}
function group(label,params) {
  const section=document.createElement('section');
  section.className='group';
  const hdr=document.createElement('button');
  hdr.innerHTML=label+'<svg aria-hidden="true"><use href="#chevron"/></svg>';
  const rows=document.createElement('div');
  rows.className='rows';
  rows.id='group-'+label;
  hdr.setAttribute('aria-expanded','true');
  hdr.setAttribute('aria-controls',rows.id);
  hdr.onclick=()=>{
    rows.hidden=!rows.hidden;
    hdr.setAttribute('aria-expanded',String(!rows.hidden));
  };
  for (const [key,name,min,max,step,decimals,initial] of params) {
    const row=document.createElement('div');
    row.className='param'; row.title=help[key];
    const title=document.createElement('label');
    title.htmlFor=key; title.textContent=name;
    const slider=document.createElement('input');
    const num=document.createElement('input');
    slider.type='range'; slider.id=key;
    num.type='number'; num.setAttribute('aria-label',name+' 수치');
    num.inputMode=decimals?'decimal':'numeric';
    for (const input of [slider,num]) {
      input.min=min; input.max=max; input.step=step;
    }
    slider.oninput=()=>change(key,slider.valueAsNumber);
    slider.ondblclick=()=>change(key,key==='scatter' && scene.mode==='Float'?1.25:initial);
    num.onfocus=()=>num.select();
    num.onblur=()=>{
      change(key,num.valueAsNumber);
      num.value=scene.params[key].toFixed(decimals);
    };
    num.onkeydown=e=>{
      if (e.key==='Escape') num.value=scene.params[key];
      if (e.key==='Enter' || e.key==='Escape') num.blur();
    };
    controls.set(key,{slider,num,row,decimals});
    row.append(title,slider,num);
    rows.append(row);
  }
  section.append(hdr,rows); $('groups').append(section);
}
group('Setup',specs.slice(0,5));
group('Motion',specs.slice(5,7));
group('Model',specs.slice(7));
for (const b of modes) b.onclick=()=>{scene.setMode(b.dataset.mode);sync()};
function fit() {
  const rect=canvas.getBoundingClientRect();
  width=Math.max(1,rect.width); height=Math.max(1,rect.height);
  dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);
  canvas.height=Math.round(height*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
new ResizeObserver(fit).observe(canvas);
function notify(msg) {
  clearTimeout(noticeTimer);
  $('notice').textContent=msg;
  noticeTimer=setTimeout(()=>$('notice').textContent='',1700);
}
function toggle() {
  const closed=$('controls').hidden=!$('controls').hidden;
  $('toggle').setAttribute('aria-expanded',String(!closed));
  $('hints').hidden=closed;
}
$('toggle').onclick=toggle;
function zoom(multiplier) {
  scene.zoom=clamp(scene.zoom*multiplier,.35,3);
  $('camera').textContent=Math.round(scene.zoom*100)+'%';
}
function recenter(){scene.camera();zoom(1)}
$('camera').onclick=recenter;
$('reset').onclick=()=>{
  scene.reset(); sync(); zoom(1); notify('초기값으로 복원했습니다');
};
$('save').onclick=()=>{
  canvas.toBlob(blob=>{
    if (!blob) {notify('이미지를 저장할 수 없습니다');return}
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='particle-'+scene.mode.toLowerCase()+'-'+Date.now()+'.png';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  },'image/png');
};
canvas.onpointerdown=e=>{
  if (e.button!==0 || pointer) return;
  canvas.setPointerCapture(e.pointerId);
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
  if (!pointer || e.pointerId!==pointer.id) return;
  scene.yaw-=(e.clientX-pointer.x)*.007;
  scene.pitch+=(e.clientY-pointer.y)*.007;
  pointer.x=e.clientX; pointer.y=e.clientY;
};
canvas.onlostpointercapture=e=>{if (pointer?.id===e.pointerId) pointer=null};
canvas.ondblclick=recenter;
canvas.addEventListener('wheel',e=>{
  if (e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.0014));
},{passive:false});
window.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName==='INPUT') return;
  if (e.key.toLowerCase()==='h') toggle();
  if (e.key==='0') recenter();
  if (e.target!==canvas) return;
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key)) e.preventDefault();
  if (e.key==='ArrowLeft') scene.yaw+=.12;
  if (e.key==='ArrowRight') scene.yaw-=.12;
  if (e.key==='ArrowUp') scene.pitch-=.12;
  if (e.key==='ArrowDown') scene.pitch+=.12;
  if (e.key==='+' || e.key==='=') zoom(1.1);
  if (e.key==='-') zoom(1/1.1);
});
function frame(now) {
  const dt=previous?(now-previous)*.001:0;
  previous=now;
  scene.update(dt,!pointer && !reduced.matches);
  scene.draw(ctx,width,height);
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{previous=0;pointer=null});
fit(); sync(); requestAnimationFrame(frame);
