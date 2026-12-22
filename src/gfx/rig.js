// 时间轴与机位。所有动画都走自己的时钟，可以暂停、慢放、取消，也方便测试时快进。
import * as THREE from 'three';

export const CANCEL = Symbol('cancel');
const noop = () => {};
export const E = {
  lin: (t) => t,
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  sine: (t) => 0.5 - Math.cos(t * Math.PI) / 2,
  out: (t) => 1 - Math.pow(1 - t, 3),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  in: (t) => t * t * t,
  in2: (t) => t * t,
  back: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
};

export class Timeline {
  constructor() { this.items = new Set(); this.time = 0; this.holds = new Set(); }
  get busy() { return this.items.size > 0; }
  update(dt) {
    this.time += dt;
    for (const it of [...this.items]) {
      if (!this.items.has(it)) continue;
      it.t += dt;
      const k = Math.min(1, it.t / it.d);
      it.fn(it.e(k), k);
      if (k >= 1) { this.items.delete(it); it.res(); }
    }
  }
  run(d, fn, e = E.io) {
    const p = new Promise((res, rej) => this.items.add({ t: 0, d: Math.max(d, 1e-4), fn, e, res, rej }));
    p.catch(noop);
    return p;
  }
  wait(d) { return this.run(d, noop, E.lin); }
  /* 等外部事件（按钮、开枪），取消时一并拒绝 */
  hold() {
    let h; const p = new Promise((res, rej) => { h = { res, rej }; this.holds.add(h); });
    p.catch(noop);
    return { promise: p, done: (v) => { this.holds.delete(h); h.res(v); } };
  }
  cancel() {
    const a = [...this.items, ...this.holds];
    this.items.clear(); this.holds.clear();
    for (const it of a) it.rej(CANCEL);
  }
}

const D = Math.PI / 180;
const KEYS = ['tx', 'ty', 'tz', 'az', 'pol', 'dist', 'fov', 'roll', 'sx', 'sy', 'py', 'ap'];
export class Rig {
  constructor(cam) {
    this.cam = cam; this.s = { tx: 0, ty: 0, tz: 0, az: 0, pol: 60 * D, dist: 12, fov: 34, roll: 0, sx: 0, sy: 0, py: 0, ap: 0.4 };
    this.u = { az: 0, pol: 0, zoom: 1 }; this.uv = { az: 0, pol: 0 };
    this.fit = 1; this.wide = 1; this.shake = 0; this.t = 0; this.drift = 1; this.w = 1; this.h = 1; this.free = null;
    this.cue = null;
  }
  /* 机位以「相机点 + 注视点」描述，插值时走球坐标，天然是绕着目标转 */
  parse(c) {
    const [px, py, pz] = c.p, [lx, ly, lz] = c.l;
    const dx = px - lx, dy = py - ly, dz = pz - lz, dist = Math.hypot(dx, dy, dz);
    return { tx: lx, ty: ly, tz: lz, dist, az: Math.atan2(dx, dz), pol: Math.acos(dy / dist), fov: c.fov ?? 34, roll: (c.roll ?? 0) * D, sx: c.sx ?? 0, sy: c.sy ?? 0, ap: c.ap ?? 0.4,
      py: c.py ?? (c.sx ? -0.2 : (c.sy ?? 0) - 0.05) }; // 竖屏的上移量：标题和结局的文字占下半屏，画面要多让一些
  }
  cut(c) { this.cue = c; Object.assign(this.s, this.parse(c)); this.wide = c.wide ?? 1; this.u = { az: 0, pol: 0, zoom: 1 }; this.uv = { az: 0, pol: 0 }; this.move = null; }
  to(T, c, d, e = E.io) {
    this.cue = c;
    const a = { ...this.s }, b = this.parse(c), u = { ...this.u }, w0 = this.wide, w1 = c.wide ?? 1;
    b.az = a.az + Math.atan2(Math.sin(b.az - a.az), Math.cos(b.az - a.az));
    this.uv = { az: 0, pol: 0 };
    const token = (this.move = {});
    return T.run(d, (k) => {
      if (this.move !== token) return; // 后来的机位接管
      for (const n of KEYS) this.s[n] = a[n] + (b[n] - a[n]) * k;
      this.wide = w0 + (w1 - w0) * k;
      if (!this.dragging) { this.u.az = u.az * (1 - k); this.u.pol = u.pol * (1 - k); this.u.zoom = u.zoom + (1 - u.zoom) * k; }
    }, e);
  }
  resize(w, h) { this.w = w; this.h = h; this.fit = Math.max(1, Math.pow(1.5 / (w / h), 0.86)); }
  drag(dx, dy) { this.uv.az = -dx * 0.0052; this.uv.pol = -dy * 0.0042; this.u.az += this.uv.az; this.u.pol += this.uv.pol; }
  zoom(k) { this.u.zoom = Math.min(1.7, Math.max(0.45, this.u.zoom * k)); }
  update(dt, still) {
    this.t += dt;
    if (!this.dragging) {
      const f = Math.pow(0.0025, dt); this.u.az += this.uv.az * f; this.u.pol += this.uv.pol * f; this.uv.az *= f; this.uv.pol *= f;
    }
    const s = this.s, c = this.cam;
    if (this.free) { this.free(c, dt); this.apply(c); return; }
    const m = still ? 0 : this.drift;
    const az = s.az + this.u.az + Math.sin(this.t * 0.31) * 0.008 * m;
    let pol = s.pol + this.u.pol + Math.sin(this.t * 0.23 + 1) * 0.005 * m;
    const pc = Math.min(1.52, Math.max(0.12, pol)); if (pc !== pol) { this.u.pol += pc - pol; pol = pc; }
    const dist = s.dist * this.u.zoom * (1 + (this.fit - 1) * this.wide);
    c.position.set(s.tx + Math.sin(pol) * Math.sin(az) * dist, s.ty + Math.cos(pol) * dist, s.tz + Math.sin(pol) * Math.cos(az) * dist);
    c.up.set(0, 1, 0); c.lookAt(s.tx, s.ty, s.tz);
    if (s.roll) c.rotateZ(s.roll);
    if (this.shake > 0.0005 && !still) {
      const k = this.shake, t = this.t * 31;
      c.position.x += Math.sin(t * 1.3) * k * 0.3; c.position.y += Math.sin(t * 1.7 + 2) * k * 0.3; c.rotateZ(Math.sin(t * 1.1 + 4) * k * 0.05);
    }
    this.shake *= Math.pow(0.02, dt);
    this.focus = dist; c.fov = s.fov; this.apply(c);
  }
  apply(c) {
    c.aspect = this.w / this.h;
    const portrait = this.w < this.h;
    const sx = portrait ? 0 : this.s.sx, sy = portrait ? this.s.py : this.s.sy;
    if (sx || sy) c.setViewOffset(this.w, this.h, -sx * this.w, -sy * this.h, this.w, this.h); else if (c.view) c.clearViewOffset();
    c.updateProjectionMatrix();
  }
}
