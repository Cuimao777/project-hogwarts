// Character renderer: culling, LOD, animation state, cloth springs and GPU submission.
import { loadLibrary } from './libCache.js';
import { bakeTextures } from './textures.js';
import { shaderCode, VERTEX, SURFACE, SHADE } from './shader.js';
import { APP_SIZE, APP_PAL, POSE_HDR, POSE_SIZE, BUCKETS, FIXED } from './layout.js';
import { B, NBONES, NSLOTS } from './rig.js';
import { VSTRIDE } from './mesher.js';
import { makeLook, OUTFIT_IDS } from './looks.js';
import { P, POSE_N } from './pose.js';
import { solve, writeBones, OUT, resolveArms, pinHead } from './solver.js';
import { ANIM_IDS, PROP_IDS, PR, gait } from './anim.js';
import { evaluate, blendPose } from './actions.js';
import { hashf, srgb, clamp, sat, sstep, mix } from './util.js';
import { createTableProbe } from './tables.js';

const SEAT = { bench: 0, chair: 1, stool: 2, sofa: 3, bed: 4, floor: 5, stand: 6 };
const PROP_PART = { [PR.book]: 'book', [PR.bookOpen]: 'bookOpen', [PR.wand]: 'wand', [PR.letter]: 'letter', [PR.lantern]: 'lantern', [PR.broom]: 'broom', [PR.goblet]: 'goblet', [PR.quill]: 'quill', [PR.fork]: 'fork', [PR.paper]: 'paper', [PR.bookDesk]: 'bookDesk', [PR.ladle]: 'ladle', [PR.morsel]: 'morsel' };
const isLoco = (id) => id === ANIM_IDS.walk || id === ANIM_IDS.run || id === ANIM_IDS.sneak;
const TABLE_ANIMS = new Set([ANIM_IDS.eat, ANIM_IDS.write, ANIM_IDS.tend]);

const MAX_POSES = 1280;
const DL_BLOCKS = 1536;           // draw-list blocks per pose slot (main + shadow)
const DL_VEC = DL_BLOCKS / 4;
const LOD_DIST = [10, 24, 60, 450];
const LOD_CAP = [32, 120, 520, 1280];
const LOD_DIV = [1, 1, 2, 4];      // pose update divisor per LOD, relative to a 30 Hz tick
const EVAL_BUDGET = 100;           // pose evaluations per frame
const CPU_TARGET = 1.3;            // ms; distant update rates drop when exceeded
const SHARE_MIN = 160;             // above this many visible characters, distant ones share poses
const SHARE_VARIANTS = 5;
const CHUNK = 8;                   // pose slots updated together so uploads stay contiguous
const MAX_IDX_VEC = 1 << 19;       // 2M indices reserved so the shader can compile while meshes build
const MAX_COMBO_VEC = 1024;
const FADE = 0.3;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const TAU = Math.PI * 2;
const wrapA = (a) => (a > Math.PI ? (a < 3 * Math.PI ? a - TAU : Math.atan2(Math.sin(a), Math.cos(a))) : a < -Math.PI ? (a > -3 * Math.PI ? a + TAU : Math.atan2(Math.sin(a), Math.cos(a))) : a);
const copyProp = (dst, src) => { for (let i = P.prop, e = P.prop + 24; i < e; i++) dst[i] = src[i]; };

const enc = (c, w) => {
  const q = (x) => Math.round(Math.sqrt(clamp(x, 0, 1)) * 255);
  return (q(c[0]) | (q(c[1]) << 8) | (q(c[2]) << 16) | ((w & 255) << 24)) >>> 0;
};

