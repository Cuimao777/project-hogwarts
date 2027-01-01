// Curve-generated window tracery. Each generator returns a list of bars {p, w (weight 0..1), closed}.
import { TAU, lerp, clamp } from '../core/geo.js';
import { opening, arc, circle, curve, foil, mirror, shift, riseOf, radiusFor, bar } from './arch.js';

/** Head of a small light between x0 and x1 springing at y. */
function lightHead(x0, x1, y, kind = 'pointed', seg = 5, rise) {
  const w = x1 - x0;
  const r = rise ?? (kind === 'round' ? w / 2 : kind === 'ogee' ? w * 0.95 : kind === 'tudor' ? w * 0.4 : kind === 'lancet' ? w * 1.15 : w * 0.866);
  const op = opening(kind, w, r + 0.001, seg, { rise: r });
  return shift(op.head, (x0 + x1) / 2, y - op.spring);
}

/** Cusping that follows a head curve (left spring -> apex -> right spring). */
function cuspsOn(out, head, seg = 3, n = 1, depth = 0.2) {
  const half = head.slice(0, (head.length + 1) >> 1);
  const x0 = half[0][0], y0 = half[0][1], top = half[half.length - 1], cx = top[0], w = (cx - x0) * 2, rise = top[1] - y0;
  if (w <= 0 || rise <= 0) return;
  const S = [0]; for (let i = 1; i < half.length; i++) S.push(S[i - 1] + Math.hypot(half[i][0] - half[i - 1][0], half[i][1] - half[i - 1][1]));
  const tot = S[S.length - 1];
  const at = (t) => { const d = t * tot; let i = 1; while (i < S.length - 1 && S[i] < d) i++; const k = (d - S[i - 1]) / ((S[i] - S[i - 1]) || 1); return [lerp(half[i - 1][0], half[i][0], k), lerp(half[i - 1][1], half[i][1], k)]; };
  const ctr = [cx, y0 + rise * 0.15];
  const inward = (p, k) => { const dx = ctr[0] - p[0], dy = ctr[1] - p[1], l = Math.hypot(dx, dy) || 1; return [p[0] + (dx / l) * k, p[1] + (dy / l) * k]; };
  const stops = n === 1 ? [0, 0.5, 1] : [0, 0.36, 0.7, 1];
  const pts = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const ta = stops[i], tb = stops[i + 1], dep = w * depth * (n === 1 ? 1 : 0.8);
    for (let j = i ? 1 : 0; j <= seg * 2; j++) {
      const u = j / (seg * 2), t = lerp(ta, tb, u);
      const ka = i === 0 ? 0 : 1, kb = i === stops.length - 2 ? 0.15 : 1;
      const base = lerp(ka, kb, u), bulge = Math.sin(u * Math.PI);
      const k = dep * Math.max(0.08, base * (1 - Math.pow(bulge, 0.6)) + 0.1 * bulge) ;
      const p = inward(at(t), i === 0 && j === 0 ? 0 : k);
      if (p[0] > cx) p[0] = cx;
      pts.push(p);
    }
  }
  out.push({ p: pts, w: 0.35 }); out.push({ p: pts.map((p) => [2 * cx - p[0], p[1]]), w: 0.35 });
}
function cusps(out, x0, x1, y, rise, seg = 3, n = 1, kind = 'pointed') { cuspsOn(out, lightHead(x0, x1, y, kind, 6, rise), seg, n); }

function foiledCircle(out, cx, cy, r, lobes, seg, detail) {
  out.push({ p: circle(cx, cy, r, Math.max(10, seg * 3)), w: 0.8, closed: true });
  if (detail) out.push({ p: foil(cx, cy, r * 0.97, lobes, Math.max(3, seg), 0.6, lobes === 4 ? Math.PI / 4 : 0), w: 0.4, closed: true });
}

/** Largest circle tangent to the main arch and resting on y0, centred on cx. */
function fitCircle(op, cx, y0, maxR = 1e9) {
  let lo = 0.02, hi = Math.min(maxR, op.w / 2);
  const fits = (r) => { const cy = y0 + r; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (Math.abs(x) > op.w / 2 || y > op.topAt(x) + 1e-3) return false; } return true; };
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  return lo;
}

/**
 * Generate tracery for an opening.
 * type: none|mullion|cross|y|lancet|plate|geometric|intersecting|flowing|reticulated|perpendicular|norman|hero|clear
 * Returns {bars:[{p,w,closed}], lights:n, lightW}
 */
