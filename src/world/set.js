// 一整副棋：32 枚棋子的摆放、接触阴影、枪（后）的姿态。
import * as THREE from 'three';
import { BUILD, BASE_R, HEIGHT, feltPad, pawnBody, pawnHead, plinth, PLINTH_H, PAWN_NECK } from './shapes.js';
import { rifleGeometry, SCALE, LENGTH } from './rifle.js';
import { at } from './board.js';
import { rbox, xf, merge, lathe, profile } from '../gfx/geo.js';

const START = {
  w: { r: ['a1', 'h1'], n: ['b1', 'g1'], b: ['c1', 'f1'], q: ['d1'], k: ['e1'], p: 'abcdefgh'.split('').map((f) => f + 2) },
  b: { r: ['a8', 'h8'], n: ['b8', 'g8'], b: ['c8', 'f8'], q: ['d8'], k: ['e8'], p: 'abcdefgh'.split('').map((f) => f + 7) },
};

export class Rifle {
  constructor(mats) {
    this.group = new THREE.Group(); this.mats = mats; const g = rifleGeometry();
    const PY = 0.1, PZ = 0.15; this.bolt = new THREE.Group(); this.bolt.position.set(0, PY, PZ);
    for (const k in g) {
      const o = new THREE.Mesh(g[k], mats[k]); o.castShadow = ['lac', 'steel', 'brass', 'bolt'].includes(k); o.receiveShadow = true;
      if (k === 'bolt' || k === 'boltKnob') { o.position.set(0, -PY, -PZ); this.bolt.add(o); } else this.group.add(o);
    }
    this.group.add(this.bolt); this.group.scale.setScalar(SCALE);
    this.sway = 0;
  }
  setBolt(k) { // 0 闭锁 → 0.35 抬柄 → 1 拉到底
    const lift = Math.min(1, k / 0.35), back = Math.max(0, (k - 0.35) / 0.65);
    this.bolt.rotation.x = -lift * 0.95; this.bolt.position.x = -back * 0.95;
  }
}

const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
/* 枪口放在 m、朝向 dir 时，枪组的位置与旋转 */
export function aimPose(m, dir) {
  const d = dir.clone().normalize(), z = new THREE.Vector3().crossVectors(d, UP).normalize(), y = new THREE.Vector3().crossVectors(z, d);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, y, z));
  return { p: m.clone().addScaledVector(d, -LENGTH * SCALE), q };
}
export const STAND = { p: new THREE.Vector3(0, PLINTH_H, 0), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2) };

