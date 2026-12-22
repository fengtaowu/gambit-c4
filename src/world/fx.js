import * as THREE from 'three';
import { noiseU } from '../gfx/materials.js';
import { TABLE_Y } from './props.js';

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const quad = () => new THREE.PlaneGeometry(2, 2);

/* 激光：始终面向镜头的光带，亮度随空气里的灰尘起伏 */
export class Laser {
  constructor() {
    this.u = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, k: { value: 0 }, w: { value: 0.05 }, t: { value: 0 }, col: { value: new THREE.Color(5.2, 0.3, 0.12) } };
    this.mesh = new THREE.Mesh(quad(), new THREE.ShaderMaterial({
      ...ADD, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `uniform vec3 a,b; uniform float w; varying vec2 v; varying float len; void main(){ float x=position.x*.5+.5; vec3 p=mix(a,b,x), d=b-a; len=length(d); d/=max(len,1e-4); vec3 s=normalize(cross(d,cameraPosition-p)); p+=s*position.y*w; v=vec2(x,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 v; varying float len; uniform float k,t; uniform vec3 col; float h(float x){ return fract(sin(x*91.7)*437.5); } float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
        void main(){ float y=abs(v.y), x=v.x*len; float d=.62+.55*n(x*5.-t*.7)*n(x*13.+t*1.3); float c=exp(-y*y*70.)*1.1+exp(-y*y*7.)*.13; gl_FragColor=vec4(col*c*d*k*smoothstep(0.,.05,v.x+.02),1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 20;
    this.dot = new Glow([7, 0.45, 0.18], 0.16); this.group = new THREE.Group(); this.group.add(this.mesh, this.dot.mesh);
  }
  set(a, b, k) {
    this.u.a.value.copy(a); this.u.b.value.copy(b); this.u.k.value = k; this.mesh.visible = k > 0.001;
    this.dot.at(b, k);
  }
  update(t) { this.u.t.value = t; }
}

export class Glow {
  constructor(col, size, star = 0) {
    this.u = { p: { value: new THREE.Vector3() }, s: { value: size }, k: { value: 0 }, col: { value: new THREE.Color(...col) }, star: { value: star }, rot: { value: 0 } };
    this.size = size;
    this.mesh = new THREE.Mesh(quad(), new THREE.ShaderMaterial({
      ...ADD, uniforms: this.u,
      vertexShader: 'uniform vec3 p; uniform float s; varying vec2 v; void main(){ v=position.xy; vec4 m=viewMatrix*vec4(p,1.); m.xy+=position.xy*s; m.z+=.06; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying vec2 v; uniform float k,star,rot; uniform vec3 col; void main(){ float r=length(v); float g=exp(-r*r*9.)*.9+exp(-r*r*60.)*1.6; if(star>.5){ float a=atan(v.y,v.x)+rot; float sp=pow(abs(cos(a*2.5)),14.)+.5*pow(abs(cos(a*4.+1.)),20.); g+=sp*exp(-r*3.4)*1.5; } gl_FragColor=vec4(col*g*k*smoothstep(1.,.7,r),1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 21;
  }
  at(p, k, size) { this.u.p.value.copy(p); this.u.k.value = k; if (size) this.u.s.value = size; this.mesh.visible = k > 0.001; }
}

/* 粒子团：轨迹全部在顶点着色器里算，CPU 只推进一个时间 */
export class Burst {
  constructor(n, make) {
    const g = new THREE.InstancedBufferGeometry(); g.index = quad().index; g.setAttribute('position', quad().attributes.position);
    const a = { p0: [3, new Float32Array(n * 3)], vel: [3, new Float32Array(n * 3)], inf: [4, new Float32Array(n * 4)], mis: [4, new Float32Array(n * 4)] };
    let s = 7; const R = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { const o = make(i / n, R); a.p0[1].set(o.p, i * 3); a.vel[1].set(o.v, i * 3); a.inf[1].set([o.birth ?? 0, o.life, o.size, o.fire ? 1 : 0], i * 4); a.mis[1].set([R() * 6.28, R(), o.grow ?? 2, o.drag ?? 3], i * 4); }
    for (const k in a) g.setAttribute(k, new THREE.InstancedBufferAttribute(a[k][1], a[k][0]));
    g.instanceCount = n;
    this.u = { t: { value: -1 }, o: { value: new THREE.Vector3() }, uNoise: noiseU, sun: { value: new THREE.Color(0.84, 0.79, 0.66) }, floor: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 p0,vel; attribute vec4 inf,mis; uniform float t; uniform vec3 o; varying vec2 v; varying vec4 q; varying float wy;
        void main(){ float a=(t-inf.x)/inf.y; q=vec4(a,inf.w,mis.y,t); v=position.xy; if(a<0.||a>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float T=t-inf.x, k=mis.w; vec3 p=o+p0+vel*(1.-exp(-k*T))/k; p.y+=inf.w>.5?T*.5:T*.22; float s=inf.z*(1.+mis.z*(1.-exp(-2.6*T))); float r=mis.x+T*(mis.y-.5)*1.4; vec2 c=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*s;
          vec4 m=viewMatrix*vec4(p,1.); m.xy+=c; wy=(inverse(viewMatrix)*m).y; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform vec3 sun; uniform float floor; varying vec2 v; varying vec4 q; varying float wy;
        void main(){ float r=length(v); if(r>1.) discard; vec3 c=vec3(v*2.6+q.z*30.,q.w*.7+q.z*20.); float n=texture(uNoise,c/32.*3.).r*.6+texture(uNoise,c/32.*8.).g*.4;
          float a=q.x; float body=smoothstep(.0,.55,(1.-r)+(n-.62)*1.15-a*a*.55); float soft=smoothstep(0.,.35,wy-floor);
          if(q.y>.5){ float heat=(1.-a)*(1.-a)*(.35+n*1.1); vec3 f=mix(vec3(1.4,.12,.02),vec3(9.,4.2,1.3),smoothstep(.1,.62,heat))*heat*2.4; gl_FragColor=vec4(f*body*soft,body*soft*.25*(1.-a)); }
          else { float al=body*soft*smoothstep(0.,.06,a)*pow(1.-a,1.4)*.62; float lit=.35+.65*smoothstep(-.7,.8,v.y*.6-v.x*.5+(n-.5)*1.2); lit*=lit; vec3 col=mix(vec3(.05,.045,.04),sun*.46,lit*.8); col+=vec3(3.4,1.05,.22)*exp(-q.w*3.2)*(1.-r)*(.35+n*.6); gl_FragColor=vec4(col*al,al); } }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 15; this.max = 0;
    for (let i = 0; i < n; i++) this.max = Math.max(this.max, a.inf[1][i * 4] + a.inf[1][i * 4 + 1]);
  }
  fire(o, floor = 0) { this.u.o.value.copy(o); this.u.t.value = 0; this.u.floor.value = floor; this.mesh.visible = true; }
  update(dt) { if (!this.mesh.visible) return; this.u.t.value += dt; if (this.u.t.value > this.max) this.mesh.visible = false; }
  stop() { this.mesh.visible = false; }
}

const cone = (R, a0, a1, s0, s1) => { const t = R() * 6.283, e = a0 + (a1 - a0) * R(), s = s0 + (s1 - s0) * R(); return [Math.cos(t) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(t) * Math.cos(e) * s]; };
export const blast = () => new Burst(130, (k, R) => {
  if (k < 0.42) return { p: cone(R, 0, 1.5, 0, 0.2), v: cone(R, 0.1, 1.5, 2.5, 11), birth: R() * 0.1, life: 0.4 + R() * 0.75, size: 0.2 + R() * 0.32, fire: true, grow: 2.5, drag: 5 };
  if (k < 0.66) return { p: cone(R, 0, 0.2, 0.1, 0.4), v: cone(R, 0.02, 0.2, 5, 13), life: 1.5 + R() * 1.6, size: 0.22 + R() * 0.24, grow: 2.6, drag: 4.2 }; // 贴地的一圈
  return { p: cone(R, 0.3, 1.5, 0, 0.3), v: cone(R, 0.6, 1.5, 2, 9), birth: R() * 0.14, life: 2 + R() * 2.4, size: 0.32 + R() * 0.42, grow: 2.4, drag: 3 };
});
export const puff = () => new Burst(26, (k, R) => (k < 0.4
  ? { p: [0, 0, 0], v: cone(R, -0.5, 0.9, 1, 4), life: 0.12 + R() * 0.12, size: 0.07 + R() * 0.07, fire: true, grow: 2, drag: 9 }
  : { p: [0, 0, 0], v: cone(R, -0.3, 1.2, 0.4, 1.7), life: 0.7 + R() * 0.9, size: 0.07 + R() * 0.09, grow: 3, drag: 3.6 }));

/* 火星：短线段，位置在着色器里算 */
export class Sparks {
  constructor(n = 110) {
    const g = new THREE.BufferGeometry(), v = new Float32Array(n * 6), a = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const t = Math.random() * 6.283, e = 0.1 + Math.random() * 1.3, s = 4 + Math.random() * 11, d = [Math.cos(t) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(t) * Math.cos(e) * s], l = 0.4 + Math.random() * 1.1, q = Math.random();
      for (const k of [0, 1]) { v.set(d, (i * 2 + k) * 3); a.set([l, q, k], (i * 2 + k) * 3); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('inf', new THREE.BufferAttribute(a, 3));
    this.u = { t: { value: 0 }, o: { value: new THREE.Vector3() } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      ...ADD, uniforms: this.u,
      vertexShader: `attribute vec3 inf; uniform float t; uniform vec3 o; varying float a; void main(){ float T=max(0.,t-inf.z*(.022+inf.y*.02)), k=1.6+inf.y; vec3 p=o+position*(1.-exp(-k*T))/k; p.y-=4.6*T*T; float f=.025; if(p.y<f) p.y=f+abs(p.y-f)*.18; a=max(0.,1.-t/inf.x)*(1.-inf.z*.7); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(mix(vec3(2.4,.45,.08),vec3(11.,5.6,1.9),a)*a,1.); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 18;
  }
  fire(o) { this.u.o.value.copy(o); this.u.t.value = 0; this.mesh.visible = true; }
  update(dt) { if (this.mesh.visible && (this.u.t.value += dt) > 1.6) this.mesh.visible = false; }
  stop() { this.mesh.visible = false; }
}

/* 碎屑：格子和棋子的碎块，抛物线 + 落地弹跳 */
export class Debris {
  constructor(n = 84) {
    this.n = n; const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, n); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
    const cols = [0xd2bd8c, 0xd2bd8c, 0x28463a, 0x4a1012, 0x4a1012, 0xe6d8b8].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, cols[i % cols.length]);
    this.p = Array.from({ length: n }, () => ({ x: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3() }));
    this.t = 99; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sv = new THREE.Vector3();
  }
  fire(o) {
    this.t = 0; this.mesh.visible = true;
    for (const p of this.p) {
      const a = Math.random() * 6.283, e = 0.35 + Math.random() * 1.1, s = 3 + Math.random() * 7.5, k = 0.035 + Math.pow(Math.random(), 2) * 0.13;
      p.x.set(o.x + Math.cos(a) * 0.18, 0.1, o.z + Math.sin(a) * 0.18); p.v.set(Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s);
      p.s.set(k, k * (0.4 + Math.random() * 0.8), k * (0.6 + Math.random())); p.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(26); p.r.set(a, e, 0);
    }
  }
  update(dt) {
    if (!this.mesh.visible) return false;
    this.t += dt; const fade = Math.min(1, Math.max(0, (6 - this.t) / 1.2));
    this.p.forEach((p, i) => {
      if (this.t < 5) {
        p.v.y -= 15 * dt; p.x.addScaledVector(p.v, dt); p.r.x += p.w.x * dt; p.r.y += p.w.y * dt; p.r.z += p.w.z * dt;
        const f = (Math.abs(p.x.x) < 4.72 && Math.abs(p.x.z) < 4.72 ? 0.02 : TABLE_Y) + p.s.y * 0.5;
        if (p.x.y < f && p.v.y < 0) { p.x.y = f; p.v.y *= -0.34; p.v.x *= 0.55; p.v.z *= 0.55; p.w.multiplyScalar(0.45); if (p.v.y < 0.5) { p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.r.x = p.r.z = 0; } }
      }
      this.m4.compose(p.x, this.q.setFromEuler(p.r), this.sv.copy(p.s).multiplyScalar(fade)); this.mesh.setMatrixAt(i, this.m4);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.t > 6) this.mesh.visible = false;
    return this.t < 5;
  }
  stop() { this.mesh.visible = false; this.t = 99; }
}

/* 只有落在窗光里才看得见的浮尘 */
export class Motes {
  constructor(spot, n = 420) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * 22, Math.random() * 8 - 0.3, (Math.random() - 0.5) * 17], i * 3); s[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 1));
    this.u = { t: { value: 0 }, gobo: { value: null }, m: { value: spot.shadow.matrix }, k: { value: 1 }, px: { value: 1 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      ...ADD, uniforms: this.u,
      vertexShader: `attribute float sd; uniform float t,px; uniform mat4 m; uniform sampler2D gobo; varying float a;
        void main(){ vec3 p=position; p.x+=sin(t*.11+sd*40.)*1.1; p.y=mod(p.y+t*(.03+.05*sd)+.3,8.3)-.3; p.z+=cos(t*.09+sd*70.)*1.1; vec4 q=m*vec4(p,1.); vec2 u=q.xy/q.w; float l=texture2D(gobo,u).r*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
          vec4 e=viewMatrix*vec4(p,1.); a=l*(.25+.75*sd)*(.6+.4*sin(t*(.6+sd)+sd*90.)); gl_Position=projectionMatrix*e; gl_PointSize=clamp((1.2+2.6*sd)*px*8./-e.z,1.,9.*px); }`,
      fragmentShader: 'varying float a; uniform float k; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.86,.62)*smoothstep(1.,.1,r)*a*k*.5,1.); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
  }
}
