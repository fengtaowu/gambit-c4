// 桌上的东西：棋钟（倒计时）、记谱纸（走一步记一步）、铅笔、连到 c4 的线。
import * as THREE from 'three';
import { extrude, rbox, lathe, profile, roundPoly, tube, cyl, merge, xf } from '../gfx/geo.js';
import { solid } from '../gfx/materials.js';

const TABLE_Y = -0.4;
export { TABLE_Y };
const mk = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };

export function table(tex) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex.walnut, roughness: 1, specularIntensity: 0.75 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sampledDiffuseColor.a,.1,1.); diffuseColor.a=1.;'); };
  const sh = new THREE.Shape(); const w = 14.5, d = 9.6, r = 0.7;
  sh.moveTo(-w + r, -d); sh.lineTo(w - r, -d); sh.quadraticCurveTo(w, -d, w, -d + r); sh.lineTo(w, d - r); sh.quadraticCurveTo(w, d, w - r, d); sh.lineTo(-w + r, d); sh.quadraticCurveTo(-w, d, -w, d - r); sh.lineTo(-w, -d + r); sh.quadraticCurveTo(-w, -d, -w + r, -d);
  const g = extrude(sh, 0.9, { bevel: 0.12, bevelSeg: 4 }); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 29 + 0.5, p.getZ(i) / 19.2 + 0.5);
  const o = mk(g, m, false); o.position.y = TABLE_Y - 0.45; return o;
}

/* 贴在桌面和棋盘上的柔和接触阴影 */
export function softShadow(w, d, soft, a) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, uniforms: { h: { value: new THREE.Vector3(w / 2, d / 2, soft) }, a: { value: a } },
    vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 p; uniform vec3 h; uniform float a; void main(){ vec2 q=max(abs(p)-h.xy,0.); float k=1.-clamp(length(q)/h.z,0.,1.); gl_FragColor=vec4(0.,0.,0.,k*k*a); }',
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w + soft * 2, d + soft * 2).rotateX(-Math.PI / 2), m); o.renderOrder = 1; return o;
}

