// 自己的后期管线：HDR 场景 → 辉光 → 景深 → 合成（色调映射、暗角、颗粒、冲击）。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...extra });
const U = (v = null) => ({ value: v });

const DOWN = /* glsl */`
uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 o){ return min(texture2D(t,vUv+o*px).rgb,vec3(40.)); }
void main(){
  vec3 a=s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1));
  vec3 b=s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)), c=s(vec2(0));
  vec3 col=a*.125+b*.0625+c*.25;
  if(first>.5){ float l=max(col.r,max(col.g,col.b)); float k=clamp(l-.85,0.,1.2); col*=max(k*k*.42,l-1.45)/max(l,1e-4); col=max(col,vec3(0.)); }
  gl_FragColor=vec4(col,1.);
}`;
const UP = /* glsl */`
uniform sampler2D t; uniform vec2 px;
void main(){
  vec3 c=texture2D(t,vUv).rgb*4.;
  c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.;
  c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;
  gl_FragColor=vec4(c/16.,1.);
}`;
const COC = /* glsl */`
uniform float near, far, focus, ap;
float lin(float d){ float z=d*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
float coc(float d){ float z=lin(d); return clamp((z-focus)/z*ap,-1.,1.); }`;
const PRE = /* glsl */`
uniform sampler2D t, td; uniform vec2 px; ${COC}
void main(){
  vec3 c=vec3(0.); float w=0., k=0.;
  for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*px; vec3 s=texture2D(t,vUv+o).rgb; float q=1./(1.+max(s.r,max(s.g,s.b))); c+=s*q; w+=q; k+=coc(texture2D(td,vUv+o).r)*.25; }
  gl_FragColor=vec4(c/w,k);
}`;
/* 每 8×8 像素取一次近景虚化量，再向外扩两格：模糊时据此跳过不受影响的像素 */
const NEAR = /* glsl */`
uniform sampler2D t; uniform vec2 px;
void main(){ float n=0.; for(int i=0;i<16;i++) n=max(n,-texture2D(t,vUv+(vec2(i&3,i>>2)*2.-3.)*px).a); gl_FragColor=vec4(n); }`;
const GROW = /* glsl */`
uniform sampler2D t; uniform vec2 px;
void main(){ float n=0.; for(int i=0;i<25;i++) n=max(n,texture2D(t,vUv+(vec2(i%5,i/5)-2.)*px).r); gl_FragColor=vec4(n); }`;
const BLUR = /* glsl */`
uniform sampler2D t, tn; uniform vec2 px; uniform float maxR;
void main(){
  vec4 c0=texture2D(t,vUv); float near=texture2D(tn,vUv).r, r0=abs(c0.a)*maxR; vec3 c=c0.rgb; float tot=1., nw=0.;
  if(max(abs(c0.a),near)<.035){ gl_FragColor=vec4(c,abs(c0.a)); return; }
  float lim=min(maxR,max(r0*2.,near*maxR)+.8);
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831, rad=.7;
  for(int i=0;i<34;i++){
    a+=2.39996323; rad+=.95/rad*(maxR*maxR/64.);
    if(rad>lim) break;
    vec4 s=texture2D(t,vUv+vec2(cos(a),sin(a))*px*rad);
    float r=abs(s.a)*maxR; if(s.a>c0.a) r=min(r,r0*2.);
    float m=smoothstep(rad-.7,rad+.7,r); c+=mix(c/tot,s.rgb,m); tot+=1.; if(s.a<0.) nw+=m;
  }
  gl_FragColor=vec4(c/tot,max(abs(c0.a),clamp(nw/35.*2.4,0.,1.))); // a：混合权重，近处的虚化允许溢出轮廓
}`;
const SOFT = /* glsl */`
uniform sampler2D t; uniform vec2 px;
void main(){ vec4 c=texture2D(t,vUv); if(c.a<.03){ gl_FragColor=c; return; } c*=4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?1.:-1.,(i&1)==0?1.:-1.); c+=texture2D(t,vUv+o*px); c+=texture2D(t,vUv+(i<2?vec2(o.y,0.):vec2(0.,o.y))*px*1.4)*2.; } gl_FragColor=c/16.; }`;
const FINAL = /* glsl */`
uniform sampler2D t, tb, tf, td; uniform vec2 res, shock;
uniform float bloom, dof, exposure, vig, grain, time, ca, flash, fade, aspect, shockT, sat; uniform vec3 flashCol; ${COC}
vec3 tone(vec3 x){ // ACES 拟合（Hill），带少许去饱和
  const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  x=I*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(O*x,0.,1.); }
vec3 scene(vec2 uv){
  vec3 c=texture2D(t,uv).rgb;
  if(dof>.5){ float k=abs(coc(texture2D(td,uv).r)); vec4 f=texture2D(tf,uv); c=mix(c,f.rgb,smoothstep(.04,.2,max(k,f.a*.85))); }
  return c;
}
void main(){
  vec2 uv=vUv, d=uv-.5;
  if(shockT>0.&&shockT<1.){ vec2 q=(uv-shock)*vec2(aspect,1.); float l=length(q), R=shockT*1.3; float w=smoothstep(.16,0.,abs(l-R))*(1.-shockT); uv-=normalize(q+1e-5)*w*.035/vec2(aspect,1.); }
  vec3 c;
  if(ca>.0005){ vec2 o=d*dot(d,d)*ca; c=vec3(scene(uv+o).r,scene(uv).g,scene(uv-o).b); } else c=scene(uv);
  c+=texture2D(tb,uv).rgb*bloom;
  c*=exposure*mix(1.,smoothstep(1.05,.22,length(d*vec2(min(aspect,1.6)*.62,1.))),vig);
  c+=flashCol*flash;
  c=tone(c);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,sat);
  c=mix(c,c*vec3(.93,1.01,.97)+vec3(0.,.004,.003),1.-smoothstep(0.,.45,l)); // 暗部微绿
  c=pow(max(c,0.),vec3(1./2.2));
  float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*91.7,vec2(12.9898,78.233)))*43758.5453);
  c+=(g-.5)*grain*(1.-l*.6);
  gl_FragColor=vec4(c*fade,1.);
}`;

