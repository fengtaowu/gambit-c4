// 剧情：两条开局线、四个结局。走法都是合法的正式棋谱（tools/check-lines.mjs 会验证）。
//   接受  1.d4 d5 2.c4 dxc4 3.Qa4+ c6 4.Qxc4
//   陷阱  … 2…e6 3.Nc3 Nf6 4.Bg5 Nbd7 5.cxd5 exd5 6.Nxd5 Nxd5 7.Bxd8 Bb4+ 8.Qd2 Bxd2+ 9.Kxd2 Kxd8（大象陷阱）
//   沉住气 … 6.e3
import * as THREE from 'three';
import { CANCEL, E } from '../gfx/rig.js';
import { at, idx, C4 } from '../world/board.js';
import { aimPose, STAND } from '../world/set.js';
import { TABLE_Y } from '../world/props.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LIMIT = 40;

export const CUES = {
  intro: { p: [-5.3, 2.6, 9.0], l: [0.5, 1.2, 1.7], fov: 31, sx: 0.17, ap: 0.5, wide: 0.6 },
  play: { p: [-3.3, 9.0, 11.9], l: [-0.25, 0, 0.1], fov: 31, sy: -0.075, ap: 0.2 },
  mid: { p: [-3.6, 6.4, 9.3], l: [-0.5, 0.1, 0.1], fov: 32, sy: -0.075, ap: 0.3 },
  plant: { p: [-3.7, 1.5, 3.3], l: [-1.45, 0.42, 0.45], fov: 31, sy: -0.09, ap: 0.8, wide: 0.5 },
  black: { p: [-5.0, 3.3, -5.4], l: [-1.0, 0.35, 0.25], fov: 31, sy: -0.07, ap: 0.5, wide: 0.7 },
  took: { p: [-3.9, 1.7, 3.0], l: [-1.45, 0.45, 0.4], fov: 31, sy: -0.09, ap: 0.8, wide: 0.5 },
  slide: { p: [-6.6, 3.6, 7.2], l: [-2.0, 1.0, 1.6], fov: 34, sy: -0.08, ap: 0.4 },
  sight: { p: [-6.0, 1.95, 5.65], l: [-1.8, 0.8, -0.6], fov: 35, sy: -0.11, ap: 0.22, wide: 0.8 },
  block: { p: [-7.0, 3.1, -1.1], l: [-1.25, 0.75, -1.0], fov: 32, sy: -0.07, ap: 0.5, wide: 0.7 },
  line: { p: [-7.3, 2.2, 3.7], l: [-2.6, 0.75, 0.4], fov: 32, sy: -0.09, ap: 0.45, wide: 0.7 },
  boom: { p: [-5.9, 2.9, 6.6], l: [-1.3, 0.95, 0.1], fov: 37, ap: 0.12 },
  endA: { p: [-4.4, 1.9, 6.0], l: [-1.2, 1.25, 0.3], fov: 33, sx: 0.17, ap: 0.6, wide: 0.6 },
  e6: { p: [2.9, 3.5, -7.2], l: [-0.6, 0.2, -0.5], fov: 32, sy: -0.09, ap: 0.4 },
  pin: { p: [-3.6, 3.6, 3.2], l: [0.9, 0.5, -2.0], fov: 32, sy: -0.11, ap: 0.3, wide: 1.05 },
  bait: { p: [-5.6, 3.9, 3.4], l: [-0.8, 0.1, 0.2], fov: 31, sy: -0.11, ap: 0.4, wide: 0.7 },
  jump: { p: [-4.3, 2.4, 1.9], l: [-0.35, 0.6, -0.75], fov: 32, sy: -0.07, ap: 0.55, wide: 0.7 },
  d8: { p: [-3.9, 2.9, -0.3], l: [-0.2, 1.05, -3.3], fov: 35, sy: -0.09, ap: 0.45, wide: 0.7 },
  b4: { p: [-6.1, 2.5, 0.3], l: [-0.8, 0.8, 2.2], fov: 34, sy: -0.09, ap: 0.4, wide: 0.7 },
  d2: { p: [-4.6, 2.1, 5.9], l: [-0.7, 1.15, 2.6], fov: 34, sy: -0.08, ap: 0.5, wide: 0.7 },
  endB: { p: [-3.7, 3.1, 7.9], l: [-6.6, -0.2, 2.9], fov: 33, sx: 0.18, ap: 0.6, wide: 0.6 },
  endC: { p: [-7.6, 4.6, 8.6], l: [0.0, 0.6, -0.2], fov: 31, sx: 0.17, ap: 0.4, wide: 0.6 },
  endD: { p: [3.9, 2.3, -6.9], l: [-0.8, 0.6, 0.2], fov: 33, sx: 0.17, ap: 0.5, wide: 0.6 },
};