export async function createRenderer(ctx, opts = {}) {
  const t0 = performance.now();
  const capacity = Math.max(1, opts.capacity || 2400);
  const gpu = ctx.gpu, dev = ctx.device;
  const bake = bakeTextures(ctx), tex = bake.tex;
  const maxPoses = Math.min(MAX_POSES, Math.max(64, capacity));
  // layout (vec4 units): [app][draw][pose] | [fixed][combo][idx][vtx]
  const Lo = { app: 0 };
  Lo.draw = Lo.app + capacity * APP_SIZE;
  Lo.pose = Lo.draw + maxPoses * DL_VEC;
  Lo.fix = Lo.pose + maxPoses * POSE_SIZE;
  Lo.combo = Lo.fix + FIXED.length;
  Lo.idx = Lo.combo + MAX_COMBO_VEC;
  Lo.vtx = Lo.idx + MAX_IDX_VEC;
  // newer lighting implements wrapped skin scattering and cloth sheen natively
  Lo.native = /MAT_SUBSURFACE/.test(ctx.renderer.chunks?.lighting || '');
  const shaderP = ctx.renderer.createShader({
    name: 'npcs_character', code: shaderCode(Lo), vertex: VERTEX, surface: SURFACE, shade: SHADE,
    bindings: [{ type: 'storage', resource: null }, { type: 'textureArray', resource: null }],
  });
  shaderP.catch?.(() => {});
  const tg0 = performance.now();
  const lib = await loadLibrary(ctx);
  const tGeo = performance.now() - tg0;
  if (lib.ni > MAX_IDX_VEC * 4 || lib.comboList.length > MAX_COMBO_VEC * 4) throw new Error('npcs: mesh library exceeds reserved space');

  // resolve part names -> ids
  const partNames = [...lib.parts.keys()];
  const partId = new Map(partNames.map((n, i) => [n, i]));
  const headPart = Uint8Array.from(partNames, (n) => (/^(head|hair|beard)_/.test(n) ? 1 : 0));
  const partTab = new Int32Array(partNames.length * 8); // first, count per lod
  partNames.forEach((n, i) => { const e = lib.parts.get(n); for (let l = 0; l < 4; l++) { const r = e[l]; partTab[i * 8 + l * 2] = r ? r.first : 0; partTab[i * 8 + l * 2 + 1] = r ? r.count : 0; } });
  const U_SKIRT = 1, U_SCARF = 2, U_HAIR = 4, U_BEARD = 8, U_SLEEVE = 16, U_DRAPE = 32;
  const partUse = new Uint8Array(partNames.length);
  partNames.forEach((n, i) => {
    const u = lib.parts.get(n)[0]?.used; if (!u) { partUse[i] = 63; return; }
    partUse[i] = (B.skirtA.some((b) => u[b]) ? U_SKIRT : 0) | (B.skirtB.some((b) => u[b]) ? U_DRAPE : 0) | (u[B.scarfA] || u[B.scarfB] ? U_SCARF : 0) | (u[B.hairA] || u[B.hairB] ? U_HAIR : 0) | (u[B.beard] ? U_BEARD : 0) | (u[B.sleeve[0]] || u[B.sleeve[1]] ? U_SLEEVE : 0);
  });
  const propPart = [];
  for (const [k, n] of Object.entries(PROP_PART)) propPart[k] = [0, 1, 2, 3].map((v) => [partId.get(`p_${n}${v}`) ?? partId.get(`p_${n}`) ?? -1, partId.get(`q_${n}${v}`) ?? partId.get(`q_${n}`) ?? -1]);

  const nCombo = Math.ceil(lib.comboList.length / 4) + 1;
  const nIdxVec = Math.ceil(lib.ni / 4);
  const total = Lo.vtx + lib.nv * 4;
  const buf = gpu.createBuffer({ label: 'npcs_data', size: total * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const dyn = new ArrayBuffer(Lo.fix * 16), F = new Float32Array(dyn), U = new Uint32Array(dyn);
  const fixed = new Float32Array(FIXED.length * 4); FIXED.forEach((h, i) => fixed.set([...srgb(h), 1], i * 4));
  gpu.write(buf, fixed, Lo.fix * 16);
  const combos = new Uint32Array(nCombo * 4); combos.set(lib.comboList); gpu.write(buf, combos, Lo.combo * 16);
  const idx = new Uint32Array(nIdxVec * 4); idx.set(lib.idx.subarray(0, lib.ni));
  gpu.write(buf, idx, Lo.idx * 16);
  gpu.write(buf, new Uint8Array(lib.buf, 0, lib.nv * VSTRIDE * 4), Lo.vtx * 16);
  lib.buf = lib.f = lib.u = lib.idx = null;

  const tw0 = performance.now();
  const shader = await shaderP; const tw2 = performance.now();
  if (shader.failed) throw new Error('npcs_character shader failed to compile');
  if (shader.setBinding) { shader.bindings[0] = buf; shader.setBinding(1, tex.createView({ dimension: '2d-array' })); }
  const matId = ctx.materials.register('npcs_character', { color: [1, 1, 1], roughness: 0.8, specular: 0.3, snow: 0, wet: 0.3, subsurface: true });

  // buckets: one instanced batch of anonymous triangles per LOD, plus a shadow proxy for LOD0
  const mkBucket = (b, cap, o) => {
    const nv = b.tris * 3, vb = new ArrayBuffer(nv * 64), f = new Float32Array(vb), u = new Uint32Array(vb);
    for (let i = 0; i < nv; i++) { u[i * 16 + 3] = matId; f[i * 16 + 5] = 1; }
    const ib = new Uint32Array(nv); for (let i = 0; i < nv; i++) ib[i] = i;
    const geo = { vertices: vb, indices: ib, vertexCount: nv, bounds: { min: [-1, -1, -1], max: [1, 2, 1], center: [0, 0.9, 0], radius: 1.6 } };
    const batch = ctx.scene.addInstances(geo, { name: 'npcs_' + o.name, capacity: cap, count: 0, dynamic: true, layers: 'characters', shader, doubleSided: true, bounds: [0, 0.8, 0, 1.7], ...o.opts });
    return { batch, n: 0, cap, tris: b.tris, block: b.block, shift: Math.log2(b.block), nb: b.tris / b.block };
  };
  const buckets = [
    mkBucket(BUCKETS[0], LOD_CAP[0] * 16 + 64, { name: 'lod0', opts: { castShadow: false } }),
    mkBucket(BUCKETS[1], Math.min(maxPoses, LOD_CAP[1] + 40) * 14, { name: 'lod1', opts: { castShadow: true, shadowDistance: 45 } }),
    mkBucket(BUCKETS[2], Math.min(maxPoses, LOD_CAP[2] + 100) * 9, { name: 'lod2', opts: { castShadow: false } }),
    mkBucket(BUCKETS[3], maxPoses * 6, { name: 'lod3', opts: { castShadow: false } }),
  ];
  const shadowB = mkBucket(BUCKETS[1], LOD_CAP[0] * 14 + 64, { name: 'shadow0', opts: { castShadow: true, shadowOnly: true, shadowDistance: 40 } });
  const midShadow = mkBucket(BUCKETS[2], 160 * 9, { name: 'shadow2', opts: { castShadow: true, shadowOnly: true, shadowDistance: 40 } });
  const probeTable = opts.probeTables === false ? null : createTableProbe(ctx);
  const allB = [...buckets, shadowB, midShadow];

  // ------------------------------------------------------------------ state
  const chars = new Array(capacity).fill(null);
  const freePoses = []; for (let i = maxPoses - 1; i >= 0; i--) freePoses.push(i);
  let appMin = Infinity, appMax = -1;
  const dirtyPose = new Uint8Array(maxPoses), dirtyDL = new Uint8Array(maxPoses);
  let dirtyLo = maxPoses, dirtyHi = -1;
  let quality = 1, frame = 0, cpuMs = 0, resetGen = 1;
  const stats = { visible: 0, lod: [0, 0, 0, 0], triangles: 0, cpuMs: 0, evaluated: 0, initMs: 0, geoMs: tGeo };
  let forceLod = opts.forceLod ?? -1;

  const resolve = (names) => { const out = []; for (const n of names) { const i = partId.get(n); if (i !== undefined) out.push(i); else if (opts.fallback) { const f = opts.fallback(n); if (f && partId.has(f)) out.push(partId.get(f)); } } return Int16Array.from(out); };

  function writeLook(ch, outfit) {
    const L = ch.look, o = (Lo.app + ch.index * APP_SIZE) * 4, ov = L.outfitOver[outfit] || {};
    ch.outfit = outfit;
    ch.skirtLen = ov.skirtLen ?? L.skirtLen;
    F[o] = L.girth; F[o + 1] = L.belly; F[o + 2] = 0; F[o + 3] = ch.skirtLen;
    F[o + 4] = L.face[0]; F[o + 5] = L.face[1]; F[o + 6] = L.face[2]; F[o + 7] = L.face[3];
    U[o + 8] = L.faceIdx; U[o + 9] = (ov.flags ?? L.flags) | (ov.gloves ? 4 : 0); F[o + 10] = hashf(L.seed); F[o + 11] = ov.flare ?? L.flare;
    const tr = ov.trim || L.trim;
    F[o + 12] = tr[0]; F[o + 13] = tr[1]; F[o + 14] = ov.hatY ?? L.hatY; F[o + 15] = L.snow;
    F[o + 16] = L.stripe; F[o + 17] = L.age; F[o + 18] = L.grey; F[o + 19] = ov.dirt ?? L.dirt;
    for (let i = 0; i < NSLOTS; i++) {
      let p = L.pal[i], a = p.a, b = p.b, pat = p.pat, prm = p.prm;
      const q = ov.pal && ov.pal[i];
      if (q) { a = q[0]; b = q[1] || [a[0] * 0.6, a[1] * 0.6, a[2] * 0.6]; pat = q[2] || 0; prm = q[3] ?? 0.5; }
      const w = o + APP_PAL * 4 + i * 2;
      U[w] = enc(a, pat); U[w + 1] = enc(b, Math.round(sat(prm) * 255));
    }
    if (ch.index < appMin) appMin = ch.index; if (ch.index > appMax) appMax = ch.index;
    ch.dlKey = -1;
    let use = 0; const l = ch.lists[outfit]; for (let i = 0; i < l.length; i++) use |= partUse[l[i]];
    ch.use = ch.ownUse = use; ch.noSkirt = !(use & U_SKIRT); ch.draped = !!(use & U_DRAPE); ch.robed = !ch.noSkirt && outfit !== 3 && outfit !== 1; ch.cloak = ch.look.student && outfit === 1;
    if (ch.shareKey >= 0) { ch.use = 31; ch.noSkirt = false; }
  }

  function add(index, ap) {
    if (!(index >= 0 && index < capacity)) return;
    const old = chars[index]; if (old) release(old);
    const L = makeLook(ap || {});
    const r = (k) => hashf(L.seed * 31 + k * 7919 + 17);
    const ch = {
      index, look: L, scale: L.scale, student: !!L.student, lists: L.outfits.map((n, i) => (i > 0 && n === L.outfits[0] ? null : resolve(n))), outfit: -1, skirtLen: 1,
      pose: -1, dlKey: -1, dlMain: 0, dlShadow: 0, dlShadowOff: 0, tris: 0, seen: -10, gen: 0, agent: null,
      // animation state (read by generators)
      seed: (L.seed % 100000) + 1, v1: r(1), v2: r(2), v3: r(3), v4: r(4), ph: r(5) * 6.283, rate: 0.9 + r(6) * 0.2, tOff: r(7) * 500,
      breathRate: 1.3 + r(8) * 0.6, cadence: 0.94 + r(9) * 0.12, armSwing: 0.75 + r(10) * 0.5,
      fem: L.fem, age: L.age, stoop: L.stoop, lean: L.lean + (r(11) - 0.5) * 0.04, idleStyle: L.idleStyle, tendStyle: L.tendStyle, girth: L.girth, belly: L.belly, robeLong: L.robeLong,
      t: 0, lt: 0, energy: 0.5, seated: false, seat: 0.45, seatKind: 0, table: 0.75, tableSet: false, atTable: false, tz: 0, tableKnown: 0,
      tbX: 1e9, tbZ: 1e9, tbKnown: false, tbHas: false, tbH: 0, tbEdge: 0.34, tbAge: 0, indoor: false, draped: true, use: 31, ownUse: 31, noSkirt: false, robed: false, src: null, shareKey: -1, drawPose: 0, shareV: (L.seed >>> 7) % SHARE_VARIANTS, dist: 0, shadowOnly: false, lastNow: -1, due: r(14), prop: 0, propA: 0, propB: 0,
      hero: 0, heroT: -1, plateX: 0, plateZ: 0, ball: 0, throwK: 0, flyRole: 0, cloak: false,
      gv: 0, phase: r(12), gaitMode: 1, slope: 0, moveW: 0, looking: 0, flyK: 0, stream: 0, bank: 0, crossLeg: 0, swayX: 0, swayZ: 0,
      // solver inputs
      headScale: L.headScale, headW: L.headW, handScale: L.handScale, shoulderW: L.shoulderW, flare: L.flare, clothK: L.clothK, hairFront: L.hairFront,
      sway: new Float32Array(3), sway2: new Float32Array(3), sv: new Float32Array(3), sv2: new Float32Array(3), twist: 0, twistV: 0,
      lookYaw: 0, lookPitch: 0, lookW: 0, time: 0, hingeY: 0.012, tipZ: 0,
      // runtime
      anim: -1, key: -1, prevAnim: 0, prevKey: -1, prev: null, fade: 1, last: null, from: null, useFrom: false, startT: 0, prevStart: 0,
      acc: 0, lastYaw: 0, yawRate: 0, snap: undefined, lx: 0, ly: 0, lz: 0, pvx: 0, pvz: 0, flutter: 0, lod: 3, fresh: true, shownA: 0, shownB: 0,
      head: new Float32Array(3), hand: new Float32Array(3), posed: false, variant: (L.seed >>> 3) & 3, windT: r(13) * 10, wx: 0, wy: 0, wz: 0, evals: 0,
      tuck: null, wasTucked: false, mYaw: NaN, mC: 0, mS: 0,
      skA: null, skP: null, skK: null, skH: -1, skT: -1, skL: -1, skI: false, skX: 0, skZ: 0, skV: -1,
    };
    for (let i = 1; i < 4; i++) if (!ch.lists[i]) ch.lists[i] = ch.lists[0];
    chars[index] = ch;
  }
  function release(ch) { if (ch.pose >= 0) { freePoses.push(ch.pose); ch.pose = -1; } ch.posed = false; ch.dlKey = -1; ch.src = null; unshare(ch); }
  // distant characters in the same situation borrow the pose of one representative
  const shared = new Map();
  function unshare(ch) { if (ch.shareKey >= 0) { if (shared.get(ch.shareKey) === ch) shared.delete(ch.shareKey); ch.shareKey = -1; ch.use = ch.ownUse; ch.noSkirt = !(ch.use & 1); } }
  function shareKeyOf(ch, a, lod) {
    if (!ch.student || a.tuck || a.hero || a.lookW > 0.3 || a.animTime !== undefined || a.gaitPhase !== undefined) return -1;
    // seated crowds rarely change: reuse the last key while nothing it depends on has moved
    if (ch.skL === lod && a.seated && ch.skA === a.anim && ch.skP === a.prop && ch.skK === a.seatKind && ch.skH === a.seatHeight && ch.skT === a.tableHeight && ch.skI === a.indoors && ch.skX === a.x && ch.skZ === a.z && a.atTable === undefined) return ch.skV;
    const key = shareKey(ch, a, lod);
    if (a.seated && a.atTable === undefined) { ch.skL = lod; ch.skA = a.anim; ch.skP = a.prop; ch.skK = a.seatKind; ch.skH = a.seatHeight; ch.skT = a.tableHeight; ch.skI = a.indoors; ch.skX = a.x; ch.skZ = a.z; ch.skV = key; }
    else ch.skL = -1;
    return key;
  }
  function shareKey(ch, a, lod) {
    const id = ANIM_IDS[a.anim]; if (id === undefined || id === ANIM_IDS.fly || id === ANIM_IDS.receive || id === ANIM_IDS.wake) return -1;
    const s = ch.scale, sp = a.speed || 0;
    let k = id * 16 + (a.prop ? PROP_IDS[a.prop] || 0 : 0);
    let q = 0;
    if (a.seated) {
      if (a.tableHeight > 0 && a.atTable === undefined) q = 1;
      const kind = SEAT[a.seatKind] ?? 0;
      if (probeTable && !(a.tableHeight > 0) && (Math.abs(a.x - ch.tbX) + Math.abs(a.z - ch.tbZ) > 0.15)) {
        const r = probeTable(a, a.seatHeight >= 0 ? a.seatHeight : 0.45);
        ch.tbX = a.x; ch.tbZ = a.z; ch.tbAge = 0; ch.tbKnown = r.known; ch.tbHas = r.has; ch.tbH = r.h; ch.tbEdge = r.edge;
      }
      if (ch.tbHas) q = 1;
      k = k * 8 + kind; q = q + 2 * Math.min(31, Math.round(((a.seatHeight ?? 0.45) / s) * 20));
    } else if (sp > 0.08) {
      if (Math.abs(a.slope || 0) > 0.15) return -1;
      q = 64 + Math.min(31, Math.round((sp / s) * 4));
      k = k * 8 + 7;
    } else { k = k * 8 + 7; if (id === ANIM_IDS.sleep) q = Math.min(31, Math.round(((a.seatHeight || 0) / s) * 20)); }
    return ((k * 128 + q) * 2 + (a.indoors ? 1 : 0)) * 8 + (lod === 3 ? ch.shareV & 1 : ch.shareV);
  }
  function remove(index) { const ch = chars[index]; if (ch) { release(ch); if (ch.agent && ch.agent.vis === ch) ch.agent.vis = null; chars[index] = null; } }

  // ------------------------------------------------------------------ draw lists
  function emitList(ch, lod, bk, startBlk) {
    const base = (Lo.draw + ch.pose * DL_VEC) * 4;
    let n = startBlk, tris = 0;
    const B = bk.block, list = ch.lists[ch.outfit];
    const lim = startBlk === 0 ? DL_BLOCKS - 400 : DL_BLOCKS;
    const put = (id) => {
      if (id < 0) return;
      let first = partTab[id * 8 + lod * 2], cnt = partTab[id * 8 + lod * 2 + 1];
      tris += cnt;
      while (cnt > 0 && n < lim) { const c = cnt < B ? cnt : B; U[base + n++] = (first | (c << 24)) >>> 0; first += c; cnt -= c; }
    };
    if (ch.tuck) { const l0 = ch.look.student ? ch.lists[0] : list; for (let i = 0; i < l0.length; i++) if (headPart[l0[i]]) put(l0[i]); }
    else for (let i = 0; i < list.length; i++) put(list[i]);
    if (ch.shownA) { const pp = propPart[ch.shownA]; if (pp) put(pp[ch.variant][0]); }
    if (ch.shownB) { const pp = propPart[ch.shownB]; if (pp) put(pp[ch.variant][1]); }
    const used = n - startBlk, inst = Math.ceil(used / bk.nb);
    const end = Math.min(DL_BLOCKS, startBlk + inst * bk.nb);
    for (let i = n; i < end; i++) U[base + i] = 0;
    return [Math.floor((end - startBlk) / bk.nb), tris];
  }

  // ------------------------------------------------------------------ per-character animation
  const PA = new Float32Array(POSE_N), PB = new Float32Array(POSE_N);
  const wtmp = [0, 0, 0];

  function readState(ch, a) {
    const s = ch.scale;
    let id = ANIM_IDS[a.anim]; if (id === undefined) id = a.speed > 0.3 ? ANIM_IDS.walk : 0;
    ch.seated = !!a.seated && id !== ANIM_IDS.fly;
    if (id === ANIM_IDS.sit && a.seated === undefined) ch.seated = true;
    ch.seatKind = SEAT[a.seatKind] ?? 0;
    if (ch.seatKind === 6) ch.seated = false;
    let sh = a.seatHeight;
    if (!(sh >= 0)) sh = ch.seated ? (ch.seatKind === 5 ? 0 : 0.45) : 0;
    ch.seat = sh / s;
    ch.tableSet = a.tableHeight > 0;
    let th = ch.tableSet ? a.tableHeight : Math.max(0.74, sh + 0.29), edge = 0.34 * s;
    ch.tableKnown = 0;
    if (!ch.seated) ch.atTable = false;
    else if (a.atTable !== undefined && a.atTable !== null) { ch.atTable = !!a.atTable; ch.tableKnown = 1; }
    else if (ch.tableSet) ch.atTable = true;
    else {
      if (probeTable && (Math.abs(a.x - ch.tbX) + Math.abs(a.z - ch.tbZ) > 0.15 || ch.tbAge > 4)) {
        const r = probeTable(a, sh);
        ch.skL = -1; ch.tbX = a.x; ch.tbZ = a.z; ch.tbAge = ch.v1 * 2; ch.tbKnown = r.known; ch.tbHas = r.has; ch.tbH = r.h; ch.tbEdge = r.edge;
      }
      if (ch.tbKnown) {
        ch.tableKnown = 1; ch.atTable = ch.tbHas;
        if (ch.tbHas) { th = ch.tbH; edge = ch.tbEdge; }
      } else {
        ch.atTable = ch.seatKind <= 2 && (TABLE_ANIMS.has(id) || (id === ANIM_IDS.read && ch.seatKind <= 1 && ch.v3 < 0.6) || (id === ANIM_IDS.sleep && ch.seatKind <= 1));
      }
    }
    ch.table = th / s;
    // animations assume the table edge 0.32 model units ahead
    ch.tz = ch.atTable ? clamp(edge / s - 0.32, -0.1, 0.14) : 0;
    ch.prop = a.prop ? PROP_IDS[a.prop] || 0 : 0;
    ch.indoor = !!a.indoors;
    ch.tuck = a.tuck && id === ANIM_IDS.sleep && !ch.seated ? a.tuck : null;
    ch.energy = a.energy ?? 0.5;
    ch.hero = ch.seated && a.hero ? a.hero.side || 1 : 0;
    ch.heroT = ch.hero && a.hero.t !== undefined ? a.hero.t : -1;
    if (ch.hero) { ch.atTable = false; ch.tz = 0; ch.tableKnown = 1; }
    if (a.plate && ch.seated) { ch.plateX = a.plate[0] / s; ch.plateZ = a.plate[1] / s; } else ch.plateZ = 0;
    return id;
  }

  // smoothing factors shared by everyone animated with the same step
  let kDt = -1, k8 = 0, k10 = 0, k5 = 0;
  function animate(ch, a, dt, now, snapIt) {
    if (dt !== kDt) { kDt = dt; k8 = 1 - Math.exp(-dt * 8); k10 = 1 - Math.exp(-dt * 10); k5 = 1 - Math.exp(-dt * 5); }
    const s = ch.scale;
    const prevSeated = ch.seated, prevSeat = ch.seat, prevProp = ch.prop, prevTable = ch.atTable, prevKind = ch.seatKind;
    ch.tbAge += dt;
    const id = readState(ch, a);
    const speed = Math.max(0, a.speed || 0);
    const flying = id === ANIM_IDS.fly;
    const key = id * 4 + (ch.seated ? 1 : 0) + (ch.atTable ? 2 : 0) + ch.prop * 256;
    // mounting moves the origin from the floor to the handle, so there is nothing sensible to blend
    if (!snapIt && ch.anim >= 0 && flying !== (ch.anim === ANIM_IDS.fly)) snapIt = 2;
    if (!snapIt && !!ch.tuck !== !!ch.wasTucked) snapIt = 2;
    ch.wasTucked = !!ch.tuck;

    ch.t = now * ch.rate + ch.tOff; ch.time = ch.t;
    if (snapIt || ch.anim < 0) {
      ch.anim = id; ch.key = key; ch.fade = 1; ch.useFrom = false;
      // first sight: one-shots start part-way through, desynchronised
      ch.startT = now - (snapIt === 2 ? 0 : (id === ANIM_IDS.receive || id === ANIM_IDS.wake ? hashf(ch.seed + ((now * 10) | 0)) * 2.5 : 1 + ch.v1 * 5));
      if (a.animTime !== undefined) ch.startT = now - a.animTime;
    } else if (key !== ch.key) {
      if (ch.fade < 1 && ch.last) { (ch.from ||= new Float32Array(POSE_N)).set(ch.last); ch.useFrom = true; }
      else {
        ch.useFrom = false;
        const pv = ch.prev || (ch.prev = { anim: 0, seated: false, seat: 0, prop: 0, atTable: false, seatKind: 0, startT: 0 });
        pv.anim = ch.anim; pv.seated = prevSeated; pv.seat = prevSeat; pv.prop = prevProp; pv.atTable = prevTable; pv.seatKind = prevKind; pv.startT = ch.startT;
      }
      // keep one-shot clocks running if only the prop changed
      if (id !== ch.anim) ch.startT = now;
      ch.anim = id; ch.key = key; ch.fade = 0;
    }
    if (a.animTime !== undefined) ch.startT = now - a.animTime;
    ch.lt = Math.max(0, now - ch.startT);

    // ---- gait
    const gv = speed / s;
    const canWalk = !ch.seated && !flying && id !== ANIM_IDS.sleep;
    const loco = isLoco(id);
    const wantMove = canWalk && (loco ? speed > 0.08 : speed > 0.3) ? 1 : 0;
    if (loco) ch.gaitMode = id; else if (wantMove || ch.moveW === 0) ch.gaitMode = ANIM_IDS.walk;
    const k = snapIt ? 1 : k8;
    ch.moveW = snapIt ? wantMove : ch.moveW + clamp(wantMove - ch.moveW, -dt * 5, dt * 5);
    if (!canWalk) ch.moveW = 0;
    if (wantMove || snapIt) ch.gv = snapIt || ch.gv < 0.05 ? gv : ch.gv + (gv - ch.gv) * k10;
    ch.slope += ((a.slope || 0) - ch.slope) * k;
    if (ch.moveW > 0) {
      const g = gait(Math.max(ch.gv, 0.3), ch.gaitMode, ch.slope, ch);
      // advance by actual ground speed so planted feet stay fixed
      const adv = wantMove ? gv : ch.gv * 0.5;
      ch.phase += (adv / g.stride) * dt;
      if (snapIt) ch.phase = hashf(ch.seed) + (now * gv) / g.stride;
      ch.phase -= Math.floor(ch.phase);
    }
    if (a.gaitPhase !== undefined) ch.phase = a.gaitPhase;

    // ---- flight
    const vx = a.vx || 0, vy = a.vy || 0, vz = a.vz || 0;
    if (flying) {
      const fs = Math.max(speed, Math.hypot(vx, vy, vz));
      const fk = sstep(1.0, 11, fs);
      ch.flyK += (fk - ch.flyK) * (snapIt ? 1 : 1 - Math.exp(-dt * 3));
      ch.stream = 0.25 + 0.75 * sstep(1, 10, fs);
      const kb = snapIt ? 1 : 1 - Math.exp(-dt * 9);
      ch.ball += ((a.ball || 0) - ch.ball) * kb; ch.throwK += ((a.throwK || 0) - ch.throwK) * kb;
      ch.flyRole = a.flyRole || 0;
      ch.bank += (clamp(a.roll || 0, -1.2, 1.2) - ch.bank) * (snapIt ? 1 : 1 - Math.exp(-dt * 6));
    } else { ch.stream = 0; ch.flyK = 0; ch.bank = 0; ch.ball = ch.throwK = 0; }

    // ---- cloth springs (model space)
    const yaw = a.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    let wvx = vx, wvz = vz;
    if (!vx && !vz && speed > 0) { wvx = sy * speed; wvz = cy * speed; }
    let dyaw = wrapA(yaw - ch.lastYaw);
    ch.lastYaw = yaw;
    if (snapIt) { ch.yawRate = 0; dyaw = 0; }
    else if (dt > 0) ch.yawRate += (clamp(dyaw / dt, -8, 8) - ch.yawRate) * k10;
    const indoor = !!a.indoors;
    ch.windT -= dt;
    if (indoor) { ch.wx = ch.wy = ch.wz = 0; }
    else if (ch.windT <= 0 || snapIt) {
      wtmp[0] = a.x; wtmp[1] = a.y + 1; wtmp[2] = a.z;
      const w = ctx.world.windAt(wtmp); ch.wx = w[0] || 0; ch.wy = w[1] || 0; ch.wz = w[2] || 0;
      ch.windT = 0.15 + ch.v2 * 0.2 + ch.lod * 0.25;
    }
    // relative air flow in model space
    if (!flying) { const hs = hyp(wvx, wvz), lim = Math.max(speed, 0.5) * 1.3 + 0.5; if (hs > lim) { wvx *= lim / hs; wvz *= lim / hs; } }
    let ax = ch.wx - wvx, az = ch.wz - wvz, ay = ch.wy - (flying ? vy : clamp(vy, -1.5, 1.5) * 0.5);
    let lx = ax * cy - az * sy, lz = ax * sy + az * cy;
    const air = hyp(lx, lz);
    const gust = indoor ? 0 : 0.75 + 0.25 * Math.sin(now * 1.3 + ch.ph) * Math.sin(now * 0.71 + ch.ph * 2);
    const mag = (0.16 * (1 - Math.exp(-air / 5))) * (indoor ? 0.8 : mix(1, gust, sat(hyp(ch.wx, ch.wz) / (air + 0.01))));
    let tx = air > 1e-3 ? (lx / air) * mag : 0, tz = air > 1e-3 ? (lz / air) * mag : 0, ty = clamp(ay * 0.01, -0.08, 0.1);
    // gait-driven pendulum and acceleration lag
    if (ch.moveW > 0) { tx += Math.sin(ch.phase * 6.2832 - 0.6) * 0.03 * ch.moveW; tz += Math.sin(ch.phase * 12.566 - 0.8) * 0.018 * ch.moveW; }
    tx += clamp(ch.yawRate * 0.012, -0.06, 0.06);
    if (!indoor) { tx += Math.sin(now * 2.1 + ch.ph) * 0.006 * Math.min(air, 4) * 0.5; }
    const twistT = clamp(-ch.yawRate * 0.06, -0.3, 0.3);
    if (snapIt) {
      ch.sway[0] = tx; ch.sway[1] = ty; ch.sway[2] = tz; ch.sway2[0] = tx; ch.sway2[1] = ty; ch.sway2[2] = tz;
      ch.sv.fill(0); ch.sv2.fill(0); ch.twist = 0; ch.twistV = 0;
    } else if (dt > 0) {
      // inertial kick from velocity change
      const dvx = wvx - ch.pvx, dvz = wvz - ch.pvz;
      const kx = clamp(dvx * cy - dvz * sy, -2, 2), kz = clamp(dvx * sy + dvz * cy, -2, 2);
      ch.sv[0] -= kx * 0.18; ch.sv[2] -= kz * 0.18; ch.sv2[0] -= kx * 0.3; ch.sv2[2] -= kz * 0.3;
      // turning drags the cloth around
      if (dyaw !== 0) { const c2 = Math.cos(-dyaw * 0.5), s2 = Math.sin(-dyaw * 0.5); let q = ch.sway, x = q[0], z = q[2]; q[0] = x * c2 + z * s2; q[2] = -x * s2 + z * c2; q = ch.sway2; x = q[0]; z = q[2]; q[0] = x * c2 + z * s2; q[2] = -x * s2 + z * c2; }
      const steps = dt > 0.034 ? Math.ceil(dt / 0.034) : 1, h = Math.min(dt, 0.25) / steps;
      for (let i = 0; i < steps; i++) {
        spring(ch.sway, ch.sv, tx, ty, tz, 48, 6.5, h);
        spring(ch.sway2, ch.sv2, tx * 1.1, ty, tz * 1.1, 38, 4.5, h);
        ch.twistV += ((twistT - ch.twist) * 50 - ch.twistV * 7) * h; ch.twist += ch.twistV * h;
      }
      const m = hyp(ch.sway[0], ch.sway[2]); if (m > 0.2) { ch.sway[0] *= 0.2 / m; ch.sway[2] *= 0.2 / m; }
      const m2 = hyp(ch.sway2[0], ch.sway2[2]); if (m2 > 0.25) { ch.sway2[0] *= 0.25 / m2; ch.sway2[2] *= 0.25 / m2; }
    }
    ch.pvx = wvx; ch.pvz = wvz;
    ch.swayX = ch.sway2[0]; ch.swayZ = ch.sway2[2];
    const flut = flying ? 0.012 + ch.stream * 0.03 : Math.min(0.03, air * 0.004) * (indoor ? 0.5 : 1);
    ch.flutter += (now === ch.lastNow ? 0 : dt) * (3 + Math.min(air, 20) * 0.9);
    ch.flutter %= 6283.1853; ch.lastNow = now;

    // ---- look at
    let lw = a.lookW || 0;
    if (lw > 0) {
      const hy = a.y + (flying ? 0.6 : ch.seated ? (ch.seat + 0.65) : 1.55) * s;
      const dx = a.lookX - a.x, dy = a.lookY - hy, dz = a.lookZ - a.z;
      const mx = dx * cy - dz * sy, mz = dx * sy + dz * cy, hd = hyp(mx, mz);
      if (hd > 0.05 || Math.abs(dy) > 0.05) {
        let lyaw = Math.atan2(mx, mz), lp = -Math.atan2(dy, Math.max(hd, 0.2));
        // targets far behind fade out instead of flipping sides
        lw *= 1 - sstep(1.9, 2.6, Math.abs(lyaw));
        lyaw = clamp(lyaw, -1.4, 1.4); lp = clamp(lp, -0.9, 0.7);
        const kk = snapIt || ch.lookW < 0.01 ? 1 : 1 - Math.exp(-dt * 7);
        ch.lookYaw += (lyaw - ch.lookYaw) * kk; ch.lookPitch += (lp - ch.lookPitch) * kk;
      } else lw = 0;
    }
    ch.lookW += (sat(lw) - ch.lookW) * (snapIt ? 1 : k5);
    ch.looking = ch.lookW > 0.3 ? 1 : 0;

    // ---- evaluate + crossfade
    evaluate(PA, ch, id);
    let pa = ch.propA, pb = ch.propB;
    if (ch.fade < 1) {
      ch.fade = Math.min(1, ch.fade + dt / FADE);
      const w = ch.fade * ch.fade * (3 - 2 * ch.fade);
      let src = ch.from;
      if (!ch.useFrom) {
        const pv = ch.prev, cS = ch.seated, cH = ch.seat, cP = ch.prop, cT = ch.atTable, cK = ch.seatKind, cL = ch.lt, cM = ch.moveW;
        ch.seated = pv.seated; ch.seat = pv.seat; ch.prop = pv.prop; ch.atTable = pv.atTable; ch.seatKind = pv.seatKind; ch.lt = now - pv.startT;
        if (pv.seated) ch.moveW = 0;
        evaluate(PB, ch, pv.anim);
        if (w < 0.35 && pa === 0 && pb === 0) { pa = ch.propA; pb = ch.propB; copyProp(PA, PB); ch.propA = pa; ch.propB = pb; }
        else if (ch.propA !== pa || ch.propB !== pb) copyProp(PB, PA);
        ch.seated = cS; ch.seat = cH; ch.prop = cP; ch.atTable = cT; ch.seatKind = cK; ch.lt = cL; ch.moveW = cM;
        src = PB;
      } else copyProp(src, PA);
      if (ch.fade < 1) {
        resolveArms(src, ch); resolveArms(PA, ch);
        blendPose(PA, src, PA, w);
      }
    }
    ch.propA = pa; ch.propB = pb;
    if (ch.lod <= 1 || ch.fade < 1) (ch.last ||= new Float32Array(POSE_N)).set(PA); else if (ch.last) ch.last = null;

    solve(PA, ch);
    if (ch.tuck) pinHead(ch.tuck[0] / s, ch.tuck[1] / s, ch.tuck[2] / s);
    const o = (Lo.pose + ch.pose * POSE_SIZE) * 4;
    const sw = PA[P.lie] > 0.5 ? 0 : 1;
    F[o] = ch.sway[0] * 0.25 * sw * (flying ? 0 : 1); F[o + 1] = 0; F[o + 2] = ch.sway[2] * 0.25 * sw * (flying ? 0 : 1); F[o + 3] = flut * sw * ch.clothK;
    F[o + 4] = ch.flutter; F[o + 5] = PA[P.eyes]; F[o + 6] = PA[P.glow]; F[o + 7] = a.voiceMouth !== undefined ? a.voiceMouth : PA[P.mouth];
    F[o + 9] = indoor ? 1 : 0;
    F[o + 10] = flying ? 0.4 + ch.stream * 0.6 : 0;
    F[o + 11] = !flying && !ch.seated && ch.lod < 2 && sw ? ch.moveW * (1 - PA[P.sit]) : 0;
    const hk = ch.hero ? a.hero : null;
    if (hk && hk.light) { const fl = 0.94 + 0.06 * Math.sin(now * 7.1) * Math.sin(now * 4.3 + 1); F[o + 12] = hk.light[0]; F[o + 13] = hk.light[1]; F[o + 14] = hk.light[2]; F[o + 15] = (hk.glow ?? 0) * fl; }
    else F[o + 15] = 0;
    writeBones(F, o + POSE_HDR * 4);
    dirtyPose[ch.pose] = 1; if (ch.pose < dirtyLo) dirtyLo = ch.pose; if (ch.pose > dirtyHi) dirtyHi = ch.pose;
    ch.head[0] = OUT.head[0]; ch.head[1] = OUT.head[1]; ch.head[2] = OUT.head[2];
    if (pa === PR.wand) { ch.hand[0] = OUT.tip[0]; ch.hand[1] = OUT.tip[1]; ch.hand[2] = OUT.tip[2]; }
    else if (pa === PR.lantern) { ch.hand[0] = OUT.hand[3]; ch.hand[1] = OUT.hand[4] - 0.2; ch.hand[2] = OUT.hand[5]; } // glow centre, where a carried light belongs
    else { ch.hand[0] = OUT.hand[3]; ch.hand[1] = OUT.hand[4]; ch.hand[2] = OUT.hand[5]; }
    ch.shownA = pa; ch.shownB = pb;
    ch.posed = true;
  }

  function spring(x, v, tx, ty, tz, k, d, h) {
    v[0] += ((tx - x[0]) * k - v[0] * d) * h; v[1] += ((ty - x[1]) * k - v[1] * d) * h; v[2] += ((tz - x[2]) * k - v[2] * d) * h;
    x[0] += v[0] * h; x[1] += v[1] * h; x[2] += v[2] * h;
  }

  // ------------------------------------------------------------------ frame update
  const cand = new Array(capacity), candD = new Float32Array(capacity);
  const hist = new Uint32Array(256);

  const M = new Float32Array(16);
  const HB = 256, HMAX = 120; // histogram over distance for cap enforcement
  const hbin = (d) => Math.min(HB - 1, (Math.sqrt(d / HMAX) * HB) | 0);
  const HD = new Float64Array(HB); for (let b = 0; b < HB; b++) HD[b] = ((b / HB) ** 2) * HMAX;
  const caps = [0, 0, 0], cut = [0, 0, 0];

  let lc0 = 0, lc1 = 0, lc2 = 0, lc3 = 0, tick = 0, evalBudget = EVAL_BUDGET;
  function update(dt, agents, count) {
    const c0 = performance.now();
    if (count === undefined) count = agents.length;
    if (!(dt > 0)) dt = 0;
    frame++;
    const now = ctx.clock.time;
    const cam = ctx.camera, cp = cam.position;
    const aspect = cam.aspect || 16 / 9;
    const tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * aspect;
    const lodK = tv / Math.tan((55 * Math.PI) / 360);
    const pitch = clamp(cam.pitch, -1.5699, 1.5699), cpi = Math.cos(pitch);
    const fx = -Math.sin(cam.yaw) * cpi, fy = Math.sin(pitch), fz = -Math.cos(cam.yaw) * cpi;
    let rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // cross(right, fwd)
    // side plane normals (pointing inward), normalised
    const nh = 1 / Math.hypot(1, th), nvv = 1 / Math.hypot(1, tv);
    const qk = mix(0.45, 1, quality) * (quality > 1 ? quality : 1);
    const d0 = LOD_DIST[0] * qk, d1 = LOD_DIST[1] * qk, d2 = LOD_DIST[2] * qk, d3 = LOD_DIST[3] * mix(0.5, 1, Math.min(1, quality));
    const extraViews = gatherViews();

    let n = 0; hist.fill(0);
    const live = bake.done ? count : 0; // hold off drawing until the textures exist
    const cx0 = cp[0], cy0 = cp[1], cz0 = cp[2], rolled = !!cam.roll;
    for (let i = 0; i < live; i++) {
      const a = agents[i];
      if (!a) continue;
      const ch = chars[a.index];
      if (!ch) continue;
      if (ch.agent !== a) ch.agent = a;
      if (a.hidden) continue;
      const s = ch.scale;
      const dx = a.x - cx0, dy = a.y + 0.9 * s - cy0, dz = a.z - cz0;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const ld = s > 1.2 ? (dist * lodK) / 1.25 : dist * lodK;
      if (ld > d3) continue;
      let r = 1.3 * s + 0.4;
      const z = dx * fx + dy * fy + dz * fz;
      if (z <= -(r + 1) && dist >= 14 && !extraViews) continue;
      if (a.anim === 'fly') r += 1;
      let vis = z > -r;
      if (vis) {
        const x = dx * rx + dz * rz;
        if ((Math.abs(x) - z * th) * nh > r) vis = false;
        else { const y = dx * ux + dy * uy + dz * uz; if ((Math.abs(y) - z * tv) * nvv > r + (rolled ? r + z * 0.5 : 0)) vis = false; }
      }
      let shadowOnly = false;
      if (!vis) {
        if (dist < 14 && !a.indoors) shadowOnly = true;
        else if (extraViews && inViews(a.x, a.y + 1, a.z, r)) vis = true;
        if (!vis && !shadowOnly) continue;
      }
      if (ch.shadowOnly !== shadowOnly) ch.shadowOnly = shadowOnly;
      ch.dist = dist;
      // hysteresis keeps LOD stable
      let d = ld; if ((ch.posed || ch.src) && ch.lod < 3 && d > LOD_DIST[ch.lod] * qk) d *= 0.93;
      if (d < 60 && a.hero && a.seated) d *= 0.3; // the featured reader keeps full detail
      cand[n] = ch; candD[n] = d; n++;
      if (!shadowOnly) hist[hbin(d)]++;
    }
    // enforce caps through the histogram
    caps[0] = Math.max(4, Math.round(LOD_CAP[0] * Math.min(1, 0.4 + quality * 0.6))); caps[1] = Math.round(LOD_CAP[1] * mix(0.5, 1, Math.min(quality, 1))); caps[2] = LOD_CAP[2];
    cut[0] = d0; cut[1] = d1; cut[2] = d2;
    { let acc = 0, l = 0, startAcc = 0;
      for (let b = 0; b < HB && l < 3; b++) {
        acc += hist[b];
        const hb = HD[b];
        while (l < 3 && (acc - startAcc > caps[l] || hb > cut[l])) { if (acc - startAcc > caps[l]) cut[l] = Math.min(cut[l], hb); startAcc = acc - hist[b]; l++; if (l < 3 && cut[l] < cut[l - 1]) cut[l] = cut[l - 1]; }
      }
    }

    // free stale pose slots first when under pressure
    if (freePoses.length < n) for (let i = 0; i < capacity; i++) { const ch = chars[i]; if (ch && ch.pose >= 0 && ch.seen < frame - 1) release(ch); }

    for (const b of allB) { b.prev = b.n; b.n = 0; b.lo = b.cap; b.hi = 0; }
    const lc = stats.lod; lc[0] = lc[1] = lc[2] = lc[3] = 0;
    let tris = 0, evals = 0, mid = 0;
    // time-based update rates; slow the shared tick when the crowd would exceed the budget
    const want = lc1 + lc2 / 2 + lc3 / 4;
    const sharing = n > SHARE_MIN && opts.sharePoses !== false;
    let own2 = 0, own3 = 0, nShared = 0;
    // LOD0 always updates; the rest share what is left of the budget, which adapts to the measured cost
    const avail = Math.max(24, evalBudget - lc0);
    const hz = clamp(avail / Math.max(1e-3, want * Math.min(Math.max(dt, 1 / 240), 1 / 30)), 6, 30);
    tick += dt * hz;
    const budget = lc0 + avail * 1.5;
    const cut0 = cut[0], cut1 = cut[1], cut2 = cut[2];
    inst = ctx.scene.instances.f32;

    for (let i = 0; i < n; i++) {
      const ch = cand[i], a = ch.agent, d = candD[i];
      let lod = d < cut0 ? 0 : d < cut1 ? 1 : d < cut2 ? 2 : 3;
      if (forceLod >= 0) lod = forceLod; else if (a.forceLod !== undefined) lod = a.forceLod; else { while (lod < 3 && lc[lod] >= caps[lod] + (lod ? 8 : 0)) lod++; }
      if (ch.shadowOnly) lod = Math.max(lod, 1);
      if (ch.pose < 0) { if (!freePoses.length) continue; ch.pose = freePoses.pop(); ch.posed = false; ch.dlKey = -1; }
      const outfit = ch.student ? OUTFIT_IDS[a.outfit] ?? 0 : 0;
      if (outfit !== ch.outfit) writeLook(ch, outfit);

      const gap = frame - ch.seen;
      let snapIt = 0;
      if (ch.gen !== resetGen || ch.anim < 0 || (a.snap !== ch.snap)) snapIt = 1;
      else if (gap > 1 && (Math.abs(a.x - ch.lx) + Math.abs(a.z - ch.lz) > 3 || gap > 90)) snapIt = 1;
      if (!snapIt && gap > 20) snapIt = 1;
      if (!snapIt && (a.tuck ? a.anim === 'sleep' && !a.seated : false) !== (ch.tuck !== null && ch.tuck !== undefined)) snapIt = 1;
      if (ch.gen !== resetGen) ch.gen = resetGen;
      if (ch.snap !== a.snap) ch.snap = a.snap;
      ch.seen = frame;
      const lodChanged = lod !== ch.lod;
      if (lodChanged) ch.lod = lod;
      ch.acc += dt;
      let src = null;
      if (sharing && lod >= 2 && (dt > 0 || !ch.posed || ch.src)) {
        const key = shareKeyOf(ch, a, lod);
        if (key !== ch.shareKey) unshare(ch);
        if (key >= 0) {
          const L = shared.get(key);
          if (L && L !== ch && L.posed && L.pose >= 0 && L.seen >= frame - 1 && L.gen === resetGen && L.shareKey === key) src = L;
          else if (L !== ch) { shared.set(key, ch); ch.shareKey = key; ch.use = 31; ch.noSkirt = false; if (!snapIt) snapIt = 1; }
        }
      } else if (ch.shareKey >= 0 && (dt > 0 || lod < 2)) { unshare(ch); if (!snapIt && dt === 0) snapIt = 1; }
      if (src) {
        if (ch.src !== src) ch.src = src;
        ch.posed = false; ch.acc = 0; ch.anim = src.anim; ch.shownA = src.shownA; ch.shownB = src.shownB; nShared++;
      } else if (ch.src) { ch.src = null; snapIt = 1; }
      if (!src) { if (lod === 2) own2++; else if (lod === 3) own3++; }
      ch.drawPose = src ? src.pose : ch.pose;
      let doEval = !src && (snapIt || !ch.posed);
      if (!doEval && !src && dt > 0) {
        if (lod === 0) doEval = true;
        else {
          const div = ch.fade < 1 ? 1 : LOD_DIV[lod];
          const slotT = Math.floor(tick / div + (((ch.pose / CHUNK) | 0) * 0.618034) % 1);
          if ((slotT !== ch.due || lodChanged) && (evals < budget || ch.acc > 0.4)) { doEval = true; ch.due = slotT; }
        }
      }
      if (!doEval && dt === 0 && ch.posed) {
        // frozen: only react to explicit state changes made while frozen
        const id = ANIM_IDS[a.anim] ?? 0;
        if (id !== ch.anim && a.anim !== undefined && ANIM_IDS[a.anim] !== undefined) { snapIt = 1; doEval = true; }
      }
      if (doEval) {
        ch.tipZ = 0.27; ch.hingeY = 0.02;
        animate(ch, a, snapIt ? 0 : Math.min(ch.acc, 0.25), now, snapIt);
        ch.acc = 0; evals++;
      }
      const ax = a.x, ay = a.y, az = a.z;
      ch.lx = ax; ch.ly = ay; ch.lz = az;

      // draw list
      const wantShadow2 = lod === 2 && !a.indoors && ch.dist < 40 && mid < 150 && quality > 0.5;
      const dlKey = ((lod * 16 + ch.shownA) * 16 + ch.shownB) * 2 + (ch.shadowOnly ? 1 : 0) + (wantShadow2 ? 4096 : 0) + (ch.tuck ? 8192 : 0);
      if (dlKey !== ch.dlKey) {
        ch.dlKey = dlKey;
        const [ni, nt] = emitList(ch, lod, buckets[lod], 0);
        ch.dlMain = ni; ch.tris = nt; ch.dlShadow = 0;
        if (lod === 0) { ch.dlShadowOff = ni * buckets[0].nb; ch.dlShadow = emitList(ch, 1, shadowB, ch.dlShadowOff)[0]; }
        dirtyDL[ch.pose] = 1; if (ch.pose < dirtyLo) dirtyLo = ch.pose; if (ch.pose > dirtyHi) dirtyHi = ch.pose;
      }
      // transform
      const s = ch.scale, yaw = a.yaw || 0;
      if (ch.anim === ANIM_IDS.fly) {
        // R = Ry(yaw) * Rx(-pitch) * Rz(roll): +pitch nose up, +roll banks right (left side up)
        const p = -(a.pitch || 0), r = a.roll || 0;
        const cx = Math.cos(p), sx = Math.sin(p), cyy = Math.cos(yaw), syy = Math.sin(yaw), cz = Math.cos(r), sz = Math.sin(r);
        M[0] = (cyy * cz + syy * sx * sz) * s; M[1] = cx * sz * s; M[2] = (-syy * cz + cyy * sx * sz) * s;
        M[4] = (-cyy * sz + syy * sx * cz) * s; M[5] = cx * cz * s; M[6] = (syy * sz + cyy * sx * cz) * s;
        M[8] = syy * cx * s; M[9] = -sx * s; M[10] = cyy * cx * s;
      } else {
        if (yaw !== ch.mYaw) { ch.mYaw = yaw; ch.mC = Math.cos(yaw) * s; ch.mS = Math.sin(yaw) * s; }
        const c = ch.mC, sn = ch.mS; M[0] = c; M[1] = 0; M[2] = -sn; M[4] = 0; M[5] = s; M[6] = 0; M[8] = sn; M[9] = 0; M[10] = c;
      }

      M[12] = ax; M[13] = ay; M[14] = az;
      const dlBase = ch.pose * DL_VEC;
      if (ch.shadowOnly) { if (lod === 1) submit(shadowB, ch.dlMain, dlBase, ch, lod); }
      else {
        submit(buckets[lod], ch.dlMain, dlBase, ch, lod);
        if (lod === 0) submit(shadowB, ch.dlShadow, dlBase + ch.dlShadowOff / 4, ch, lod);
        if (wantShadow2) { submit(midShadow, ch.dlMain, dlBase, ch, lod); mid++; }
        lc[lod]++; tris += ch.tris;
      }
    }
    lc0 = lc[0]; lc1 = lc[1]; lc2 = own2; lc3 = own3; stats.shared = nShared;
    for (const b of allB) { b.batch.setCount(b.n); if (b.hi > b.lo) b.batch.markDirty(b.lo, b.hi - b.lo); }
    flush();
    stats.visible = lc[0] + lc[1] + lc[2] + lc[3]; stats.triangles = tris; stats.evaluated = evals;
    const ms = performance.now() - c0;
    if (dt > 0) {
      cpuMs = cpuMs ? cpuMs + (Math.min(ms, 8) - cpuMs) * 0.05 : Math.min(ms, 8);
      if (cpuMs > CPU_TARGET) evalBudget = Math.max(50, evalBudget - 0.5); else if (cpuMs < CPU_TARGET * 0.8) evalBudget = Math.min(EVAL_BUDGET, evalBudget + 0.25);
    } stats.cpuMs = +cpuMs.toFixed(3); stats.lastMs = ms;
  }

  let inst = null;
  function submit(bk, cnt, off, ch, lod) {
    if (cnt <= 0) return;
    const f = inst;
    const vecPer = bk.nb / 4, w = bk.shift + lod * 8, base = bk.batch.dataOffset;
    let o = base + bk.n * 24;
    // unchanged since last frame (stationary characters): skip the rewrite and the upload
    if (bk.n + cnt <= bk.prev && f[o + 16] === ch.drawPose && f[o + 17] === ch.index && f[o + 3] === M[12] && f[o + 7] === M[13] && f[o + 11] === M[14] &&
      f[o] === M[0] && f[o + 2] === M[8] && f[o + 5] === M[5] && f[o + 6] === M[9] && f[o + 19] === w && f[o + 18] === off && f[o + (cnt - 1) * 24 + 18] === off + (cnt - 1) * vecPer) { bk.n += cnt; return; }
    if (bk.n < bk.lo) bk.lo = bk.n;
    const m0 = M[0], m1 = M[1], m2 = M[2], m4 = M[4], m5 = M[5], m6 = M[6], m8 = M[8], m9 = M[9], m10 = M[10], m12 = M[12], m13 = M[13], m14 = M[14], dp = ch.drawPose, ix = ch.index;
    const end = Math.min(cnt, bk.cap - bk.n);
    for (let i = 0; i < end; i++, o += 24) {
      f[o] = m0; f[o + 1] = m4; f[o + 2] = m8; f[o + 3] = m12;
      f[o + 4] = m1; f[o + 5] = m5; f[o + 6] = m9; f[o + 7] = m13;
      f[o + 8] = m2; f[o + 9] = m6; f[o + 10] = m10; f[o + 11] = m14;
      f[o + 16] = dp; f[o + 17] = ix; f[o + 18] = off + i * vecPer; f[o + 19] = w;
    }
    if (end > 0) bk.n += end;
    if (bk.n > bk.hi) bk.hi = bk.n;
  }

  function flushRange(flags, base, size) {
    let i = dirtyLo;
    const hiI = Math.min(maxPoses, dirtyHi + 1);
    while (i < hiI) {
      if (!flags[i]) { i++; continue; }
      let j = i, last = i;
      while (j < hiI && j - last < 6) { if (flags[j]) { last = j; flags[j] = 0; } j++; }
      const o = (base + i * size) * 16;
      dev.queue.writeBuffer(buf, o, dyn, o, (last - i + 1) * size * 16);
      i = last + 1;
    }
  }
  function flush() {
    if (appMax >= appMin) { const o = (Lo.app + appMin * APP_SIZE) * 16; dev.queue.writeBuffer(buf, o, dyn, o, (appMax - appMin + 1) * APP_SIZE * 16); appMin = Infinity; appMax = -1; }
    if (dirtyHi >= dirtyLo) { flushRange(dirtyDL, Lo.draw, DL_VEC); flushRange(dirtyPose, Lo.pose, POSE_SIZE); dirtyLo = maxPoses; dirtyHi = -1; }
  }

  // secondary (portal/custom) views
  const views = [];
  function gatherViews() {
    views.length = 0;
    const av = ctx.renderer.activeViews;
    if (av) for (const v of av) if (v.kind !== 'reflection' && (v.mask & 128) && v.planes && v.position) views.push(v);
    return views.length > 0;
  }
  function inViews(x, y, z, r) {
    for (const v of views) {
      const p = v.planes; let ok = Math.hypot(x - v.position[0], y - v.position[1], z - v.position[2]) < 80;
      for (let i = 0; ok && i < 6; i++) if (p[i * 4] * x + p[i * 4 + 1] * y + p[i * 4 + 2] * z + p[i * 4 + 3] < -r) ok = false;
      if (ok) return true;
    }
    return false;
  }

  function toWorld(ch, v, out) {
    const a = ch.agent, s = ch.look.scale, c = Math.cos(a.yaw || 0), n = Math.sin(a.yaw || 0);
    out[0] = a.x + (v[0] * c + v[2] * n) * s; out[1] = a.y + v[1] * s; out[2] = a.z + (-v[0] * n + v[2] * c) * s;
    return true;
  }
  const fb = [0, 0, 0];
  function fallbackPos(ch, out, hand) {
    const a = ch.agent; if (!a) return false;
    const fly = a.anim === 'fly', lie = a.anim === 'sleep' && !a.seated;
    const y = fly ? 0.55 : lie ? (a.seatHeight || 0) / ch.look.scale + 0.15 : a.seated ? (a.seatHeight ?? 0.45) / ch.look.scale + 0.68 : 1.56;
    if (hand) { fb[0] = -0.22; fb[1] = fly ? 0.05 : lie ? y : y - 0.6; fb[2] = 0.15; } else { fb[0] = 0; fb[1] = y; fb[2] = lie ? -0.6 : fly ? 0.3 : 0.08; }
    return toWorld(ch, fb, out);
  }

  stats.initMs = Math.round(performance.now() - t0); stats.geoMs = Math.round(tGeo);
  stats.initParts = [tg0 - t0, tw0 - tg0, tw2 - tw0, performance.now() - tw2].map(Math.round);
  bake.ready.then(() => { stats.bakeMs = Math.round(performance.now() - t0); });
  // let capture tooling (renderer.whenIdle) wait for the bake as it does for pipelines
  if (typeof ctx.renderer._track === 'function') ctx.renderer._track(bake.ready);

  return {
    add, remove, update, canTuck: true,
    reset() { resetGen++; shared.clear(); for (let i = 0; i < capacity; i++) if (chars[i]) { chars[i].tbX = 1e9; chars[i].skL = -1; } },
    getHeadPos(i, out) { const ch = chars[i]; if (!ch || !ch.agent) return false; const s = ch.src || ch; return (ch.posed || ch.src) && ch.seen >= frame - 1 ? toWorld(ch, s.head, out) : fallbackPos(ch, out, false); },
    getHandPos(i, out) { const ch = chars[i]; if (!ch || !ch.agent) return false; const s = ch.src || ch; return (ch.posed || ch.src) && ch.seen >= frame - 1 ? toWorld(ch, s.hand, out) : fallbackPos(ch, out, true); },
    stats() { return { visible: stats.visible, lod: stats.lod.slice(), triangles: stats.triangles, cpuMs: stats.cpuMs, evaluated: stats.evaluated, shared: stats.shared || 0, initMs: stats.initMs }; },
    setQuality(k) { quality = clamp(+k || 0, 0, 1.5); },
    ready: bake.ready,
    dispose() { bake.cancelled = true; for (const b of allB) b.batch.remove(); buf.destroy(); tex.destroy(); },
    _debug: { setLod(l) { forceLod = l; }, chars, stats, lib, buckets: allB },
  };
}