export function tracery(op, type, o = {}) {
  const out = [], W = op.w, H = op.h, hw = W / 2, S = op.spring;
  const lod = o.lod || 0, seg = lod === 0 ? 6 : lod === 1 ? 3 : 2, det = lod === 0;
  const nL = o.lights || clamp(Math.round(W / (o.lightW || 0.85)), 1, 8);
  const lw = W / nL, X = (i) => -hw + i * lw;
  const mull = (x, y0, y1, w = 1) => out.push({ p: [[x, y0], [x, y1]], w });
  const trans = (y, w = 0.8, x0 = -hw, x1 = hw) => out.push({ p: [[x0, y], [x1, y]], w });
  const addTransoms = (top, every = 3.2) => { const k = Math.floor(top / every); for (let i = 1; i <= k; i++) { const y = (top * i) / (k + 1); if (y > 1.2) trans(y, 0.75); } };

  switch (type) {
    case 'none': break;
    case 'clear': { // only light cusping in the head so the view stays open
      if (lod < 2) { const t = []; cuspsOn(t, op.head, 4, 2, 0.07); for (const b of t) out.push({ p: b.p, w: 0.5 }); }
      break;
    }
    case 'cross': case 'mullion': case 'lights': {
      // narrow lights between stout stone mullions; 'lights' gives each a small arched head
      const n = o.lights || clamp(Math.round(W / 0.72), W > 1.15 ? 2 : 1, 5), l = W / n;
      for (let i = 1; i < n; i++) { const x = -hw + i * l; mull(x, 0, op.topAt(x), 1.15); }
      const ty = type === 'cross' || H > 3.2 ? Math.min(S, H) * 0.68 : 0;
      if (ty) trans(ty, 0.95);
      if (H > 4.5) trans(S * 0.3, 0.85);
      if (type === 'lights' && lod < 2) for (let i = 0; i < n; i++) {
        const hr = Math.min(l * 0.6, H * 0.25), x0 = -hw + i * l;
        out.push({ p: lightHead(x0, x0 + l, H - hr - 0.05, 'pointed', Math.max(2, seg - 2), hr), w: 0.8 });
        if (det) cusps(out, x0, x0 + l, H - hr - 0.05, hr * 0.95, 2);
      }
      return { bars: out, lights: n, lightW: l };
    }
    case 'norman': { // paired round lights on a colonnette with an oculus above
      if (W < 1.3) break;
      const n = W > 3 ? 3 : 2, l = W / n, ys = Math.max(0.5, Math.min(S, H - W * 0.5) - l * 0.1);
      for (let i = 1; i < n; i++) mull(-hw + i * l, 0, ys, 1.2);
      const heads = [];
      for (let i = 0; i < n; i++) { const hd = lightHead(-hw + i * l, -hw + (i + 1) * l, ys, 'round', seg); heads.push(...hd); out.push({ p: hd, w: 0.9 }); }
      // solid plate above the lights, pierced by an oculus
      const r = n === 2 ? Math.min(fitCircle(op, 0, ys + l * 0.36, W * 0.15) * 0.8, l * 0.3) : 0, cy = ys + l * 0.36 + r * 1.3;
      const rim = op.head.filter((p) => p[1] >= ys);
      const outer = [[-hw, ys], ...rim, [hw, ys], ...heads.slice().reverse().map((p) => [p[0], Math.max(ys, p[1])])];
      if (o.plate) out.push({ plate: outer, hole: r > 0.1 ? circle(0, cy, r, seg * 3) : null, p: [], w: 1 });
      if (r > 0.1) out.push({ p: circle(0, cy, r, seg * 3), w: 0.5, closed: true });
      return { bars: out, lights: n, lightW: l };
    }
    case 'single': { // cusped single lancet
      if (lod < 2 && op.rise > 0.3) cuspsOn(out, op.head, lod ? 2 : 4, W > 1.3 ? 2 : 1, op.kind === 'ogee' ? 0.12 : 0.18);
      break;
    }
    case 'y': {
      const n = 2, R = radiusFor(W, Math.max(op.rise, hw));
      mull(0, 0, S);
            // left branch: arc centred at R (same radius as main), from (0,S) up-left to the main arch
      for (const s of [-1, 1]) {
        const pts = []; const cx = -s * R;
        for (let i = 0; i <= seg + 2; i++) { const a = (i / (seg + 2)) * 1.2; const x = cx + s * Math.cos(a) * R, y = S + Math.sin(a) * R; if (y > op.topAt(x) + 0.02) { pts.push([x, op.topAt(x)]); break; } pts.push([x, y]); }
        out.push({ p: pts, w: 0.9 });
        if (det) cusps(out, s < 0 ? -hw : 0, s < 0 ? 0 : hw, S, riseOf(hw, R), 3);
      }
      if (o.transoms !== false) addTransoms(S, 4);
      return { bars: out, lights: n, lightW: hw };
    }
    case 'lancet': { // stepped group of lancets under one arch
      const n = o.lights || (W > 3 ? 3 : 2), l = W / n, Y = [];
      for (let i = 0; i < n; i++) {
        const x0 = -hw + i * l, x1 = x0 + l, r = Math.min(l * 1.25, H * 0.4);
        const probe = lightHead(x0, x1, 0, 'lancet', 6, r);
        let lim = 1e9; for (const p of probe) lim = Math.min(lim, op.topAt(clamp(p[0], -hw + 1e-3, hw - 1e-3)) - p[1]);
        const ys = lim - 0.04 - (n === 2 ? W * 0.12 : 0); Y.push(ys);
        out.push({ p: lightHead(x0, x1, ys, 'lancet', seg, r), w: 0.85 });
        if (det) cusps(out, x0, x1, ys, r, 3, 1, 'lancet');
      }
      for (let i = 1; i < n; i++) mull(-hw + i * l, 0, Math.max(Y[i - 1], Y[i]));
      if (n === 2) { const y0 = Y[0] + l * 0.95, r = fitCircle(op, 0, y0, W * 0.2); if (r > 0.12) foiledCircle(out, 0, y0 + r, r, 4, seg, det); }
      else if (det) for (let i = 1; i < n; i++) { const x = -hw + i * l, y = Math.max(Y[i - 1], Y[i]) + l * 0.75; let r = l * 0.22; while (r > 0.06 && y + r * 2 > op.topAt(x + Math.sign(x) * r)) r *= 0.8; if (r > 0.08) out.push({ p: foil(x, y + r, r, 3, 3, 0.6), w: 0.35, closed: true }); }
      return { bars: out, lights: n, lightW: l };
    }
    case 'intersecting': {
      const n = Math.max(3, nL), l = W / n, R = radiusFor(W, Math.max(op.rise, hw));
      for (let i = 1; i < n; i++) {
        const x = -hw + i * l; mull(x, 0, S, 0.9);
        for (const s of [-1, 1]) {
          const pts = [], cx = x + s * R;
          for (let k = 0; k <= 16; k++) { const a = (k / 16) * 1.5, px = cx - s * Math.cos(a) * R, py = S + Math.sin(a) * R; if (Math.abs(px) > hw || py > op.topAt(px)) { pts.push([clamp(px, -hw, hw), op.topAt(clamp(px, -hw, hw))]); break; } if (k % (lod ? 3 : 1) === 0) pts.push([px, py]); }
          out.push({ p: pts, w: 0.8 });
        }
      }
      if (det) for (let i = 0; i < n; i++) cusps(out, -hw + i * l, -hw + (i + 1) * l, S, riseOf(l, R), 2);
      addTransoms(S, 4.5);
      return { bars: out, lights: n, lightW: l };
    }
    case 'reticulated': {
      const n = Math.max(2, nL), l = W / n, ch = l * 1.5, ys = Math.max(0.8, S - ch * 0.3);
      for (let i = 1; i < n; i++) mull(-hw + i * l, 0, ys);
      const inside = (p) => Math.abs(p[0]) <= hw + 0.01 && p[1] <= op.topAt(clamp(p[0], -hw, hw)) + 0.02;
      const clip = (pts) => { const r = []; for (const p of pts) { if (inside(p)) r.push(p); else { if (r.length) r.push([clamp(p[0], -hw, hw), Math.min(p[1], op.topAt(clamp(p[0], -hw, hw)))]); break; } } return r; };
      for (let row = 0; ys + row * ch * 0.5 < H; row++) {
        const y = ys + row * ch * 0.5, off = row % 2 ? l / 2 : 0;
        for (let i = -1; i <= n; i++) {
          const x0 = -hw + i * l + off;
          for (const s of [0, 1]) {
            const a = [s ? x0 + l : x0, y], b = [x0 + l / 2, y + ch * 0.5];
            if (!inside(a) && !(Math.abs(a[0]) <= hw + 0.01)) continue;
            const c = clip(curve(a, [a[0], y + ch * 0.3], [b[0], y + ch * 0.2], b, seg));
            if (c.length > 1) out.push({ p: c, w: 0.8 });
          }
          if (det && row > 0 && inside([x0 + l / 2, y + ch * 0.3]) && Math.abs(x0 + l / 2) < hw - l * 0.3) out.push({ p: foil(x0 + l / 2, y, l * 0.3, 4, 3, 0.6), w: 0.3, closed: true });
        }
      }
      addTransoms(ys, 4.5);
      return { bars: out, lights: n, lightW: l };
    }
    case 'flowing': {
      let n = o.lights || clamp(Math.round(W / 1.0), 2, 6); if (n === 5) n = W > 5.2 ? 6 : 4;
      const l = W / n, need = n === 2 ? l * 1.1 + W * 0.62 : n === 3 ? l * 1.15 + W * 0.5 : hw * 0.85 + W * 0.42;
      const ys = Math.max(H * 0.3, Math.min(S, H - need));
      for (let i = 1; i < n; i++) mull(-hw + i * l, 0, ys, n >= 4 && i === n / 2 ? 1.3 : 1);
      const inside = (p, m = 0) => Math.abs(p[0]) <= hw - m + 1e-3 && p[1] <= op.topAt(clamp(p[0], -hw, hw)) - m + 1e-3;
      const fitIn = (pts) => pts.map((p) => { const x = clamp(p[0], -hw, hw); return [x, Math.min(p[1], op.topAt(x))]; });
      const S2 = seg + 3;
      // ogee-headed lights
      const oh = Math.min(l * 1.1, (H - ys) * (n === 2 ? 0.42 : 0.5));
      const heads = [];
      for (let i = 0; i < n; i++) {
        const x0 = -hw + i * l; let r = oh;
        for (let k = 0; k < 12; k++) { if (lightHead(x0, x0 + l, ys, 'ogee', 5, r).every((p, j, A) => j < 2 || j > A.length - 3 || inside(p, 0))) break; r *= 0.93; }
        heads.push(r);
        out.push({ p: lightHead(x0, x0 + l, ys, 'ogee', seg, r), w: 0.8 });
        if (det) cuspsOn(out, lightHead(x0, x0 + l, ys, 'ogee', 6, r), 3, 1, 0.13);
      }
      // dagger / vesica between a and b with half width vw
      const vesica = (a, b, vw, bend = 0, wt = 0.85, cusp = true) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
        const P = (t, o2) => [a[0] + dx * t + nx * (o2 + bend * Math.sin(t * Math.PI)), a[1] + dy * t + ny * (o2 + bend * Math.sin(t * Math.PI))];
        for (const s of [-1, 1]) {
          out.push({ p: fitIn(curve(a, P(0.05, s * vw * 1.7), P(0.55, s * vw * 1.1), b, S2)), w: wt });
          if (det && cusp && vw > 0.18) {
            out.push({ p: [...curve(P(0.12, s * vw * 0.75), P(0.3, s * vw * 1.05), P(0.45, s * vw * 0.8), P(0.42, s * vw * 0.4), 3), ...curve(P(0.42, s * vw * 0.4), P(0.6, s * vw * 0.75), P(0.75, s * vw * 0.4), P(0.9, 0), 3).slice(1)], w: 0.32 });
          }
        }
      };
      // mouchette: teardrop from a (tail at bottom on a mullion) sweeping to b
      const mouchette = (a, b, wd, s, wt = 0.75) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = (-dy / L) * s, ny = (dx / L) * s;
        const P = (t, o2) => [a[0] + dx * t + nx * o2, a[1] + dy * t + ny * o2];
        out.push({ p: fitIn(curve(a, P(0.45, wd * 0.1), P(0.75, wd * 1.9), b, S2)), w: wt });
        out.push({ p: fitIn(curve(a, P(0.5, -wd * 0.5), P(1.05, -wd * 0.6), b, S2)), w: wt });
        if (det && wd > 0.15) out.push({ p: curve(P(0.62, wd * 0.55), P(0.8, wd * 0.75), P(0.85, wd * 0.3), P(0.78, wd * 0.15), 3), w: 0.3 });
      };
      const top = [0, H - 0.03], avail = H - ys;
      if (n === 2) {
        const a = [0, ys + oh * 0.45], vw = Math.min(W * 0.17, (H - a[1]) * 0.26);
        mull(0, ys, a[1], 0.9);
        vesica(a, top, vw, 0, 0.9);
        for (const s of [-1, 1]) {
          const tip = [s * l / 2, ys + heads[s < 0 ? 0 : 1]], j = [s * vw * 0.9, Math.max(tip[1] + 0.15, a[1] + (H - a[1]) * 0.4)];
          out.push({ p: fitIn(curve(tip, [tip[0], tip[1] + (j[1] - tip[1]) * 0.8], [j[0] + s * l * 0.25, j[1] - 0.1], j, S2)), w: 0.75 });
          const e = [s * hw * 0.62, op.topAt(hw * 0.62)];
          if (e[1] > tip[1] + 0.2) out.push({ p: fitIn(curve(tip, [tip[0], tip[1] + 0.2], [e[0], e[1] - 0.25], e, S2)), w: 0.6 });
        }
      } else if (n === 3) {
        const a = [0, ys + heads[1]], vw = Math.min(l * 0.55, (H - a[1]) * 0.36);
        vesica(a, top, vw, 0, 0.9);
        for (const s of [-1, 1]) {
          const tip = [s * l, ys + heads[s < 0 ? 0 : 2]];
          mouchette(tip, [s * vw * 0.9, a[1] + (H - a[1]) * 0.5], l * 0.36, s);
          out.push({ p: fitIn(curve([s * l / 2, ys], [s * l / 2, ys + oh], [s * vw * 1.3, a[1]], [s * vw * 1.05, a[1] + (H - a[1]) * 0.25], S2)), w: 0.8 });
        }
      } else {
        // two sub-arches of flowing form under a great central dagger
        const k = n / 2, gw = hw;
        const subTop = Math.min(ys + Math.max(gw * 0.8, oh * 1.9), op.topAt(gw / 2) - avail * 0.2);
        const a = [0, ys + (subTop - ys) * 0.7], vw = Math.min(W * 0.15, (H - a[1]) * 0.32);
        mull(0, ys, a[1], 1.2);
        vesica(a, top, vw, 0, 1.1);
        for (const s of [-1, 1]) {
          const cx = s * gw / 2, st = [cx, subTop];
          out.push({ p: fitIn(curve([s * hw, ys], [s * hw, ys + (subTop - ys) * 0.7], [cx + s * gw * 0.1, subTop - (subTop - ys) * 0.3], st, S2)), w: 1.05 });
          out.push({ p: curve([0, ys + (a[1] - ys) * 0.55], [0, a[1] + (subTop - a[1]) * 0.2], [cx - s * gw * 0.2, subTop - (subTop - ys) * 0.3], st, S2), w: 1.05 });
          // inside sub arch
          const ia = [cx, ys + oh * (k === 3 ? 1.0 : 0.7)];
          if (k === 2) mull(cx, ys, ia[1], 0.8);
          const ivw = Math.min(gw * 0.2, (subTop - ia[1]) * 0.36);
          if (subTop - ia[1] > 0.3) vesica(ia, st, ivw, 0, 0.75);
          for (const q of [-1, 1]) {
            const idx = Math.round(((cx + q * (gw / 2 - l / 2)) + hw) / l - 0.5), tip = [cx + q * (gw / 2 - l / 2), ys + heads[clamp(idx, 0, n - 1)]];
            if (subTop - tip[1] > 0.4) mouchette(tip, [cx + q * ivw * 0.95, ia[1] + (subTop - ia[1]) * 0.45], l * 0.28, q, 0.65);
          }
          // above sub arch: sweeping mouchettes toward the centre
          const ex = s * hw * 0.42;
          out.push({ p: fitIn(curve(st, [cx, subTop + avail * 0.1], [s * vw * 1.5, subTop + avail * 0.05], [s * vw * 1.02, Math.max(subTop + avail * 0.08, a[1] + (H - a[1]) * 0.45)], S2)), w: 0.85 });
          mouchette(st, [ex * 0.75, op.topAt(ex * 0.75) - 0.05], Math.min(l * 0.4, avail * 0.1), -s, 0.75);
          const jx = s * hw * 0.86, jy = ys + (subTop - ys) * 0.55;
          if (op.topAt(s * hw * 0.7) - jy > 0.6) mouchette([jx, jy], [s * hw * 0.66, op.topAt(hw * 0.66) - 0.05], l * 0.25, s, 0.65);
        }
      }
      if (o.transoms !== false) addTransoms(ys, 5.5);
      return { bars: out, lights: n, lightW: l };
    }
    case 'perpendicular': {
      const n = o.lights || clamp(Math.round(W / 0.8), 2, 10), l = W / n;
      const ys = S;
      for (let i = 1; i < n; i++) { const x = -hw + i * l; mull(x, 0, op.topAt(x), i % 2 === 0 || n < 4 ? 1.1 : 0.9); }
      const rows = Math.max(1, Math.round(ys / 2.6));
      for (let r = 1; r <= rows; r++) {
        const y = (ys * r) / rows; trans(y, 0.85);
        if (lod < 2) for (let i = 0; i < n; i++) {
          const x0 = -hw + i * l, hr = Math.min(l * 0.55, 0.6);
          out.push({ p: lightHead(x0, x0 + l, y - hr - 0.04, 'tudor', Math.max(2, seg - 2), hr), w: 0.5 });
          if (det && n <= 6) cusps(out, x0, x0 + l, y - hr - 0.04, hr * 0.95, 2, 1, 'tudor');
        }
      }
      // super-mullions doubling the panels in the head
      if (lod < 2) for (let i = 0; i < n; i++) {
        const x0 = -hw + i * l, xm = x0 + l / 2, hr = l * 0.45;
        if (op.topAt(xm) - ys > hr * 1.6) {
          mull(xm, ys + hr * 0.6, op.topAt(xm), 0.55);
          out.push({ p: lightHead(x0, xm, ys, 'pointed', 3, hr), w: 0.5 }); out.push({ p: lightHead(xm, x0 + l, ys, 'pointed', 3, hr), w: 0.5 });
          for (let y = ys + 1.6; y < op.topAt(xm) - 0.8; y += 1.6) { const a = clamp(x0, -op.halfAt(y), op.halfAt(y)), b = clamp(x0 + l, -op.halfAt(y), op.halfAt(y)); if (b - a > 0.2) trans(y, 0.5, a, b); }
        } else if (op.topAt(xm) - ys > hr * 0.9 && op.topAt(x0 + l * 0.2) > ys + hr * 0.5 && op.topAt(x0 + l * 0.8) > ys + hr * 0.5) out.push({ p: lightHead(x0, x0 + l, ys, 'tudor', 3, hr * 0.8), w: 0.5 });
      }
      // embattled? supertransom omitted
      return { bars: out, lights: n, lightW: l };
    }
    case 'geometric': default: {
      let n = o.lights || (W < 1.5 ? 2 : W < 3 ? 2 : W < 4 ? 3 : W < 7 ? 4 : W < 10 ? 6 : 8);
      if (n === 5) n = 4; if (n === 7) n = 6;
      const l = W / n;
      // recursive pairing
      const group = (x0, x1, k, ys, depth) => {
        const w = x1 - x0, cx = (x0 + x1) / 2;
        if (k === 1) {
          const r = w * (depth ? 1.0 : 0.95);
          out.push({ p: lightHead(x0, x1, ys, 'pointed', seg, r), w: 0.8 });
          if (det) cusps(out, x0, x1, ys, r, 3, w > 1.1 ? 2 : 1);
          return ys + r;
        }
        const parts = k % 2 === 0 ? 2 : 3, kk = k / parts, sw = w / parts;
        let subTop = ys;
        for (let i = 0; i < parts; i++) { subTop = group(x0 + i * sw, x0 + (i + 1) * sw, kk, ys, depth + 1); if (i) mull(x0 + i * sw, 0, ys, depth ? 0.9 : 1.25); }
        // enclosing arch for this group
        let enc;
        if (depth === 0) enc = op; else {
          const r = w * 0.95; enc = opening('pointed', w, ys + r, seg, { rise: r });
          out.push({ p: shift(enc.head, cx, 0), w: 1.1 });
        }
        const sub = { w, topAt: (x) => enc.topAt(x) };
        if (parts === 2) {
          const y0 = ys + (subTop - ys) * 0.72;
          const r = fitCircle(sub, 0, y0, w * 0.3);
          if (r > 0.1) {
            foiledCircle(out, cx, y0 + r, r, r > 1.6 ? 8 : r > 0.9 ? 6 : r > 0.45 ? 4 : 3, seg, lod < 2 && (det || r > 0.8));
            if (det && r > 1.4) { out.push({ p: circle(cx, y0 + r, r * 0.3, 16), w: 0.6, closed: true }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; out.push({ p: [[cx + Math.cos(a) * r * 0.3, y0 + r + Math.sin(a) * r * 0.3], [cx + Math.cos(a) * r * 0.62, y0 + r + Math.sin(a) * r * 0.62]], w: 0.4 }); } }
            // spandrel trefoils
            if (det && w > 3) for (const s of [-1, 1]) { const sx = s * w * 0.3, sy = subTop + r * 0.25; const rr = Math.min(r * 0.28, (enc.topAt(sx) - sy) * 0.6); if (rr > 0.15) out.push({ p: foil(cx + sx, sy + rr * 0.3, rr, 3, 4, 0.6, s * 0.5), w: 0.35, closed: true }); }
          }
        } else {
          const y0 = ys + (subTop - ys) * 0.95;
          const r = fitCircle(sub, 0, y0, w * 0.22);
          if (r > 0.1) foiledCircle(out, cx, y0 + r, r, r > 0.8 ? 6 : 3, seg, lod < 2);
          if (lod < 2) for (const s of [-1, 1]) { const sx = s * w * 0.27, sy = subTop - sw * 0.05; let rr = Math.min(sw * 0.3, r * 0.7); while (rr > 0.08 && (sy + rr * 1.8 > enc.topAt(sx + s * rr * 0.7))) rr *= 0.85; if (rr > 0.1) foiledCircle(out, cx + sx, sy + rr, rr, 3, seg, det); }
        }
        return depth === 0 ? H : ys + w * 0.95;
      };
      // choose springing so that the composition fits
      let ys = S;
      if (n >= 4) ys = S - Math.min(W * 0.12, S * 0.12);
      else if (n === 2) ys = Math.min(S, H - l * 0.7 - W * 0.5 - 0.1);
      else if (n === 3) ys = Math.min(S, H - l - W * 0.42);
      ys = Math.max(ys, H * 0.3);
      group(-hw, hw, n, ys, 0);
      if (o.transoms !== false && ys > 6) { const k = Math.floor(ys / 5); for (let i = 1; i <= k; i++) { const y = (ys * i) / (k + 1); trans(y, 0.8); if (det) for (let j = 0; j < n; j++) out.push({ p: lightHead(-hw + j * l, -hw + (j + 1) * l, y - l * 0.6, 'pointed', 4, l * 0.55), w: 0.45 }); } }
      return { bars: out, lights: n, lightW: l };
    }
  }
  return { bars: out, lights: 1, lightW: W };
}