const ENDS = {
  A: { name: '踩雷', cue: 'endA', text: '黑方吃下弃兵，白方隔着第四横线把它收了回来。后翼弃兵很少真的亏一个兵：白方通常拿得回来，还多占了中路。', tally: '双方各丢一兵' },
  B: { name: '弃后', cue: 'endB', text: 'd5 那个兵是诱饵。棋谱上叫它“大象陷阱”，专等白方来吃。后翼弃兵走到最后，丢掉的是后。', tally: '黑方多一马，少一兵' },
  C: { name: '沉住气', cue: 'endC', text: '白方没伸手，只走了一步 e3。没有爆炸，也没踩陷阱。实战里，这一步很常见。', tally: '双方各丢一兵，局面均势' },
  D: { name: '超时', cue: 'endD', text: '黑方的旗先倒了。四十秒里一个子没动，C4 替他做了决定。', tally: '黑方超时负' },
};
/* 两处岔路口的局面，用来退回重选 */
const FORK1 = [['d2', 'd4', 'd4'], ['d7', 'd5', 'd5'], ['c2', 'c4', 'c4']];
const FORK2 = [...FORK1, ['e7', 'e6', 'e6'], ['b1', 'c3', 'Nc3'], ['g8', 'f6', 'Nf6'], ['c1', 'g5', 'Bg5'], ['b8', 'd7', 'Nbd7'], ['c4', 'd5', 'cxd5'], ['e6', 'd5', 'exd5']];
/* 被吃的棋子躺在桌上的位置：[x, z, 朝向] */
const TRAY = {
  w: [[-5.7, 2.1, 0.12], [-5.5, 4.5, 0.5], [-7.35, 1.9, 0.1], [-9.0, 3.4, 0.55]],
  b: [[5.9, -3.9, 0.7], [5.8, -2.7, 0.2], [7.9, -4.9, -0.12], [6.1, -1.4, 0.9]],
};
const trayAt = (p, i) => {
  if (p.t === 'q') i = 2; else if (i >= 2) i = 3;
  const [x, z, ry] = TRAY[p.c][i]; return { pos: V(x, TABLE_Y + p.r * 0.97, z), ry };
};

export class Story {
  constructor({ W, S, rig, post, ui, snd, calm }) {
    Object.assign(this, { W, S, rig, post, ui, snd, calm });
    this.set = W.set; this.moves = []; this.ts = 1; this.pulse = 0; this.led = 'off'; this.left = LIMIT; this.beepT = 0; this.ticking = false;
    this.lost = { w: 0, b: 0 }; this.fl = { k: 0, d: 6, c: new THREE.Color(), p: V(0, 0, 0) }; this.expect = null; this.aim = { x: 0, y: 0, tx: 0, ty: 0 };
    this.found = new Set(); try { this.found = new Set(JSON.parse(localStorage.getItem('c4-ends') || '[]')); } catch { /* 存储不可用就从零算 */ }
  }
  cue(n, d = 1.4, e) { return this.rig.to(this.S, CUES[n], this.calm ? Math.min(d, 0.5) : d, e); }

  /* ---------- 每帧 ---------- */
  update(dt) {
    const { W } = this;
    if (this.ticking) {
      const a = Math.ceil(this.left); this.left -= dt; const b = Math.ceil(this.left);
      W.clock.set(1, Math.max(0, this.left)); this.ui.timer(Math.max(0, this.left)); if (a !== b) this.snd.tick(b % 2);
      if (this.left <= 0) { this.ticking = false; this.onFlag?.(); }
    }
    if (this.led !== 'off') {
      this.beepT -= dt;
      if (this.beepT <= 0) { this.beepT = this.led === 'hot' ? 0.13 : this.led === 'green' ? 9 : clamp(this.left / LIMIT, 0.1, 1); this.pulse = 1; if (this.led !== 'green') this.snd.beep(this.led === 'hot' ? 1 : 1 - this.left / LIMIT); }
    }
    this.pulse *= Math.exp(-dt * (this.led === 'green' ? 1.1 : 5.5));
    const g = this.led === 'green', on = this.led === 'off' ? 0 : g ? 0 : 0.28, k = Math.max(on, this.pulse) * (this.led === 'off' ? 0 : 1);
    const dev = this.set.byHome.c2, dp = dev.g.position;
    dev.device.light(...(g ? [0.4 * k, 7 * k, 1.8 * k] : [11 * k, 0.55 * k, 0.2 * k]));
    if (this.fl.k > 0.02) { this.fl.k *= Math.exp(-dt * this.fl.d); W.led.color.copy(this.fl.c); W.led.intensity = this.fl.k; W.led.position.copy(this.fl.p); W.led.distance = 14; }
    else { W.led.distance = 5; W.led.color.setRGB(g ? 0.12 : 1, g ? 1 : 0.1, g ? 0.35 : 0.05); W.led.intensity = 3.4 * k; W.led.position.set(dp.x, 0.86, dp.z); }
    const under = this.sunk ?? 0;
    W.board.ledColor(...(g ? [0.3 * k * under, 4 * k * under, 1.2 * k * under] : [8 * k * under, 0.42 * k * under, 0.16 * k * under]));
    W.glow.u.col.value.setRGB(g ? 0.5 : 7, g ? 5 : 0.4, g ? 1.6 : 0.15); W.glow.at(V(dp.x, 0.72 + dp.y, dp.z), dp.y > -0.4 && dev.g.visible ? k * 0.55 : 0, 0.42);
    W.boom.update(dt); W.sparks.update(dt); W.smoke.update(dt); W.debris.update(dt); W.lasers.forEach((l) => l.update(this.S.time)); W.trail.update(this.S.time);
    W.mark.material.uniforms.t.value += dt; W.dest.material.uniforms.t.value += dt;
    this.ui.lines = W.lasers.filter((l) => l.mesh.visible).map((l) => [l.u.a.value, l.u.b.value]);
  }
  get live() { return this.S.busy || this.led !== 'off' || this.W.debris.mesh.visible || this.fl.k > 0.02; }
  flash(p, k, d, c) { this.fl.p.copy(p); this.fl.k = k; this.fl.d = d; this.fl.c.setRGB(...c); }

