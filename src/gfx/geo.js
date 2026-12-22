// 几何工具：车削（带折痕法线）、挤出、倒角盒、合并。
// 所有几何体统一带 position / normal / uv / edge 四个属性；edge 标记凸棱，给磨损着色器用。
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;

/* ---------- 轮廓线 ----------
   M r y | L r y [圆角] | C c1r c1y c2r c2y r y | S 圆心r 圆心y 半径 起角 止角（度，0=向外，90=向上） */
export function profile(cmds) {
  const pts = [];
  const push = (r, y, f = 0) => {
    const l = pts[pts.length - 1];
    if (l && Math.hypot(l.r - r, l.y - y) < 1e-6) { l.f = Math.max(l.f, f); return; }
    pts.push({ r, y, f });
  };
  for (const [op, ...a] of cmds) {
    if (op === 'M' || op === 'L') push(a[0], a[1], a[2] || 0);
    else if (op === 'C') {
      const p = pts[pts.length - 1];
      const n = a[6] || 14;
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        push(
          u * u * u * p.r + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4],
          u * u * u * p.y + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5],
        );
      }
    } else if (op === 'S') {
      const [cr, cy, R, d0, d1] = a;
      const n = a[5] || Math.max(4, Math.ceil(Math.abs(d1 - d0) / 11));
      for (let i = 0; i <= n; i++) {
        const t = ((d0 + ((d1 - d0) * i) / n) * Math.PI) / 180;
        push(Math.max(0, cr + Math.cos(t) * R), cy + Math.sin(t) * R);
      }
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1];
    if (!p.f || !a || !b) { out.push([p.r, p.y]); continue; }
    const la = Math.hypot(a.r - p.r, a.y - p.y), lb = Math.hypot(b.r - p.r, b.y - p.y);
    const f = Math.min(p.f, la * 0.49, lb * 0.49);
    const s = [p.r + ((a.r - p.r) / la) * f, p.y + ((a.y - p.y) / la) * f];
    const e = [p.r + ((b.r - p.r) / lb) * f, p.y + ((b.y - p.y) / lb) * f];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * p.r + t * t * e[0], u * u * s[1] + 2 * u * t * p.y + t * t * e[1]]);
    }
  }
  return out;
}

/* ---------- 车削 ---------- */
export function lathe(pts, seg = 48, { crease = 0.62, mod = null, arc = TAU, start = 0 } = {}) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dr, dy) || 1e-6;
    segs.push({ nr: dy / l, ny: -dr / l, l });
    total += l;
  }
  const rows = []; // {r,y,nr,ny,v,edge,run}
  let v = 0, run = 0;
  for (let i = 0; i < pts.length; i++) {
    const A = segs[i - 1], B = segs[i];
    const [r, y] = pts[i];
    if (A && B) {
      const dot = Math.min(1, Math.max(-1, A.nr * B.nr + A.ny * B.ny));
      const ang = Math.acos(dot);
      const convex = A.nr * B.ny - A.ny * B.nr > 0; // 轮廓左转为凸
      const bend = ang / ((A.l + B.l) * 0.5);
      const e = convex && ang > 0.12 && bend > 6 ? 1 : 0;
      if (ang > crease) {
        rows.push({ r, y, nr: A.nr, ny: A.ny, v, edge: convex ? 1 : 0, run });
        run++;
        rows.push({ r, y, nr: B.nr, ny: B.ny, v, edge: convex ? 1 : 0, run });
      } else {
        let nr = A.nr + B.nr, ny = A.ny + B.ny;
        const l = Math.hypot(nr, ny) || 1;
        rows.push({ r, y, nr: nr / l, ny: ny / l, v, edge: e, run });
      }
    } else {
      const S = A || B;
      rows.push({ r, y, nr: S.nr, ny: S.ny, v, edge: 0, run });
    }
    if (B) v += B.l / total;
  }
  const nR = rows.length, nS = seg + 1;
  const pos = new Float32Array(nR * nS * 3), nor = new Float32Array(nR * nS * 3);
  const uv = new Float32Array(nR * nS * 2), edge = new Float32Array(nR * nS);
  for (let j = 0; j < nR; j++) {
    const R = rows[j];
    for (let i = 0; i < nS; i++) {
      const th = start + (arc * i) / seg, s = Math.sin(th), c = Math.cos(th);
      const k = j * nS + i;
      let r = R.r, y = R.y;
      if (mod) { const m = mod(th, R.r, R.y, R.v); r = m[0]; y = m[1]; }
      pos.set([r * s, y, r * c], k * 3);
      nor.set([R.nr * s, R.ny, R.nr * c], k * 3);
      uv.set([i / seg, R.v], k * 2);
      edge[k] = R.edge;
    }
  }
  if (mod) {
    const P = (j, i, o) => o.fromArray(pos, (j * nS + i) * 3);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
    for (let j = 0; j < nR; j++) {
      const j0 = j > 0 && rows[j - 1].run === rows[j].run ? j - 1 : j;
      const j1 = j < nR - 1 && rows[j + 1].run === rows[j].run ? j + 1 : j;
      if (j0 === j1) continue;
      for (let i = 0; i < nS; i++) {
        const closed = Math.abs(arc - TAU) < 1e-6;
        const i0 = i > 0 ? i - 1 : closed ? seg - 1 : 0, i1 = i < seg ? i + 1 : closed ? 1 : seg;
        P(j, i1, a).sub(P(j, i0, b));
        P(j1, i, c).sub(P(j0, i, d));
        a.cross(c);
        if (a.lengthSq() > 1e-14) a.normalize().toArray(nor, (j * nS + i) * 3);
      }
    }
  }
  const idx = [];
  for (let j = 0; j < nR - 1; j++) {
    if (rows[j].run !== rows[j + 1].run) continue;
    for (let i = 0; i < seg; i++) {
      const a = j * nS + i, b = a + 1, c = a + nS + 1, d = a + nS;
      if (rows[j].r > 1e-6) idx.push(a, b, c);
      if (rows[j + 1].r > 1e-6) idx.push(a, c, d);
    }
  }
  return make(pos, nor, uv, edge, idx);
}

