// 乱按测试：随机按键、拖动、改窗口、中途重来，看会不会报错、卡死，棋子和棋谱是否对得上。node tools/monkey.mjs [步数] [种子...]
import { chromium } from 'playwright-core'; import path from 'node:path'; import { Chess } from 'chess.js';
const [n = 220, ...s0] = process.argv.slice(2).map(Number), seeds = s0.length ? s0 : [1, 2, 3, 4, 5, 6];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] }); const t0 = Date.now();
const one = async (seed) => {
  const p = await b.newPage({ viewport: { width: 480, height: 300 } }), errs = []; p.on('pageerror', (e) => errs.push('报错 ' + (e.message || e).toString().slice(0, 200) + ' ' + (e.stack || '').split('\n')[1])); p.on('console', (c) => c.type() === 'error' && errs.push(c.text().slice(0, 300)));
  await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 60000 });
  const r = await p.evaluate(async ({ seed, n }) => {
    const g = window.__g, { story, S, look, ui, cam } = g; g.halt(); let q = seed * 7919 + 13; const R = () => ((q = (q * 48271) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(R() * a.length)];
    const render = g.renderer.render; g.renderer.render = () => {}; // 只测逻辑，不画
    const cv = document.querySelector('#stage'), mode = () => document.body.dataset.mode, key = (k, t = 'keydown') => document.body.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true, cancelable: true }));
    cv.setPointerCapture = () => {}; const ptr = (t, x, y, id = 1, type = 'mouse') => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: id, pointerType: type, button: 0, bubbles: true }));
    const seen = {}, rest = [], bad = [], trail = []; let quiet = 0, drags = 0;
    const act = { 空格: () => key(' '), 一: () => key('1'), 二: () => { const h = document.querySelector('#acts .hold'); h ? h.dispatchEvent(new MouseEvent('click', { detail: 0, bubbles: true })) : key('2'); }, 短按二: () => { key('2'); key('2', 'keyup'); }, 检视: () => key('f'), 静音: () => key('m'), 重来: () => key('r'), 拉栓: () => key('e'), 退出: () => key('Escape'), 回车: () => key('Enter'),
      点击: () => { const x = R() * innerWidth, y = R() * innerHeight; ptr('pointerdown', x, y); ptr('pointerup', x, y); }, 拖动: () => { let x = R() * innerWidth, y = R() * innerHeight; ptr('pointerdown', x, y, 1, 'touch'); for (let i = 0; i < 5; i++) ptr('pointermove', (x += R() * 90 - 45), (y += R() * 60 - 30), 1, 'touch'); if (R() < 0.8) ptr('pointerup', x, y, 1, 'touch'); else ptr('pointercancel', x, y, 1, 'touch'); drags++; }, 滚轮: () => cv.dispatchEvent(new WheelEvent('wheel', { deltaY: R() * 400 - 200, cancelable: true })), 尺寸: () => dispatchEvent(new Event('resize')),
      按钮: () => pick([...document.querySelectorAll('#ui button')].filter((e) => getComputedStyle(e).visibility === 'visible' && e.offsetParent && !e.matches('.hold')) || [])?.click(), 涂装: () => { if (look.on) pick([...document.querySelectorAll('#p-sw button,#p-tabs button')]).click(); } };
    const weight = [...Array(9).fill('空格'), '一', '一', '二', '二', '二', '短按二', '检视', '检视', '静音', '重来', '拉栓', '退出', '回车', '回车', '点击', '点击', '拖动', '拖动', '滚轮', '尺寸', '按钮', '按钮', '涂装', '涂装'];
    const check = () => {
      const m = mode(); seen[m] = (seen[m] || 0) + 1; if (![...cam.position.toArray(), cam.fov, ...cam.quaternion.toArray()].every(Number.isFinite)) bad.push('镜头坏值 @' + trail.slice(-6).join('>')); const btn = document.querySelector('#acts .btn'), idle = m === 'play' && btn && !look.on && !look.busy && !S.busy;
      if (m === 'end') seen['结局' + document.querySelector('#e-name').textContent] = 1;
      if (idle) rest.push({ moves: story.moves.join(' '), at: trail.slice(-6).join('>'), men: g.W.set.pieces.filter((x) => x.alive).map((x) => ({ k: x.c + x.t, sq: x.sq, vis: x.g.visible, off: Math.hypot(x.g.position.x - ('abcdefgh'.indexOf(x.sq[0]) - 3.5), x.g.position.y, x.g.position.z - (4.5 - +x.sq[1])), tilt: Math.abs(x.tilt.rotation.x) + Math.abs(x.tilt.rotation.z), gun: x.rifle ? x.pose === 'stand' || x.rifle.group.position.distanceTo(new g.THREE.Vector3(0, 0.255, 0)) < 0.01 : true, dev: x.device ? x.device.open : 0 })) });
    };
    for (let i = 0; i < n; i++) { const a = pick(weight); trail.push(a); act[a](); await g.adv(R() < 0.3 ? R() * 0.08 : R() * 1.6); check(); }
    // 收尾：无论停在哪，都应能重来并走完一条线
    if (look.on || look.busy) { await g.adv(2); if (look.on) key('f'); await g.adv(2); } if (mode() === 'intro') key(' '); else key('r'); await g.adv(2.5); check(); let ok = ''; const until = async () => { for (let t = 0; t < 60; t += 0.25) { await g.adv(0.25); if (document.querySelector('#acts .btn') || ['scope', 'end'].includes(mode())) return; } throw new Error('卡住 ' + mode()); };
    try { key(' '); await until(); key(' '); await until(); key('1'); await until(); key(' '); await until(); await g.adv(1); key(' '); await until(); await g.adv(1); key('Enter'); await g.adv(1); await until(); ok = document.querySelector('#e-name').textContent + ' | ' + story.moves.join(' '); } catch (e) { ok = '失败 ' + e.message; }
    return { seen, rest, bad, ok, drags, tail: trail.slice(-12).join('>') };
  }, { seed, n });
  const bad = [...r.bad]; if (r.ok !== '踩雷 | d4 d5 c4 dxc4 Qa4+ c6 Qxc4') bad.push(`收尾异常：${r.ok} @${r.tail}`);
  for (const s of r.rest) { const c = new Chess(); try { for (const m of s.moves.split(' ').filter(Boolean)) c.move(m); } catch (e) { bad.push('棋谱不合法 ' + s.moves); continue; } const want = c.board().flat().filter(Boolean).map((x) => x.color + x.type + x.square).sort().join(), got = s.men.map((x) => x.k + x.sq).sort().join(); if (want !== got) bad.push(`棋子对不上 [${s.moves}] 多出 ${got.split(',').filter((x) => !want.includes(x))} 少了 ${want.split(',').filter((x) => !got.includes(x))} @${s.at}`); for (const x of s.men) if (!x.vis || x.off > 0.03 || x.tilt > 0.02 || !x.gun) { const aim = x.k === 'wq' && s.moves.endsWith('c6'); if (!aim) bad.push(`${x.k}@${x.sq} 没摆正 可见=${x.vis} 偏移=${x.off.toFixed(2)} 倾斜=${x.tilt.toFixed(2)} 枪=${x.gun} [${s.moves}] @${s.at}`); } }
  await p.close(); return { seed, bad: [...new Set([...errs, ...bad])], rest: r.rest.length, seen: r.seen };
};
const out = await Promise.allSettled(seeds.map(one)); await b.close(); let fail = 0;
for (const o of out) { if (o.status === 'rejected') { fail++; console.log('异常', String(o.reason).slice(0, 400)); continue; } const v = o.value; fail += v.bad.length ? 1 : 0; console.log(`种子 ${v.seed}：核对 ${v.rest} 次  ${Object.entries(v.seen).map(([k, c]) => `${k}${c > 1 ? '×' + c : ''}`).join(' ')}  ${v.bad.length ? '✗ ' + v.bad.length : '通过'}`); v.bad.slice(0, 5).forEach((x) => console.log('   ', x)); }
console.log(fail ? `${fail} 组有问题` : '全部通过', `${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exitCode = fail ? 1 : 0;
