import * as THREE from 'three';
import { extrude, rbox } from '../gfx/geo.js';
import { PAL, solid } from '../gfx/materials.js';

const FILES = 'abcdefgh';
export const at = (sq, y = 0) => new THREE.Vector3(FILES.indexOf(sq[0]) - 3.5, y, 4.5 - +sq[1]);
export const idx = (sq) => FILES.indexOf(sq[0]) + (+sq[1] - 1) * 8;
export const C4 = at('c4');

export class Board {
  constructor(tex, fontReady) {
    this.group = new THREE.Group();
    /* 64 块独立的方格，冲击波来的时候真的会跳 */
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.4, specularIntensity: 0.65 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uWood = { value: tex.tile };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT; varying vec2 vC;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=position; vC=instanceMatrix[3].xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWood; varying vec3 vT; varying vec2 vC;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 cc=floor(vC+4.); float odd=mod(cc.x+cc.y,2.); vec2 g=odd>.5?vT.xz:vT.zx; float sd=fract(sin(dot(cc,vec2(12.9,78.2)))*437.5);
          vec4 wd=texture2D(uWood,g*vec2(.11,.12)+vec2(sd*3.1,sd*7.7)); diffuseColor.rgb*=wd.rgb*(.86+sd*.24);
          diffuseColor.rgb*=mix(.35,1.,smoothstep(-.02,.0,vT.y-.078)*.0+1.*smoothstep(-.08,.02,vT.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(wd.a+.2,.2,1.);');
    };
    const g = rbox(0.986, 0.16, 0.986, 0.02, 2);
    this.tiles = new THREE.InstancedMesh(g, m, 64);
    this.tiles.receiveShadow = true; this.tiles.castShadow = false; this.tiles.frustumCulled = false;
    this.state = Array.from({ length: 64 }, () => ({ y: 0, s: 1, rx: 0, rz: 0 }));
    const light = new THREE.Color(PAL.buff), dark = new THREE.Color(PAL.green);
    for (let i = 0; i < 64; i++) this.tiles.setColorAt(i, ((i % 8) + (i >> 3)) % 2 ? light : dark);
    this.group.add(this.tiles);

    /* 边框 */
    const sh = new THREE.Shape(); const R = 4.72; sh.moveTo(-R, -R); sh.lineTo(R, -R); sh.lineTo(R, R); sh.lineTo(-R, R); sh.closePath();
    const h = new THREE.Path(), r = 4.015; h.moveTo(-r, -r); h.lineTo(-r, r); h.lineTo(r, r); h.lineTo(r, -r); h.closePath(); sh.holes.push(h);
    const fg = extrude(sh, 0.42, { bevel: 0.05, bevelSeg: 3 }); fg.rotateX(-Math.PI / 2); fg.translate(0, -0.18, 0);
    const fm = solid(new THREE.MeshPhysicalMaterial({ color: 0x3a1c10, roughness: 0.46, clearcoat: 0.6, clearcoatRoughness: 0.3 }), {
      key: 'frame', coat: true,
      color: `bool ax=abs(vP.x)>abs(vP.z); vec3 q=ax?vP.zyx:vP; float g=f3(vec3(q.x*1.1,q.y*14.,q.z*19.)), b=f3(vec3(q.x*.7,q.yz*5.));
        diffuseColor.rgb*=mix(.5,1.65,g*.6+b*.4); diffuseColor.rgb*=1.-.7*smoothstep(.02,.0,abs(abs(vP.x)-abs(vP.z)));
        vec2 l=abs(vP.xz); float ln=max(l.x,l.y); float br=smoothstep(.012,.004,abs(ln-4.13))*step(.02,vP.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.24,.1),br); gMetal=br*.9; gRough=mix(gRough,.3,br);`,
      rough: 'roughnessFactor+=(g-.5)*.2;',
    });
    const frame = new THREE.Mesh(fg, fm); frame.castShadow = frame.receiveShadow = true; this.group.add(frame);
    const sub = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.2, 8.1), new THREE.MeshStandardMaterial({ color: 0x0b0a08, roughness: 1 })); sub.position.y = -0.24; this.group.add(sub);

    /* 坐标 */
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(9.44, 9.44).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ct, transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
    label.position.y = 0.0315; label.receiveShadow = true; label.renderOrder = 1; this.group.add(label);
    fontReady.then(() => {
      const c = cv.getContext('2d'), k = 1024 / 9.44; c.fillStyle = '#d9b877'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${0.3 * k}px "Noto Serif SC", serif`;
      const put = (t, x, z, rot) => { c.save(); c.translate((x + 4.72) * k, (z + 4.72) * k); c.rotate(rot); c.fillText(t, 0, 0); c.restore(); };
      for (let i = 0; i < 8; i++) { put(FILES[i], i - 3.5, 4.42, 0); put(FILES[i], i - 3.5, -4.42, Math.PI); put(String(i + 1), -4.42, 3.5 - i, 0); put(String(i + 1), 4.42, 3.5 - i, Math.PI); }
      ct.needsUpdate = true;
    });

    /* c4 格下面的灯：格子收缩后从四周的缝里漏出来 */
    this.led = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0 }));
    this.led.position.set(C4.x, -0.085, C4.z); this.group.add(this.led);
    /* 焦痕 */
    this.scorch = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { a: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float a; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float r=length(u)*2., t=atan(u.y,u.x); float e=n(vec2(t*5.,r*2.))*.5+n(vec2(t*17.,r*5.))*.3; float k=smoothstep(.95,.05,r+e*.55); gl_FragColor=vec4(vec3(.012,.009,.007),k*k*a*.92); }`,
    }));
    this.scorch.position.set(C4.x, 0.004, C4.z); this.scorch.renderOrder = 2; this.group.add(this.scorch);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sv = new THREE.Vector3();
    this.sync();
  }
  ledColor(r, g, b) { this.led.material.color.setRGB(r, g, b); }
  sync() {
    for (let i = 0; i < 64; i++) {
      const t = this.state[i];
      this.m4.compose(this.v.set((i % 8) - 3.5, t.y - 0.08, 3.5 - (i >> 3)), this.q.setFromEuler(this.e.set(t.rx, 0, t.rz)), this.sv.set(t.s, 1, t.s));
      this.tiles.setMatrixAt(i, this.m4);
    }
    this.tiles.instanceMatrix.needsUpdate = true;
  }
  reset() { for (const t of this.state) { t.y = t.rx = t.rz = 0; t.s = 1; } this.scorch.material.uniforms.a.value = 0; this.ledColor(0, 0, 0); this.sync(); }
}
