// 「雷吉娜 R-64」：一把由六种棋子拼成的狙击步枪，原创造型。
// 立起来就是棋盘上的「后」：枪托是棋子底座，枪口是后冠。
// 局部坐标 RU：x 朝枪口，y 向上，z 向右；膛线轴在 y=0,z=0，底座在 x=0。
import * as THREE from 'three';
import { profile, lathe, extrude, rbox, roundPoly, roundRect, sector, cyl, tube, xf, merge } from '../gfx/geo.js';
import { mesh, smax } from '../gfx/sdf.js';
import { horseSDF } from './shapes.js';

const D = Math.PI / 180;
export const LENGTH = 11.62;
export const SCALE = 0.222; // RU → 棋盘单位
const AX = [0, 0, -Math.PI / 2]; // 车削件（沿 y）转到沿 x

const alongX = (g, x = 0, y = 0, z = 0) => xf(g, { p: [x, y, z], r: AX });

/* 一发子弹 = 一个拉长的兵 */
export const roundGeometry = (seg = 24) => lathe(profile([
  ['M', 0, 0], ['L', 0.1, 0, 0.008], ['L', 0.1, 0.03, 0.008], ['L', 0.078, 0.036], ['L', 0.078, 0.052], ['L', 0.096, 0.068, 0.006], ['L', 0.088, 0.3, 0.02],
  ['C', 0.084, 0.36, 0.042, 0.36, 0.04, 0.42, 6], ['L', 0.04, 0.45], ['L', 0.068, 0.455, 0.006], ['L', 0.068, 0.475, 0.006], ['L', 0.038, 0.48], ['S', 0, 0.55, 0.07, -58, 90, 9],
]), seg);

