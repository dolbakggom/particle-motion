// Run with node test.cjs. No browser or dependencies required.
const assert=require('node:assert/strict');
const {Scene,specs}=require('./motion.js');
const scene=new Scene();
const tick=(frames=150)=>{for(let i=0;i<frames;i++)scene.update(1/60)};
let dots=0, lines=0, top, bottom;
const ctx={
  beginPath(){}, moveTo(){}, lineTo(){}, fill(){}, fillRect(){},
  createLinearGradient(){return {addColorStop(){}}},
  stroke(){lines++},
  arc(x,y,r){
    assert(Number.isFinite(x+y+r) && r>0);
    dots++;top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
};
function draw(w=1920,h=1080){
  top=Infinity;bottom=-Infinity;dots=lines=0;
  scene.draw(ctx,w,h);
  return (bottom-top)/h;
}
assert.equal(specs.length,8);
for (const [radius,target] of [[125,.18],[370,.55]]) {
  scene.set('radius',radius);tick();
  for (const w of [1920,2520]) assert(Math.abs(draw(w)-target)<.03);
  assert.equal(dots,360);
}
scene.setMode('Float');tick();
assert.equal(scene.params.scatter,1.25);
scene.set('scatter',.95);tick();
scene.setMode('Gather');tick();
assert.equal(scene.params.scatter,0);
scene.setMode('Float');tick();
assert.equal(scene.params.scatter,.95);
scene.setMode('Model');tick();draw();
assert.equal(scene.params.count,360);assert.equal(dots,30);assert(lines>0);
scene.set('model',565);tick(24);assert(scene.lines<.01);
tick();assert(scene.lines>.99);
scene.set('link',0);tick();draw();assert.equal(lines,0);
scene.setMode('Gather');tick(20);draw();assert.equal(dots,360);
const before=scene.shape;
scene.setMode('Float');scene.update(0);assert.equal(scene.shape,before);
scene.set('min',10);assert.equal(scene.params.max,10);
scene.set('max',1);assert.equal(scene.params.min,1);
scene.set('max',NaN);assert.equal(scene.params.max,1);
scene.set('count',999);scene.set('link',1);scene.set('scatter',2);tick();
draw(390,300);assert.equal(dots,600);
scene.set('count',0);tick();draw();assert.equal(dots,40);
scene.reset();assert.equal(scene.mode,'Gather');assert.equal(scene.zoom,1);
console.log('PASS: projection, states, transitions, controls, links and reset');
