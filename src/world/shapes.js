// 棋子造型。共同特征：底座是一枚弹壳的底部（底缘 + 退壳槽），所以每个兵看上去都像一发子弹。
import * as THREE from 'three';
import { profile, lathe, sector, extrude, merge, xf, rbox } from '../gfx/geo.js';
import { smin, smax, roundCone, box, mesh } from '../gfx/sdf.js';

const D = Math.PI / 180;

/* 底座：底缘 → 退壳槽 → 壳身起点 */
const base = (R) => [
  ['M', 0, 0.018], ['L', R - 0.02, 0.018], ['L', R, 0.03, 0.01], ['L', R, 0.078, 0.014],
  ['L', R - 0.055, 0.088, 0.006], ['L', R - 0.055, 0.118, 0.006], ['L', R - 0.012, 0.15, 0.012],
];

export const PAWN_NECK = 0.6;
export function pawnBody(seg = 48) {
  return lathe(profile([
    ...base(0.3), ['L', 0.262, 0.36, 0.05], ['C', 0.25, 0.44, 0.13, 0.43, 0.122, 0.53, 10],
    ['L', 0.118, 0.575, 0.008], ['L', 0.182, 0.585, 0.012], ['L', 0.182, 0.612, 0.012], ['L', 0.11, 0.626, 0.006], ['L', 0, 0.626],
  ]), seg);
}
export function pawnHead(seg = 48) { // 原点在颈部，抬起时露出下面的红灯
  return lathe(profile([['M', 0, 0.02], ['L', 0.1, 0.02, 0.01], ['S', 0, 0.178, 0.168, -58, 90, 20]]), seg);
}
export const pawn = (seg) => merge([pawnBody(seg), xf(pawnHead(seg), { p: [0, PAWN_NECK, 0] })]);

export function rook(seg = 48) {
  const g = [lathe(profile([
    ...base(0.345), ['L', 0.29, 0.32, 0.05], ['C', 0.26, 0.42, 0.21, 0.5, 0.205, 0.64, 10],
    ['L', 0.205, 0.655, 0.006], ['L', 0.268, 0.668, 0.012], ['L', 0.268, 0.702, 0.012], ['L', 0.225, 0.715, 0.006],
    ['C', 0.23, 0.77, 0.272, 0.78, 0.278, 0.83, 8], ['L', 0.278, 0.905, 0.01], ['L', 0.196, 0.905, 0.008], ['L', 0.19, 0.84, 0.01], ['L', 0, 0.84],
  ]), seg)];
  for (let i = 0; i < 6; i++) g.push(sector(0.196, 0.278, (i * 60 + 11) * D, (i * 60 + 49) * D, 0.895, 1.0, 0.012));
  return merge(g);
}

export function bishop(seg = 48) {
  const body = lathe(profile([
    ...base(0.345), ['L', 0.282, 0.36, 0.05], ['C', 0.262, 0.52, 0.125, 0.56, 0.115, 0.78, 14],
    ['L', 0.115, 0.79, 0.006], ['L', 0.2, 0.802, 0.012], ['L', 0.2, 0.83, 0.012], ['L', 0.14, 0.842, 0.008], ['L', 0.14, 0.856, 0.006],
    ['L', 0.172, 0.866, 0.01], ['L', 0.172, 0.886, 0.01], ['L', 0.1, 0.9, 0.006], ['L', 0, 0.9],
  ]), seg);
  // 弹头形的主教帽，斜切一刀
  const a = 42 * D, ca = Math.cos(a), sa = Math.sin(a);
  const sdf = (x, y, z) => {
    const r = Math.hypot(x, z);
    let d = roundCone(r, y, 0, 0, 1.035, 0, 0, 1.235, 0, 0.158, 0.06);
    d = smin(d, Math.hypot(r, y - 1.315) - 0.045, 0.02);
    d = smax(d, 0.893 - y, 0.012);
    const u = (x - 0.075) * ca + (y - 1.13) * sa, w = -(x - 0.075) * sa + (y - 1.13) * ca;
    return smax(d, -box(u - 0.14, w, z, 0.16, 0.016, 0.4), 0.008);
  };
  return merge([body, mesh(sdf, [-0.2, 0.87, -0.2], [0.2, 1.39, 0.2], 0.0145, { edgeScale: 0.012 })]);
}

