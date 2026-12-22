// 声音自检：每个音效单独离线渲染，看峰值、响度、长度、频谱重心。node tools/audio.mjs
import { chromium } from 'playwright-core'; import path from 'node:path';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 400, height: 300 } }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('file://' + path.resolve('shots/dev.html')); await p.waitForFunction('window.__g', null, { timeout: 45000 });
const rows = await p.evaluate(async () => {
  const g = window.__g; g.halt(); const Sound = g.snd.constructor, SR = 44100, out = [];
  const list = { 静场: null, place: [1], lift: [], knock: [], clock: [], tick: [1], beep0: ['beep', 0], beep1: ['beep', 1], arm: [], defuse: [], slide: [0.8], servo: [0.7], bolt0: ['bolt', 0], bolt1: ['bolt', 1], bolt2: ['bolt', 2], bolt3: ['bolt', 3], laser: [], check: [], heart: [], shot: [], whizz: [1.75], miss: [], boom: [], fall: [], click: [], sweep: [], endGood: ['end', true], endBad: ['end', false], '枪+爆炸': 'mix' };
  const real = window.AudioContext;
  await Promise.all(Object.entries(list).map(async ([name, a]) => {
    const ctx = new OfflineAudioContext(2, SR * 4, SR); window.AudioContext = function () { return ctx; }; const s = new Sound(); s.on = true; s.unlock(); window.AudioContext = real;
    // 压缩器启动后要约 0.2 秒才稳定，0.4 秒时再触发，才是实际游玩中的响度
    ctx.suspend(0.4).then(() => { if (a === 'mix') { s.shot(); s.boom(); s.beep(1); } else if (a) { const m = typeof a[0] === 'string' ? a.shift() : name; s[m](...a); } ctx.resume(); });
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1); let pk = 0, over = 0, last = 0, bad = 0; for (let i = (SR * 0.4) | 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (!(v >= 0)) bad++; if (v > pk) pk = v; if (v > 1) over++; if (v > 0.01) last = i; }
    // 最响 50ms 的响度
    let loud = 0; const W = 2205; for (let i = (SR * 0.4) | 0; i + W < L.length; i += W / 5) { let e = 0; for (let k = i; k < i + W; k++) e += L[k] * L[k]; loud = Math.max(loud, Math.sqrt(e / W)); }
    // 频谱重心（过零率估计足够了）
    let z = 0, n = 0; for (let i = (SR * 0.4) | 0; i < last; i++) { if (Math.abs(L[i]) > pk * 0.05) { n++; if (L[i] * L[i - 1] < 0) z++; } }
    out.push({ name, 峰值dB: +(20 * Math.log10(pk + 1e-9)).toFixed(1), 响度dB: +(20 * Math.log10(loud + 1e-9)).toFixed(1), 时长s: +Math.max(0, last / SR - 0.4).toFixed(2), 约Hz: Math.round((z / Math.max(1, n)) * SR / 2), 削波点: over, 坏值: bad });
  }));
  return Object.keys(list).map((k) => out.find((o) => o.name === k));
});
console.log(rows.map((r) => `${r.name.padEnd(9)} 峰值 ${String(r.峰值dB).padStart(6)}  响度 ${String(r.响度dB).padStart(6)}  ${r.时长s}s  ~${r.约Hz}Hz${r.削波点 ? `  削波 ${r.削波点}` : ''}${r.坏值 ? `  坏值 ${r.坏值}` : ''}`).join('\n')); await b.close();
