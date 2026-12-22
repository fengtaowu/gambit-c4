// 启动时在 GPU 上把程序纹理烘焙成贴图，页面不带任何图片文件。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function bake(renderer, frag, w, h = w, { srgb = false, wrap = THREE.MirroredRepeatWrapping, uniforms = {}, aniso = 8 } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: wrap, wrapT: wrap, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    anisotropy: Math.min(aniso, renderer.capabilities.getMaxAnisotropy()),
  });
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${NOISE}\n${frag}`, uniforms, depthTest: false, depthWrite: false });
  const q = new FullScreenQuad(m);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); q.render(renderer); renderer.setRenderTarget(prev);
  q.dispose(); m.dispose();
  return rt.texture;
}

/* 胡桃木桌面。uv.x 顺纹。输出线性反照率，a 通道存粗糙度。 */
export const WALNUT = /* glsl */`
void main(){
  vec2 p=vUv*vec2(9.,6.);
  float plank=floor(p.y/1.5), sd=h21(vec2(plank,3.7));
  vec2 q=vec2(p.x*.16+sd*17.,p.y*.9+sd*9.);
  float w=fbm(q*1.6)*2.2+fbm(q*vec2(1.,5.))*.35;
  float ring=.5+.5*sin((q.y*3.2+w*1.7)*6.2831);
  float fib=vn(vec2(p.x*5.,p.y*150.))*.6+vn(vec2(p.x*11.,p.y*320.))*.4;
  // 棕眼：细长、成簇，弯着跟年轮走，避免排成一行行短划线
  float bend=w*.05, pore=smoothstep(.62,.95,vn(vec2(p.x*5.5+sd*5.,(p.y+bend)*190.)))*smoothstep(.35,.75,vn(vec2(p.x*1.7+3.,(p.y+bend)*21.)));
  vec3 c=mix(vec3(.052,.021,.0095),vec3(.17,.076,.034),ring*.62+fib*.3);
  c*=.8+.45*fbm(p*.7+sd*4.); c*=.88+sd*.28; c=mix(c,c*.5,pore*.32);
  float seam=smoothstep(.012,.0,abs(fract(p.y/1.5)-.0)*1.5)+smoothstep(.012,.0,abs(1.-fract(p.y/1.5))*1.5);
  c*=1.-.75*clamp(seam,0.,1.);
  float wear=fbm(p*1.4+20.);
  gl_FragColor=vec4(c,clamp(.52+pore*.2+(wear-.5)*.4+fib*.08+seam*.3,0.,1.));
}`;

/* 棋盘格木纹：灰度，乘以每格自己的颜色 */
export const TILEWOOD = /* glsl */`
void main(){
  vec2 p=vUv*vec2(8.,8.);
  float w=fbm(p*vec2(.35,1.1))*1.8;
  float ring=.5+.5*sin((p.y*1.7+w)*6.2831);
  float fib=vn(vec2(p.x*4.,p.y*70.))*.6+vn(vec2(p.x*9.,p.y*190.))*.4;
  float pore=smoothstep(.72,.92,vn(vec2(p.x*9.,p.y*210.)));
  float v=.72+.2*ring+.22*fib-.2*pore;
  float smudge=fbm(p*1.1+7.)*.6+fbm(p*6.)*.4;
  gl_FragColor=vec4(vec3(v),clamp(.3+(smudge-.45)*.55+pore*.2,0.,1.));
}`;

export const FELT = /* glsl */`
void main(){ vec2 p=vUv*40.; float n=fbm(p*3.)*.6+vn(p*14.)*.4; gl_FragColor=vec4(vec3(.55+.8*n),1.); }`;

/* 窗光投影：三列四行的旧木窗，边缘发虚 */
export const GOBO = /* glsl */`
float pane(vec2 u){ vec2 g=vec2(3.,4.); vec2 f=fract(u*g); vec2 m=vec2(.055,.05);
  vec2 a=smoothstep(m-.03,m+.035,f)*smoothstep(m-.03,m+.035,1.-f); return a.x*a.y; }
void main(){
  vec2 u=(vUv-vec2(.5,.5))/vec2(.86,.94)+.5;
  float in_=smoothstep(-.01,.02,u.x)*smoothstep(-.01,.02,1.-u.x)*smoothstep(-.01,.02,u.y)*smoothstep(-.01,.02,1.-u.y);
  float l=pane(u)*in_;
  l*=.82+.3*fbm(u*vec2(3.,9.)); // 老玻璃的不均匀
  vec3 tint=mix(vec3(1.,.93,.82),vec3(1.,.97,.9),fbm(u*4.));
  gl_FragColor=vec4(tint*l,1.);
}`;
/* 检视时的柔光箱 */
export const SOFTBOX = /* glsl */`
void main(){ vec2 d=abs(vUv-.5)*2.; float l=smoothstep(1.02,.35,max(d.x,d.y)); gl_FragColor=vec4(vec3(1.,.96,.9)*l,1.); }`;

/* 可平铺的三维噪声，所有「实心材料」着色器共用 */
export function noise3D(n = 32) {
  const d = new Uint8Array(n * n * n * 4);
  let s = 1337;
  const rnd = () => ((s = (s * 16807) % 2147483647) & 0xffff) / 0xffff;
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 255;
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}
