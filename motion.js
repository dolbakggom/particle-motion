/* Normalized 3D particle positions, mode transitions and perspective projection.
   The renderer has no framework or DOM dependency. */
const ParticleMotion = (() => {
  const TAU = Math.PI * 2;
  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ramp = (x, a, b) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const specs = [
    // key, label, min, max, step, decimals, initial value
    ['count','Count',40,600,10,0,360],
    ['link','Link',0,1,.01,2,.40],
    ['scatter','Scatter',0,2,.01,2,0],
    ['min','Dot Min',.5,12,.1,2,.5],
    ['max','Dot Max',.5,16,.1,2,5.4],
    ['float','Float Amt',0,2.5,.01,2,1],
    ['radius','Gather R',20,500,5,0,370],
    ['model','Model R',80,700,5,0,310]
  ];
  const maxCount = specs[0][3];
  function makeGeometry() {
    let seed = 217523;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const anchors = [], edges = [], points = [];
    function ring(n, r, height, offset) {
      return Array.from({length: n}, (_, i) => {
        const a = i * TAU / n + offset;
        return anchors.push([r * Math.cos(a),height,r * Math.sin(a)]) - 1;
      });
    }
    const equator = ring(6,1,0,0), mid = ring(6,.50,0,.25);
    const up = ring(6,.59,.78,.5), down = ring(6,.59,-.78,.5);
    const tip = ring(3,.31,.41,.21), base = ring(3,.31,-.41,.21);
    function connect(a,b) {
      // 7 is the inverse of the particle-to-anchor step of 13, modulo 30.
      edges.push([a*7%30,b*7%30,.47+random()*.53,random()*TAU]);
    }
    for (let i=0; i<6; i++) {
      const j = (i+1)%6;
      for (const row of [up,down,mid]) connect(row[i],row[j]);
      for (const row of [up,down]) {
        connect(row[i],equator[i]);
        if (!(i%2)) connect(row[i],equator[j]);
      }
      connect(equator[i],mid[i]);
      connect(mid[i],(i%2 ? tip : base)[Math.floor(i/2)]);
    }
    for (let i=0; i<3; i++) {
      const j = (i+1)%3;
      connect(tip[i],tip[j]); connect(base[i],base[j]);
      connect(tip[i],up[i*2]); connect(base[i],down[i*2]);
      connect(tip[i],base[j]); connect(up[i*2+1],down[i*2+1]);
    }
    // A prefix of the sequence still covers the sphere when Count changes.
    for (let i=0; i<maxCount; i++) {
      let v=i+1, z=0, j=.5;
      while (v>0) { z+=j*(v%2); v=Math.floor(v/2); j*=.5; }
      const y=clamp(2*z-1+.038*(random()-.5),-.999,.999);
      const a=TAU*i*.61803398875+.1*random(), w=Math.sqrt(1-y*y);
      const u=random()*2-1, b=TAU*random(), l=Math.sqrt(1-u*u), q=.23+random()**1.3;
      points.push({
        x: Math.cos(a)*w, y, z: Math.sin(a)*w,
        dx: l*Math.cos(b)*q, dy: u*q, dz: Math.sin(b)*q,
        size: random()**1.45, phase: TAU*random(), freq: .26+random()*.55,
        anchor: (i*13)%30
      });
    }
    return {points, anchors, edges};
  }
  const geometry = makeGeometry();
  class Scene {
    constructor() {
      for (const field of ['x','y','z','px','py','scale']) this[field]=new Float32Array(maxCount);
      this.degree = new Uint8Array(maxCount);
      this.reset();
    }
    reset() {
      this.params=Object.fromEntries(specs.map(p=>[p[0],p[6]]));
      this.current={...this.params};
      this.scatter={Float:1.25,Gather:0};
      this.mode='Gather';
      this.cloud=this.shape=this.startCloud=this.startShape=this.lines=0;
      this.elapsed=2;
      this.resized=3;
      this.time=0;
      this.spin=.7;
      this.camera();
    }
    camera() { this.yaw=0; this.pitch=0; this.zoom=1; }
    setMode(mode) {
      if (mode===this.mode || !['Float','Gather','Model'].includes(mode)) return;
      this.startCloud=this.cloud;
      this.startShape=this.shape;
      this.mode=mode;
      this.elapsed=0;
      if (mode!=='Model') this.params.scatter=this.scatter[mode];
    }
    set(key, value) {
      const spec=specs.find(p=>p[0]===key);
      if (!spec || !Number.isFinite(value)) return;
      const [,,lo,hi,step,d]=spec;
      const v=+clamp(Math.round(value/step)*step,lo,hi).toFixed(d);
      if (key==='scatter' && this.mode==='Model') return;
      if (key==='scatter') this.scatter[this.mode]=v;
      if (key==='model' && this.params.model!==v) this.resized=0;
      this.params[key]=v;
      if (key==='min') this.params.max=Math.max(v,this.params.max);
      if (key==='max') this.params.min=Math.min(v,this.params.min);
    }
    update(dt, animate=true) {
      dt=clamp(dt,0,.05);
      this.elapsed+=dt;
      this.resized+=dt;
      const s=this.current;
      for (const [key] of specs) {
        const factor=key==='count'?1:1-Math.exp(-dt/(key==='model'?.17:.087));
        s[key]=lerp(s[key],this.params[key],factor);
        if (Math.abs(s[key]-this.params[key])<.0001) s[key]=this.params[key];
      }
      const t=ramp(this.elapsed,0,.8);
      this.cloud=lerp(this.startCloud,+(this.mode==='Float'),t);
      this.shape=lerp(this.startShape,+(this.mode==='Model'),t);
      const target=this.mode==='Model'?ramp(this.elapsed,.72,1.25)*ramp(this.resized,.39,.94):0;
      this.lines=lerp(this.lines,target,1-Math.exp(-dt/.066));
      if (animate) {
        this.time+=dt;
        this.spin+=dt*(.145+.184*this.shape-.095*this.cloud);
      }
    }
    draw(ctx,width,height) {
      const s=this.current, n=s.count, g=this.shape, f=this.cloud;
      const {x,y,z,px,py,scale,degree}=this;
      const R=s.radius*(1+f*.044), scatter=s.scatter*lerp(R*.91,490,f);
      const yaw=this.spin+this.yaw, pitch=this.pitch+.036*Math.sin(this.time*.71);
      const ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
      const unit=Math.min(width,height)/1440*this.zoom;
      const aspect=Math.min(width/Math.max(1,height),2.2);
      ctx.fillStyle='#000'; ctx.globalAlpha=1; ctx.fillRect(0,0,width,height);
      for (let i=0; i<n; i++) {
        const p=geometry.points[i], a=geometry.anchors[p.anchor];
        const phase=this.time*p.freq+p.phase, amp=(4+f*15+s.scatter*14)*s.float;
        const xx=lerp(R*p.x+p.dx*scatter*(1+.2*aspect)+amp*Math.sin(phase),a[0]*s.model,g);
        const yy=lerp(R*p.y+p.dy*scatter+amp*Math.cos(phase*1.23),a[1]*s.model,g);
        const zz=lerp(R*p.z+p.dz*scatter*.68+amp*Math.sin(phase*.89),a[2]*s.model,g);
        const depth=sa*xx+ca*zz;
        x[i]=ca*xx-sa*zz; y[i]=yy*cp-depth*sp; z[i]=depth*cp+yy*sp;
        scale[i]=1120/Math.max(165,1120-z[i]);
        px[i]=width/2+x[i]*scale[i]*unit; py[i]=height/2+y[i]*scale[i]*unit;
      }
      if (s.link>.001 && g<.996) {
        const spread=Math.sqrt(R*R+.66*scatter*scatter);
        const limit=spread*(.03+.38*s.link+.135*Math.min(s.scatter,1))*Math.pow(360/n,.32);
        const sq=limit*limit, maxLinks=Math.ceil(2+10*s.link);
        ctx.lineWidth=clamp(1.54*unit,.65,2.2); ctx.strokeStyle='#ebefff';
        degree.fill(0);
        for (let i=0; i<n; i++) {
          for (let j=i+1; j<n && degree[i]<maxLinks; j++) {
            if (degree[j]>=maxLinks) continue;
            const dx=x[i]-x[j],dy=y[i]-y[j],dz=z[i]-z[j],d=dx*dx+dy*dy+dz*dz;
            if (d>=sq) continue;
            const a=(1-g)*s.link*(.07+.48*(1-d/sq))*clamp((scale[i]+scale[j])*.53,.48,1.55);
            if (a<.008) continue;
            degree[i]++; degree[j]++;
            ctx.globalAlpha=clamp(a);
            ctx.beginPath(); ctx.moveTo(px[i],py[i]); ctx.lineTo(px[j],py[j]); ctx.stroke();
          }
        }
      }
      if (this.lines>.001 && s.link>0) {
        ctx.lineWidth=clamp(1.95*unit,.8,2.3);
        for (const [a,b,q,ph] of geometry.edges) {
          const light=this.lines*s.link*2.55*q*(.78+.22*Math.sin(this.time*1.7+ph));
          const grad=ctx.createLinearGradient(px[a],py[a],px[b],py[b]);
          grad.addColorStop(0,'rgba(255,255,255,'+clamp(light*(scale[a]-.49)*1.2)+')');
          grad.addColorStop(1,'rgba(255,255,255,'+clamp(light*(scale[b]-.49)*1.2)+')');
          ctx.globalAlpha=1; ctx.strokeStyle=grad;
          ctx.beginPath(); ctx.moveTo(px[a],py[a]); ctx.lineTo(px[b],py[b]); ctx.stroke();
        }
      }
      ctx.fillStyle='#fff';
      for (let i=0; i<n; i++) {
        const m=scale[i], fade=i<30?1:1-ramp(g,.86,1);
        if (fade<.001) continue;
        const base=lerp(s.min,s.max,geometry.points[i].size);
        const size=lerp(base,.82*s.max+.18*s.min,g);
        const radius=clamp(size*unit*(1.21+.52*g)*Math.pow(m,1.15),.52,Math.max(20,52*unit));
        ctx.globalAlpha=clamp(.49+.49*m)*fade;
        ctx.beginPath(); ctx.arc(px[i],py[i],radius,0,TAU); ctx.fill();
      }
      ctx.globalAlpha=1;
    }
  }
  return { Scene, specs, clamp };
})();
if (typeof module !== 'undefined') module.exports=ParticleMotion;
