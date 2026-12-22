// 界面层：只负责显示和收集输入，不知道剧情。
import { BUILD } from '../world/shapes.js';
import { FINISHES } from '../gfx/materials.js';
import { HOTSPOTS } from '../world/rifle.js';

export const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* 棋子图标：把三维模型的正面三角形直接压成剪影，图标和模型永远一致。后用单独画的冠。 */
function silhouettes() {
  const out = {}, N = 96;
  for (const k of ['p', 'r', 'n', 'b', 'k', 'q']) {
    const cv = el('canvas', { width: N, height: N }), c = cv.getContext('2d'); c.fillStyle = '#fff'; c.beginPath();
    if (k === 'q') {
      const P = [[20, 84], [76, 84], [76, 75], [68, 72], [63, 48], [82, 20], [67, 33], [61, 12], [54, 31], [48, 7], [42, 31], [35, 12], [29, 33], [14, 20], [33, 48], [28, 72], [20, 75]];
      P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
      for (const [x, y] of [[14, 18], [35, 10], [48, 6], [61, 10], [82, 18]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    } else {
      const g = BUILD[k](20), p = g.attributes.position, ix = g.index.array, s = (k === 'k' ? 41 : k === 'p' ? 78 : 62), X = (i) => 48 + p.getX(i) * s - (k === 'n' ? 3 : 0), Y = (i) => 86 - p.getY(i) * s;
      for (let i = 0; i < ix.length; i += 3) {
        const [a, b, d] = [ix[i], ix[i + 1], ix[i + 2]], ax = X(a), ay = Y(a), bx = X(b), by = Y(b), dx = X(d), dy = Y(d);
        if ((bx - ax) * (dy - ay) - (by - ay) * (dx - ax) >= 0) continue;
        c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(dx, dy); c.closePath();
      }
      c.fill();
    }
    out[k] = cv;
  }
  return out;
}

export class UI {
  constructor(sound) {
    this.snd = sound; this.keys = new Map(); this.icons = silhouettes(); this.tint = {};
    for (const k in this.icons) for (const [c, fill, edge] of [['w', '#f3ead2', '#141a16'], ['b', '#5a1b1a', '#f0dcb8']]) this.tint[c + k] = this.stamp(this.icons[k], fill, edge);
    this.radar = $('#radar'); this.lines = []; this.last = null;
    if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = e.target instanceof HTMLInputElement, k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (typing && !['F', 'E', 'M'].includes(k)) return;
      if (k === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return; // 键盘用户聚焦在某个按钮上时，空格归它
      if (this.cur === 'inspect' && !['F', 'E', 'M', 'Escape'].includes(k)) return; // 检视时剧情暂停，它的快捷键也停
      const h = this.keys.get(k); if (h) { e.preventDefault(); if (!e.repeat) h.down?.(); }
    });
    addEventListener('keyup', (e) => { const k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key; const h = this.keys.get(k); if (h && k === 'Space' && !e.target.matches?.(':focus-visible')) e.preventDefault(); h?.up?.(); });
    this.reticle();
  }
  mode(m) { document.body.dataset.mode = m; }
  get cur() { return document.body.dataset.mode; }
  key(k, down, up) { this.keys.set(k, { down, up }); }
  stamp(mask, fill, edge) {
    const N = 96, cv = el('canvas', { width: N, height: N }), c = cv.getContext('2d'), t = (col) => { const m = el('canvas', { width: N, height: N }), x = m.getContext('2d'); x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, N, N); return m; };
    const e = t(edge); for (let i = 0; i < 12; i++) c.drawImage(e, Math.cos(i * 0.524) * 4, Math.sin(i * 0.524) * 4); c.drawImage(t(fill), 0, 0); return cv;
  }

  /* ---- 对局卡片 ---- */
  caption(s) { const c = $('#cap'); c.textContent = ''; s.split(/(【.+?】)/).forEach((t) => c.append(t.startsWith('【') ? el('strong', { textContent: t.slice(1, -1) }) : t)); }
  moves(list) {
    this.list = list; const m = $('#moves'); m.textContent = '';
    const rows = []; for (let i = 0; i < list.length; i += 2) { const d = el('div', {}, el('s', { textContent: `${i / 2 + 1}.` })); for (const s of [list[i], list[i + 1]]) if (s) d.append(el(s === 'c4' ? 'em' : 'span', { textContent: s })); rows.push(d); }
    m.append(...rows); // 放不下就从最早的一手开始整手收起
    for (let cut = null; m.scrollWidth > m.clientWidth + 1 && rows.length > 1;) { rows.shift().remove(); if (!cut) m.prepend((cut = el('div', {}, el('s', { textContent: '…' })))); }
  }
  clear() { $('#acts').textContent = ''; for (const k of ['Space', '1', '2']) this.keys.delete(k); }
  /* 按钮一组；hold 的那个要按住才生效。返回被选中的下标。 */
  ask(T, list) {
    this.clear(); const h = T.hold(), box = $('#acts');
    const done = (i) => { if (!h) return; this.clear(); this.snd.click(); h.done(i); };
    list.forEach((o, i) => {
      const fill = el('i'), key = list.length > 1 ? String(i + 1) : '空格';
      const b = el('button', { className: `btn ${o.cls || 'main'}${o.hold ? ' hold' : ''}`, type: 'button' }, fill, el('span', {}, el('b', { textContent: o.san }), o.label, el('kbd', { textContent: key })));
      let raf = 0, t0 = 0;
      const stop = () => { cancelAnimationFrame(raf); raf = 0; fill.style.transform = ''; };
      const begin = () => { if (raf) return; this.snd.unlock(); t0 = performance.now(); const go = () => { const k = (performance.now() - t0) / 1100; fill.style.transform = `scaleX(${Math.min(1, k)})`; if (k >= 1) { stop(); done(i); } else raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); };
      if (o.hold) {
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); begin(); });
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, stop);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('click', (e) => { if (e.detail === 0) done(i); }); // 键盘和读屏软件触发的点击不要求长按
        this.key(key, begin, stop);
      } else {
        b.addEventListener('click', () => done(i));
        this.key(list.length > 1 ? key : 'Space', () => done(i));
      }
      box.append(b);
    });
    return Object.assign(h.promise, { pick: done });
  }
  timer(s) { const t = $('#timer'); if (s == null) { t.textContent = ''; t.className = ''; return; } const v = Math.ceil(s), x = `0:${String(v).padStart(2, '0')}`; if (t.textContent !== x) { t.textContent = x; t.className = v <= 10 ? 'hot' : ''; } }

  /* ---- 吃子记录 ---- */
  kill(a, b, sq) {
    const img = (k, t) => el('img', { src: this.tint[k].toDataURL(), alt: t }), N = { p: '兵', r: '车', n: '马', b: '象', q: '后', k: '王' }, C = { w: '白', b: '黑' };
    $('#feed').append(el('li', {}, img(a, C[a[0]] + N[a[1]]), '吃', img(b, C[b[0]] + N[b[1]]), sq));
  }
  clearFeed() { $('#feed').textContent = ''; }

  /* ---- 小地图 ---- */
  drawRadar(set, t, armed) {
    const cv = this.radar, w = cv.clientWidth; if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(w * dpr); if (cv.width !== W) cv.width = cv.height = W;
    const c = cv.getContext('2d'), q = W / 8, X = (x) => (x + 4) * q, Z = (z) => (z + 4) * q;
    for (let i = 0; i < 64; i++) { c.fillStyle = ((i % 8) + (i >> 3)) % 2 ? '#2b4a3c' : '#c3b083'; c.fillRect((i % 8) * q, (i >> 3) * q, q + 0.5, q + 0.5); }
    if (this.last) for (const s of this.last) { c.fillStyle = '#e8b84a66'; c.fillRect((s.charCodeAt(0) - 97) * q, (8 - +s[1]) * q, q, q); }
    if (armed > 0) { c.fillStyle = `rgba(224,58,34,${0.25 + armed * 0.6})`; c.fillRect(2 * q, 4 * q, q, q); c.strokeStyle = `rgba(255,90,60,${armed})`; c.lineWidth = dpr * 1.5; c.beginPath(); c.arc(2.5 * q, 4.5 * q, q * (0.5 + (1 - armed) * 1.6), 0, 7); c.stroke(); }
    for (const l of this.lines) { c.strokeStyle = '#ff4a2e'; c.lineWidth = dpr * 1.6; c.beginPath(); c.moveTo(X(l[0].x), Z(l[0].z)); c.lineTo(X(l[1].x), Z(l[1].z)); c.stroke(); }
    for (const p of set.pieces) { const o = p.g.position; if (!p.g.visible || p.lie || Math.abs(o.x) > 4.2 || Math.abs(o.z) > 4.2 || o.y < -0.3) continue; const s = q * (1.02 + Math.min(0.3, o.y * 0.2)); c.drawImage(this.tint[p.c + p.t], X(o.x) - s / 2, Z(o.z) - s / 2, s, s); }
  }

  /* ---- 准星：横轴是棋盘的直线名，竖轴是横线名 ---- */
  reticle() {
    let s = '<g stroke="#0b0f0c" stroke-width="2.2" fill="none"><path d="M-448 0H-26M26 0H448M0 26V448M0-448V-26"/><path d="M-448 0H-210M210 0H448M0 210V448" stroke-width="9"/>';
    for (let i = 1; i <= 4; i++) s += `<path d="M${i * 42}-9V9M${-i * 42}-9V9M-9 ${i * 42}H9M-9 ${-i * 42}H9"/>`;
    s += '</g><circle r="3.4" fill="#e23a1f"/><g fill="#0b0f0c" font-family="Noto Serif SC,serif" font-weight="900" font-size="19" text-anchor="middle">';
    'abcd'.split('').forEach((f, i) => { s += `<text x="${(i - 4) * 42}" y="34">${f}</text>`; }); 'efgh'.split('').forEach((f, i) => { s += `<text x="${(i + 1) * 42}" y="34">${f}</text>`; });
    $('#reticle').innerHTML = s + '</g>';
  }
  hint(s) { $('#hint').textContent = s; }

  /* ---- 结局 ---- */
  ending(T, e, found, total, acts) {
    $('#e-no').textContent = `结局 ${found} / ${total}`; $('#e-name').textContent = e.name; $('#e-text').textContent = e.text; $('#e-tally').textContent = e.tally;
    const h = T.hold(), box = $('#e-acts'); box.textContent = '';
    acts.forEach((a, i) => { const b = el('button', { className: `btn ${i ? '' : 'main'}`, type: 'button' }, a.label, ...(a.key ? [el('kbd', { textContent: a.key === 'Space' ? '空格' : a.key })] : [])); const go = () => { if (a.stay) { a.stay(); return; } this.keys.delete('Space'); this.snd.click(); h.done(a.id); }; b.addEventListener('click', go); if (a.key === 'Space') this.key('Space', go); box.append(b); });
    this.mode('end');
    return h.promise;
  }

  /* ---- 检视面板 ---- */
  buildInspect({ onPart, onFinish, onWear }) {
    const tabs = $('#p-tabs'), sw = $('#p-sw'); this.partBtns = {}; this.swBtns = {};
    HOTSPOTS.forEach((h) => { const i = el('i'); i.style.setProperty('--i', `url(${this.icons[h.id].toDataURL()})`); const b = el('button', { type: 'button', ariaPressed: 'false', title: h.part }, i, h.name); b.addEventListener('click', () => onPart(h.id)); this.partBtns[h.id] = b; tabs.append(b); });
    const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
    FINISHES.forEach((f) => { const b = el('button', { type: 'button', ariaPressed: 'false' }, f.name); const A = hex(f.a), B = hex(f.b), C = hex(f.c);
      b.style.setProperty('--s', f.pat === 0 ? `conic-gradient(${B} 25%,${A} 0 50%,${B} 0 75%,${A} 0) 0 0/20px 20px` : f.pat === 1 ? `linear-gradient(${C},${C}) 72% 60%/16px 3px no-repeat,repeating-linear-gradient(${A} 0 5px,${B} 5px 6.5px)` : `linear-gradient(90deg,#0000 68%,${C} 0),repeating-linear-gradient(90deg,${B} 0 2px,${A} 2px 7px)`);
      b.addEventListener('click', () => onFinish(f)); this.swBtns[f.id] = b; sw.append(b); });
    const w = $('#p-wear'); w.addEventListener('input', () => { this.phase(+w.value / 100); onWear(+w.value / 100); }); this.phase(0.03);
  }
  phase(v) { $('#p-phase').textContent = v < 0.2 ? '开局' : v < 0.6 ? '中局' : '残局'; }
  part(id, text) { for (const k in this.partBtns) this.partBtns[k].ariaPressed = String(k === id); $('#p-text').textContent = text; }
  finish(f) { for (const k in this.swBtns) this.swBtns[k].ariaPressed = String(k === f.id); $('#p-note').textContent = f.note; }
}