export function make(pos, nor, uv, edge, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
  if (idx) g.setIndex(idx);
  return g;
}

/* ---------- 挤出（沿 z 居中，带倒角） ---------- */
export function extrude(shape, depth, { bevel = 0.03, bevelSeg = 2, curve = 12, crease = 0.6 } = {}) {
  let g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, depth - bevel * 2),
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: bevelSeg, curveSegments: curve,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  g = toCreasedNormals(g, crease);
  const n = g.attributes.normal, e = new Float32Array(n.count);
  // 倒角面：法线既不朝正面也不朝侧面。按三角形平均法线判断，避免把大平面也算进去。
  for (let i = 0; i < n.count; i += 3) {
    const z = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)) / 3;
    const v = z > 0.12 && z < 0.97 ? 1 : 0;
    e[i] = e[i + 1] = e[i + 2] = v;
  }
  g.setAttribute('edge', new THREE.BufferAttribute(e, 1));
  return g;
}

export function rbox(w, h, d, r = 0.04, s = 3) {
  const g = new RoundedBoxGeometry(w, h, d, s, r);
  const n = g.attributes.normal, e = new Float32Array(n.count);
  for (let i = 0; i < n.count; i++) {
    const m = Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)));
    e[i] = m < 0.985 ? 1 : 0;
  }
  g.setAttribute('edge', new THREE.BufferAttribute(e, 1));
  return g;
}

export function roundRect(x0, y0, x1, y1, r) {
  const s = new THREE.Shape();
  r = Math.min(r, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2);
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/* 圆角多边形：[x, y, 圆角半径] */
export function roundPoly(pts) {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const f = Math.min(p[2] || 0, la * 0.48, lb * 0.48);
    const s0 = [p[0] + ((a[0] - p[0]) / la) * f, p[1] + ((a[1] - p[1]) / la) * f];
    const s1 = [p[0] + ((b[0] - p[0]) / lb) * f, p[1] + ((b[1] - p[1]) / lb) * f];
    if (i === 0) s.moveTo(s0[0], s0[1]); else s.lineTo(s0[0], s0[1]);
    if (f > 0) s.quadraticCurveTo(p[0], p[1], s1[0], s1[1]);
  }
  s.closePath();
  return s;
}

/* 环形扇块（城垛用），挤出方向为 y */
export function sector(r0, r1, a0, a1, y0, y1, bevel = 0.01) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  s.closePath();
  const g = extrude(s, y1 - y0, { bevel, bevelSeg: 1, curve: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
}

export function cyl(r0, r1, h, seg = 24, { bevel = 0.012 } = {}) {
  return lathe(profile([['M', 0, 0], ['L', r0, 0, bevel], ['L', r1, h, bevel], ['L', 0, h]]), seg);
}

/* 管：沿曲线，两端封口 */
export function tube(curve, n, r, seg = 8) {
  const g = new THREE.TubeGeometry(curve, n, r, seg, false);
  g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function xf(g, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
  _q.setFromEuler(_e.set(r[0], r[1], r[2]));
  const sv = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
  _m.compose(new THREE.Vector3(...p), _q, sv);
  return g.clone().applyMatrix4(_m);
}

export function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), edge = new Float32Array(nv);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let o = 0, k = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
    nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
    if (g.attributes.edge) edge.set(g.attributes.edge.array.subarray(0, c), o);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + o;
    else for (let i = 0; i < c; i++) idx[k++] = i + o;
    o += c;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  r.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  r.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
  r.setIndex(new THREE.BufferAttribute(idx, 1));
  return r;
}