export class Clock {
  constructor(mat, fontReady) {
    this.group = new THREE.Group();
    const wood = solid(new THREE.MeshPhysicalMaterial({ color: 0x4a2412, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.14 }), {
      key: 'clockwood', coat: true, color: 'float g=f3(vec3(vP.x*1.3,vP.y*16.,vP.z*9.)), b=f3(vP*vec3(.8,4.,3.)); diffuseColor.rgb*=mix(.45,1.7,g*.55+b*.45);', rough: 'roughnessFactor+=(g-.5)*.2;',
    });
    const body = merge([
      xf(extrude(roundPoly([[-1.62, 0.12, 0.05], [1.62, 0.12, 0.05], [1.5, 1.86, 0.24], [-1.5, 1.86, 0.24]]), 1.0, { bevel: 0.07, bevelSeg: 3 }), {}),
      xf(rbox(3.5, 0.16, 1.2, 0.05, 3), { p: [0, 0.08, 0] }),
    ]);
    this.group.add(mk(body, wood));
    this.dials = [-0.77, 0.77].map((x, i) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 512;
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); face.position.set(x, 1.0, 0.512); face.receiveShadow = true;
      const bez = mk(xf(lathe(profile([['M', 0.585, 0], ['L', 0.665, 0, 0.01], ['L', 0.675, 0.05, 0.02], ['L', 0.64, 0.1, 0.02], ['L', 0.6, 0.09, 0.01], ['L', 0.585, 0.02]]), 64), { r: [Math.PI / 2, 0, 0], p: [x, 1.0, 0.5] }), mat.brass, false);
      const hand = new THREE.Group(); hand.position.set(x, 1.0, 0.545);
      const hs = new THREE.Shape(); hs.moveTo(-0.022, -0.12); hs.lineTo(0.022, -0.12); hs.lineTo(0.012, 0.47); hs.lineTo(-0.012, 0.47); hs.closePath();
      const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0b, roughness: 0.4 });
      hand.add(new THREE.Mesh(new THREE.ShapeGeometry(hs), black), new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), black));
      const flag = new THREE.Group(); flag.position.set(x - 0.02, 1.0 + 0.5, 0.538);
      const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.03, -0.16); fs.lineTo(-0.03, -0.16); fs.closePath();
      flag.add(new THREE.Mesh(new THREE.ShapeGeometry(fs), new THREE.MeshStandardMaterial({ color: 0xc41f10, roughness: 0.5, emissive: 0x400600 })));
      const glass = new THREE.Mesh(new THREE.SphereGeometry(1.4, 32, 10, 0, Math.PI * 2, 0, 0.44), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.02, depthWrite: false }));
      glass.rotation.x = Math.PI / 2; glass.position.set(x, 1.0, 0.58 - 1.4 * Math.cos(0.44)); glass.renderOrder = 5;
      const btn = mk(merge([cyl(0.07, 0.07, 0.3, 20), xf(cyl(0.2, 0.17, 0.11, 32, { bevel: 0.03 }), { p: [0, 0.26, 0] })]), mat.brass); btn.position.set(x, 1.8, 0);
      const collar = mk(xf(cyl(0.15, 0.13, 0.06, 28, { bevel: 0.02 }), { p: [x, 1.85, 0] }), mat.brass);
      this.group.add(face, bez, hand, flag, glass, btn, collar);
      const label = i ? '黑' : '白';
      fontReady.then(() => {
        const c = cv.getContext('2d'); c.translate(256, 256); c.fillStyle = '#e9ddc0'; c.fillRect(-256, -256, 512, 512);
        c.fillStyle = 'rgba(190,34,18,.9)'; c.beginPath(); c.arc(0, 0, 238, -Math.PI / 2 - Math.PI / 3, -Math.PI / 2); c.arc(0, 0, 212, -Math.PI / 2, -Math.PI / 2 - Math.PI / 3, true); c.fill();
        c.fillStyle = '#17201c'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let k = 0; k < 60; k++) { c.save(); c.rotate((k * Math.PI) / 30); const b = k % 5 === 0; c.fillRect(b ? -4 : -1.5, -238, b ? 8 : 3, b ? 34 : 20); c.restore(); }
        c.font = '900 46px "Noto Serif SC", serif';
        for (let k = 1; k <= 12; k++) { const a = (k * Math.PI) / 6; c.fillText(String(k * 5), Math.sin(a) * 170, -Math.cos(a) * 170 + 3); }
        c.font = '900 58px "Noto Serif SC", serif'; c.fillText(label, 0, 82);
        t.needsUpdate = true;
      });
      return { hand, flag, btn, press: i ? 1 : 0 };
    });
    this.set(0, 47); this.set(1, 40); this.turn = 0;
  }
  /* 剩余秒数：指针走到 60 时，旗被顶起后落下 */
  set(i, left) {
    const d = this.dials[i]; d.left = left; d.hand.rotation.z = (left / 60) * Math.PI * 2;
    d.flag.rotation.z = left <= 0 ? 0.05 : left < 5 ? 1.45 * (1 - left / 5) : 0;
  }
  update(dt) { this.dials.forEach((d, i) => { const t = this.turn === i ? 0 : 1; d.press += (t - d.press) * Math.min(1, dt * 26); d.btn.position.y = 1.86 - d.press * 0.13; }); }
}