function parts() {
  const lac = [], steel = [], brass = [], rubber = [], felt = [], shot = [], bolt = [], boltKnob = [], glass = [], inner = [];

  /* 枪托：后的裙摆 */
  felt.push(alongX(lathe(profile([['M', 0, 0], ['L', 0.7, 0, 0.02], ['L', 0.71, 0.09], ['L', 0, 0.09]]), 72)));
  lac.push(alongX(lathe(profile([
    ['M', 0.5, 0.08], ['L', 0.73, 0.08, 0.02], ['L', 0.76, 0.13, 0.03], ['L', 0.76, 0.24, 0.04], ['L', 0.64, 0.27, 0.02], ['L', 0.64, 0.34, 0.02], ['L', 0.73, 0.42, 0.03],
    ['L', 0.7, 0.55, 0.04], ['C', 0.61, 0.92, 0.35, 0.95, 0.295, 1.9, 24], ['L', 0.29, 2.3, 0.02],
  ]), 72)));
  brass.push(alongX(lathe(profile([
    ['M', 0.28, 2.28], ['L', 0.4, 2.29, 0.02], ['L', 0.43, 2.34, 0.02], ['L', 0.4, 2.4, 0.02], ['L', 0.335, 2.42, 0.012], ['L', 0.335, 2.47, 0.012],
    ['L', 0.46, 2.49, 0.02], ['L', 0.48, 2.54, 0.02], ['L', 0.46, 2.6, 0.02], ['L', 0.28, 2.62],
  ]), 64)));

  /* 托腮板，两根小柱撑起 */
  lac.push(xf(extrude(roundPoly([[0.92, 0.7, 0.07], [2.5, 0.7, 0.07], [2.62, 0.8, 0.06], [2.52, 0.96, 0.1], [1.15, 0.96, 0.16], [0.88, 0.84, 0.06]]), 0.46, { bevel: 0.055, bevelSeg: 3 })));
  const post = lathe(profile([['M', 0, 0], ['L', 0.1, 0, 0.01], ['L', 0.1, 0.04, 0.01], ['L', 0.05, 0.06, 0.01], ['L', 0.05, 0.3, 0.01], ['L', 0.1, 0.33, 0.01], ['L', 0.1, 0.4], ['L', 0, 0.4]]), 24);
  steel.push(xf(post, { p: [1.42, 0.36, 0], s: [1, 0.95, 1] }), xf(post, { p: [2.18, 0.3, 0], s: [1, 1.1, 1] }));

  /* 机匣 */
  const rec = roundPoly([
    [2.56, -0.34, 0.14], [2.56, 0.33, 0.1], [5.86, 0.33, 0.1], [6.06, 0.16, 0.1], [6.06, -0.34, 0.12], [2.7, -0.4, 0.12],
  ]);
  const low = roundPoly([
    [2.74, -0.2, 0.05], [3.46, -0.14, 0.08], [5.02, -0.14, 0.08], [5.3, -0.26, 0.08], [6.02, -0.26, 0.05], [6.0, -0.42, 0.06], [5.8, -0.5, 0.05],
    [4.64, -0.5, 0.05], [4.5, -0.42, 0.05], [3.9, -0.42, 0.05], [3.62, -0.5, 0.06], [2.9, -0.5, 0.08],
  ]);
  const port = roundRect(4.14, 0.0, 5.3, 0.22, 0.05); // 抛壳窗（仅右侧可见的凹槽，用独立深色件表现）
  lac.push(extrude(rec, 0.62, { bevel: 0.07, bevelSeg: 3, curve: 8 }));
  steel.push(extrude(low, 0.68, { bevel: 0.03, bevelSeg: 2, curve: 8 }));
  inner.push(xf(extrude(port, 0.03, { bevel: 0.006 }), { p: [0, 0, 0.3] }));
  // 侧面压筋
  for (const s of [1, -1]) {
    steel.push(xf(extrude(roundRect(5.5, -0.16, 5.84, 0.18, 0.05), 0.03, { bevel: 0.01 }), { p: [0, 0, s * 0.31] }));
    for (let i = 0; i < 3; i++) inner.push(xf(rbox(0.2, 0.022, 0.012, 0.005, 1), { p: [5.67, -0.06 + i * 0.07, s * 0.328], r: [0, 0, 0] }));
    brass.push(xf(cyl(0.05, 0.05, 0.03, 20, { bevel: 0.008 }), { p: [3.0, -0.33, s * 0.338], r: [s * Math.PI / 2, 0, 0] }));
    brass.push(xf(cyl(0.05, 0.05, 0.03, 20, { bevel: 0.008 }), { p: [4.72, -0.32, s * 0.338], r: [s * Math.PI / 2, 0, 0] }));
  }

  /* 导轨 */
  const rail = new THREE.Shape();
  rail.moveTo(2.95, 0.31); rail.lineTo(2.95, 0.42);
  for (let i = 0; i < 15; i++) {
    const x = 2.95 + i * 0.205;
    rail.lineTo(x, 0.47); rail.lineTo(x + 0.115, 0.47); rail.lineTo(x + 0.115, 0.42); rail.lineTo(x + 0.205, 0.42);
  }
  rail.lineTo(6.02, 0.31); rail.closePath();
  steel.push(extrude(rail, 0.32, { bevel: 0.012, bevelSeg: 1 }));

  /* 握把：马 */
  const S = 1.5;
  const hs = mesh((x, y, z) => smax(horseSDF(x, y, z), 0.285 - y, 0.01), [-0.34, 0.25, -0.26], [0.46, 1.25, 0.26], 0.0135, { edgeScale: 0.012 });
  lac.push(xf(hs, { p: [3.18, -2.12, 0], s: [S, S, S * 0.98] }));
  brass.push(xf(lathe(profile([
    ['M', 0, 0.02], ['L', 0.36, 0.02, 0.02], ['L', 0.39, 0.05, 0.02], ['L', 0.39, 0.12, 0.03], ['L', 0.32, 0.14, 0.01], ['L', 0.32, 0.18, 0.01], ['L', 0.36, 0.22, 0.02], ['L', 0.33, 0.3, 0.02], ['L', 0, 0.32],
  ]), 48), { p: [3.17, -1.98, 0], s: [1, 1, 0.86] }));
  // 马头与机匣之间的过渡块
  lac.push(xf(extrude(roundPoly([[2.9, -0.4, 0.08], [3.62, -0.4, 0.08], [3.5, -0.7, 0.1], [3.0, -0.7, 0.1]]), 0.4, { bevel: 0.05 })));

  /* 扳机与护圈 */
  steel.push(tube(new THREE.CatmullRomCurve3([
    [3.66, -0.92], [3.86, -1.02], [4.2, -1.03], [4.5, -0.9], [4.62, -0.66], [4.64, -0.42],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0))), 40, 0.045, 10));
  brass.push(tube(new THREE.CatmullRomCurve3([[4.2, -0.36], [4.17, -0.52], [4.12, -0.66], [4.16, -0.8]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 18, 0.04, 10));

  /* 弹匣：镂空的框，里面一摞兵 */
  const mag = roundPoly([[4.76, -0.44, 0.04], [5.74, -0.44, 0.04], [5.82, -1.42, 0.1], [4.86, -1.42, 0.1]]);
  const win = new THREE.Path();
  const w = [[4.93, -0.58], [5.62, -0.58], [5.68, -1.26], [5.0, -1.26]];
  win.moveTo(...w[0]); win.lineTo(...w[3]); win.lineTo(...w[2]); win.lineTo(...w[1]); win.closePath();
  mag.holes.push(win);
  steel.push(extrude(mag, 0.4, { bevel: 0.024, bevelSeg: 2 }));
  steel.push(xf(rbox(1.06, 0.1, 0.46, 0.035, 3), { p: [5.345, -1.45, 0] }));
  for (let i = 0; i < 4; i++) shot.push(alongX(roundGeometry(18), 4.965 + i * 0.017, -0.68 - i * 0.163, (i % 2 ? 1 : -1) * 0.05));

  /* 枪机：拉机柄末端是一个兵 */
  bolt.push(alongX(cyl(0.15, 0.15, 2.5, 32), 2.74, 0.1, 0.15));
  for (let i = 0; i < 3; i++) bolt.push(alongX(lathe(profile([['M', 0.14, 0], ['L', 0.165, 0, 0.006], ['L', 0.165, 0.05, 0.006], ['L', 0.14, 0.05]]), 32), 4.3 + i * 0.12, 0.1, 0.15));
  const h0 = new THREE.Vector3(3.96, 0.1, 0.22), hm = new THREE.Vector3(3.93, 0.09, 0.5), h1 = new THREE.Vector3(3.7, -0.04, 0.95);
  bolt.push(tube(new THREE.CatmullRomCurve3([h0, hm, h1]), 20, 0.058, 12));
  const dir = h1.clone().sub(hm).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const knob = lathe(profile([
    ['M', 0, -0.06], ['L', 0.075, -0.06, 0.01], ['L', 0.085, 0.02, 0.02], ['L', 0.15, 0.04, 0.015], ['L', 0.15, 0.075, 0.015], ['L', 0.085, 0.09, 0.01], ['S', 0, 0.235, 0.165, -58, 90, 18],
  ]), 40);
  knob.applyQuaternion(q).translate(h1.x, h1.y, h1.z);
  boltKnob.push(knob);

  /* 护木：八棱，每面八道斜槽，共 64 道（象的那一刀） */
  const X0 = 6.1, X1 = 9.02, ap = 0.4, side = 2 * ap * Math.tan(22.5 * D);
  const hs2 = side / 2 - 0.004;
  const panel = new THREE.Shape();
  panel.moveTo(X0, -hs2); panel.lineTo(X1, -hs2); panel.lineTo(X1, hs2); panel.lineTo(X0, hs2); panel.closePath();
  const pitch = (X1 - X0) / 8;
  for (let i = 0; i < 8; i++) {
    const cx = X0 + pitch * (i + 0.5), hl = 0.105, hw = 0.034, a = 45 * D, H = new THREE.Path();
    const pt = (u, v) => [cx + u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
    H.moveTo(...pt(-hl, -hw));
    H.absarc(...pt(-hl, 0), hw, a - Math.PI / 2, a - Math.PI * 1.5, true);
    H.lineTo(...pt(hl, hw));
    H.absarc(...pt(hl, 0), hw, a + Math.PI / 2, a - Math.PI / 2, true);
    H.closePath();
    panel.holes.push(H);
  }
  const pg = extrude(panel, 0.07, { bevel: 0.014, bevelSeg: 1, curve: 5 });
  for (let i = 0; i < 8; i++) lac.push(xf(xf(pg, { p: [0, 0, ap - 0.035] }), { r: [i * 45 * D, 0, 0] }));
  const collar = (x, r = 0.47, w = 0.12) => alongX(lathe(profile([['M', 0.18, 0], ['L', r - 0.03, 0, 0.012], ['L', r, w * 0.3, 0.02], ['L', r, w * 0.7, 0.02], ['L', r - 0.03, w, 0.012], ['L', 0.18, w]]), 64), x);
  brass.push(collar(5.98, 0.46, 0.13), collar(9.0, 0.45, 0.12));

  /* 枪管与后冠枪口 */
  steel.push(alongX(lathe(profile([
    ['M', 0, 5.6], ['L', 0.205, 5.6], ['L', 0.2, 9.1, 0.02], ['L', 0.165, 9.3, 0.05], ['L', 0.15, 9.72, 0.02], ['L', 0.15, 9.74, 0.01], ['S', 0.06, 9.86, 0.15, -52, 52, 10], ['L', 0.145, 9.98, 0.01], ['L', 0.14, 10.56],
  ]), 40)));
  brass.push(alongX(lathe(profile([
    ['M', 0.12, 10.44], ['L', 0.25, 10.45, 0.02], ['L', 0.285, 10.49, 0.02], ['L', 0.25, 10.55, 0.02], ['L', 0.185, 10.57, 0.012], ['L', 0.185, 10.6, 0.012],
    ['L', 0.32, 10.62, 0.02], ['L', 0.34, 10.66, 0.02], ['L', 0.32, 10.71, 0.02], ['L', 0.2, 10.73, 0.012],
  ]), 64)));
  // 冠：八个尖。用按角度起伏的车削面，内外壁是同一条轮廓。
  const cr = profile([
    ['M', 0.2, 10.72], ['C', 0.21, 10.95, 0.29, 11.05, 0.375, 11.22, 10], ['C', 0.42, 11.32, 0.455, 11.44, 0.462, 11.6, 8],
    ['L', 0.43, 11.62, 0.012], ['L', 0.4, 11.58, 0.012], ['C', 0.385, 11.42, 0.33, 11.26, 0.25, 11.16, 10], ['L', 0.1, 11.1, 0.02], ['L', 0.085, 11.12, 0.01], ['L', 0.085, 10.8],
  ]);
  brass.push(alongX(lathe(cr, 96, {
    mod: (th, r, y) => {
      const p = Math.abs(((th / (Math.PI * 2)) * 8 + 100) % 1 - 0.5) * 2; // 0=尖 1=谷
      const k = Math.max(0, (y - 11.12) / 0.5);
      const dip = Math.pow(p, 1.25) * 0.2;
      return [r + k * (0.012 - p * 0.02), y - dip * k];
    },
  })));
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * 45 * D;
    brass.push(xf(new THREE.SphereGeometry(0.044, 10, 8), { p: [11.635, Math.cos(a) * 0.452, Math.sin(a) * 0.452] }));
  }
  inner.push(alongX(cyl(0.083, 0.083, 0.5, 20), 10.58));

  /* 瞄准镜 */
  const Y = 1.12;
  steel.push(alongX(lathe(profile([
    ['M', 0.2, 2.72], ['L', 0.27, 2.72, 0.02], ['L', 0.29, 2.78, 0.02], ['L', 0.29, 3.36, 0.03], ['L', 0.27, 3.42, 0.02], ['L', 0.25, 3.62, 0.03], ['L', 0.165, 3.86, 0.05], ['L', 0.165, 5.86, 0.05],
    ['L', 0.3, 6.42, 0.06], ['L', 0.33, 6.6, 0.04], ['L', 0.33, 6.98, 0.012], ['L', 0.29, 6.99], ['L', 0.28, 6.9], ['L', 0, 6.86],
  ]), 56), 0, Y));
  rubber.push(alongX(lathe(profile([
    ['M', 0.2, 2.6], ['L', 0.29, 2.6, 0.03], ['L', 0.315, 2.68, 0.02], ['L', 0.315, 2.82, 0.02], ['L', 0.29, 2.84], ['L', 0.21, 2.82], ['L', 0.2, 2.6],
  ]), 48), 0, Y));
  // 倍率环防滑齿
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rubber.push(xf(rbox(0.2, 0.028, 0.04, 0.01, 1), { p: [3.1, Y + Math.cos(a) * 0.293, Math.sin(a) * 0.293], r: [a, 0, 0] })); }
  // 遮光罩：车
  brass.push(alongX(lathe(profile([['M', 0.31, 6.86], ['L', 0.37, 6.87, 0.015], ['L', 0.39, 6.91, 0.015], ['L', 0.37, 6.96, 0.015], ['L', 0.31, 6.97]]), 56), 0, Y));
  lac.push(alongX(lathe(profile([
    ['M', 0.31, 6.96], ['L', 0.345, 6.98, 0.01], ['C', 0.35, 7.1, 0.39, 7.12, 0.4, 7.2, 6], ['L', 0.4, 7.5, 0.01], ['L', 0.335, 7.5, 0.01], ['L', 0.32, 6.98],
  ]), 56), 0, Y));
  for (let i = 0; i < 6; i++) lac.push(alongX(sector(0.335, 0.4, (i * 60 + 12) * D, (i * 60 + 48) * D, 7.48, 7.68, 0.014), 0, Y));
  glass.push(alongX(lathe(profile([['M', 0.315, 7.03], ['C', 0.22, 7.09, 0.1, 7.11, 0, 7.115, 10]]), 48), 0, Y));
  glass.push(xf(alongX(lathe(profile([['M', 0.205, 0], ['C', 0.14, 0.03, 0.06, 0.04, 0, 0.042, 8]]), 40)), { r: [0, Math.PI, 0], p: [2.76, Y, 0] }));
  // 调节塔与高低旋钮：王的准星冠
  steel.push(xf(rbox(0.5, 0.42, 0.42, 0.07, 4), { p: [4.86, Y, 0] }));
  const drum = lathe(profile([['M', 0.12, 0], ['L', 0.16, 0, 0.01], ['L', 0.16, 0.05, 0.01], ['L', 0.14, 0.065, 0.006], ['L', 0.14, 0.085, 0.006], ['L', 0.172, 0.1, 0.012], ['L', 0.172, 0.25, 0.018], ['L', 0.1, 0.28, 0.02], ['L', 0, 0.285]]), 40);
  brass.push(xf(drum, { p: [4.86, Y + 0.2, 0] }));
  brass.push(xf(drum, { p: [4.86, Y, -0.2], r: [-Math.PI / 2, 0, 0], s: [0.9, 0.8, 0.9] }));
  const ring = new THREE.Shape(); ring.absarc(0, 0, 0.115, 0, Math.PI * 2);
  const rh = new THREE.Path(); rh.absarc(0, 0, 0.08, 0, Math.PI * 2, true); ring.holes.push(rh);
  brass.push(xf(extrude(ring, 0.05, { bevel: 0.01, curve: 24 }), { p: [4.86, Y + 0.585, 0] }));
  for (let i = 0; i < 4; i++) brass.push(xf(rbox(0.1, 0.026, 0.036, 0.008, 2), { p: [4.86 + Math.cos(i * 90 * D) * 0.115, Y + 0.585 + Math.sin(i * 90 * D) * 0.115, 0], r: [0, 0, i * 90 * D] }));
  // 镜环与镜座
  for (const x of [4.2, 5.55]) {
    steel.push(alongX(lathe(profile([['M', 0.16, 0], ['L', 0.225, 0, 0.012], ['L', 0.225, 0.2, 0.012], ['L', 0.16, 0.2]]), 40), x - 0.1, Y));
    steel.push(extrude(roundPoly([[x - 0.17, 0.44, 0.03], [x + 0.17, 0.44, 0.03], [x + 0.1, 0.68, 0.06], [x + 0.1, 0.98, 0.03], [x - 0.1, 0.98, 0.03], [x - 0.1, 0.68, 0.06]]), 0.3, { bevel: 0.02 }));
    for (const s of [1, -1]) brass.push(xf(cyl(0.035, 0.035, 0.03, 12, { bevel: 0.006 }), { p: [x, 0.56, s * 0.15], r: [s * Math.PI / 2, 0, 0] }));
  }
  return { lac, steel, brass, rubber, felt, shot, glass, inner, bolt, boltKnob };
}

