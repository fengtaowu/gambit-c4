import * as THREE from 'three';
import { Post } from './gfx/post.js';
import { CANCEL, Rig, Timeline } from './gfx/rig.js';
import { createWorld } from './world/world.js';
import { UI, $ } from './game/ui.js';
import { Sound } from './game/audio.js';
import { Story, CUES } from './game/story.js';
import { Inspect } from './game/inspect.js';
import { at } from './world/board.js';

const fail = (msg) => { const l = $('#load'); l.classList.add('err'); l.firstElementChild.textContent = msg; };

async function boot() {
  const canvas = $('#stage');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); } catch { fail('这台设备或浏览器没有开启 WebGL 2，场景画不出来。换一个新版的 Chrome、Edge、Firefox 或 Safari 试试。'); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('显卡把画面收回去了。刷新页面可以重新开始。'); });
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fonts = Promise.all(['900 40px "Noto Serif SC"', '600 20px "Noto Serif SC"', '700 40px Caveat'].map((f) => document.fonts.load(f, '落子对局C4d5'))).catch(() => {});
  await fonts; await new Promise((r) => setTimeout(r, 30)); // 先让「正在摆棋」画出来

  // 没有用上显卡时画面会很卡：直接用低画质，并告诉用户怎么办
  const gl = renderer.getContext(), di = gl.getParameter(gl.RENDERER) === 'WebKit WebGL' && gl.getExtension('WEBGL_debug_renderer_info');
  const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(di ? di.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const W = createWorld(renderer, fonts), post = new Post(renderer, { samples: soft ? 0 : 4 }), cam = new THREE.PerspectiveCamera(34, 1, 0.12, 420);
  const rig = new Rig(cam), S = new Timeline(), snd = new Sound(), ui = new UI(snd);
  const story = new Story({ W, S, rig, post, ui, snd, calm }), look = new Inspect({ W, rig, post, ui, snd, calm });
  if (calm) { rig.drift = 0; look.rig.drift = 0; post.p.grain.value = 0.015; }
  rig.cut(CUES.intro);
  await fonts;

  /* ---- 画质：按实际帧时间自动升降分辨率 ---- */
  const Q = { k: soft ? 0.5 : 1, cap: 9, acc: 0, n: 0, cool: 1.5, was: 0, bad: 0, top: soft ? 0.5 : 1, moved: false, f: false };
  const size = () => {
    const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), lim = Math.min(dpr, Math.sqrt(2.3e6 / (w * h)));
    const s = Math.max(0.5, lim * Q.k); renderer.setPixelRatio(1); renderer.setSize(Math.round(w * s), Math.round(h * s), false); post.setSize(Math.round(w * s), Math.round(h * s));
    rig.resize(w, h); look.rig.resize(w, h); W.motes.u.px.value = s; Q.s = s; Q.dirty = true;
  };
  const adapt = (ms, dt) => {
    Q.cool -= dt; if (Q.cool > 0) { Q.acc = Q.n = 0; return; } Q.acc += ms; if (++Q.n < 45) return; const a = Q.acc / Q.n; Q.acc = Q.n = 0;
    if (a > 19.2 && Q.k > 0.42 && Q.bad < 3) {
      Q.bad = Q.was && a > Q.was * 0.96 ? Q.bad + 1 : 0; if (!Q.was) Q.top = Q.k; Q.was = a;
      if (Q.bad === 3) Q.k = Q.top; else { Q.cap = Q.k; Q.k *= a > 34 ? 0.76 : 0.89; } // 连降三次帧率都没动，说明是省电模式之类锁了帧：恢复清晰度，不再折腾
      Q.cool = 0.8; size();
    } else if (a < 17.4) { Q.was = 0; if (Q.k * 1.1 < Math.min(1.001, Q.cap * 0.97)) { Q.k = Math.min(1, Q.k * 1.1); Q.cool = 3; size(); } }
  };
  addEventListener('resize', () => { Q.bad = 0; size(); if (ui.list) ui.moves(ui.list); }); size();

  /* ---- 指针：拖动看四周，点棋子走棋，开镜时瞄准 ---- */
  const view = () => (look.on ? look.rig : rig), P = new Map(); let moved = 0, pinch = 0;
  const near = (e) => { if (look.on || !story.expect) return null; const v = new THREE.Vector3(); let best = null, bd = Math.max(44, innerHeight * 0.06); for (const x of story.expect) for (const s of [x.from, x.to]) { v.copy(at(s, s === x.from ? 0.5 : 0.1)).project(cam); const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - e.clientX, (-v.y * 0.5 + 0.5) * innerHeight - e.clientY); if (d < bd) { bd = d; best = x; } } return best; };
  const scoped = () => ui.cur === 'scope';
  const aimAbs = (e) => { story.aim.tx = (e.clientX / innerWidth - 0.5) * 0.24; story.aim.ty = -(e.clientY / innerHeight - 0.5) * 0.16; };
  canvas.addEventListener('pointerdown', (e) => { snd.unlock(); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; canvas.setPointerCapture(e.pointerId); if (!scoped() && e.button === 0) { view().dragging = true; canvas.classList.add('drag'); } });
  canvas.addEventListener('pointermove', (e) => {
    if (scoped()) { if (e.pointerType === 'mouse') aimAbs(e); else { const p = P.get(e.pointerId); if (p) { const k = 0.2 / Math.min(innerWidth, innerHeight); story.aim.tx += (e.clientX - p[0]) * k; story.aim.ty -= (e.clientY - p[1]) * k; story.aim.tx = Math.max(-0.12, Math.min(0.12, story.aim.tx)); story.aim.ty = Math.max(-0.08, Math.min(0.08, story.aim.ty)); P.set(e.pointerId, [e.clientX, e.clientY]); } } return; }
    const p = P.get(e.pointerId); if (!p) { canvas.classList.toggle('pick', !!near(e)); return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view().zoom(pinch / d); pinch = d; } else if (moved > 4) view().drag(dx, dy);
  });
  const up = (e) => {
    const had = P.delete(e.pointerId); if (P.size < 2) pinch = 0; if (!P.size) { rig.dragging = look.rig.dragging = false; canvas.classList.remove('drag'); }
    if (e.type !== 'pointerup' || !had) return; if (scoped()) { if (e.pointerType === 'mouse') story.trigger?.(false); return; } if (moved < 8) near(e)?.go();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!scoped()) view().zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });

  /* ---- 按钮与快捷键 ---- */
  const inspect = () => { snd.unlock(); if (scoped() || ui.cur === 'film') return; look.on ? look.exit().then(intro) : look.enter(); };
  const begin = () => { if (look.on || look.busy || ui.cur !== 'intro') return; snd.unlock(); snd.click(); ui.keys.delete('Space'); story.start('start'); };
  const intro = () => { if (ui.cur === 'intro') ui.key('Space', begin); };
  const sound = () => { snd.unlock(); $('#t-sound').ariaPressed = String(snd.toggle()); };
  const reset = () => { if (look.on || ['intro', 'load'].includes(ui.cur)) return; snd.unlock(); snd.click(); story.start('start'); };
  story.onLook = inspect; $('#t-sound').ariaPressed = String(snd.on);
  for (const [id, f] of [['#start', begin], ['#peek', inspect], ['#t-inspect', inspect], ['#t-sound', sound], ['#t-reset', reset], ['#p-exit', inspect], ['#p-bolt', () => look.bolt()]]) $(id).addEventListener('click', f);
  // 开枪要按下就响：一根手指还在瞄准、或刚快速甩动过时，浏览器不会给出 click
  $('#fire').addEventListener('pointerdown', () => story.trigger?.(false)); $('#fire').addEventListener('click', (e) => { if (e.detail === 0) story.trigger?.(false); });
  ui.key('F', inspect); ui.key('M', sound); ui.key('R', reset); ui.key('E', () => look.bolt()); ui.key('Escape', () => look.on && inspect()); ui.key('Enter', () => scoped() && story.trigger?.(true));
  const n = story.found.size; if (soft) $('#found').textContent = '浏览器没有用上显卡，画面会卡。在设置里打开图形加速（硬件加速），重启浏览器再来。'; else if (n) $('#found').textContent = `已见过 ${n} / 4 个结局，建议开声音。`;
  document.addEventListener('visibilitychange', () => { if (snd.ctx) document.hidden ? snd.ctx.suspend() : snd.ctx.resume(); });

  /* ---- 主循环 ---- */
  let t = 0;
  const update = (dt) => {
    t += dt; const paused = look.on, sdt = paused ? 0 : dt * story.ts;
    if (!paused) { S.update(sdt); story.update(sdt); W.clock.update(dt); W.sheet.update(dt); }
    look.update(dt); view().update(dt, calm);
    W.motes.u.t.value = t; W.lasers.forEach((l) => l.update(t));
  };
  const render = () => {
    const now = story.live, live = now || Q.moved || Q.dirty, r = view(); Q.moved = now; // 停下来的那一帧也要再更新一次
    if (live) { W.set.sync(); W.board.sync(); } if (Q.dirty || (live && !look.on && (!now || (Q.f = !Q.f)))) ui.drawRadar(W.set, t, story.led === 'red' || story.led === 'hot' ? story.pulse : 0);
    renderer.shadowMap.needsUpdate = live || look.on; Q.dirty = false; renderer.info.reset(); post.p.time.value = t % 61; post.render(W.scene, cam, r.focus ?? 10, r.s.ap);
  };
  render(); await renderer.compileAsync(W.scene, cam); render();
  let last = 0, stop = false;
  const loop = (now) => { if (stop) return; requestAnimationFrame(loop); const ms = last ? now - last : 16; last = now; if (ms < 250) adapt(ms, ms / 1000); update(Math.min(0.05, ms / 1000)); render(); };
  ui.mode('intro'); intro(); requestAnimationFrame(loop);

  if (DEV) {
    window.__g = { THREE, W, rig, look, story, ui, snd, post, renderer, S, cam, Q, CUES, update, render, size, halt() { stop = true; },
      /* 用模拟时钟快进，截图脚本不必真的等 */
      async adv(sec, step = 1 / 60) { stop = true; for (let i = 0; i < sec / step; i++) { update(step); for (let k = 0; k < 12; k++) await null; } W.set.sync(); W.board.sync(); Q.dirty = true; render(); return ui.cur; } };
  }
}
// 中途重来会取消一批没人等待的动画，这是正常情况
addEventListener('unhandledrejection', (e) => { if (e.reason === CANCEL) e.preventDefault(); });
boot().catch((e) => { console.error(e); fail('场景没能搭起来，刷新页面再试一次。'); });