/** Rose window tracery centred at (0, cy). type: wheel|rayonnant|flowing|plate */
export function roseTracery(R, cy, type = 'rayonnant', o = {}) {
  const out = [], lod = o.lod || 0, seg = lod === 0 ? 6 : lod === 1 ? 3 : 2, det = lod === 0;
  const n = o.spokes || (R > 4 ? 16 : R > 2.2 ? 12 : 8);
  const P = (r, a) => [Math.cos(a) * r, cy + Math.sin(a) * r];
  const ring = (r, w) => out.push({ p: circle(0, cy, r, Math.max(16, n * (lod ? 2 : 4))), w, closed: true });
  const r0 = R * 0.2;
  ring(r0, 1.2);
  if (lod < 2) out.push({ p: foil(0, cy, r0 * 0.95, n >= 12 ? 8 : 6, det ? 4 : 2, 0.7), w: 0.5, closed: true });
  if (type === 'wheel') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, m = (a + b) / 2;
      out.push({ p: [P(r0, a), P(R * 0.78, a)], w: 1 });
      out.push({ p: curve(P(R * 0.78, a), P(R * 1.02, a), P(R * 1.02, b), P(R * 0.78, b), seg + 2), w: 0.8 });
      if (det) { const c = P(R * 0.6, m); out.push({ p: circle(c[0], c[1], R * 0.6 * (TAU / n) * 0.3, 10), w: 0.4, closed: true }); }
    }
    return out;
  }
  if (type === 'flowing') {
    const d = TAU / n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      out.push({ p: curve(P(r0, a), P(R * 0.55, a - d * 0.3), P(R * 0.65, a + d * 1.1), P(R, a + d), seg + 4), w: 0.9 });
      out.push({ p: curve(P(R * 0.6, a + d * 0.42), P(R * 0.8, a + d * 0.2), P(R * 0.95, a + d * 1.2), P(R * 0.86, a + d * 1.75), seg + 2), w: 0.6 });
      if (det) { const c = P(R * 0.42, a + d * 0.55); out.push({ p: circle(c[0], c[1], R * 0.42 * d * 0.3, 10), w: 0.35, closed: true }); }
    }
    return out;
  }
  // rayonnant
  const r1 = R * 0.55, d = TAU / n;
  ring(r1, 1.0);
  const petal = (ra, rb, a, b, wt) => { const m = (a + b) / 2, h = rb - ra; out.push({ p: [...curve(P(ra, a), P(ra + h * 0.55, a), P(rb - h * 0.2, m - (b - a) * 0.12), P(rb, m), seg), ...curve(P(rb, m), P(rb - h * 0.2, m + (b - a) * 0.12), P(ra + h * 0.55, b), P(ra, b), seg).slice(1)], w: wt }); };
  const dbl = lod < 2 && R > 2.5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = a + d, m = a + d / 2, ra = r1 - (r1 - r0) * 0.42, rc = R * 0.8;
    out.push({ p: [P(r0, a), P(rc, a)], w: i % 2 ? 0.85 : 1.15 });
    petal(ra, r1, a, b, 0.6);
    if (det) { const c = P(ra + (r1 - ra) * 0.3, m); out.push({ p: circle(c[0], c[1], Math.min(ra * d * 0.3, (r1 - ra) * 0.25), 10), w: 0.3, closed: true }); }
    if (dbl) {
      out.push({ p: [P(r1, m), P(rc, m)], w: 0.6 });
      for (const [s0, s1] of [[a, m], [m, b]]) {
        petal(rc, R * 0.99, s0, s1, 0.65);
        const mm = (s0 + s1) / 2, rr = Math.min((R * 0.68) * d * 0.24, R * 0.07), c = P(R * 0.7, mm);
        if (det) { out.push({ p: circle(c[0], c[1], rr, 12), w: 0.4, closed: true }); out.push({ p: foil(c[0], c[1], rr * 0.95, 4, 3, 0.6, mm), w: 0.28, closed: true }); }
      }
    } else petal(rc - R * 0.05, R, a, b, 0.8);
  }
  return out;
}