  /* ---------- 走子 ---------- */
  record(san, from, to) { this.moves.push(san); this.ui.moves(this.moves); this.W.sheet.write(this.moves.length - 1, san); this.ui.last = [from, to]; }
  press(next) { this.W.clock.turn = next; this.snd.clock(); }
  rock(p, a = 0.05, d = 0.6) { if (this.calm) return; const s = Math.random() < 0.5 ? 1 : -1; this.S.run(d, (k) => { const w = Math.sin(k * 21) * a * (1 - k) * (1 - k); p.tilt.rotation.x = w; p.tilt.rotation.z = w * 0.5 * s; }, E.lin); }
  knock(p, from) {
    const { pos, ry } = trayAt(p, this.lost[p.c]++), a = p.g.position.clone(), r0 = p.g.rotation.y, big = p.t === 'q';
    p.alive = false; const turn = r0 + Math.atan2(Math.sin(ry - r0), Math.cos(ry - r0)), d = big ? 1.5 : 1.05, h = big ? 1.1 : 1.7; big ? this.snd.fall() : this.snd.knock();
    return this.S.run(d, (k, t) => {
      const f = Math.min(1, t / 0.74), b = Math.max(0, (t - 0.74) / 0.26), m = E.out(f) * 0.55 + f * 0.45;
      p.g.position.lerpVectors(a, pos, m); p.g.position.y = a.y + (pos.y - a.y) * f * f + Math.sin(Math.PI * f) * h * (1 - f * 0.4) + Math.sin(Math.PI * b) * 0.13;
      p.g.rotation.y = r0 + (turn - r0) * m; p.tilt.rotation.x = 1.66 * E.sine(Math.min(1, f * 1.1)) - Math.sin(Math.PI * b) * 0.08; p.tilt.rotation.z = 0; p.lie = E.in2(f);
    }, E.lin);
  }
  /* 一步棋：起子、落子、吃子、按钟、记谱 */
  async ply(san, from, to, { d, h, onHit, keep } = {}) {
    const p = this.set.on(from), v = this.set.on(to), a = at(from), b = at(to), q = p.t === 'q';
    d ??= q ? 1.05 : 0.5 + a.distanceTo(b) * 0.055; h ??= q ? 0.1 : p.t === 'n' ? 1.5 : v ? 0.75 : 0.42;
    this.record(san, from, to); p.sq = to; q ? this.snd.slide(d) : this.snd.lift();
    let hit = !v || keep;
    await this.S.run(d, (k, t) => {
      p.g.position.lerpVectors(a, b, k); p.g.position.y = Math.sin(Math.PI * Math.pow(t, q ? 1 : 0.8)) * h;
      if (!hit && t > 0.8) { hit = true; this.knock(v, a); this.ui.kill(p.c + p.t, v.c + v.t, to); onHit?.(); }
    }, E.io);
    p.g.position.copy(b); this.snd.place(q ? 1.3 : 1); this.rock(p, v ? 0.09 : 0.045); this.press(p.c === 'w' ? 1 : 0);
    return p;
  }
  /* 等玩家走下一手：按钮、空格，或者直接点棋子 */
  async next(san, label, from, to) {
    this.hint(from, to); const h = this.ui.ask(this.S, [{ san, label }]); this.expect = [{ from, to, go: () => h.pick(0) }];
    await h; this.expect = null; this.hint();
  }
  hint(from, to) {
    const { mark, dest } = this.W, on = !!from; if (on) { const a = at(from), b = at(to); mark.position.set(a.x, 0.012, a.z); dest.position.set(b.x, 0.012, b.z); }
    const k0 = mark.material.uniforms.k.value; this.S.run(0.25, (k) => { mark.material.uniforms.k.value = dest.material.uniforms.k.value = k0 + ((on ? 1 : 0) - k0) * k; }, E.lin);
  }

  /* ---------- 激光 ---------- */
  async beam(i, a, b, { k = 1, d = 0.3, silent } = {}) { const l = this.W.lasers[i], c = V(0, 0, 0); if (!silent) this.snd.laser(); await this.S.run(d, (t) => { c.lerpVectors(a, b, t); l.set(a, c, k); }, E.out); }
  beamTo(i, b, d = 0.2) { const l = this.W.lasers[i], a = l.u.a.value.clone(), s = l.u.b.value.clone(), k = l.u.k.value, c = V(0, 0, 0); return this.S.run(d, (t) => { c.lerpVectors(s, b, t); l.set(a, c, k); }, E.out); }
  dark(d = 0.35) { return Promise.all(this.W.lasers.map((l) => { const k0 = l.u.k.value; return k0 ? this.S.run(d, (t) => l.set(l.u.a.value, l.u.b.value, k0 * (1 - t)), E.lin) : null; })); }

  /* ---------- 弃兵 = C4 ---------- */
  async plant() {
    const p = this.set.byHome.c2, t = this.W.board.state[idx('c4')]; this.snd.arm(); this.led = 'red'; this.beepT = 0.4; this.pulse = 0;
    await this.S.run(0.55, (k) => { p.device.set(k); t.s = 1 - 0.075 * k; t.y = -0.035 * k; this.sunk = k; }, E.back);
  }
  async defuse() {
    const p = this.set.byHome.c2, t = this.W.board.state[idx('c4')]; this.led = 'green'; this.pulse = 1; this.beepT = 9; this.snd.defuse(); await this.S.wait(0.75);
    await this.S.run(0.7, (k) => { p.device.set(1 - k); t.s = 0.925 + 0.075 * k; t.y = -0.035 * (1 - k); this.sunk = 1 - k; }); this.led = 'off';
  }

