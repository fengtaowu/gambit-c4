// 单帧耗时拆分：关掉一样东西，看省多少。node tools/prof.mjs [宽x高x缩放] [镜头名...]
import { chromium } from 'playwright-core'; import path from 'node:path';
const [w, h, dpr = 1] = (process.argv[2] || '1536x740x1.25').split('x').map(Number), cues = process.argv.slice(3);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 });
for (const cue of cues.length ? cues : ['play', 'took']) {
  const r = await p.evaluate(async (cue) => {
    const g = window.__g, { W, post, renderer } = g; g.halt(); await new Promise((r) => setTimeout(r, 120));
    g.rig.cut(g.CUES[cue]); g.rig.update(0.016, true); g.Q.k = 1; g.size(); const gl = renderer.getContext(), px = new Uint8Array(4), out = {};
    const time = (n = 24, live = false) => { const one = () => { g.Q.dirty = live; g.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; for (let i = 0; i < 6; i++) one(); const d = []; for (let i = 0; i < n; i++) { const t = performance.now(); one(); d.push(performance.now() - t); } d.sort((a, b) => a - b); return +d[n >> 1].toFixed(1); };
    const cpu = () => { const t = performance.now(); for (let i = 0; i < 20; i++) g.render(); const c = (performance.now() - t) / 20; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return +c.toFixed(1); };
    const hide = (o) => { const v = o.visible; o.visible = false; const t = time(); o.visible = v; return t; };
    out['全部'] = time(); out['全部+阴影更新'] = time(24, true); out['CPU 提交'] = cpu();
    const ap = g.rig.s.ap; g.rig.s.ap = 0; out['无景深'] = time(); g.rig.s.ap = ap;
    out['无棋子'] = hide(W.set.group); out['无棋盘'] = hide(W.board.group); out['无微尘'] = hide(W.motes.mesh);
    const bg = W.scene.background; W.scene.background = null; out['无背景'] = time(); W.scene.background = bg;
    const all = W.scene.children.map((c) => [c, c.visible]); all.forEach(([c]) => { if (!c.isLight) c.visible = false; }); out['空场景(只剩后期)'] = time(); all.forEach(([c, v]) => (c.visible = v));
    for (const s of [2, 0]) { post.hdr.samples = s; post.hdr.dispose(); out[`MSAA ${s}`] = time(); } post.hdr.samples = 4; post.hdr.dispose();
    g.Q.k = 0.5; g.size(); out['半分辨率'] = time(); g.Q.k = 1; g.size(); out['三角形'] = renderer.info.render.triangles; return out;
  }, cue);
  console.log(cue, JSON.stringify(r));
}
await b.close();