/* 马头：+x 朝前。鬃毛做成套筒防滑纹那样的斜槽。 */
export function horseSDF(x, y, z0) {
  const z = Math.abs(z0);
  const zn = z * 1.2;
  // 颈：胸前凸、喉部收
  let neck = roundCone(x, y, zn, 0.012, 0.3, 0, -0.028, 0.5, 0, 0.226, 0.203);
  neck = smin(neck, roundCone(x, y, zn, -0.028, 0.5, 0, -0.062, 0.72, 0, 0.203, 0.156), 0.06);
  neck = smin(neck, roundCone(x, y, zn, -0.062, 0.72, 0, 0.0, 0.94, 0, 0.156, 0.116), 0.06);
  let head = roundCone(x, y, z * 1.12, 0.05, 0.955, 0, 0.318, 0.745, 0, 0.114, 0.064);
  head = smin(head, roundCone(x, y, z * 1.06, 0.045, 0.868, 0, 0.27, 0.705, 0, 0.1, 0.046), 0.035); // 下颌
  head = smin(head, Math.hypot(x - 0.333, y - 0.742, z * 1.05) - 0.07, 0.03);
  let d = smin(neck, head, 0.05);
  // 眉骨、耳
  d = smin(d, roundCone(x, y, z, 0.085, 1.012, 0.07, 0.185, 0.955, 0.072, 0.026, 0.016), 0.022);
  d = smin(d, roundCone(x, y, z * 1.05, -0.014, 1.03, 0.05, 0.01, 1.158, 0.076, 0.045, 0.011), 0.02);
  d = smax(d, -roundCone(x, y, z, 0.032, 1.055, 0.056, 0.036, 1.145, 0.075, 0.017, 0.005), 0.012);
  // 鬃：沿颈背的一片厚脊，切出斜槽
  const cx = 0.115, cy = 0.67, ax = x - cx, ay = y - cy, R = Math.hypot(ax, ay), t = Math.atan2(ay, -ax);
  const ridge = Math.max(Math.abs(R - 0.3) - 0.075, z - 0.044, -(t + 0.72), t - 1.24);
  const slot = Math.abs(((t * 6.6 + R * 3.2 + 20) % 1) - 0.5) / 6.6 * R - 0.0075;
  d = smin(d, smax(ridge, -Math.max(slot, 0.262 - R), 0.008), 0.016);
  // 眼、鼻孔、嘴
  d = smax(d, -(Math.hypot(x - 0.152, y - 0.936, z - 0.112) - 0.031), 0.012);
  d = Math.min(d, Math.hypot(x - 0.15, y - 0.937, z - 0.083) - 0.0215);
  d = smax(d, -(Math.hypot((x - 0.372) * 0.9, (y - 0.765) * 1.3, z - 0.062) - 0.017), 0.01);
  d = smax(d, -roundCone(x, y, 0, 0.42, 0.7, 0, 0.255, 0.757, 0, 0.0095, 0.006), 0.008);
  // 颊板：平滑的一圈浅凹
  if (z > 0.03) { const c = (Math.hypot(x - 0.03, y - 0.858) - 0.07) / 0.0135; d += 0.0095 * Math.exp(-c * c); }
  return d;
}
let _horse;
export function horse(h = 0.0165) {
  if (_horse && _horse.h === h) return _horse.g;
  const g = mesh((x, y, z) => smax(horseSDF(x, y, z), 0.285 - y, 0.01), [-0.34, 0.25, -0.26], [0.46, 1.25, 0.26], h, { edgeScale: 0.014 });
  _horse = { h, g };
  return g;
}
export function knight(seg = 48) {
  const b = lathe(profile([
    ...base(0.345), ['L', 0.315, 0.215, 0.02], ['L', 0.262, 0.262, 0.02], ['L', 0.262, 0.292, 0.012], ['L', 0, 0.3],
  ]), seg);
  return merge([b, horse()]);
}

export function king(seg = 48) {
  const g = [lathe(profile([
    ...base(0.375), ['L', 0.318, 0.38, 0.05], ['C', 0.292, 0.62, 0.15, 0.74, 0.14, 1.12, 16],
    ['L', 0.14, 1.13, 0.006], ['L', 0.24, 1.142, 0.012], ['L', 0.24, 1.172, 0.012], ['L', 0.168, 1.186, 0.008], ['L', 0.168, 1.202, 0.006],
    ['L', 0.205, 1.212, 0.01], ['L', 0.205, 1.234, 0.01], ['L', 0.142, 1.248, 0.006],
    ['C', 0.15, 1.38, 0.215, 1.44, 0.222, 1.54, 10], ['L', 0.222, 1.56, 0.012], ['L', 0.16, 1.585, 0.02], ['C', 0.12, 1.625, 0.05, 1.64, 0.044, 1.66, 8], ['L', 0, 1.665],
  ]), seg)];
  // 冠顶：一枚准星
  const ring = new THREE.Shape(); ring.absarc(0, 0, 0.118, 0, Math.PI * 2);
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.082, 0, Math.PI * 2, true); ring.holes.push(hole);
  g.push(xf(extrude(ring, 0.05, { bevel: 0.009, curve: 28 }), { p: [0, 1.79, 0] }));
  for (let i = 0; i < 4; i++) {
    const a = i * 90 * D;
    g.push(xf(rbox(0.105, 0.026, 0.036, 0.008, 2), { p: [Math.cos(a) * 0.118, 1.79 + Math.sin(a) * 0.118, 0], r: [0, 0, a] }));
  }
  return merge(g);
}

/* 后的底托：枪托坐进杯口里，起枪时留在原地 */
export const PLINTH_H = 0.255;
export const plinth = (seg = 56) => lathe(profile([
  ...base(0.36), ['L', 0.335, 0.2, 0.02], ['C', 0.3, 0.27, 0.225, 0.25, 0.21, 0.31, 8], ['L', 0.222, 0.325, 0.008], ['L', 0.222, 0.35, 0.01], ['L', 0.186, 0.352, 0.008], ['L', 0.176, PLINTH_H, 0.006], ['L', 0, PLINTH_H],
]), seg);

/* 底部绒垫 */
export const feltPad = (R) => lathe(profile([['M', 0, 0], ['L', R - 0.022, 0, 0.004], ['L', R - 0.018, 0.02], ['L', 0, 0.02]]), 32);

export const BASE_R = { p: 0.3, r: 0.345, n: 0.345, b: 0.345, k: 0.375, q: 0.36 };
export const HEIGHT = { p: 0.95, r: 1.0, n: 1.21, b: 1.36, k: 1.94, q: 2.84 };
export const BUILD = { p: pawn, r: rook, n: knight, b: bishop, k: king };