const LEVELS = 5;
export class Post {
  constructor(r, { samples = 4 } = {}) {
    this.r = r; this.q = new FullScreenQuad(); this.size = new THREE.Vector2();
    const H = { type: THREE.HalfFloatType, depthBuffer: false }, gl = r.getContext();
    // 11/11/10 位浮点比半精度省一半带宽，核显上很明显；不支持就退回去
    const slim = r.extensions.has('EXT_color_buffer_float') && Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) ?? [])) >= samples;
    const C = slim ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType };
    this.hdr = new THREE.WebGLRenderTarget(4, 4, { ...C, samples, depthTexture: new THREE.DepthTexture(4, 4) });
    this.down = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { ...C, depthBuffer: false }));
    this.half = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, H)); this.near = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, H));
    const cu = { near: U(0.1), far: U(100), focus: U(10), ap: U(0) };
    this.cu = cu;
    this.mDown = mat(DOWN, { t: U(), px: U(new THREE.Vector2()), first: U(0) });
    this.mUp = mat(UP, { t: U(), px: U(new THREE.Vector2()) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.mPre = mat(PRE, { t: U(this.hdr.texture), td: U(this.hdr.depthTexture), px: U(new THREE.Vector2()), ...cu });
    this.mNear = mat(NEAR, { t: U(this.half[0].texture), px: U(new THREE.Vector2()) }); this.mGrow = mat(GROW, { t: U(this.near[0].texture), px: U(new THREE.Vector2()) });
    this.mBlur = mat(BLUR, { t: U(this.half[0].texture), tn: U(this.near[1].texture), px: U(new THREE.Vector2()), maxR: U(9) });
    this.mSoft = mat(SOFT, { t: U(this.half[1].texture), px: U(new THREE.Vector2()) });
    this.mFinal = mat(FINAL, {
      t: U(this.hdr.texture), tb: U(this.down[0].texture), tf: U(this.half[0].texture), td: U(this.hdr.depthTexture), res: U(new THREE.Vector2()),
      bloom: U(0.6), dof: U(0), exposure: U(1), vig: U(0.55), grain: U(0.035), time: U(0), ca: U(0), flash: U(0), flashCol: U(new THREE.Color(1, 0.86, 0.66)), fade: U(1),
      aspect: U(1), shock: U(new THREE.Vector2(0.5, 0.5)), shockT: U(0), sat: U(1.02), ...cu,
    });
    this.p = this.mFinal.uniforms;
  }
  setSize(w, h) {
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    this.hdr.setSize(w, h);
    let a = w, b = h;
    for (const t of this.down) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); }
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    for (const t of this.half) t.setSize(hw, hh);
    const nw = Math.ceil(hw / 8), nh = Math.ceil(hh / 8); for (const t of this.near) t.setSize(nw, nh);
    this.mNear.uniforms.px.value.set(1 / hw, 1 / hh); this.mGrow.uniforms.px.value.set(1 / nw, 1 / nh);
    this.mPre.uniforms.px.value.set(1 / w, 1 / h);
    this.mBlur.uniforms.px.value.set(1 / hw, 1 / hh); this.mSoft.uniforms.px.value.set(1 / hw, 1 / hh);
    this.mBlur.uniforms.maxR.value = Math.max(4, Math.min(13, hh / 48));
    this.p.res.value.set(w, h); this.p.aspect.value = w / h;
  }
  pass(m, target) { this.q.material = m; this.r.setRenderTarget(target); this.q.render(this.r); }
  render(scene, cam, focus, ap) {
    const r = this.r;
    r.setRenderTarget(this.hdr); r.clear(); r.render(scene, cam);
    this.cu.near.value = cam.near; this.cu.far.value = cam.far; this.cu.focus.value = focus; this.cu.ap.value = ap;
    let src = this.hdr;
    this.down.forEach((t, i) => {
      const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i === 0 ? 1 : 0;
      this.pass(this.mDown, t); src = t;
    });
    const auto = r.autoClear; r.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i--) {
      const s = this.down[i], u = this.mUp.uniforms; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height);
      this.pass(this.mUp, this.down[i - 1]);
    }
    r.autoClear = auto;
    const dof = ap > 0.02;
    if (dof) { this.pass(this.mPre, this.half[0]); this.pass(this.mNear, this.near[0]); this.pass(this.mGrow, this.near[1]); this.pass(this.mBlur, this.half[1]); this.pass(this.mSoft, this.half[0]); }
    this.p.dof.value = dof ? 1 : 0;
    this.pass(this.mFinal, null);
  }
}
