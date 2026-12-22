// 取景试拍。node tools/shot.mjs '操作序列' '{"图名":{机位}或"机位名",...}' [宽x高x缩放] [--touch] [--js=拍前执行的代码]
//   操作序列用空格分开：按键名（Space 1 2 f）、秒数（快进）、u（快进到下一次要玩家操作）、hold2（按住 2 直到生效）
//   图名以 .jpg 结尾时按路径直接存（README 的预览图就是这样拍的）
//   例：node tools/shot.mjs 'Space u Space u Space u 1 u Space 3.4' '{"s-a":{"p":[-7,3,4],"l":[-1,1,-2],"fov":34}}'
import { chromium } from 'playwright-core'; import path from 'node:path';
const argv = process.argv.slice(2), flags = argv.filter((a) => a.startsWith('--')), [seq, spec, size = '1440x810x1'] = argv.filter((a) => !a.startsWith('--'));
const [w, h, dpr = 1] = size.split('x').map(Number), touch = flags.includes('--touch'), js = flags.find((f) => f.startsWith('--js='))?.slice(5);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (c) => c.type() === 'error' && console.log(c.text().slice(0, 900)));
  await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 }); await p.evaluate(() => window.__g.halt());
  const adv = (s) => p.evaluate((s) => window.__g.adv(s), s); await adv(0.5);
  for (const k of seq.split(' ').filter(Boolean)) {
    if (k === 'u') { let t = 0; do { await adv(0.25); t += 0.25; } while (t < 40 && !(await p.evaluate(() => document.querySelector('#acts .btn') || ['scope', 'end'].includes(document.body.dataset.mode)))); }
    else if (/^[\d.]+$/.test(k) && k !== '1' && k !== '2') await adv(+k);
    else if (k.startsWith('hold')) { await p.keyboard.down(k.slice(4)); await p.waitForTimeout(1300); await p.keyboard.up(k.slice(4)); } else await p.keyboard.press(k);
  }
  if (js) await p.evaluate(js);
  for (const [n, c] of Object.entries(JSON.parse(spec))) {
    if (c) await p.evaluate((c) => { const g = window.__g; (g.look.on ? g.look.rig : g.rig).cut(typeof c === 'string' ? g.CUES[c] : c); }, c);
    await adv(0.02); await p.waitForTimeout(400); await p.screenshot(/\.jpg$/.test(n) ? { path: n, type: 'jpeg', quality: 86 } : { path: `shots/${n}.png` });
  }
} finally { await b.close(); }