let _geo;
export function rifleGeometry() {
  if (_geo) return _geo;
  const p = parts();
  _geo = {};
  for (const k in p) _geo[k] = merge(p[k]);
  return _geo;
}

/* 六个可点的部位。at 为 RU 坐标，view 为检视时的机位。 */
export const HOTSPOTS = [
  { id: 'q', name: '后', part: '枪口', at: [11.25, 0.1, 0], text: '做成后冠，八个尖。中间没有珠子，那个位置留给弹道。', view: { az: 38, pol: 72, dist: 1.5 } },
  { id: 'r', name: '车', part: '遮光罩', at: [7.4, 1.12, 0.2], text: '套在物镜前面的一圈城垛，挡住侧面来的光。', view: { az: 46, pol: 70, dist: 1.35 } },
  { id: 'b', name: '象', part: '护木', at: [7.55, 0, 0.3], text: '八个面，每面斜切八刀，一共 64 道槽。', view: { az: 14, pol: 78, dist: 1.6 } },
  { id: 'n', name: '马', part: '握把', at: [3.25, -1.2, 0.2], text: '手握住的是马颈，鬃毛刻成了防滑纹。', view: { az: -16, pol: 86, dist: 1.35 } },
  { id: 'k', name: '王', part: '高低旋钮', at: [4.86, 1.6, 0], text: '王冠是一枚准星，拧它来校正高低。', view: { az: 24, pol: 60, dist: 1.2 } },
  { id: 'p', name: '兵', part: '子弹', at: [5.3, -0.95, 0.2], text: '弹匣里压的是兵，拉机柄也是兵。弃兵，就是打出去一发。', view: { az: 10, pol: 84, dist: 1.3 } },
];