export class Sheet {
  constructor(fontReady) {
    this.w = 760; this.h = 1040; this.moves = [];
    const cv = (this.cv = document.createElement('canvas')); cv.width = this.w; cv.height = this.h;
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const g = new THREE.PlaneGeometry(3.5, 4.8, 16, 20).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 1.75, z = p.getZ(i) / 2.4; p.setY(i, 0.012 + Math.pow(Math.max(0, x * 0.6 - z * 0.62 - 0.55), 2) * 0.9); }
    g.computeVertexNormals();
    this.mesh = mk(g, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.92, side: THREE.DoubleSide }));
    this.ready = false; fontReady.then(() => { this.ready = true; this.draw(); });
  }
  write(ply, san) { this.moves[ply] = san; this.k = 0; this.last = ply; }
  setMoves(list) { this.moves = list.slice(); this.k = 1; this.last = -1; this.draw(); }
  update(dt) { if (this.k < 1) { this.k = Math.min(1, this.k + dt * 2.6); this.draw(); } }
  draw() {
    if (!this.ready) return;
    const c = this.cv.getContext('2d'), W = this.w, H = this.h;
    c.fillStyle = '#e8dcbd'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#23352c'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '900 50px "Noto Serif SC", serif'; c.fillText('对局记录', W / 2, 74);
    c.fillRect(60, 118, W - 120, 3); c.fillRect(60, 125, W - 120, 1);
    c.font = '600 26px "Noto Serif SC", serif'; c.fillText('手', 110, 158); c.fillText('白方', 290, 158); c.fillText('黑方', 550, 158);
    const y0 = 186, rh = 78;
    c.strokeStyle = 'rgba(35,53,44,.55)'; c.lineWidth = 1.5; c.beginPath();
    for (let i = 0; i <= 10; i++) { c.moveTo(60, y0 + i * rh); c.lineTo(W - 60, y0 + i * rh); }
    for (const x of [60, 160, 420, W - 60]) { c.moveTo(x, 128); c.lineTo(x, y0 + 10 * rh); }
    c.stroke();
    c.font = '600 28px "Noto Serif SC", serif'; for (let i = 0; i < 10; i++) c.fillText(String(i + 1), 110, y0 + (i + 0.5) * rh);
    c.textAlign = 'left'; c.font = '700 66px Caveat, cursive';
    this.moves.forEach((m, i) => {
      if (!m) return;
      const x = i % 2 ? 452 : 192, y = y0 + ((i >> 1) + 0.52) * rh;
      c.save(); c.translate(x, y); c.rotate(-0.03 + ((i * 7) % 5) * 0.012);
      if (i === this.last && this.k < 1) { c.beginPath(); c.rect(-10, -50, 10 + 200 * this.k, 100); c.clip(); }
      c.fillStyle = '#1c2a4d'; c.fillText(m, 0, 0);
      if (m === 'c4') { c.strokeStyle = '#b3281a'; c.lineWidth = 5; c.beginPath(); c.ellipse(28, 2, 56, 36, -0.08, 0.2, 6.6); c.stroke(); }
      c.restore();
    });
    this.tex.needsUpdate = true;
  }
}

export function pencil() {
  const g = new THREE.Group(), hex = (r0, r1, h, y) => { const c = new THREE.CylinderGeometry(r1, r0, h, 6); c.translate(0, y + h / 2, 0); return c; };
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x1f4a38, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2, flatShading: true });
  g.add(mk(hex(0.088, 0.088, 2.5, 0.42), paint), mk(new THREE.CylinderGeometry(0.086, 0.028, 0.32, 20).translate(0, 0.26, 0), new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.8 })),
    mk(new THREE.CylinderGeometry(0.028, 0.004, 0.1, 12).translate(0, 0.05, 0), new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.5 })),
    mk(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 20).translate(0, 3.0, 0), new THREE.MeshStandardMaterial({ color: 0xa87c3f, roughness: 0.3, metalness: 1 })),
    mk(new THREE.CylinderGeometry(0.082, 0.085, 0.2, 20).translate(0, 3.2, 0), new THREE.MeshStandardMaterial({ color: 0x8f3a2e, roughness: 0.95 })));
  return g;
}

/* 双绞线：从棋钟接到棋盘边框上、第 4 横线旁 */
export function cable(a, b) {
  const base = new THREE.CatmullRomCurve3([a, new THREE.Vector3(a.x + 0.5, TABLE_Y + 0.05, a.z + 0.75), new THREE.Vector3(-6.0, TABLE_Y + 0.05, 1.5), new THREE.Vector3(-5.35, TABLE_Y + 0.05, 0.75), new THREE.Vector3(-5.0, -0.22, 0.52), b]);
  const fr = base.computeFrenetFrames(220), g = new THREE.Group();
  const cols = [0x8e1a10, 0xcfbf98];
  for (let k = 0; k < 2; k++) {
    const pts = []; for (let i = 0; i <= 220; i++) { const p = base.getPointAt(i / 220), t = i * 0.62 + k * Math.PI; pts.push(p.addScaledVector(fr.normals[i], Math.cos(t) * 0.032).addScaledVector(fr.binormals[i], Math.sin(t) * 0.032)); }
    g.add(mk(tube(new THREE.CatmullRomCurve3(pts), 440, 0.031, 6), new THREE.MeshStandardMaterial({ color: cols[k], roughness: 0.55 })));
  }
  const plug = mk(xf(cyl(0.1, 0.085, 0.24, 20, { bevel: 0.02 }), { r: [0, 0, Math.PI / 2], p: [b.x + 0.1, b.y, b.z] }), new THREE.MeshStandardMaterial({ color: 0xa87c3f, metalness: 1, roughness: 0.3 })); g.add(plug);
  return g;
}
