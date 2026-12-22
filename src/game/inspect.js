// 检视：把白后从棋盘上拿起来，关掉窗光，换成一盏柔光灯，随便看。
import * as THREE from 'three';
import { E, Rig, Timeline } from '../gfx/rig.js';
import { aimPose } from '../world/set.js';
import { HOTSPOTS, LENGTH, SCALE } from '../world/rifle.js';
import { FINISHES } from '../gfx/materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = V(0, 8.2, 1.0), HOME = { p: [1.05, 8.72, 4.85], l: [0.02, 8.21, 1.0], fov: 30, sy: -0.115, py: 0, ap: 0.4, wide: 1 };

export class Inspect {
  constructor({ W, rig, post, ui, snd, calm }) {
    Object.assign(this, { W, ui, snd, calm, main: rig, post }); this.T = new Timeline(); this.rig = new Rig(rig.cam); this.on = false; this.busy = false; this.fin = FINISHES[0]; this.t = 0; this.idle = 0;
    ui.buildInspect({ onPart: (id) => this.part(id), onFinish: (f) => this.finish(f), onWear: (v) => { W.rw.u.uWear.value = v * 0.98 + 0.02; } });
    ui.finish(this.fin); this.shell = W.bullet.clone(); this.shell.scale.setScalar(SCALE); W.scene.add(this.shell); this.shell.visible = false;
    this.k0 = { p: W.key.position.clone(), t: W.key.target.position.clone(), a: W.key.angle, i: W.key.intensity };
  }
  get q() { return this.W.set.byHome.d1; }
  light(k) { // 0 = 窗光，1 = 检视灯
    const { key, studio, scene } = this.W, o = this.k0, dip = Math.min(1, Math.abs(k - 0.5) * 5);
    key.position.lerpVectors(o.p, V(-5.5, 19, 11), k); key.target.position.lerpVectors(o.t, C, k); key.angle = o.a + (0.118 - o.a) * k; key.intensity = (o.i + (3.3 - o.i) * k) * dip; key.map = k > 0.5 ? this.W.tex.soft : this.W.tex.gobo;
    key.shadow.camera.near = 25 - 19 * k; key.shadow.camera.far = 70 - 40 * k; studio.intensity = 1.5 * k; studio.position.set(5, 10, -5); scene.environmentIntensity = 0.95 + 0.05 * k; scene.backgroundIntensity = 0.8 - 0.5 * k; this.W.motes.u.k.value = 1 - k; this.post.p.bloom.value = 0.6 - 0.32 * k;
  }
  async enter() {
    if (this.on || this.busy) return; this.busy = true; this.on = true; const { W, ui, T, rig, main } = this, r = this.q.rifle.group;
    this.prev = { mode: ui.cur, parent: r.parent, p: r.position.clone(), q: r.quaternion.clone() }; W.scene.attach(r); this.snd.servo(0.7); ui.mode('inspect'); this.part(null);
    Object.assign(rig.s, main.s); rig.u = { ...main.u }; rig.wide = main.wide; rig.fit = main.fit; rig.resize(main.w, main.h); rig.t = main.t;
    const a = r.position.clone(), b = r.quaternion.clone(), t = aimPose(C.clone().add(V((LENGTH * SCALE) / 2, 0, 0)), V(1, 0, 0)), d = this.calm ? 0.4 : 1.25;
    rig.to(T, HOME, d); await T.run(d, (k) => { r.position.lerpVectors(a, t.p, k); r.quaternion.slerpQuaternions(b, t.q, k); this.light(k); }); this.busy = false; this.pose = t;
  }
  async exit() {
    if (!this.on || this.busy) return; this.busy = true; this.T.cancel(); this.settle(); const { W, ui, T, rig, main } = this, r = this.q.rifle.group, o = this.prev; this.shell.visible = false; this.q.rifle.setBolt(0);
    const a = r.position.clone(), b = r.quaternion.clone(), tp = o.parent.localToWorld(o.p.clone()), tq = o.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(o.q), d = this.calm ? 0.35 : 1.05; ui.mode(o.mode); this.snd.servo(0.6);
    const s0 = { ...rig.s }, u0 = { ...rig.u }, w0 = rig.wide; s0.az = main.s.az + Math.atan2(Math.sin(s0.az - main.s.az), Math.cos(s0.az - main.s.az)); rig.move = null;
    await T.run(d, (k) => { r.position.lerpVectors(a, tp, k); r.quaternion.slerpQuaternions(b, tq, k); this.light(1 - k); for (const n in s0) rig.s[n] = s0[n] + (main.s[n] - s0[n]) * k; for (const n in u0) rig.u[n] = u0[n] + (main.u[n] - u0[n]) * k; rig.wide = w0 + (main.wide - w0) * k; });
    o.parent.add(r); r.position.copy(o.p); r.quaternion.copy(o.q); r.scale.setScalar(SCALE); this.snd.place(1.2); this.on = false; this.busy = false;
  }
  part(id) {
    const h = HOTSPOTS.find((x) => x.id === id); this.sel = id;
    if (!h) { this.ui.part(null, '雷吉娜是拉丁语里的王后，64 是棋盘的格数。六种棋子各管一个部位，点开看看。'); return; }
    if (this.last === id && this.near) { this.near = false; this.last = null; this.part(null); this.rig.to(this.T, HOME, this.calm ? 0.3 : 1); return; } // 再点一次退回全景
    this.last = id; this.near = true; this.snd.click(); this.ui.part(id, `${h.part}。${h.text}`);
    const l = V(...h.at).multiplyScalar(SCALE).applyQuaternion(this.pose.q).add(this.pose.p), { az, pol, dist } = h.view, D = Math.PI / 180, s = Math.sin(pol * D);
    this.rig.to(this.T, { p: [l.x + Math.sin(az * D) * s * dist, l.y + Math.cos(pol * D) * dist, l.z + Math.cos(az * D) * s * dist], l: l.toArray(), fov: 30, sy: -0.1, py: 0, ap: 0.55, wide: 0.55 }, this.calm ? 0.3 : 1.1);
  }
  settle() { if (this.sw) { this.W.rw.end(); this.sw = null; } }
  finish(f) {
    if (f === this.fin) return; this.settle(); this.fin = f; this.ui.finish(f); this.snd.sweep(); const k = (this.sw = {}); this.W.rw.begin(f);
    this.T.run(this.calm ? 0.2 : 0.95, (t) => { if (this.sw === k) this.W.rw.sweep(t); }, E.sine).then(() => { if (this.sw === k) this.settle(); }, () => {});
  }
  async bolt() {
    if (this.bolting || !this.on || this.busy) return; this.bolting = true; const { T, snd } = this, r = this.q.rifle, sh = this.shell;
    try {
      snd.bolt(0); await T.run(0.16, (k) => r.setBolt(k * 0.35)); snd.bolt(1);
      const p = V(4.7, 0.12, 0.34).multiplyScalar(SCALE).applyQuaternion(this.pose.q).add(this.pose.p), v = V(-0.35, 1.5, 1.35); sh.visible = true; sh.rotation.set(0, 0, 0);
      T.run(0.95, (_, t) => { const s = t * 0.95; sh.position.set(p.x + v.x * s, p.y + v.y * s - 3.4 * s * s, p.z + v.z * s); sh.rotation.set(s * 9, s * 4, s * 13); if (t >= 1) sh.visible = false; }, E.lin); this.snd.knock();
      await T.run(0.2, (k) => r.setBolt(0.35 + k * 0.65), E.out); await T.wait(0.16); snd.bolt(2); await T.run(0.18, (k) => r.setBolt(1 - k * 0.65)); snd.bolt(3); await T.run(0.12, (k) => r.setBolt(0.35 * (1 - k)));
    } catch { /* 中途退出检视，枪机由 exit 复位 */ } finally { this.bolting = false; }
  }
  update(dt) {
    this.T.update(dt); this.idle = this.rig.dragging ? 0 : this.idle + dt; this.t += dt;
    if (this.on && !this.busy && !this.calm) { const r = this.q.rifle.group; r.position.y = this.pose.p.y + Math.sin(this.t * 0.8) * 0.018; if (!this.near && this.idle > 2.5) this.rig.u.az += Math.sin(this.t * 0.22) * dt * 0.05; }
  }
}
