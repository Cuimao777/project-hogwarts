// Great Hall lighting runtime: mood, sky influence, lightning, aggregated and near-camera candle lights.
import { lerp, clamp, saturate, smoothstep } from '../kit.js';
import { HX, HZ, TOP } from './hall_layout.js';
import { driftCPU, litCPU } from './hall_candles.js';
import { skyWeight } from './hall_sky.js';

const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const norm1 = (c) => { const m = Math.max(c[0], c[1], c[2], 1e-5); return [c[0] / m, c[1] / m, c[2] / m]; };

export const TUNE = {
  // pools thrown down onto the tables by each dense constellation (per candle)
  pool: 3.6, poolR: 9.5, poolA: 0.58, poolUp: 0.6, poolSize: 0.5,
  // omni spill around each constellation
  agg: 0.065, aggR: 7, aggSize: 1.0, aggVol: 0.03,
  mid: 0.015, midR: 10,
  hi: 0.02, hiR: 13,
  near: 0.7, nearR: 5, nearN: 24, nearDist: 9,
  vol: 0.026,        // baked candle irradiance
  glint: 1.2, env: 1.0, metal: 1.3, floorRef: 0.25, direct: 1.0, cut: 0.95, specCut: 0.6,
  sky: 0.5, key: 0.3, night: 0.026, moon: 0.6, flash: 0.6, win: 0.5, skyDir: 0.8,
  dusk: 0.16, dusk0: 5, dusk1: 24, haze: 0.0001,
  flame: 1.0, fsize: 1.15, halo: 0.8, thin: 0.6, far0: 12, far1: 55, wax: 1.0, waxAmb: 0.15, waxGlow: 0.8, unlit: 0, air: 1.0,
  skyFill: 0.2, fix: 0.55, gain: 1, dayCandles: 0.45,
  f0: 23.0, f1: 33, fn: 1.6, bleed: 0.55, fnoise: 0.04, fcomp: 1, fglow: 0.12,
  r0: 0.3, r1: 1.0, w0: 0.22, w1: 0.6, vdark: 0.85, fshaft: 1, mote: 0.5, ghost: 0.25,
  fire: 1.8, food: 0.85, fexp: 0.4, flog: 0.25, fonset: 0.1,
  // renderer dust scale inside the hall (night, day), contrast, golden key, daylight veil and rib curve
  dustN: 0.15, dustD: 0.35, contrast: 0.9, goldKey: 5.5, goldSky: 1.5, goldGrade: 0.2, veil: 0.12, rcurve: 1.2, dr0: 0.26, flashFill: 25, flashCut: 1.0,
  aisle: 0.95, wlift: 30.5, recede: 0.12, ribPale: 0.4, warmth: 1.0,
  // how far the golden-hour fill and key lean toward amber; the rest keeps the colour of the real sky and sun
  goldFill: 0.5, goldWarm: 0.55,
};
const CANDLE = [1.0, 0.53, 0.2];