  /* ---------- 爆炸：六十四格一起跳 ---------- */
  boom() {
    const { W, S, post } = this, o = V(C4.x, 0.15, C4.z); this.led = 'off'; this.sunk = 0; this.snd.boom();
    W.boom.fire(o); W.debris.fire(o); W.sparks.fire(o); this.flash(V(o.x, 1.1, o.z), 95, 3.4, [1, 0.6, 0.28]); this.rig.shake = this.calm ? 0 : 1.15;
    const sc = o.clone().project(this.rig.cam); post.p.shock.value.set(sc.x * 0.5 + 0.5, sc.y * 0.5 + 0.5);
    if (!this.calm) { S.run(0.9, (k) => { post.p.shockT.value = k < 1 ? k : 0; }, E.lin); S.run(0.5, (k) => { post.p.ca.value = 0.05 * (1 - k); }, E.out); }
    S.run(0.16, (k) => { post.p.flash.value = (this.calm ? 0.15 : 0.6) * (1 - k); }, E.out);
    S.run(0.5, (k) => { W.board.scorch.material.uniforms.a.value = k; }, E.out);
    const tiles = W.board.state.map((s, i) => ({ s, x: (i % 8) - 3.5 - o.x, z: 3.5 - (i >> 3) - o.z, r1: Math.random() - 0.5, r2: Math.random() - 0.5, me: i === idx('c4') }));
    const men = this.set.pieces.filter((p) => p.alive && p.g.visible).map((p) => { const q = p.g.position; return { p, d: Math.hypot(q.x - o.x, q.z - o.z), y0: q.y, s: Math.random() < 0.5 ? 1 : -1, r: Math.random() }; });
    return S.run(2.3, (_, t) => {
      const T = t * 2.3, wave = (d) => { const w = T - d * 0.075; return w > 0 ? Math.exp(-w * 3.4) * Math.sin(Math.min(w * 11, 40)) : 0; };
      for (const c of tiles) { const d = Math.hypot(c.x, c.z), a = Math.exp(-d * 0.42), w = wave(d) * a; if (c.me) { const g = clamp(T / 1.5, 0, 1); c.s.s = 0.925 + 0.075 * g; c.s.y = -0.12 * (1 - g); c.s.rx = 0.12 * (1 - g); continue; } c.s.y = w > 0 ? w * 0.62 : w * 0.06; c.s.rx = w * 0.42 * c.r1; c.s.rz = w * 0.42 * c.r2; }
      for (const m of men) { const w = T - m.d * 0.075, a = 0.95 * Math.exp(-m.d * 0.34), air = 0.5 * Math.sqrt(a + 0.15); let y = 0; if (w > 0 && w < air) y = 4 * a * (w / air) * (1 - w / air); const q = Math.max(0, w); m.p.g.position.y = m.y0 + y; m.p.tilt.rotation.x = Math.sin(q * 17 + m.r) * a * 0.42 * Math.exp(-q * 3) * (w > 0 ? 1 : 0); m.p.tilt.rotation.z = Math.cos(q * 15 + m.r * 6) * a * 0.34 * Math.exp(-q * 3) * m.s * (w > 0 ? 1 : 0); }
    }, E.lin);
  }

  /* ---------- 枪 ---------- */
  pose(q, { p, q: r }, d, e = E.io) { const g = q.rifle.group, a = g.position.clone(), b = g.quaternion.clone(), off = q.g.position; q.pose = 'free'; const t = p.clone().sub(off); return this.S.run(d, (k) => { g.position.lerpVectors(a, t, k); g.position.y += Math.sin(Math.PI * k) * 0.25; g.quaternion.slerpQuaternions(b, r, k); }, e); }
  async cycle(q) { this.snd.bolt(0); await this.S.run(0.13, (k) => q.rifle.setBolt(k * 0.35)); this.snd.bolt(1); await this.S.run(0.15, (k) => q.rifle.setBolt(0.35 + k * 0.65)); this.snd.bolt(2); await this.S.run(0.14, (k) => q.rifle.setBolt(1 - k * 0.65)); this.snd.bolt(3); await this.S.run(0.1, (k) => q.rifle.setBolt(0.35 * (1 - k))); }

