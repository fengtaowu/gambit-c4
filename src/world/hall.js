// 对局大厅：只在启动时渲染进立方体贴图，既是反射环境，也是虚化的背景，运行时零开销。
import * as THREE from 'three';

const WIN = [-78, -40, -2, 36].map((z) => new THREE.Vector3(-88, 25, z));
const LAMPS = [];

const litMat = (color, pat = 0) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { c: { value: new THREE.Color(...color) }, w: { value: WIN }, l: { value: LAMPS.length ? LAMPS : [new THREE.Vector3()] }, pat: { value: pat } },
  vertexShader: `varying vec3 vW, vN; varying vec2 vUv; void main(){ vUv=uv;
    #ifdef USE_INSTANCING
      mat4 m=modelMatrix*instanceMatrix;
    #else
      mat4 m=modelMatrix;
    #endif
    vec4 w=m*vec4(position,1.); vW=w.xyz; vN=mat3(m)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vW, vN; varying vec2 vUv; uniform vec3 c, w[4], l[${Math.max(1, LAMPS.length)}]; uniform float pat;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
    void main(){
      vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
      vec3 L=vec3(.085,.092,.088);
      for(int i=0;i<4;i++){ vec3 d=w[i]-vW; float r=dot(d,d); d/=sqrt(r); L+=vec3(1.,.9,.74)*max(dot(n,d)*.8+.2,0.)*max(d.x*-1.+.15,0.)*1500./(r+900.); }
      for(int i=0;i<${LAMPS.length};i++){ vec3 d=l[i]-vW; float r=dot(d,d); d/=sqrt(r); L+=vec3(1.,.62,.3)*max(dot(n,d)*.8+.2,0.)*smoothstep(-.1,.7,d.y+.1)*95./(r+45.); }
      vec3 k=c;
      if(pat>.5&&pat<1.5){ vec2 q=floor(vUv*8.); k=mod(q.x+q.y,2.)<.5?vec3(.05,.1,.07):vec3(.55,.48,.33); }
      if(pat>1.5&&pat<2.5){ vec2 q=vW.xz/vec2(3.,14.); q.y+=mod(floor(q.x),2.)*.5; k*=.75+.5*h(floor(q)); }
      if(pat>2.5){ float p=step(.06,fract(vW.x/12.+vW.z/12.)); k*=vW.y<6.?mix(.35,1.,p):1.; if(vW.y<6.) k*=vec3(1.5,.7,.42); if(abs(vW.y-6.5)<.7) k=vec3(.2,.1,.055); }
      gl_FragColor=vec4(k*L,1.);
    }`,
});
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });

