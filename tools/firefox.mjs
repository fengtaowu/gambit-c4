// 用系统的 Firefox 跑一遍：页面自己按剧本操作，把截图和报错传回这个本地小服务。node tools/firefox.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const drive = () => (async () => {
  const errs = [], push = (k) => (...a) => /KHR_parallel_shader/.test(a[0]) || errs.push(`${k} ${a.map(String).join(' ').slice(0, 400)}`), sleep = (ms) => new Promise((r) => setTimeout(r, ms)); addEventListener('error', (e) => push('error')(e.message)); addEventListener('unhandledrejection', (e) => push('reject')(e.reason?.stack || e.reason)); console.error = push('console.error'); console.warn = push('console.warn');
  const log = []; const t0 = performance.now();
  try {
    while (!window.__g) { if (performance.now() - t0 > 40000) throw new Error('没有启动：' + document.querySelector('#load').textContent); await sleep(40); }
    log.push('启动 ' + Math.round(performance.now() - t0) + ' ms'); const g = window.__g, gl = g.renderer.getContext(), di = gl.getExtension('WEBGL_debug_renderer_info'); log.push('显卡 ' + gl.getParameter(di ? di.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); const fps = async () => { let c = 0, on = true; const t = performance.now(), f = () => { c++; on && requestAnimationFrame(f); }; requestAnimationFrame(f); await sleep(2500); on = false; return `${((c * 1000) / (performance.now() - t)).toFixed(0)} 帧，清晰度 ${g.Q.k.toFixed(2)}`; }; await sleep(1500); log.push('首屏实时 ' + (await fps()) + `，画布 ${document.querySelector('#stage').width}×${document.querySelector('#stage').height}`); g.halt();
    const key = (key, type = 'keydown') => document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })), mode = () => document.body.dataset.mode;
    const shot = async (n) => { g.render(); const u = document.querySelector('#stage').toDataURL('image/jpeg', 0.9); await fetch('/shot?' + n, { method: 'POST', body: u }); };
    const until = async () => { for (let t = 0; t < 60; t += 0.25) { await g.adv(0.25); if (document.querySelector('#acts .btn') || ['scope', 'end'].includes(mode())) return; } throw new Error('卡住 ' + mode() + ' ' + document.querySelector('#cap').textContent); };
    await g.adv(0.6); await shot('intro'); key(' '); await until(); key(' '); await until(); key(' '); await until(); await g.adv(1.4); await shot('fork1'); key('1'); await until(); await g.adv(1); key(' '); await g.adv(3.6); await shot('check'); await until(); key(' '); await until(); await g.adv(1); await shot('scope'); key('Enter'); await g.adv(2.2); await shot('boom'); await until(); await g.adv(2.4); await shot('endA'); log.push(document.querySelector('#e-name').textContent + ' ' + g.story.moves.join(' '));
    key(' '); await until(); await g.adv(0.5); key('2'); await sleep(1500); key('2', 'keyup'); await until(); for (let i = 0; i < 3; i++) { key(' '); await until(); } key('1'); await until(); for (let i = 0; i < 3; i++) { key(' '); await until(); } await g.adv(2); await shot('endB'); log.push(document.querySelector('#e-name').textContent + ' ' + g.story.moves.join(' '));
    key('f'); await g.adv(1.8); await shot('inspect'); document.querySelectorAll('#p-sw button')[3].click(); await g.adv(1.2); await shot('clock'); log.push('检视 ' + mode());
  } catch (e) { errs.push('中断 ' + (e.stack || e)); }
  await fetch('/done', { method: 'POST', body: JSON.stringify({ log, errs, ms: Math.round(performance.now() - t0) }) });
})();
const dir = fs.mkdtempSync(path.resolve('shots/ffprofile-')); let ff; // snap 版的 Firefox 看不到 /tmp，临时配置放在项目里，结束时删掉
const srv = http.createServer((q, r) => {
  if (q.method === 'GET') { if (q.url !== '/') { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync('shots/dev.html', 'utf8').replace('<div id="scope"', () => `<script>(${drive})()</script><div id="scope"`)); return; }
  const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => { const s = Buffer.concat(c).toString(); r.end('ok'); if (q.url.startsWith('/shot?')) fs.writeFileSync(`shots/ff-${q.url.slice(6)}.jpg`, Buffer.from(s.split(',')[1], 'base64')); else { const o = JSON.parse(s); console.log(o.log.join('\n')); console.log(o.errs.length ? '--- 报错\n' + [...new Set(o.errs)].join('\n') : '无报错', `${(o.ms / 1000).toFixed(0)}s`); end(o.errs.length ? 1 : 0); } });
});
const end = (code) => { ff?.kill(); srv.close(); srv.closeAllConnections?.(); setTimeout(() => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(code); }, 600); };
srv.listen(0, '127.0.0.1', () => { ff = spawn('/usr/bin/firefox', ['--headless', '--no-remote', '--profile', dir, '--width', '1280', '--height', '720', `http://127.0.0.1:${srv.address().port}/`], { stdio: 'ignore' }); ff.on('exit', (c) => c && console.log('firefox 退出', c)); });
setTimeout(() => { console.log('超时'); end(2); }, 75000);
