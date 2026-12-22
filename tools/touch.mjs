// 触屏操作：点棋子走棋、拖动转视角、双指缩放、长按拆除、拖动瞄准 + 开枪按钮。node tools/touch.mjs [宽x高]
import { chromium } from 'playwright-core'; import path from 'node:path';
const [w, h] = (process.argv[2] || '390x844').split('x').map(Number);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '  通过' : '  失败', n, x); };
async function open() {
  const cx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }), p = await cx.newPage(); p.on('pageerror', (e) => ok('页面报错', false, e.message));
  await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 }); await p.evaluate(() => window.__g.halt());
  const c = await cx.newCDPSession(p), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 1]) => ({ x, y, id })) }), adv = (s) => p.evaluate((s) => window.__g.adv(s), s);
  const tap = async (x, y) => { await T('touchStart', [[x, y]]); await T('touchEnd', []); await p.waitForTimeout(80); }; // 等合成的 click 送达
  const drag = async (x0, y0, x1, y1, n = 8) => { await T('touchStart', [[x0, y0]]); for (let i = 1; i <= n; i++) await T('touchMove', [[x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]]); await T('touchEnd', []); };
  const mid = (sel) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const sq = (s, y) => p.evaluate(([s, y]) => { const g = window.__g, v = new g.THREE.Vector3('abcdefgh'.indexOf(s[0]) - 3.5, y, 4.5 - +s[1]).project(g.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }, [s, y]);
  const until = async () => { for (let t = 0; t < 40; t += 0.25) { await adv(0.25); if (await p.evaluate(() => document.querySelector('#acts .btn') || ['scope', 'end'].includes(document.body.dataset.mode))) return; } throw new Error('卡住'); };
  const st = () => p.evaluate(() => ({ mode: document.body.dataset.mode, moves: window.__g.story.moves.join(' '), az: window.__g.rig.u.az, pol: window.__g.rig.u.pol, zoom: window.__g.rig.u.zoom, aim: [window.__g.story.aim.tx, window.__g.story.aim.ty], end: document.querySelector('#e-name').textContent }));
  await adv(0.6); return { p, T, adv, tap, drag, mid, sq, until, st };
}
const toFork = async (o) => { await o.tap(...(await o.mid('#start'))); await o.until(); await o.adv(2.5); await o.tap(...(await o.sq('d2', 0.5))); await o.until(); const a = await o.st(); await o.adv(1.5); await o.tap(...(await o.sq('c4', 0.05))); await o.until(); await o.adv(1.5); return a; };
await Promise.all([
  (async () => { // 不吃：长按
    const o = await open(), a = await toFork(o); ok('点棋子走 d4', a.moves === 'd4 d5', a.moves); let s = await o.st(); ok('点目标格走 c4', s.moves === 'd4 d5 c4', s.moves);
    const z0 = s; await o.drag(w * 0.5, h * 0.4, w * 0.75, h * 0.46); s = await o.st(); ok('单指拖动转视角', Math.abs(s.az - z0.az) > 0.1, s.az.toFixed(2)); ok('拖动没有误走棋', s.moves === 'd4 d5 c4');
    await o.T('touchStart', [[w * 0.4, h * 0.4, 1], [w * 0.6, h * 0.4, 2]]); for (let i = 1; i <= 6; i++) await o.T('touchMove', [[w * (0.4 - i * 0.03), h * 0.4, 1], [w * (0.6 + i * 0.03), h * 0.4, 2]]); await o.T('touchEnd', []); s = await o.st(); ok('双指放大', s.zoom < 0.85, s.zoom.toFixed(2));
    const H = await o.mid('#acts .hold'); await o.T('touchStart', [H]); await o.p.waitForTimeout(400); await o.T('touchEnd', []); await o.adv(0.1); ok('短按不触发拆除', await o.p.evaluate(() => !!document.querySelector('#acts .hold')));
    await o.T('touchStart', [H]); for (let i = 0; i < 6; i++) { await o.p.waitForTimeout(210); await o.T('touchMove', [[H[0] + i * 3, H[1] + i * 2]]); } await o.T('touchEnd', []); await o.until(); s = await o.st(); ok('长按拆除（手指略有滑动）', s.moves === 'd4 d5 c4 e6', s.moves);
  })(),
  (async () => { // 吃：开镜、拖动瞄准、开枪
    const o = await open(); await toFork(o); await o.tap(...(await o.mid('#acts .take'))); await o.until(); await o.adv(1.2); await o.tap(...(await o.mid('#acts .btn'))); await o.until(); await o.adv(1); await o.tap(...(await o.mid('#acts .btn'))); await o.until(); await o.adv(1); let s = await o.st(); ok('进入瞄准镜', s.mode === 'scope'); await o.p.waitForTimeout(450);
    const lim = await o.p.evaluate(() => { const r = document.querySelector('#fire').getBoundingClientRect(), s = getComputedStyle(document.querySelector('#fire')); return s.visibility === 'visible' && r.right <= innerWidth && r.bottom <= innerHeight; }); ok('开枪按钮可见', lim); await o.p.screenshot({ path: `shots/touch-scope-${w}.png` });
    await o.tap(...(await o.mid('#fire'))); await o.adv(0.2); ok('没瞄准时打偏', /偏了|自己人/.test(await o.p.textContent('#hint')), await o.p.textContent('#hint')); await o.adv(1.5);
    const a0 = s.aim, k = 0.2 / Math.min(w, h); let dx = -a0[0] / k, dy = a0[1] / k; const x0 = w * 0.5 - dx / 2, y0 = h * 0.4 - dy / 2; await o.drag(x0, y0, x0 + dx, y0 + dy, 12); await o.adv(1.2); s = await o.st(); ok('拖动能对准', Math.hypot(...s.aim) < 0.004, s.aim.map((v) => v.toFixed(4)).join());
    await o.tap(...(await o.mid('#fire'))); await o.adv(3); await o.until(); s = await o.st(); ok('命中并到达结局', s.mode === 'end' && s.end === '踩雷', s.end);
  })(),
]); await b.close(); console.log(bad ? `${w}x${h}: ${bad} 项失败` : `${w}x${h}: 全部通过`); process.exitCode = bad ? 1 : 0;
