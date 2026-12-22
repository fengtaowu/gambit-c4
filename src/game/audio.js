// 全部声音都是现场合成的，没有音频文件。
export class Sound {
  constructor() { this.on = true; this.ctx = null; try { this.on = localStorage.getItem('c4-mute') !== '1'; } catch { /* 隐私模式下取不到存储，用默认值 */ } }
  /* 浏览器要求先有用户手势才能出声 */
  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C());
    this.out = c.createGain(); this.out.gain.value = this.on ? 0.75 : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    // 软限幅：枪声和爆炸叠在一起也不会破音
    const trim = c.createGain(); trim.gain.value = 0.6; const clip = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) cv[i] = (0.92 * Math.tanh(1.8 * (i / 512 - 1))) / Math.tanh(1.8); clip.curve = cv; clip.oversample = '2x';
    this.out.connect(comp).connect(trim).connect(clip).connect(c.destination);
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // 大厅混响：指数衰减的噪声
    const L = Math.floor(c.sampleRate * 2.1), ir = c.createBuffer(2, L, c.sampleRate);
    for (let k = 0; k < 2; k++) { const a = ir.getChannelData(k); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - t * 0.6); a[i] = lp * Math.pow(1 - t, 3.2); } }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.34; this.verb.connect(vg).connect(this.out);
    // 房间底噪
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; const g = c.createGain(); g.gain.value = 0.03; s.connect(f).connect(g).connect(this.out); s.start();
  }
  toggle() { this.on = !this.on; try { localStorage.setItem('c4-mute', this.on ? '0' : '1'); } catch { /* 同上 */ } if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.75 : 0, this.ctx.currentTime, 0.03); return this.on; }
  get live() { return this.ctx && this.on; }
  n({ t = 0, d = 0.1, f = 1000, f1, q = 1, type = 'bandpass', g = 0.3, a = 0.001, wet = 0.3 }) {
    const c = this.ctx, T = c.currentTime + 0.004 + t, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, T); if (f1) b.frequency.exponentialRampToValueAtTime(f1, T + d);
    const e = c.createGain(); e.gain.setValueAtTime(0, T); e.gain.linearRampToValueAtTime(g, T + a); e.gain.exponentialRampToValueAtTime(0.0001, T + d);
    s.connect(b).connect(e); this.route(e, wet); s.start(T, Math.random()); s.stop(T + d + 0.02);
  }
  o({ t = 0, d = 0.1, f = 440, f1, type = 'sine', g = 0.2, a = 0.001, wet = 0.2 }) {
    const c = this.ctx, T = c.currentTime + 0.004 + t, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, T); if (f1) o.frequency.exponentialRampToValueAtTime(f1, T + d);
    const e = c.createGain(); e.gain.setValueAtTime(0, T); e.gain.linearRampToValueAtTime(g, T + a); e.gain.exponentialRampToValueAtTime(0.0001, T + d); o.connect(e); this.route(e, wet); o.start(T); o.stop(T + d + 0.02);
  }
  route(e, wet) { e.connect(this.out); if (wet) { const w = this.ctx.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); } }

  place(h = 1) { if (!this.live) return; const k = 0.92 + Math.random() * 0.16; this.n({ d: 0.05, f: 1500 * k, q: 0.8, g: 0.34 * h }); this.o({ d: 0.09, f: 310 * k, f1: 190, g: 0.3 * h }); this.o({ d: 0.05, f: 880 * k, f1: 640, type: 'triangle', g: 0.12 * h }); }
  lift() { if (!this.live) return; this.n({ d: 0.1, f: 700, f1: 1500, q: 1.2, g: 0.13 }); }
  knock() { if (!this.live) return; for (let i = 0; i < 4; i++) { const t = 0.16 + i * 0.13 / (1 + i * 0.3) * (i + 0.4), g = 0.2 / (i + 1); this.o({ t, d: 0.06, f: 420 + Math.random() * 260, f1: 240, g }); this.n({ t, d: 0.03, f: 2100, g: g * 0.7 }); } }
  clock() { if (!this.live) return; this.n({ d: 0.03, f: 2600, q: 2, g: 0.2 }); this.o({ d: 0.05, f: 520, f1: 300, type: 'triangle', g: 0.16 }); this.n({ t: 0.05, d: 0.03, f: 1700, q: 2, g: 0.12 }); }
  tick(hi) { if (!this.live) return; this.n({ d: 0.026, f: hi ? 5200 : 4100, q: 3, g: 0.42, wet: 0.2 }); this.o({ d: 0.02, f: hi ? 2300 : 1800, type: 'triangle', g: 0.07, wet: 0.2 }); }
  beep(u = 0) { if (!this.live) return; this.o({ d: 0.075, f: 1480 + u * 260, type: 'square', g: 0.1, wet: 0.5 }); this.o({ d: 0.075, f: 2960 + u * 520, g: 0.07 }); }
  arm() { if (!this.live) return; [0, 0.09, 0.16].forEach((t, i) => { this.n({ t, d: 0.05, f: 2400 + i * 500, q: 4, g: 0.25 }); this.o({ t, d: 0.07, f: 640 + i * 180, f1: 420, type: 'triangle', g: 0.1 }); }); this.o({ t: 0.42, d: 0.12, f: 1480, type: 'square', g: 0.1, wet: 0.6 }); }
  defuse() { if (!this.live) return; this.n({ d: 0.04, f: 3400, q: 5, g: 0.3 }); this.o({ t: 0.1, d: 0.16, f: 990, g: 0.08, wet: 0.6 }); this.o({ t: 0.22, d: 0.34, f: 1320, g: 0.08, wet: 0.7 }); }
  slide(d = 0.8) { if (!this.live) return; this.n({ d, f: 420, f1: 760, q: 0.7, g: 0.17, a: d * 0.4 }); }
  servo(d = 0.6) { if (!this.live) return; this.n({ d, f: 900, f1: 2300, q: 7, g: 0.07, a: 0.05 }); this.n({ t: d - 0.03, d: 0.06, f: 1900, q: 3, g: 0.3 }); this.o({ t: d - 0.03, d: 0.12, f: 260, f1: 160, type: 'triangle', g: 0.18 }); }
  bolt(k) { if (!this.live) return; const f = [2100, 1500, 1800, 2500][k]; this.n({ d: 0.07, f, q: 2.6, g: 0.62 }); this.n({ t: 0.012, d: 0.11, f: f * 2.1, q: 5, g: 0.3 }); this.o({ d: 0.07, f: f * 0.22, f1: f * 0.13, type: 'triangle', g: 0.24 }); }
  laser() { if (!this.live) return; this.o({ d: 0.22, f: 2400, f1: 1500, g: 0.08, wet: 0.7 }); this.n({ d: 0.12, f: 6200, q: 5, g: 0.12 }); }
  check() { if (!this.live) return; this.o({ d: 0.5, f: 196, type: 'triangle', g: 0.18, wet: 0.7 }); this.o({ d: 0.5, f: 293.7, type: 'triangle', g: 0.12, wet: 0.7 }); this.o({ t: 0.02, d: 0.5, f: 415.3, type: 'triangle', g: 0.07, wet: 0.7 }); }
  heart() { if (!this.live) return; this.o({ d: 0.13, f: 62, f1: 42, g: 0.42, wet: 0 }); this.o({ t: 0.21, d: 0.11, f: 54, f1: 38, g: 0.28, wet: 0 }); }
  shot() { if (!this.live) return; this.n({ d: 0.09, f: 3800, q: 0.4, type: 'highpass', g: 0.55, wet: 1 }); this.n({ d: 0.5, f: 5200, f1: 130, q: 0.5, type: 'lowpass', g: 0.95, wet: 1 }); this.o({ d: 0.34, f: 150, f1: 36, g: 0.95, wet: 0.5 }); this.n({ t: 0.03, d: 1.5, f: 900, f1: 90, type: 'lowpass', g: 0.28, wet: 1 }); }
  whizz(d) { if (!this.live) return; this.n({ d, f: 480, f1: 1300, q: 4, g: 0.36, a: d * 0.7 }); this.o({ d, f: 92, f1: 138, type: 'sawtooth', g: 0.08, a: d * 0.5 }); }
  miss() { if (!this.live) return; this.n({ t: 0.1, d: 0.26, f: 3300, f1: 1100, q: 7, g: 0.6, wet: 0.8 }); }
  boom() { if (!this.live) return; this.n({ d: 0.06, f: 2600, type: 'highpass', q: 0.4, g: 0.5, wet: 1 }); this.n({ d: 2.6, f: 2600, f1: 46, q: 0.6, type: 'lowpass', g: 1.25, wet: 1 }); this.o({ d: 1.5, f: 88, f1: 24, g: 1.1, wet: 0.4 }); this.n({ t: 0.05, d: 0.9, f: 420, f1: 110, q: 0.8, g: 0.5, wet: 1 }); for (let i = 0; i < 22; i++) { const t = 0.35 + Math.random() * 1.5; this.n({ t, d: 0.03, f: 1200 + Math.random() * 3600, q: 4, g: 0.1 * (1.9 - t) }); } }
  fall() { if (!this.live) return; [0, 0.17, 0.29, 0.37].forEach((t, i) => { const g = 0.36 / (i + 1); this.n({ t, d: 0.08, f: 1900 + i * 420, q: 3, g }); this.o({ t, d: 0.3, f: 640 + i * 210, f1: 520, type: 'triangle', g: g * 0.3, wet: 0.8 }); this.o({ t, d: 0.09, f: 190, f1: 90, g: g * 0.9 }); }); }
  click() { if (!this.live) return; this.n({ d: 0.028, f: 2200, q: 1.5, g: 0.24, wet: 0.1 }); }
  sweep() { if (!this.live) return; this.n({ d: 0.8, f: 500, f1: 3600, q: 1.4, g: 0.2, a: 0.25 }); }
  end(good) { if (!this.live) return; (good ? [261.6, 329.6, 392] : [220, 261.6, 311.1]).forEach((f, i) => { this.o({ t: i * 0.13, d: 1.5, f, type: 'triangle', g: 0.09, wet: 0.9, a: 0.01 }); this.o({ t: i * 0.13, d: 0.7, f: f * 2, g: 0.03, wet: 0.9 }); }); }
}