export class ChessSet {
  constructor(M, rifleMatsW, rifleMatsB) {
    this.group = new THREE.Group(); this.pieces = []; this.M = M;
    const geo = {}; for (const k in BUILD) geo[k] = BUILD[k](k === 'p' ? 32 : 40);
    const felt = {}; for (const k in BASE_R) felt[k] = feltPad(BASE_R[k]);
    const pg = plinth(56);
    for (const c of ['w', 'b']) for (const t in START[c]) START[c][t].forEach((sq) => {
      const g = new THREE.Group(), tilt = new THREE.Group(), mat = c === 'w' ? M.ivory : M.ox; g.add(tilt);
      const mesh = (ge, m, cast = true) => { const o = new THREE.Mesh(ge, m); o.castShadow = cast; o.receiveShadow = true; tilt.add(o); return o; };
      const p = { t, c, home: sq, sq, g, tilt, alive: true, r: BASE_R[t], yaw: c === 'w' ? 0 : Math.PI, lie: 0, shade: 1 };
      mesh(felt[t], M.felt, false);
      if (t === 'q') { mesh(pg, mat); p.rifle = new Rifle(c === 'w' ? rifleMatsW : rifleMatsB); tilt.add(p.rifle.group); this.stand(p); }
      else if (sq === 'c2') { p.device = this.device(mesh, M); }
      else mesh(geo[t], mat);
      if (t === 'n') p.yaw += Math.PI / 2 + (sq[0] === 'b' ? -0.72 : 0.72) * (c === 'w' ? 1 : -1);
      if (t === 'b') p.yaw = -1.0; // 斜缝朝向白方这边，两边的象都看得见
      p.h = HEIGHT[t]; this.pieces.push(p); this.group.add(g);
    });
    this.byHome = Object.fromEntries(this.pieces.map((p) => [p.home, p]));

    /* 接触阴影 */
    const sg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.sh = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
      vertexShader: 'varying vec2 v; varying float a; void main(){ v=position.xz; a=instanceColor.r; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; varying float a; void main(){ float r=length(v); float k=smoothstep(1.,.42,r); gl_FragColor=vec4(0.,0.,0.,k*k*a); }',
    }), this.pieces.length);
    this.sh.setColorAt(0, new THREE.Color(1, 1, 1)); this.sh.frustumCulled = false; this.sh.renderOrder = 3; this.group.add(this.sh);
    this.m4 = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.sv = new THREE.Vector3(); this.col = new THREE.Color();
    this.reset();
  }
  /* 那枚弃兵：兵头能抬起来，露出一圈红灯；底缘弹出四只爪子扣住格子 */
  device(mesh, M) {
    mesh(pawnBody(48), M.ivory);
    const head = mesh(pawnHead(48), M.ivory); head.position.y = PAWN_NECK;
    const core = mesh(lathe(profile([['M', 0, 0], ['L', 0.085, 0], ['L', 0.085, 0.16], ['L', 0, 0.16]]), 32), new THREE.MeshBasicMaterial({ color: 0x000000 }), false); core.position.y = PAWN_NECK + 0.02;
    const cage = mesh(merge([0, 1, 2, 3, 4, 5].map((i) => xf(rbox(0.014, 0.16, 0.014, 0.004, 1), { p: [Math.cos(i * 1.047) * 0.094, 0.08, Math.sin(i * 1.047) * 0.094] }))), new THREE.MeshStandardMaterial({ color: 0x2a2c2c, metalness: 0.9, roughness: 0.4 })); cage.position.y = PAWN_NECK + 0.02;
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a3e40, metalness: 0.9, roughness: 0.38 });
    const claw = merge([xf(rbox(0.16, 0.034, 0.075, 0.01, 2), { p: [0.08, 0, 0] }), xf(rbox(0.036, 0.07, 0.075, 0.01, 2), { p: [0.155, -0.02, 0] })]);
    const claws = [0, 1, 2, 3].map((i) => { const h = new THREE.Group(); h.rotation.y = (i * Math.PI) / 2 + Math.PI / 4; const o = new THREE.Mesh(claw, steel); o.castShadow = true; h.add(o); return { h, o }; });
    const d = { head, core, claws, open: 0 };
    d.set = (k) => { d.open = k; head.position.y = PAWN_NECK + 0.125 * k; claws.forEach(({ o }) => { o.position.set(0.12 + 0.17 * k, 0.098, 0); o.scale.setScalar(Math.max(0.001, k)); }); };
    d.light = (r, g, b) => core.material.color.setRGB(r, g, b);
    d.attach = (t) => claws.forEach(({ h }) => t.add(h));
    return d;
  }
  stand(p) { p.rifle.group.position.copy(STAND.p); p.rifle.group.quaternion.copy(STAND.q); p.pose = 'stand'; }
  on(sq) { return this.pieces.find((p) => p.alive && p.sq === sq); }
  reset() {
    for (const p of this.pieces) {
      p.alive = true; p.sq = p.home; p.lie = 0; p.shade = 1; p.g.visible = true; p.g.position.copy(at(p.home)); p.g.rotation.set(0, p.yaw, 0); p.g.scale.setScalar(1); p.tilt.rotation.set(0, 0, 0); p.tilt.position.set(0, 0, 0); p.tilt.scale.setScalar(1);
      if (p.rifle) { this.stand(p); p.rifle.setBolt(0); }
      if (p.device) { if (!p.device.done) { p.device.attach(p.tilt); p.device.done = true; } p.device.set(0); p.device.light(0, 0, 0); }
    }
  }
  sync() {
    this.pieces.forEach((p, i) => {
      const o = p.g.position, h = Math.max(0, o.y - (p.lie ? -0.4 : 0)), r = p.r * (1.32 + h * 0.5), L = p.lie;
      this.v.set(o.x, (p.lie ? -0.4 : 0) + 0.006, o.z); this.sv.set(r * (1 + L * 0.2), 1, r * (1 + L * 0.2));
      if (L) { this.v.x += Math.sin(p.g.rotation.y) * p.h * 0.45 * L; this.v.z += Math.cos(p.g.rotation.y) * p.h * 0.45 * L; this.sv.set(r * 0.95, 1, p.h * 0.72); this.q.setFromAxisAngle(UP, p.g.rotation.y); } else this.q.identity();
      this.m4.compose(this.v, this.q, this.sv); this.sh.setMatrixAt(i, this.m4);
      this.sh.setColorAt(i, this.col.setRGB(p.g.visible ? 0.78 * p.shade * Math.max(0, 1 - h * 1.1) : 0, 0, 0));
    });
    this.sh.instanceMatrix.needsUpdate = true; this.sh.instanceColor.needsUpdate = true;
  }
}