  /* 开镜。准星固定在屏幕中央，鼠标或手指移动的是视线。 */
  async scope(q) {
    const { S, rig, ui } = this, eye = V(-8.4, 1.28, 0.5), tgt = V(C4.x, 0.56, 0.5), base = tgt.clone().sub(eye).normalize(), A = this.aim, up = V(0, 1, 0);
    A.x = A.tx = 0.052; A.y = A.ty = -0.026; let fov = 30, kick = 0, hb = 0; const dir = V(0, 0, 0), right = V(0, 0, 0);
    await S.run(0.14, (k) => { this.post.p.fade.value = 1 - k; }, E.lin);
    q.g.visible = false; ui.mode('scope'); ui.hint(document.body.classList.contains('touch') ? '拖动画面，准星压住 c4 的黑兵' : '准星压住 c4 的黑兵，点击开枪。按回车直接命中');
    rig.free = (c, dt) => {
      const t = rig.t, m = this.calm ? 0 : 1; A.x += (A.tx - A.x) * Math.min(1, dt * 9); A.y += (A.ty - A.y) * Math.min(1, dt * 9); kick *= Math.exp(-dt * 7);
      hb -= dt; if (hb <= 0) { hb = 0.92; this.snd.heart(); }
      const x = A.x + (Math.sin(t * 0.9) * 0.0032 + Math.sin(t * 2.3) * 0.0011) * m, y = A.y + (Math.sin(t * 1.3 + 1) * 0.0026 + Math.exp(-hb * 9) * 0.0012) * m + kick;
      right.crossVectors(base, up).normalize(); dir.copy(base).addScaledVector(right, x).addScaledVector(up, y).normalize();
      c.position.copy(eye); c.up.copy(up); c.lookAt(eye.clone().add(dir)); c.fov = fov * (rig.w < rig.h ? 1.5 : 1); rig.focus = eye.distanceTo(tgt); rig.s.ap = 0.9; rig.s.sx = rig.s.sy = 0;
    };
    S.run(0.18, (k) => { this.post.p.fade.value = k; }, E.lin); this.snd.servo(0.35); await S.run(0.6, (k) => { fov = 30 - 17.5 * k; }, E.out5);
    for (;;) {
      const h = S.hold(); this.trigger = (sure) => { this.trigger = null; h.done(sure); };
      const sure = await h.promise, s = (C4.x - eye.x) / dir.x, y = eye.y + dir.y * s, z = eye.z + dir.z * s - C4.z;
      const R = y < 0.42 ? 0.31 : y < 0.6 ? 0.2 : 0.19, hit = sure || (y > -0.02 && y < 0.98 && Math.abs(z) < R); this.snd.shot();
      if (hit) break;
      kick = 0.02; const s2 = (-0.5 - eye.x) / dir.x, y2 = eye.y + dir.y * s2, z2 = eye.z + dir.z * s2 - 0.5; const own = y2 < 0.95 && y2 > 0 && Math.abs(z2) < 0.3;
      if (own) { const m = this.set.on('d4'); if (m) this.rock(m, 0.12, 0.8); }
      this.snd.miss(); ui.hint(own ? '那是自己人。拉栓，再来一发。' : '偏了。拉栓，再来一发。'); await S.wait(0.35); await this.cycle(q); ui.hint('准星压住 c4 的黑兵');
    }
    kick = 0.012; await S.wait(0.05); rig.free = null; q.g.visible = true;
  }
  async bullet(q, m) {
    const { S, W, rig } = this, B = W.bullet, a = m.clone(), b = V(C4.x - 0.2, 0.72, C4.z); this.ui.mode('film');
    W.flash.at(m, 0.5, 0.6); W.smoke.fire(m); this.flash(m.clone().add(V(0.1, 0.35, -0.3)), 7, 9, [1, 0.72, 0.4]);
    B.visible = true; B.rotation.set(0, 0, 0); const D = this.calm ? 0.5 : 1.75, x = V(0, 0, 0); this.snd.whizz(D);
    rig.free = (c) => { const p = B.position, k = clamp((p.x - a.x) / (b.x - a.x), 0, 1); c.up.set(0, 1, 0); c.position.set(p.x - 0.62 + k * 0.5, p.y + 0.2 - k * 0.08, p.z + 0.62 + k * 0.32); c.lookAt(p.x + 0.16 + k * 0.12, p.y + 0.01, p.z); c.fov = 32 * (rig.w < rig.h ? 1.35 : 1); rig.focus = c.position.distanceTo(p); rig.s.ap = 1; };
    const g = q.rifle.group, g0 = g.position.clone(); S.run(0.5, (k) => { g.position.x = g0.x - 0.16 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k); }, E.lin);
    S.run(0.16, (k) => { W.flash.at(m, 0.5 * (1 - k), 0.6 + k * 0.3); }, E.out);
    await S.run(D, (k, t) => { x.lerpVectors(a, b, t < 0.12 ? t * 2.2 : 0.264 + (t - 0.12) * 0.8364); B.position.copy(x); B.rotation.x = t * 26; W.trail.u.w.value = 0.045; W.trail.set(a, x, 0.5 * (1 - t * 0.5)); W.trail.dot.mesh.visible = false; }, E.lin);
    B.visible = false; W.trail.set(a, b, 0); rig.free = null;
  }

  /* ---------- 复位 ---------- */
  clean() {
    const { W, rig, post } = this; this.led = 'off'; this.sunk = 0; this.ticking = false; this.onFlag = null; this.expect = null; this.trigger = null; this.ts = 1; this.fl.k = 0; rig.free = null; rig.shake = 0;
    W.lasers.forEach((l) => l.set(l.u.a.value, l.u.b.value, 0)); W.trail.set(W.trail.u.a.value, W.trail.u.b.value, 0); W.trail.dot.mesh.visible = false; W.bullet.visible = false; W.flash.at(V(0, 0, 0), 0); W.boom.stop(); W.sparks.stop(); W.smoke.stop(); W.debris.stop();
    for (const k of ['shockT', 'ca', 'flash']) post.p[k].value = 0; post.p.fade.value = 1; W.mark.material.uniforms.k.value = W.dest.material.uniforms.k.value = 0; this.set.byHome.d1.g.visible = true; this.ui.clear(); this.ui.timer(null);
  }
  /* 让所有棋子滑回某个局面 */
  async layout(plies, d = 0.95) {
    const { set, W } = this, sq = new Map(set.pieces.map((p) => [p.home, p])), out = new Map(), n = { w: 0, b: 0 }, feed = [];
    for (const [a, b] of plies) { const p = sq.get(a), v = sq.get(b); if (v) { out.set(v, n[v.c]++); feed.push([p.c + p.t, v.c + v.t, b]); } sq.delete(a); sq.set(b, p); }
    this.lost = n; const T = [];
    for (const [s, p] of sq) T.push([p, at(s), p.yaw, 0, s]); for (const [p, i] of out) { const t = trayAt(p, i); T.push([p, t.pos, t.ry, 1.66, null]); }
    const J = T.map(([p, to, ry, tx, s]) => {
      const far = !p.g.visible || p.g.position.y < -0.6, a = far ? to.clone() : p.g.position.clone(), r0 = p.g.rotation.y, t0 = p.tilt.rotation.x, l0 = p.lie, g = p.rifle?.group, gp = g?.position.clone(), gq = g?.quaternion.clone();
      p.alive = !!s; p.sq = s ?? p.home; p.g.visible = true; p.shade = 1; const moved = a.distanceTo(to) > 0.05;
      return (k, t) => { p.g.position.lerpVectors(a, to, k); if (moved) p.g.position.y += Math.sin(Math.PI * k) * 0.7; p.g.rotation.y = r0 + Math.atan2(Math.sin(ry - r0), Math.cos(ry - r0)) * k; p.tilt.rotation.x = t0 + (tx - t0) * k; p.tilt.rotation.z *= 1 - k; p.lie = l0 + ((s ? 0 : 1) - l0) * k; p.g.scale.setScalar(far ? Math.max(0.001, k) : 1); if (g) { g.position.lerpVectors(gp, STAND.p, k); g.quaternion.slerpQuaternions(gq, STAND.q, k); p.rifle.setBolt(0); } };
    });
    const dev = set.byHome.c2.device, o0 = dev.open, st = W.board.state.map((s) => ({ ...s })), sc = W.board.scorch.material.uniforms.a, s0 = sc.value;
    this.snd.slide(d); await this.S.run(d, (k, t) => { J.forEach((f) => f(k, t)); dev.set(o0 * (1 - k)); sc.value = s0 * (1 - k); W.board.state.forEach((s, i) => { s.y = st[i].y * (1 - k); s.rx = st[i].rx * (1 - k); s.rz = st[i].rz * (1 - k); s.s = st[i].s + (1 - st[i].s) * k; }); });
    if (d > 0.1) this.snd.place(0.8);
    this.moves = plies.map((p) => p[2]); this.ui.moves(this.moves); W.sheet.setMoves(this.moves); const L = plies[plies.length - 1]; this.ui.last = L ? [L[0], L[1]] : null; this.ui.clearFeed(); feed.forEach((f) => this.ui.kill(...f));
    this.left = LIMIT; W.clock.set(1, LIMIT); W.clock.turn = plies.length % 2;
  }

  /* ---------- 剧本 ---------- */
  async start(from) {
    this.S.cancel(); this.clean(); const id = (this.id = (this.id ?? 0) + 1);
    try {
      let go = from;
      for (;;) { if (go === 'fork2') go = await this.fork2(true); else { if (go === 'fork1') await this.toFork1(); else await this.opening(); go = await this.fork1(); } }
    } catch (e) { if (e !== CANCEL) throw e; if (id === this.id) this.idle = true; }
  }
  async opening() {
    const { ui } = this; ui.mode('play'); ui.caption('你执白。先把 d 线的兵推到中路。'); this.cue('play', 2.2);
    await this.layout([], this.moves.length || this.set.pieces.some((p) => p.sq !== p.home || !p.alive) ? 0.95 : 0.05); // 摆好了才能走，否则复位会把刚走的一步抹掉
    await this.next('1. d4', '占中路', 'd2', 'd4');
    await this.ply('d4', 'd2', 'd4'); await this.S.wait(0.35); await this.ply('d5', 'd7', 'd5'); ui.caption('黑方原样顶回来，两边在中路对上了。'); this.cue('mid', 1.6);
    await this.next('2. c4', '送兵', 'c2', 'c4'); this.cue('plant', 1.3); await this.ply('c4', 'c2', 'c4', { d: 0.95, h: 0.7 }); await this.S.wait(0.12);
    await this.plant(); ui.caption('【C4 已落在 c4。】棋钟开始走，黑方有四十秒。'); await this.S.wait(this.calm ? 1 : 1.9);
  }
  async toFork1() { this.ui.mode('play'); this.ui.caption('退回第二手。'); this.cue('plant', 1.3); await this.layout(FORK1); await this.plant(); await this.S.wait(0.5); }

  async fork1() {
    const { ui, S } = this; this.cue('black', 1.8); this.left = LIMIT; this.ticking = true; this.W.clock.turn = 1;
    ui.caption('只有这一手，你替黑方决定：d5 的兵一步就能吃掉它。【吃，还是不吃？】'); this.hint('d5', 'c4');
    const h = ui.ask(S, [{ san: 'dxc4', label: '吃', cls: 'take' }, { san: 'e6', label: '不吃，按住拆除', hold: true }]);
    this.expect = [{ from: 'd5', to: 'c4', go: () => h.pick(0) }]; this.onFlag = () => h.pick(-1);
    const r = await h; this.expect = null; this.onFlag = null; this.ticking = false; this.hint(); ui.timer(null);
    return r === 0 ? this.accept() : r === 1 ? this.decline() : this.flagged();
  }

  /* 吃：踩上去了 */
  async accept() {
    const { S, W, set, ui, snd } = this, dev = set.byHome.c2, q = set.byHome.d1, t = W.board.state[idx('c4')];
    this.cue('took', 1.1); const p = set.on('d5'), a = at('d5'), b = at('c4'); this.record('dxc4', 'd5', 'c4'); dev.alive = false; p.sq = 'c4'; this.lost.w++; snd.lift(); await S.wait(0.3);
    await S.run(0.5, (k, u) => { p.g.position.lerpVectors(a, b, k); p.g.position.y = 1.02 * k + Math.sin(Math.PI * u) * 0.75; });
    dev.device.claws.forEach(({ o }) => (o.visible = false)); snd.place(1.2); this.led = 'hot'; this.beepT = 0; ui.kill('bp', 'wp', 'c4');
    await S.run(0.5, (k) => { p.g.position.y = 1.02 * (1 - k); dev.g.position.y = -1.06 * k; t.y = -0.035 - 0.03 * k; }, E.in2); dev.g.visible = false; dev.device.claws.forEach(({ o }) => (o.visible = true)); snd.place(1.6); snd.arm(); this.rock(p, 0.07); this.press(0);
    ui.caption('吃到了，也踩上了。'); await S.wait(0.7); this.led = 'red'; this.left = LIMIT;

    await this.next('3. Qa4+', '架枪', 'd1', 'a4'); ui.caption('后离开 d1，沿斜线拉到 a4。'); this.cue('slide', 1.1); await this.ply('Qa4+', 'd1', 'a4', { d: 1.25 });
    const m1 = V(-3.85, 1.0, 0.85), k8 = at('e8', 1.02), d1 = k8.clone().sub(m1).normalize(); this.cue('sight', 1.5); snd.servo(0.8); await this.pose(q, aimPose(m1, d1), 0.85); await this.cycle(q);
    await this.beam(0, m1.clone().addScaledVector(d1, 0.06), k8.clone().addScaledVector(d1, -0.2)); snd.check(); this.rock(set.byHome.e8, 0.05, 0.9); ui.caption('从 a4 到 e8 一条斜线，中间没有遮挡。【将军。】'); await S.wait(1.7);
    this.cue('block', 1.5); await S.wait(0.6); const pr = this.ply('c6', 'c7', 'c6', { d: 0.62 }); await S.wait(0.42); await this.beamTo(0, V(-1.62, 0.99 - 0.02, -1.38), 0.12); await pr;
    ui.caption('黑方垫上 c6，线挡住了。可 c4 那个兵没人管了。'); await S.wait(0.8);

    const m2 = V(-4.45, 0.72, 0.5), d2 = V(1, 0, 0); this.dark(); this.cue('line', 1.6); snd.servo(0.8); await this.pose(q, aimPose(m2, d2), 0.9);
    await this.beam(0, m2.clone().add(V(0.05, 0, 0)), V(C4.x - 0.17, 0.72, 0.5)); await this.next('4. Qxc4', '瞄准 c4', 'a4', 'c4'); this.dark(0.1);
    await this.scope(q); await this.bullet(q, m2);
    // 命中
    this.rig.cut(CUES.boom); this.rig.shake = 1; p.g.visible = false; p.alive = false; this.lost.b++; const wave = this.boom(); this.record('Qxc4', 'a4', 'c4'); ui.kill('wq', 'bp', 'c4');
    this.ts = this.calm ? 1 : 0.42; await S.wait(0.35); this.ts = 1; await wave; await S.wait(0.15);
    this.cue('endA', 2.6); snd.servo(0.7); await this.pose(q, { p: STAND.p.clone().add(q.g.position), q: STAND.q }, 0.8); q.sq = 'c4'; const s0 = q.g.position.clone(), s1 = at('c4'); snd.slide(0.9); await S.run(0.95, (k) => q.g.position.lerpVectors(s0, s1, k)); snd.place(1.3); this.rock(q, 0.03); await S.wait(0.5);
    return this.end('A');
  }

  /* 不吃 */
  async decline() {
    const { S, ui } = this; ui.caption('e6 往前一格，把 d5 撑住。'); this.cue('e6', 1.1); await this.ply('e6', 'e7', 'e6'); this.cue('plant', 1.2); await S.wait(0.5); await this.defuse();
    ui.caption('没碰它，C4 拆掉了。'); this.cue('mid', 1.7);
    await this.next('3. Nc3', '出马', 'b1', 'c3'); await this.ply('Nc3', 'b1', 'c3'); await S.wait(0.25); await this.ply('Nf6', 'g8', 'f6'); ui.caption('两边各出一匹马。');
    await this.next('4. Bg5', '钉住 f6', 'c1', 'g5'); this.cue('pin', 1.6); await this.ply('Bg5', 'c1', 'g5');
    const b = V(2.42, 1.08, -0.58), n = V(1.62, 0.95, -1.28), f = V(1.3, 0.98, -1.75), qn = V(-0.32, 1.1, -3.32); await this.beam(0, b, n); await this.beam(1, f, qn, { k: 0.4, silent: true });
    ui.caption('白象盯住 f6 的马。马一走，后面的【黑后】就露出来了。'); await S.wait(2.1); this.dark(0.6); this.cue('mid', 1.6); await this.ply('Nbd7', 'b8', 'd7');
    await this.next('5. cxd5', '兑掉中心兵', 'c4', 'd5'); this.cue('bait', 1.3); await this.ply('cxd5', 'c4', 'd5'); await S.wait(0.45); await this.ply('exd5', 'e6', 'd5'); await S.wait(0.3);
    return this.fork2(false);
  }

  async fork2(jump) {
    const { S, ui } = this; if (jump) { ui.mode('play'); ui.caption('退回第六手。'); this.cue('bait', 1.2); await this.layout(FORK2); }
    this.cue('bait', 1); ui.caption('d5 上又冒出一个兵。看着没人守：f6 的马被钉着，动不了。这回轮到白方，【吃，还是不吃？】'); this.hint('c3', 'd5');
    const h = ui.ask(S, [{ san: 'Nxd5', label: '吃', cls: 'take' }, { san: 'e3', label: '不吃' }]); this.expect = [{ from: 'c3', to: 'd5', go: () => h.pick(0) }, { from: 'e2', to: 'e3', go: () => h.pick(1) }];
    const r = await h; this.expect = null; this.hint();
    if (r === 1) { this.cue('mid', 1.4); await this.ply('e3', 'e2', 'e3'); ui.caption('不伸手。先把自己的棋走好。'); await S.wait(1.5); return this.end('C'); }

    const { set, snd } = this; await this.ply('Nxd5', 'c3', 'd5'); ui.caption('拿下。'); await S.wait(0.9);
    this.cue('jump', 0.9); await this.ply('Nxd5', 'f6', 'd5'); ui.caption('被钉住的马，动了。'); await S.wait(0.5);
    await this.next('7. Bxd8', '收下黑后', 'g5', 'd8'); ui.caption('马让开了，象一路走到底。'); this.cue('d8', 1); await this.ply('Bxd8', 'g5', 'd8', { d: 0.8 }); ui.caption('黑后倒了。'); await S.wait(1.3);
    this.cue('b4', 1.5); await S.wait(0.5); await this.ply('Bb4+', 'f8', 'b4', { d: 0.85 }); const b = V(-2.42, 1.08, 0.62), kd = V(0.36, 1.1, 3.38); await this.beam(0, b, kd); snd.check(); this.rock(set.byHome.e1, 0.05, 0.9);
    ui.caption('可是黑象到了 b4，【将军。】白王没有一格能走，能挡的只有一个子。'); await S.wait(0.6);
    await this.next('8. Qd2', '只能垫后', 'd1', 'd2'); ui.caption('后退到 d2，挡在王前面。'); this.cue('d2', 1.2); const mv = this.ply('Qd2', 'd1', 'd2', { d: 0.8 }); await S.wait(0.55); await this.beamTo(0, V(-0.58, 1.1, 2.42), 0.1); await mv; await S.wait(0.7); this.dark(0.3);
    await this.ply('Bxd2+', 'b4', 'd2', { d: 0.62, onHit: () => { this.ts = this.calm ? 1 : 0.32; S.wait(0.5).then(() => { this.ts = 1; }, () => {}); } }); ui.caption('白后没了。'); await S.wait(1.2);
    await this.next('9. Kxd2', '吃回来', 'e1', 'd2'); ui.caption('王吃回黑象，黑王也吃回白象。'); await this.ply('Kxd2', 'e1', 'd2'); await S.wait(0.4); this.cue('d8', 1.2); await S.wait(0.5); await this.ply('Kxd8', 'e8', 'd8'); await S.wait(0.7);
    return this.end('B');
  }

  /* 旗倒了 */
  async flagged() {
    const { S, set, ui } = this, dev = set.byHome.c2, v = set.on('d5'); ui.clear(); ui.caption('【旗倒了。】'); this.snd.clock(); this.led = 'hot'; this.rig.to(S, CUES.boom, 0.7); await S.wait(0.75);
    ui.mode('film'); dev.g.visible = false; dev.alive = false; dev.device.set(0); const w = this.boom(); if (v) this.knock(v, C4); this.ts = this.calm ? 1 : 0.42; await S.wait(0.35); this.ts = 1; await w; await S.wait(0.3); return this.end('D');
  }

  async end(id) {
    const e = ENDS[id]; this.found.add(id); try { localStorage.setItem('c4-ends', JSON.stringify([...this.found])); } catch { /* 存不下就只在本次有效 */ }
    this.ui.clear(); this.cue(e.cue, 2.4); this.snd.end(id === 'C' || id === 'A');
    const second = (id === 'B' && !this.found.has('C')) || (id === 'C' && !this.found.has('B'));
    const r = await this.ui.ending(this.S, e, this.found.size, 4, [{ id: second ? 'fork2' : 'fork1', label: '退回去重选', key: 'Space' }, { id: 'start', label: '从头再来' }, { id: 'look', label: '检视这把后', key: 'F', stay: () => this.onLook() }]);
    this.clean(); return r === 'start' ? this.again() : r === 'fork2' ? this.fork2(true) : (await this.toFork1(), this.fork1());
  }
  async again() { await this.opening(); return this.fork1(); }
}