/** Flat pierced plate: fan from the hole out to the outline (outline must be star-shaped about the hole). */
function plate(g, outer, hole, zf, zb, back) {
  if (!hole) { g.fill(outer, zf); if (back) g.fill(outer, zb, true); return; }
  let cx = 0, cy = 0; for (const p of hole) { cx += p[0]; cy += p[1]; } cx /= hole.length; cy /= hole.length;
  const r = Math.hypot(hole[0][0] - cx, hole[0][1] - cy);
  const hit = (dx, dy) => {
    let best = 1e9;
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i], b = outer[(i + 1) % outer.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - cx) * ey - (a[1] - cy) * ex) / den, u = ((a[0] - cx) * dy - (a[1] - cy) * dx) / den;
      if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
    }
    return best < 1e8 ? best : r;
  };
  const angs = [...hole, ...outer].map((p) => Math.atan2(p[1] - cy, p[0] - cx)).sort((a, b) => a - b).filter((a, i, A) => !i || a - A[i - 1] > 1e-3);
  const ring = angs.map((a) => { const dx = Math.cos(a), dy = Math.sin(a), t = hit(dx, dy); return [[cx + dx * r, cy + dy * r], [cx + dx * t, cy + dy * t]]; });
  for (let i = 0; i < ring.length; i++) {
    const [a0, a1] = ring[i], [b0, b1] = ring[(i + 1) % ring.length];
    g.quad([a0[0], a0[1], zf], [a1[0], a1[1], zf], [b1[0], b1[1], zf], [b0[0], b0[1], zf]);
    if (back) g.quad([b0[0], b0[1], zb], [b1[0], b1[1], zb], [a1[0], a1[1], zb], [a0[0], a0[1], zb]);
  }
}

/** Emit tracery bars as geometry. */
export function emitTracery(g, bars, w, depth, z, o = {}) {
  const lod = o.lod ?? g.lod;
  for (const b of bars) {
    if (b.plate) { if (lod < 2) plate(g, b.plate, b.hole, z - depth * 0.35, z - depth * 0.8, o.back); continue; }
    if (lod >= 2 && b.w < 0.75) continue;
    if (lod === 1 && b.w < 0.45) continue;
    const k = b.w, bw = w * (0.45 + 0.55 * k) * (lod >= 2 ? 1.5 : 1), bd = depth * (0.6 + 0.4 * Math.min(k, 1.2));
    bar(g, b.p, bw, bd, z - (1 - Math.min(1, k)) * depth * 0.25, { closed: b.closed, back: o.back, lod: k < 0.5 && lod === 0 ? 1 : lod });
  }
}
export { mirror, arc, lerp };