export function createHallLight(room, W, lay, candles, keepers = 0) {
  const ctx = W.ctx, M = W.mats, world = ctx.world, T = { ...TUNE };
  const S = {
    T, candles: 1, sky: 1, tc: null, ts: null, rateC: 1, rateS: 1, manual: false,
    feast: 0, keepers, draught: 0, draughtDir: [0, 0, 1], lightCount: 0, skyCol: [0, 0, 0], keyCol: [0, 0, 0], flash: 0, day: 0,
  };
  const t0 = lay.tables[0], t1 = lay.tables[1];
  M.G(0, room.cx, room.y, room.cz, 1);
  M.G(8, room.cx + t0.x, t1.x - t0.x, room.cz + t0.z0, room.cz + t0.z1);
  M.G(25, 1, 1, 1, 0); M.G(26, 0.5, 0.8, 1, 1);

  // spatial buckets for near-candle lookup
  const CELL = 4, grid = new Map();
  const key = (x, y, z) => ((x + 64) * 128 + (y + 16)) * 128 + (z + 64);
  for (const c of candles.list) { const k = key(Math.floor(c.x / CELL), Math.floor(c.y / CELL), Math.floor(c.z / CELL)); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(c); }

  S.setMood = (o = {}) => {
    if (o === null || o === 'auto' || o.auto || o.reset) { S.manual = false; S.tc = null; S.ts = null; S.rateC = S.rateS = 1 / Math.max(0.01, o?.fade ?? 2); if (o && o.fade === 0) S.snap = true; return S.getMood(); }
    if (typeof o === 'number') o = { candles: o };
    const fade = o.fade ?? o.duration ?? (ctx.isCapture ? 0 : 1.5);
    if (o.candles != null && isFinite(o.candles)) { S.tc = saturate(+o.candles); S.manual = true; S.rateC = fade > 0 ? Math.max(0.02, Math.abs(S.tc - S.candles)) / fade : 1e9; if (fade <= 0) S.candles = S.tc; }
    if (o.sky != null && isFinite(o.sky)) { S.ts = saturate(+o.sky); S.rateS = fade > 0 ? Math.max(0.02, Math.abs(S.ts - S.sky)) / fade : 1e9; if (fade <= 0) S.sky = S.ts; }
    S.write(); M.flush();
    return S.getMood();
  };
  S.getMood = () => ({ candles: S.candles, sky: S.sky, target: { candles: S.tc ?? S.auto ?? S.candles, sky: S.ts ?? 1 }, auto: S.tc == null, feast: !!S.feastOn });

  const autoLevel = () => {
    const g = ctx.lights.groupList[room.gid];
    if (g?.manual) return saturate(room.level);
    const late = world.hour < 12 ? world.hour + 24 : world.hour;
    // the hall keeps its candles burning through the evening; a remnant stays lit in the small hours
    const base = late < 23.5 || late > 30 ? 1 : 0.35;
    const X = world.env.rx, golden = X ? X.golden : 0;
    const bright = world.daylight * (1 - world.weather.overcast * 0.6) * (1 - golden * 0.7);
    return Math.max(base * lerp(1, 0.7, bright), S.feastOn ? lerp(1, 0.8, bright) : 0);
  };

  S.write = () => {
    const E = world.env, X = E.rx, w = world.weather;
    const sy = world.sunDir[1];
    const day = X ? X.day : world.daylight, night = X ? X.night : world.night;
    const golden = (X ? X.golden : smoothstep(-0.06, 0.03, sy) * (1 - smoothstep(0.16, 0.42, sy))) * (1 - w.overcast * 0.85);
    const flash = world.lightning.flash || 0;
    S.flash = flash; S.day = day * (1 - golden * 0.6);
    const up = X ? X.ambUp : E.skyZenith, side = X ? X.ambSide : E.skyHorizon;
    let sky = mix(up, side, 0.5);
    if (X && flash > 0) sky = [Math.max(0, sky[0] - 0.042 * flash), Math.max(0, sky[1] - 0.047 * flash), Math.max(0, sky[2] - 0.06 * flash)];
    const sk = S.sky, cl = S.candles;
    // art direction: cool by day, golden at sunset, blue at night
    const sl = lum(sky);
    let tint = norm1(sky);
    tint = mix(tint, [0.62, 0.8, 1.0], 0.6 * day * (1 - golden));
    // at golden hour the fill keeps some of the cool sky overhead; the warmth rides mainly on the key
    const am = 1 - smoothstep(11.5, 13.5, world.hour);
    tint = mix(tint, mix([1.0, 0.68, 0.42], [1.0, 0.74, 0.6], am), T.goldFill * golden);
    tint = mix(tint, [0.36, 0.55, 1.0], 0.85 * night);
    const skyI = (sl * T.sky * lerp(1, T.goldSky, golden) + T.night * night * lerp(1.5, 1, cl)) * sk;
    const skyC = mul(tint, (skyI / Math.max(lum(tint), 0.2)) * 0.8);
    S.skyCol = skyC;

    // key light through the ceiling
    let L = E.lightDir || [0, 1, 0];
    const isMoon = !!E.lightIsMoon;
    // moonlight is steered across the nave so that it rakes one wall and the floor
    if (isMoon) L = [-0.75 + L[0] * 0.3, 0.6, L[2] * 0.4];
    const minY = isMoon ? 0.62 : lerp(0.62, 0.5, golden);
    const hl = Math.hypot(L[0], L[2]) || 1, ly = Math.max(L[1], minY), hk = Math.sqrt(1 - ly * ly);
    const keyL = [(L[0] / hl) * hk, ly, (L[2] / hl) * hk];
    let keyC;
    if (isMoon) keyC = mul([0.45, 0.62, 1.0], T.moon * night * (1 - w.overcast * 0.75) * lerp(1.5, 0.8, cl) * sk);
    else {
      const lc = E.lightColor, ll = lum(lc);
      keyC = mul(mix(norm1(lc), mix([1, 0.66, 0.32], [1, 0.72, 0.5], am), golden * T.goldWarm), Math.max(Math.min(ll, 5), 2.5 * golden) * T.key * lerp(1, T.goldKey, golden) * sk);
    }
    S.keyCol = keyC;

    const ck = lerp(1, T.dayCandles, day * (1 - golden * 0.4) * (1 - w.overcast * 0.5)) * T.gain;
    S.ck = ck;
    M.G(1, HX, TOP, HZ, sk);
    M.G(2, skyC, flash * lerp(0.3, 1, sk));
    M.G(3, keyL, isMoon ? 1 : 0);
    M.G(4, keyC, isMoon ? 12 : lerp(16, 5, golden));
    M.G(5, CANDLE, cl);
    const haze = [skyC[0] * 0.3 + CANDLE[0] * 0.012 * cl, skyC[1] * 0.3 + CANDLE[1] * 0.012 * cl, skyC[2] * 0.3 + CANDLE[2] * 0.012 * cl];
    M.G(7, haze, T.haze);
    M.G(9, T.glint * ck, T.flash * lerp(1, 0.6, day), T.vol * ck * W.gain, lerp(T.dusk, Math.min(1, T.dusk * 1.8), day));
    M.G(13, norm1(keyC), saturate(lum(keyC) * 0.8));
    M.G(14, T.direct, T.env, W.rx ? 1 : 0, S.feast);
    // reflections and dissolving stone follow the sky shown in the ceiling
    let envS = mix(mix(E.skyZenith, E.skyHorizon, 0.4), mul(tint, lum(E.skyHorizon) * 0.7), 0.6);
    if (X && S.skyK) {
      const seen = skyWeight(world) * 0.75;
      const glow = X.glow || [0, 0, 0];
      const real = mix(E.skyZenith, E.skyHorizon, lerp(0.25, 0.35, golden)).map((v, i) => (v + glow[i] * 0.25) * lerp(0.75, 0.6, golden));
      envS = mix(envS, real, seen);
    }
    envS = mul(envS, lerp(0.15, 1, sk));
    M.G(15, envS, 0.1);
    const air = T.air * (0.7 + 0.6 * Math.min(1.5, world.wind.strength) + 0.5 * w.storm);
    S.air = air;
    M.G(16, air, T.flame * lerp(1, 1.3, day), T.wax, 0);
    M.G(17, S.draughtDir, S.draught);
    // in the starlight mood the vault withdraws further
    const rec = S.manual ? (1 - smoothstep(0.1, 0.7, cl)) * smoothstep(0.4, 0.9, sk) : 0;
    M.G(18, T.f0 - rec * 0.8, T.f1 - rec * 2.5, T.fn, S.keepers || 0);
    M.G(19, T.bleed, T.fnoise, T.fcomp, T.fglow);
    M.G(20, W.rx ? T.cut : 0, T.dusk0, T.dusk1, W.rx ? T.specCut : 0);
    const clearDay = day * (1 - w.overcast * 0.5);
    M.G(21, lerp(T.r0, T.dr0, clearDay) - rec * T.recede, T.r1 - rec * T.recede * 1.5, T.w0, T.w1);
    M.G(22, T.vdark, T.fshaft, T.mote * night, T.ghost * (1 - rec * 0.7));
    M.G(23, T.fsize, T.thin, T.halo, T.waxAmb);
    M.G(24, T.far0, T.far1, T.waxGlow, T.unlit);
    // shadows high up take the colour of the sky
    const upC = X ? mix(tint, norm1(E.skyZenith), 0.6 * golden) : tint;
    const upT = mix([1, 1, 1], mul(upC, 1 / Math.max(lum(upC), 0.3)), 0.55 * sk);
    M.G(25, upT.map((v) => clamp(v, 0.5, 1.8)), 0);
    M.G(26, T.win * lerp(0.6, 1, day), T.skyDir, T.metal, T.floorRef);
    M.G(27, T.fire * lerp(1, 1.6, day), T.food, T.veil * clearDay * sk, T.wlift - rec * 1.0);
    M.G(28, T.fexp, T.flog, T.fonset, lerp(1, T.rcurve, clearDay));
    M.G(29, golden, 1, T.contrast * lerp(1, 0.3, day), 0);
    const nk = (1 - day * 0.85) * saturate(cl * 1.5) * (1 - saturate(flash * 2));
    M.G(31, T.aisle * nk, T.goldGrade * golden * sk, T.ribPale * lerp(0.6, 1, day), T.warmth * nk);
    M.G(30, 0, 0, 0, W.rx ? flash * lerp(0.5, 0.4, day) * T.flashCut : 0);
    S.dust = lerp(T.dustN, T.dustD * lerp(1, 1.4, golden), day);
  };

  S.update = (dt, t, jump) => {
    S.auto = autoLevel();
    const tc = S.tc ?? S.auto, ts = S.ts ?? 1;
    const step = (v, to, r) => (v < to ? Math.min(to, v + r * dt) : Math.max(to, v - r * dt));
    if ((jump && (S.tc == null || S.rateC > 1e8)) || S.snap) { S.candles = tc; S.sky = ts; S.snap = false; }
    else if (dt > 0) { S.candles = step(S.candles, tc, S.tc == null ? Math.min(S.rateC, 0.4) : S.rateC); S.sky = step(S.sky, ts, S.rateS); }
    else if (ctx.isCapture) { S.candles = tc; S.sky = ts; }
    if (S.draught > 0 && dt > 0) S.draught = Math.max(0, S.draught - dt * 0.35);
    S.write();
  };

  // ---- lights ----
  const near = [];
  const fill = [-28, -10, 8, 26].map((z) => room.W(0, 20, z));
  const spot = (w, x, y, z, r, k, size, vol, outer) => {
    const n0 = w.n;
    w.push(x, y, z, r, CANDLE[0] * k, CANDLE[1] * k, CANDLE[2] * k, size, vol);
    if (w.d && w.n > n0) { const o = n0 * 16; w.d[o + 8] = 0; w.d[o + 9] = -1; w.d[o + 10] = 0; w.d[o + 11] = Math.cos(outer); w.d[o + 12] = Math.cos(outer * 0.25); }
  };
  S.provide = (w, t) => {
    S.lightCount = 0;
    if (!room.tierVis[0]) return;
    const g = W.gain * W.lightComp;
    const cl = S.candles, ck = (S.ck ?? 1) * g;
    let n = 0;
    const cam = ctx.camera.position, lc = room.L(cam);
    const inside = room.dist < 30;
    // near per-candle lights
    near.length = 0;
    if (cl > 0.01 && inside && T.nearN > 0 && T.near > 0) {
      const f = ctx.camera.forward, fx = lc[0] + f[0] * 3, fy = lc[1] + f[1] * 3 + 1, fz = lc[2] + f[2] * 3;
      const R = T.nearDist, rc = Math.ceil(R / CELL), cx = Math.floor(fx / CELL), cy = Math.floor(fy / CELL), cz = Math.floor(fz / CELL);
      for (let i = -rc; i <= rc; i++) for (let j = -rc; j <= rc; j++) for (let k = -rc; k <= rc; k++) {
        const a = grid.get(key(cx + i, cy + j, cz + k)); if (!a) continue;
        for (const c of a) {
          if (!c.rep || !c.on) continue;
          const d = Math.hypot(c.x - fx, c.y - fy, c.z - fz);
          if (d < R) { c.d = d; near.push(c); }
        }
      }
      near.sort((a, b) => a.d - b.d);
      const lim = near.length > T.nearN ? near[T.nearN].d : R;
      const cnt = Math.min(near.length, T.nearN);
      for (let i = 0; i < cnt; i++) {
        const c = near[i], lit = litCPU(c, cl);
        if (lit <= 0.01) continue;
        const k = T.near * lit * ck * c.e * (1 - smoothstep(lim * 0.6, lim, c.d)) * (0.9 + 0.1 * Math.sin(t * 11 + c.seed * 60));
        if (k < 0.01) continue;
        const d = driftCPU(c, t);
        w.push(c.w[0] + d[0], c.w[1] + d[1] + c.h + 0.08, c.w[2] + d[2], T.nearR, CANDLE[0] * k, CANDLE[1] * k, CANDLE[2] * k, 0.06, 0.05); n++;
      }
    }
    if (cl > 0.01) for (const q of candles.clusters) {
      const lit = q.lit(cl);
      if (lit <= 0.01) continue;
      const fl = 1 + 0.04 * Math.sin(t * 7 + q.seed) + 0.03 * Math.sin(t * 13.1 + q.seed * 2);
      const b = q.band, e = q.n * lit * ck * fl * q.gain;
      if (b === 0) {
        const kp = e * T.pool * (q.knot?.dais ? 1.3 : 1);
        if (kp > 0.05) { spot(w, q.w[0], q.w[1] + T.poolUp, q.w[2], T.poolR, kp, T.poolSize, T.aggVol * 0.5, T.poolA); n++; }
      }
      if (!inside && b > 0) continue; // seen from afar only the pools over the tables matter
      const k = e * (b === 0 ? T.agg : b === 1 ? T.mid : T.hi);
      if (k < 0.05) continue;
      w.push(q.w[0], q.w[1], q.w[2], b === 0 ? T.aggR : b === 1 ? T.midR : T.hiR, CANDLE[0] * k, CANDLE[1] * k, CANDLE[2] * k, b === 0 ? T.aggSize : b === 1 ? 2.5 : 3.5, T.aggVol); n++;
    }
    // broad sky fill so characters and other teams' props share the mood
    if (T.skyFill > 0 && inside) {
      const c = S.skyCol, kc = S.keyCol;
      const r = (c[0] * 500 + kc[0] * 40) * T.skyFill, gg = (c[1] * 500 + kc[1] * 40) * T.skyFill, b = (c[2] * 500 + kc[2] * 40) * T.skyFill;
      const fl = S.flash * T.flashFill * lerp(0.3, 1, S.sky);
      if (r + gg + b + fl > 3) for (const p of fill) { w.push(p[0], p[1], p[2], 34, r + fl * 0.72, gg + fl * 0.8, b + fl, 8, 0.03); n++; }
    }
    S.lightCount = n;
  };
  W.providers.push(S.provide);
  // The renderer's indoor dust suits ordinary rooms; over 88 m it turns to fog. Thin it inside the hall.
  const dust = { base: 1, set: null, k: 1, room: null };
  const applyDust = (dt, jump) => {
    const atmo = ctx.services.get('atmosphere');
    if (typeof atmo?.setRoomDust === 'function') {
      const k = S.dust ?? 1;
      if (dust.room === null || Math.abs(k - dust.room) > 0.002 || (jump && k !== dust.room)) { dust.room = k; atmo.setRoomDust(room.id, k); }
      return;
    }
    // older renderers: scale the global value while the camera is inside
    const tune = atmo?.tune;
    if (!tune || typeof tune.indoorDust !== 'number') return;
    if (dust.set === null || tune.indoorDust !== dust.set) dust.base = tune.indoorDust;
    const want = lerp(S.dust ?? 1, 1, smoothstep(0, 8, room.dist ?? 99));
    dust.k = jump || ctx.isCapture ? want : lerp(dust.k, want, 1 - Math.exp(-Math.max(dt, 0.016) * 4));
    if (Math.abs(dust.k - want) < 0.005) dust.k = want;
    if (dust.k === 1) { if (dust.set !== null) { tune.indoorDust = dust.base; dust.set = null; } return; }
    tune.indoorDust = dust.set = dust.base * dust.k;
  };
  W.updaters.push((dt, t, jump) => { if (room.tierVis[0] || jump) S.update(dt, t, jump); applyDust(dt, jump); });
  // keep lightning in lockstep with the frame being rendered
  let lastF = -1;
  ctx.renderer.onBeforeRender?.(() => { const f = world.lightning.flash || 0; if (f !== lastF && room.tierVis[0]) { lastF = f; S.write(); M.flush(); } });
  S.write();
  return S;
}
