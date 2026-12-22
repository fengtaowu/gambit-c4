// 拼图对照：node tools/sheet.mjs 输出名 列数 图1 图2 ...（shots/ 下的文件名，.png 可省略）
import fs from 'node:fs'; import path from 'node:path'; import { chromium } from 'playwright-core';
const [out, cols, ...f] = process.argv.slice(2), W = 1600, w = Math.floor(W / +cols), tmp = path.resolve(`shots/.sheet-${process.pid}.html`);
fs.writeFileSync(tmp, `<meta charset="utf-8"><body style="margin:0;background:#222;font:12px sans-serif;color:#fff;display:flex;flex-wrap:wrap">${f.map((x) => `<figure style="margin:0;width:${w}px;position:relative"><img style="width:100%;display:block" src="${/\.\w+$/.test(x) ? x : x + '.png'}"><b style="position:absolute;left:4px;bottom:4px;background:#000a;padding:2px 5px">${x}</b></figure>`).join('')}</body>`);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
try { const p = await b.newPage({ viewport: { width: W, height: 800 } }); await p.goto('file://' + tmp); await p.screenshot({ path: `shots/${out}.png`, fullPage: true }); } finally { await b.close(); fs.rmSync(tmp, { force: true }); }
