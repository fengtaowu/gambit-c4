// 自动通关并截图。用法: node tools/play.mjs [路线...] [--size=1440x810] [--touch] [--calm] [--fast 不截图] [--tag=图名后缀]
// 用模拟时钟快进，不必真的等动画。路线: accept trap quiet flag inspect
import { chromium } from 'playwright-core';
import path from 'node:path';
const args = process.argv.slice(2), routes = args.filter((a) => !a.startsWith('--')), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [w, h] = (opt.size || '1440x810').split('x').map(Number), touch = 'touch' in opt, tag = opt.tag ? `-${opt.tag}` : '';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [];
async function run(route) {
  const cx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: 'calm' in opt ? 'reduce' : 'no-preference' }), p = await cx.newPage(), log = [];
  p.on('pageerror', (e) => errs.push(`${route} PAGEERROR ${e.message}\n${(e.stack || '').split('\n').slice(1, 4).join('\n')}`)); p.on('console', (c) => ['error', 'warning'].includes(c.type()) && !/KHR_parallel_shader/.test(c.text()) && errs.push(`${route} ${c.text().slice(0, 600)}`));
  await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 }); await p.addStyleTag({ content: '*,*::before{transition:none!important;animation:none!important}' });
  const adv = (s) => p.evaluate((s) => window.__g.adv(s), s);
  const st = () => p.evaluate(() => ({ mode: document.body.dataset.mode, btn: [...document.querySelectorAll('#acts .btn b')].map((x) => x.textContent), cap: document.querySelector('#cap').textContent, moves: window.__g.story.moves.join(' ') }));
  const lint = () => p.evaluate(() => {
    const out = [], vis = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.5; };
    const text = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
    const list = [...document.querySelectorAll('#ui>*')].filter(vis).map((e) => ({ id: e.id, r: e.id === 'hint' ? text(e) : e.getBoundingClientRect() })).filter((x) => x.r.width > 1 && x.r.height > 1);
    for (const { id, r } of list) if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`#${id} 出界 ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i].r, b = list[j].r; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`#${list[i].id} 压住 #${list[j].id}`); }
    for (const e of document.querySelectorAll('#ui button,#ui p,#ui h1,#ui h2,#moves,#timer,#cap')) if (e.closest('#ui>*') && vis(e.closest('#ui>*')) && e.clientWidth && (e.scrollWidth > e.clientWidth + 1 || (e.scrollHeight > e.clientHeight + 3 && !e.matches('#timer'))) && !e.matches('h1,h2')) out.push(`文字溢出 ${e.id || e.textContent.slice(0, 8)}`);
    return out;
  });
  const shot = async (n) => { for (const x of await lint()) errs.push(`${route} ${n} 布局：${x}`); if ('fast' in opt) return; await p.waitForTimeout(40); await p.screenshot({ path: `shots/${route}${tag}-${n}.png` }); };
  /* 快进到下一次需要玩家操作；marks: {秒: 截图名} */
  const until = async (marks = {}, max = 30) => { let t = 0; const M = Object.entries(marks).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]); for (;;) { const s = await st(); if (!M.length && t > 0 && (s.btn.length || ['scope', 'end'].includes(s.mode))) return s; if (t > max) throw new Error(`${route}: 卡住了 ${JSON.stringify(s)}`); const d = M.length ? Math.max(0.02, M[0][0] - t) : 0.25; await adv(d); t += d; if (M.length && t >= M[0][0] - 1e-6) await shot(M.shift()[1]); } };
  const press = async (k) => { await p.keyboard.press(k); };
  const hold = async (k) => { await p.keyboard.down(k); await p.waitForFunction(() => !document.querySelector('#acts .btn'), null, { timeout: 4000 }); await p.keyboard.up(k); };
  await p.evaluate(() => window.__g.halt()); await adv(0.6);
  if (route === 'inspect') {
    await shot('0'); await press('f'); await adv(1.6); await shot('1-home');
    for (const [i, n] of ['车', '马', '后', '兵'].entries()) { await p.click(`#p-tabs button:has-text("${n}")`); await adv(1.3); await shot(`2-${'rnqp'[i]}`); }
    await p.click('#p-tabs button:has-text("兵")'); await adv(1.2);
    for (const [i, n] of ['黑后', '复盘', '读秒'].entries()) { await p.click(`#p-sw button:has-text("${n}")`); await adv(1.2); await shot(`3-${i}`); }
    await p.click('#p-sw button:has-text("白后")'); await adv(1.2); await p.fill('#p-wear', '85'); await adv(0.1); await shot('4-worn'); await p.fill('#p-wear', '3'); await press('e'); await adv(0.42); await shot('5-bolt'); await adv(1.5); await press('f'); await adv(1.5); log.push(JSON.stringify(await st()));
  } else {
    if (route === 'accept') await shot('00-intro');
    await press('Space'); let s = await until(route === 'accept' ? { 2.4: '01-play' } : {}); await press('Space'); s = await until(); await press('Space'); s = await until(route === 'accept' ? { 1.4: '02-land', 2.6: '03-armed' } : {}); await adv(1.5); await shot('04-fork1'); log.push(s.cap);
    if (route === 'accept') {
      await press('1'); await until({ 0.62: '05-take', 1.7: '06-stepped' }); await press('Space'); await until({ 0.9: '07-slide', 3.4: '08-check', 6.2: '09-block' }); await adv(0.6); await shot('10-aim'); await press('Space'); await until(); await adv(1.2); await p.mouse.move(w / 2 + 6, h / 2 + 4); await adv(1.2); await shot('11-scope');
      await p.mouse.move(w * 0.8, h * 0.4); await adv(1); await p.mouse.click(w * 0.8, h * 0.4); await adv(0.3); log.push('miss: ' + (await p.textContent('#hint'))); await adv(1.4); await p.mouse.move(w / 2, h / 2); await adv(1.2); await p.mouse.click(w / 2, h / 2);
      s = await until({ 0.16: '12-fire', 0.95: '13-bullet', 1.72: '14-hit', 2.0: '15-boom', 2.7: '16-boom2', 4.6: '17-after' }); await adv(2.4); await shot('18-end');
    } else if (route === 'flag') { s = await until({ 39.2: '05-flag', 40.4: '06-boom' }, 60); await adv(2.4); await shot('07-end'); await press('Space'); s = await until(); log.push('retry → ' + s.btn.join('/')); }
    else {
      await hold('2'); s = await until(route === 'trap' ? { 1.8: '05-defuse' } : {}); await press('Space'); s = await until(); await press('Space'); s = await until(route === 'trap' ? { 2.6: '06-pin' } : {}); await press('Space'); s = await until(); await adv(1.2); await shot('07-fork2'); log.push(s.cap);
      if (route === 'quiet') { await press('2'); s = await until(); await adv(2.4); await shot('08-end'); }
      else { await press('1'); s = await until(); await shot('08-jump'); await press('Space'); s = await until({ 1.1: '09-d8', 4.6: '10-b4' }); await adv(0.4); await press('Space'); s = await until({ 2.9: '11-fall' }); await adv(0.5); await shot('12-lost'); await press('Space'); s = await until(); await adv(2.4); await shot('13-end'); await press('Space'); s = await until(); log.push('retry → ' + s.btn.join('/') + ' | ' + s.moves); }
    }
    s = await st(); log.push(`${s.mode}: ${await p.textContent('#e-no')} ${await p.textContent('#e-name')} | ${s.moves}`);
  }
  await cx.close(); return `【${route}】\n  ` + log.join('\n  ');
}
const t0 = Date.now(); const R = await Promise.allSettled((routes.length ? routes : ['accept', 'trap', 'quiet', 'flag', 'inspect']).map(run)); await b.close();
R.forEach((r) => console.log(r.status === 'fulfilled' ? r.value : 'FAIL ' + String(r.reason).split('\n').slice(0, 6).join('\n'))); console.log(errs.length ? '--- 报错\n' + [...new Set(errs)].join('\n') : '无报错', `${((Date.now() - t0) / 1000).toFixed(0)}s`);