export function buildHall(renderer) {
  const spots = [];
  for (const x of [-52, 0, 52]) for (const z of [-84, -52, 46]) spots.push([x + (z === -52 ? 6 : 0), z]);
  spots.push([-54, -8], [54, -8]);
  LAMPS.length = 0;
  for (const [x, z] of spots) LAMPS.push(new THREE.Vector3(x, 15, z));

  const s = new THREE.Scene();
  const add = (g, m, x, y, z, rx = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); s.add(o); return o; };
  const wall = litMat([0.13, 0.25, 0.195], 3), wood = litMat([0.24, 0.11, 0.055]);
  add(new THREE.PlaneGeometry(230, 210), litMat([0.2, 0.11, 0.062], 2), 20, -14, -10, -Math.PI / 2);
  add(new THREE.PlaneGeometry(230, 210), litMat([0.62, 0.57, 0.46]), 20, 58, -10, Math.PI / 2);
  add(new THREE.PlaneGeometry(230, 72), wall, 20, 22, -112);
  add(new THREE.PlaneGeometry(230, 72), wall, 20, 22, 92, 0, Math.PI);
  add(new THREE.PlaneGeometry(210, 72), wall, 132, 22, -10, 0, -Math.PI / 2);
  add(new THREE.PlaneGeometry(210, 72), wall, -92, 22, -10, 0, Math.PI / 2);
  // 窗与窗棂
  const sky = glow(15, 13.4, 10.6), bar = wood;
  for (const w of WIN) {
    add(new THREE.PlaneGeometry(20, 42), sky, -91.4, 25, w.z, 0, Math.PI / 2);
    for (const k of [-10.6, -3.3, 3.3, 10.6]) add(new THREE.BoxGeometry(1.2, 44, 1.2), bar, -90.4, 25, w.z + k);
    for (const k of [-21.4, -10.5, 0, 10.5, 21.4]) add(new THREE.BoxGeometry(1.2, 1.1, 22), bar, -90.4, 25 + k, w.z);
  }
  // 墙上的演示棋盘
  for (const x of [-34, 34]) {
    add(new THREE.BoxGeometry(33, 33, 1.4), wood, x, 25, -110.6);
    add(new THREE.PlaneGeometry(29, 29), litMat([1, 1, 1], 1), x, 25, -109.6);
  }
  add(new THREE.CircleGeometry(5, 40), litMat([1.6, 1.5, 1.2]), 0, 32, -110);
  // 其他棋桌
  const board = litMat([1, 1, 1], 1), iv = litMat([1.4, 1.25, 0.95]), ox = litMat([0.12, 0.03, 0.03]), dark = litMat([0.06, 0.05, 0.045]);
  const pg = new THREE.CapsuleGeometry(0.42, 1.0, 3, 8), n = spots.length * 12;
  const I = [new THREE.InstancedMesh(pg, iv, n), new THREE.InstancedMesh(pg, ox, n)], m4 = new THREE.Matrix4();
  let k = 0;
  spots.forEach(([x, z], t) => {
    add(new THREE.BoxGeometry(27, 1.1, 17), wood, x, -1, z);
    for (const [a, b] of [[-11, -6], [11, -6], [-11, 6], [11, 6]]) add(new THREE.BoxGeometry(1.2, 13, 1.2), dark, x + a, -7.6, z + b);
    add(new THREE.PlaneGeometry(9.6, 9.6), board, x, -0.36, z, -Math.PI / 2, 0);
    add(new THREE.CylinderGeometry(1.1, 3.6, 2.6, 24, 1, true), litMat([0.12, 0.3, 0.2]), x, 16.6, z);
    add(new THREE.CircleGeometry(3.3, 24), glow(11, 6.4, 2.6), x, 15.5, z, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.12, 0.12, 42, 6), dark, x, 38, z);
    for (const q of [-13, 13]) add(new THREE.BoxGeometry(9, 14, 1), dark, x + 1, -5, z + q);
    for (let i = 0; i < 12; i++) for (const c of [0, 1]) {
      const f = (Math.sin(t * 91.7 + i * 37.3 + c * 11) * 0.5 + 0.5) * 8, r = (Math.sin(t * 17.1 + i * 53.9 + c * 71) * 0.5 + 0.5) * 3.4;
      m4.makeTranslation(x - 4.2 + Math.floor(f) * 1.2, 0.55, z + (c ? -1 : 1) * (4.2 - Math.floor(r) * 1.2)); I[c].setMatrixAt(k + i, m4);
    }
    k += 12;
  });
  s.add(...I);

  const mk = (size) => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const bg = mk(1024), cam = new THREE.CubeCamera(1, 400, bg);
  cam.position.set(0, 5, 0); s.add(cam); cam.updateMatrixWorld(); cam.update(renderer, s);
  // 反射用的那份加上自己的桌面和棋盘，棋子底部才有正确的反光
  add(new THREE.PlaneGeometry(26, 17), glow(0.1, 0.052, 0.03), 0, -0.4, 0, -Math.PI / 2);
  add(new THREE.PlaneGeometry(9.3, 9.3), glow(0.3, 0.27, 0.18), 0, -0.3, 0, -Math.PI / 2);
  const er = mk(256), ec = new THREE.CubeCamera(0.2, 400, er);
  ec.position.set(0, 2.2, 0); s.add(ec); ec.updateMatrixWorld(); ec.update(renderer, s);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(er.texture).texture;
  pm.dispose(); er.dispose();
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  return { env, bg: bg.texture };
}
