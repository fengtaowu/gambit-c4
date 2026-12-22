// 实测帧率（真实时钟）。node tools/perf.mjs [宽x高x缩放]
import { chromium } from 'playwright-core'; import path from 'node:path';
const [w, h, dpr = 1] = (process.argv[2] || '1536x740x1.25').split('x').map(Number);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); const t0 = Date.now();
await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 }); console.log('打开到可操作', Date.now() - t0, 'ms');
const samp = (ms) => p.evaluate((ms) => new Promise((ok) => { const d = []; let l = 0; const t = performance.now(); const f = (n) => { if (l) d.push(n - l); l = n; if (n - t < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); const i = window.__g.renderer.info.render; ok({ fps: +(1000 / (d.reduce((a, b) => a + b, 0) / d.length)).toFixed(1), p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1), scale: +window.__g.Q.s.toFixed(2), tris: i.triangles, calls: i.calls }); } }; requestAnimationFrame(f); }), ms);
await p.waitForTimeout(2500); console.log('首屏', JSON.stringify(await samp(2500)));
await p.keyboard.press('Space'); await p.waitForTimeout(2600); console.log('对局(静)', JSON.stringify(await samp(2000)));
await p.keyboard.press('Space'); console.log('走子中', JSON.stringify(await samp(1500))); await p.waitForTimeout(400);
await p.keyboard.press('f'); await p.waitForTimeout(1600); console.log('检视', JSON.stringify(await samp(2000))); await p.keyboard.press('f'); await p.waitForTimeout(1300);
await p.evaluate(() => { window.__g.rig.cut(window.__g.CUES.boom); window.__g.story.boom(); }); console.log('爆炸', JSON.stringify(await samp(2300)));
// 单帧 GPU 耗时：强制同步读回
console.log('单帧耗时(ms)', JSON.stringify(await p.evaluate(() => { const g = window.__g; g.halt(); const gl = g.renderer.getContext(), px = new Uint8Array(4), out = {}; for (const [n, live] of [['静止', false], ['更新阴影', true]]) { const t = performance.now(); for (let i = 0; i < 40; i++) { g.Q.dirty = live; g.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } out[n] = +((performance.now() - t) / 40).toFixed(1); } return out; })));
await b.close();
