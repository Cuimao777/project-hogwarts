// Living portraits: frames, canvases and the society of sitters that inhabits them.
import { rng, clamp, damp, lerp, smoothstep, m4 } from '../../../engine/math.js';
import { MeshBuilder } from '../../../engine/geometry.js';
import { FRAMES } from '../layout.js';
import { makeSitters } from '../paint/sitters.js';
import { modelSitter, modelProps, PROP_WIN, PROPS } from '../paint/model.js';
import { makeBackdrop } from '../paint/backdrop.js';
import { createAtlas, createCanvasTex } from './atlas.js';
import { buildFrame, buildCanvas, canvasOffset } from './frames.js';
import { PORTRAIT_CODE, PORTRAIT_SURFACE, PORTRAIT_SHADE, MAX_OCC, OCC_STRIDE, FRAME_HEAD, FRAME_STRIDE, SIT_STRIDE } from './shader.js';
import { probeWall, ownsTag } from '../shared.js';

const SHAPES = { rect: 0, oval: 1, arch: 2, gothic: 3, octagon: 4 };
const ACTIVE_R = 36, HI_R = 16, FULL_R = 14;

const LINES = {
  genial: [['日安，年轻人。', 'Good day to you, young one.'], ['当心楼梯，它们今天脾气不小。', 'Mind the stairs, they have opinions today.'], ['有人作伴，真好。', 'How lovely to have company.']],
  haughty: [['别盯着看，太失礼了。', 'Do stop staring. It is most unbecoming.'], ['在我那个年代，学生见了长辈是要鞠躬的。', 'In my day students bowed to their betters.'], ['欣赏我的话，请站远一些。', 'You may admire me from further back.']],
  scholarly: [['嘘，我这篇论文正写到一半。', 'Hush, I am in the middle of a treatise.'], ['去图书馆吧，孩子。答案总在图书馆里。', 'The library, child. The answer is always the library.'], ['有意思。全错了，但很有意思。', 'Fascinating. Entirely wrong, but fascinating.']],
  drowsy: [['唔……已经早上了吗？', 'Mmf... is it morning already?'], ['再让我睡五个世纪吧。', 'Five more centuries, please.'], ['我没睡着，我在沉思。', 'I was not asleep. I was contemplating.']],
  gossipy: [['你听说四楼在传什么了吗？', 'Have you heard what the third floor is saying?'], ['靠近点，我知道一件妙事。', 'Come closer. I know something delicious.'], ['要知道，大家都在议论你呢。', 'Everyone is talking about you, you know.']],
  irascible: [['走开！无赖！', 'Off with you! Scoundrel!'], ['是谁把我挂在那个闷葫芦旁边的？', 'Who hung me next to that bore?'], ['站住，报上名来！', 'Stand and be recognised!']],
  curious: [['你这是要去哪儿？', 'And where might you be going?'], ['外面现在是哪一年？', 'What year is it out there?'], ['让我瞧瞧你的魔杖。', 'Show me that wand of yours.']],
  melancholy: [['雨声和我那个世纪一模一样。', 'The rain sounds the same as it did in my century.'], ['如今再没人来这条走廊了。', 'Nobody visits this corridor any more.'], ['时光流逝，我仍在此。', 'Time passes. I remain.']],
  jovial: [['哈！见到你真高兴！', 'Ha! Splendid to see you!'], ['为恶作剧干一杯！', 'A toast to mischief!'], ['打起精神，宴会总不会太远。', 'Chin up, the feast is never far off.']],
  stern: [['好好走，不许跑。', 'Walk, do not run.'], ['把领子理好。', 'Straighten that collar.'], ['宵禁对你同样有效。', 'Curfew applies to you as well.']],
};

/** Where a sitter stands in a given frame. Returns metres per figure unit and eye height. */
function compose(f, s) {
  const L = s.look;
  const top = L.hat === 2 ? 3.0 : L.hat === 1 ? 2.6 : L.hat === 11 ? 2.5 : L.hat === 9 || L.hat === 8 || L.hat === 4 ? 1.9 : 1.55;
  let vis = lerp(5.6, 9.6, smoothstep(0.75, 2.6, f.h));
  if (f.w > f.h) vis = Math.max(vis, 7.2);
  vis = Math.max(vis, top + 3.6);
  let k = f.h / vis;
  k = Math.min(k, f.w / (f.shape === 'oval' ? 5.0 : 4.6));
  vis = f.h / k;
  if (vis > 10.5) { k = f.h / 10.5; vis = 10.5; }
  const margin = (f.shape === 'oval' || f.shape === 'gothic' ? 0.9 : 0.5) + (vis > 8 ? 0.6 : 0);
  let y = f.h / 2 - (top + margin) * k;
  // keep the lower edge of the body below the canvas
  y = Math.min(y, -f.h / 2 + 8.6 * k);
  return { k, y };
}

export async function createPortraits(ctx, slots, kit, S, api) {
  const R = rng('portrait-society');
  const sitters = makeSitters(slots);
  for (const s of sitters) s.bakeIris = false;
  const models = sitters.map(modelSitter);
  const bgs = slots.map((sl, i) => { const f = FRAMES[sl.frame]; return makeBackdrop(sl, sitters[i], f.w / f.h); });
  const props = modelProps();
  const headLits = sitters.map((s) => { const l = s.lit.slice(); const L = s.look; if (L.hat === 6 || L.hat === 7 || L.hat === 11 || L.hair === 5) l[15] = 2.9; return l; });
  const propLits = props.map(() => [2.6, 2.15, 1.7, 1, -0.8, 0.65, 0.6, 0, 0.09, 0.075, 0.065, 1, 0, -3.2, 0.3, 6.6]);
  const [atlas, canvasTex] = await Promise.all([
    createAtlas(ctx.gpu, { heads: models.map((m) => m.head), bodies: models.map((m) => m.body), headLits, bodyLits: sitters.map((s) => s.lit), backdrops: bgs, props, propLits, propWin: PROP_WIN }),
    createCanvasTex(ctx.gpu),
  ]);
  const N = slots.length;
  const prevOwner = ctx.gpu.owner; ctx.gpu.owner = ctx.id;
  Object.assign(S.timing || {}, atlas.T); const tS = performance.now();
  const SBASE = N * FRAME_STRIDE;
  const data = new Float32Array((SBASE + N * SIT_STRIDE) * 4);
  const buf = ctx.gpu.createBuffer({ label: 'ench.portraitData', size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const cfg = new Float32Array([SBASE, 0.05, 1.0, 1.0]);
  const cfgBuf = ctx.gpu.createBuffer({ data: cfg, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shader = await ctx.renderer.createShader({ name: 'ench_portrait', code: PORTRAIT_CODE, surface: PORTRAIT_SURFACE, shade: PORTRAIT_SHADE,
    vertex: 'fn customVertex(v: ptr<function, VertexData>) {}',
    bindings: [{ type: 'textureArray', resource: atlas.view }, { type: 'texture', resource: canvasTex }, { type: 'storage', resource: buf }, { type: 'uniform', resource: cfgBuf }] });
  if (S.timing) S.timing.pshader = Math.round(performance.now() - tS);
  ctx.gpu.owner = ctx.id;
  const cmat = ctx.materials.register('ench_canvas', { color: [0.2, 0.15, 0.1], roughness: 0.4, interior: true, shader, castShadow: false });

  // ---------------------------------------------------------------- static sitter records
  sitters.forEach((s, i) => {
    const L = s.look, c = Math.cos(L.yaw), sn = Math.sin(L.yaw), o = (SBASE + i * SIT_STRIDE) * 4;
    const px = (x, z) => x * c + z * sn;
    [-1, 1].forEach((sd, e) => {
      const zc = 0.775;
      const a = px(sd * 0.31 - 0.125, zc), b = px(sd * 0.31 + 0.125, zc);
      data.set([(a + b) / 2, 0, Math.abs(b - a) / 2, L.eyeOpen], o + e * 4);
    });
    data.set([px(0, 0.88), -0.695, 0.2 * L.mouthW * c, L.light], o + 8);
    data.set([s.eye[0] * 0.9, s.eye[1] * 0.9, s.eye[2] * 0.9, L.yaw], o + 12);
    data.set([L.eyeOpen, -L.yaw * 0.9, 0, 0], o + 16);
  });

  // ---------------------------------------------------------------- frames & people
  const frames = slots.map((sl, i) => {
    const f = FRAMES[sl.frame], r = rng('frame' + sl.id);
    const age = clamp((1950 - sitters[i].year) / 1000, 0.15, 1) * r.range(0.7, 1.1);
    const fr = { i, id: sl.id, slot: sl, f, pos: sl.pos.slice(), n: sl.normal, right: [Math.cos(sl.yaw), 0, -Math.sin(sl.yaw)], occ: [], nb: [], dirty: true, dist: 1e9, seed: r.range(0, 50), age, varnish: r(), glow: 0, cap: f.w > 1.5 ? 3 : f.w > 0.85 ? 2 : 2 };
    fr.tint = [1, r.range(0.95, 1.02), r.range(0.9, 1.02)];
    return fr;
  });
  const byId = new Map(frames.map((f) => [f.id, f]));
  // neighbour graph
  const byRoom = new Map();
  for (const f of frames) { if (!byRoom.has(f.slot.room)) byRoom.set(f.slot.room, []); byRoom.get(f.slot.room).push(f); }
  for (const list of byRoom.values()) for (const a of list) {
    a.nb = list.filter((b) => b !== a).map((b) => ({ b, d: Math.hypot(a.pos[0] - b.pos[0], (a.pos[1] - b.pos[1]) * 1.3, a.pos[2] - b.pos[2]) })).sort((x, y) => x.d - y.d).slice(0, 8);
    a.group = list;
  }

  const people = sitters.map((s, i) => {
    const home = frames[i], cp = compose(home.f, s);
    const p = { i, s, home, at: home, dest: null, state: 'idle', t: R.range(2, 20), x: 0, tx: 0, y: cp.y, k: cp.k, homeX: 0, flip: 1, walk: 0, speed: 1,
      lean: 0, tilt: 0, turn: [0, 0], gaze: [0, 0], gT: [0, 0], tT: [0, 0], lid: 0, lidT: 0, mouth: 0, talk: 0, blink: R.range(1, 5), blinkT: 0,
      prop: -1, propA: 0, propT: 0, propSide: 1, wob: 0, partner: null, react: null, reactT: 0, cool: R.range(0, 5), look: R.range(0, 3), phase: R() * 10, alpha: 1, hop: 0, visits: 0, mood: 0, away: 0 };
    if (home.f.w > home.f.h * 1.1) p.homeX = -s.look.light * home.f.w * 0.16 * (R.chance(0.7) ? 1 : -1);
    else p.homeX = clamp(-s.look.yaw * 0.5, -0.3, 0.3) * cp.k;
    p.x = p.tx = p.homeX;
    home.occ.push(p);
    return p;
  });

  // ---------------------------------------------------------------- geometry
  const frameMeshes = FRAMES.map((f) => [0, 1, 2].map((l) => ctx.scene.createMesh(buildFrame(f, kit.ids.w, l), { name: `ench_frame_${f.id}_${l}` })));
  const groups = FRAMES.map(() => []);
  for (const f of frames) groups[f.slot.frame].push(f);
  const frameBatches = groups.map((list, fi) => {
    if (!list.length) return null;
    const M = frameMeshes[fi], big = FRAMES[fi].h > 1.6 ? 1.4 : 1;
    const b = ctx.scene.addInstances([{ mesh: M[0], distance: 7 * big }, { mesh: M[1], distance: 22 * big }, { mesh: M[2], distance: 120 }], {
      name: 'ench_frames_' + FRAMES[fi].id, layers: 'interior', castShadow: false,
      instances: list.map((f) => { const r = rng(f.id + 'c'); const v = r.range(0.82, 1.0); return { position: f.pos, rotation: f.slot.yaw, color: [v, v * r.range(0.94, 1), v * r.range(0.88, 1), 1] }; }),
    });
    list.forEach((f, k) => { f.batch = b; f.bi = k; });
    return b;
  });
  // canvases: one instanced quad per shape would need scaling; a merged mesh per spatial cell keeps it to a few draws.
  let canvasBatches = [];
  const buildCanvases = () => {
    for (const b of canvasBatches) { b.remove(); b.lods[0].mesh.destroy(); }
    const cells = new Map();
    for (const f of frames) {
      const key = f.slot.room === 'stair_well' ? 'well' + Math.floor((f.pos[1] - 64) / 24) : `${Math.floor(f.pos[0] / 60)}_${Math.floor(f.pos[2] / 60)}_${Math.floor(f.pos[1] / 12)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(f);
    }
    canvasBatches = [...cells.entries()].map(([key, list]) => {
      const g = new MeshBuilder(list.length * 40); g.mat = cmat;
      const o = list[0].pos;
      for (const f of list) { if (f.hidden) continue; g.push(m4.compose([f.pos[0] - o[0], f.pos[1] - o[1], f.pos[2] - o[2]], f.slot.yaw)); buildCanvas(f.f, g, f.i); g.pop(); }
      if (!g.icount) return null;
      return ctx.scene.add(g, { name: 'ench_canvas_' + key, position: o, layers: 'interior', castShadow: false, maxDistance: 140 });
    }).filter(Boolean);
  };
  buildCanvases();

  // ---------------------------------------------------------------- behaviour
  let agitation = 0, agitT = 0;
  const night = () => { const h = ctx.world.hour; return h >= 22.5 || h < 6; };
  const evening = () => { const h = ctx.world.hour; return h >= 21 || h < 6.5; };

  const sideOf = (a, b) => { const d = (b.pos[0] - a.pos[0]) * a.right[0] + (b.pos[2] - a.pos[2]) * a.right[2]; return Math.abs(d) < 0.3 ? (a.i < b.i ? 1 : -1) : Math.sign(d); };
  const offX = (f, p, side) => side * (f.f.w / 2 + 3.4 * p.k);

  function arrange(f) {
    const here = f.occ.filter((p) => p.state !== 'leaving');
    const n = here.length;
    f.dirty = true;
    if (!n) return;
    if (n === 1) { const p = here[0]; p.tx = p.home === f ? p.homeX : 0; return; }
    here.sort((a, b) => a.x - b.x);
    const span = f.f.w * (n === 2 ? 0.24 : 0.3);
    here.forEach((p, k) => { p.tx = lerp(-span, span, k / (n - 1)); });
  }
  function place(p, f) {
    const cp = compose(f.f, p.s);
    p.k = cp.k; p.y = cp.y;
    if (p.home !== f) { p.k *= 0.92; p.y = cp.y - 0.3 * cp.k; }
  }
  function setProp(p, id, side = 1) { if (id < 0) { p.propT = 0; return; } if (p.prop !== id && p.propA > 0.05) { p.propT = 0; p.nextProp = [id, side]; return; } p.prop = id; p.propSide = side; p.propT = 1; }
  function endChat(p) { const q = p.partner; p.partner = null; if (q && q.partner === p) { q.partner = null; if (q.state === 'chat') enter(q, 'idle', R.range(1, 4)); } }

  function enter(p, state, dur) {
    if (p.state === 'chat' && state !== 'chat') endChat(p);
    p.state = state; p.t = dur ?? R.range(8, 25); p.talk = 0; p.lidT = 0;
    if (state !== 'react') setProp(p, -1);
    switch (state) {
      case 'sleep': p.lidT = 1; p.t = dur ?? R.range(40, 120); break;
      case 'read': setProp(p, PROPS.book); p.t = dur ?? R.range(20, 60); break;
      case 'idle': {
        const r = R();
        if (r < 0.12) setProp(p, p.s.temper === 'jovial' || p.s.theme === 'kitchen' ? PROPS.goblet : p.s.sex === 'f' ? PROPS.fan : p.s.traits.studious > 0.6 ? PROPS.quill : PROPS.goblet, p.s.look.hand);
        break;
      }
      default: break;
    }
    if (p.at) p.at.dirty = true;
  }

  function startChat(p, q, dur = R.range(10, 25)) {
    enter(p, 'chat', dur); enter(q, 'chat', dur + 1);
    p.partner = q; q.partner = p; p.talk = 1; q.talk = 0; p.turnT = R.range(1.5, 3.5);
    if (R.chance(0.3)) setProp(p, R.chance(0.5) ? PROPS.goblet : PROPS.point, 1);
  }
  const free = (q) => q && (q.state === 'idle' || q.state === 'read' || q.state === 'watch');
  function findPartner(p) {
    const f = p.at; if (!f) return null;
    for (const q of f.occ) if (q !== p && free(q)) return q;
    for (const { b, d } of f.nb) { if (d > 5) break; if (b.slot.wall !== f.slot.wall) continue; for (const q of b.occ) if (free(q)) return q; }
    return null;
  }

  function travel(p, dest, hurry = 1) {
    if (!p.at || p.at === dest || dest.hidden || p.state === 'leaving') return false;
    if (dest.occ.length + (dest.incoming || 0) >= Math.min(MAX_OCC, dest.cap + (agitation > 0.3 ? 1 : 0))) return false;
    endChat(p);
    enter(p, 'leaving', 99);
    p.dest = dest; dest.incoming = (dest.incoming || 0) + 1;
    p.side = sideOf(p.at, dest); p.speed = hurry;
    p.tx = offX(p.at, p, p.side);
    arrange(p.at);
    return true;
  }
  function arrive(p, f, instant) {
    p.at = f; p.dest = null; place(p, f);
    f.occ.push(p);
    if (instant) { p.x = 0; enter(p, 'idle'); arrange(f); for (const q of f.occ) q.x = q.tx; return; }
    const from = p.from || p.home;
    p.x = offX(f, p, sideOf(f, from));
    enter(p, 'arriving', 99);
    arrange(f);
    p.visits++;
  }
  function remove(p) { const f = p.at; if (!f) return; f.occ.splice(f.occ.indexOf(p), 1); p.from = f; p.at = null; arrange(f); }
  function pickDest(p) {
    const f = p.at || p.home;
    const c = f.nb.filter(({ b }) => !b.hidden && b.occ.length + (b.incoming || 0) < b.cap);
    if (!c.length) { const g = f.group.filter((b) => b !== f && !b.hidden && b.occ.length < b.cap); return g.length ? R.pick(g) : null; }
    if (R.chance(0.15) && f.group.length > 8) return R.pick(f.group);
    return c[Math.floor(R() * R() * c.length)].b;
  }

  function choose(p) {
    const T = p.s.traits, h = ctx.world.hour;
    if (agitation > 0.05 && R() < agitation) { const d = pickDest(p); if (d && travel(p, d, 2.2 + agitation)) return; }
    if (p.at !== p.home) {
      if (evening() || R() < 0.45) { if (goHome(p)) return; }
      const q = findPartner(p); if (q && R() < 0.7) return startChat(p, q);
      if (R() < 0.3) { const d = pickDest(p); if (d && travel(p, d)) return; }
      return enter(p, 'idle', R.range(5, 12));
    }
    if (night()) return R() < 0.85 ? enter(p, 'sleep') : enter(p, R() < 0.5 ? 'read' : 'idle', R.range(15, 40));
    const wSleep = 0.04 + T.sleepy * 0.12 + (h > 13 && h < 15 ? 0.08 : 0);
    const wRead = 0.08 + T.studious * 0.3;
    const wChat = 0.1 + T.sociable * 0.3;
    const wGo = evening() ? 0 : 0.05 + T.wander * 0.16;
    let r = R() * (wSleep + wRead + wChat + wGo + 0.3);
    if ((r -= wSleep) < 0) return enter(p, 'sleep');
    if ((r -= wRead) < 0) return enter(p, 'read');
    if ((r -= wChat) < 0) { const q = findPartner(p); if (q) return startChat(p, q); }
    else if ((r -= wGo) < 0) { const d = pickDest(p); if (d && travel(p, d)) return; }
    enter(p, 'idle');
  }
  function goHome(p, hurry = 1) {
    if (p.at === p.home) return true;
    if (p.home.hidden) return false;
    if (p.home.occ.length >= MAX_OCC) { const g = p.home.occ.find((q) => q.home !== p.home && q.state !== 'leaving'); if (g) goHome(g, 1.5); return false; }
    const save = p.home.cap; p.home.cap = MAX_OCC; const ok = travel(p, p.home, hurry); p.home.cap = save; return ok;
  }

  function snap(p) {
    p.lid = p.lidT; p.propA = p.propT; p.x = p.tx; pose(p, 10); p.turn[0] = p.tT[0]; p.turn[1] = p.tT[1]; p.gaze[0] = p.gT[0]; p.gaze[1] = p.gT[1];
    p.tilt = p.tiltT; p.lean = p.leanT; if (p.at) p.at.dirty = true;
  }
  function settle() {
    for (const f of frames) { f.occ.length = 0; f.incoming = 0; f.dirty = true; }
    for (const p of people) { p.partner = null; p.dest = null; p.react = null; p.nextProp = null; p.propA = 0; p.propT = 0; p.prop = -1; p.state = 'idle'; p.at = p.home; place(p, p.home); p.home.occ.push(p); p.x = p.tx = p.homeX; p.hop = 0; }
    const isN = night();
    if (hiddenN) for (const p of people) if (p.home.hidden) { const d = pickDest(p); if (d && d.occ.length < d.cap) { remove(p); arrive(p, d, true); } }
    for (const p of people) {
      if (!isN && !evening() && R() < 0.06 + p.s.traits.wander * 0.12) { const d = pickDest(p); if (d && d !== p.at && d.occ.length < d.cap) { remove(p); arrive(p, d, true); } }
    }
    for (const p of people) {
      if (p.state === 'chat') continue;
      const T = p.s.traits;
      if (isN) enter(p, R() < 0.88 ? 'sleep' : 'read');
      else if (p.at !== p.home) { const q = findPartner(p); if (q && R() < 0.6) startChat(p, q, R.range(5, 25)); else enter(p, 'idle', R.range(4, 15)); }
      else {
        const r = R();
        if (r < 0.04 + T.sleepy * 0.12) enter(p, 'sleep', R.range(10, 90));
        else if (r < 0.2 + T.studious * 0.3) enter(p, 'read', R.range(5, 50));
        else if (r < 0.3 + T.studious * 0.3 + T.sociable * 0.12) { const q = findPartner(p); if (q) startChat(p, q, R.range(4, 22)); else enter(p, 'idle', R.range(2, 20)); }
        else enter(p, 'idle', R.range(2, 20));
      }
    }
    for (const p of people) snap(p);
  }

  // target pose for the current state
  function lookAt(p, x, y, z, w = 1) {
    const f = p.at, dx = x - f.pos[0], dy = y - (f.pos[1] + p.y), dz = z - f.pos[2];
    const lx = dx * f.right[0] + dz * f.right[2] - p.x, lz = Math.max(0.3, dx * f.n[0] + dz * f.n[2]);
    const gx = clamp(Math.atan2(lx, lz) * 1.5, -1, 1), gy = clamp(Math.atan2(dy, Math.hypot(lx, lz)) * 1.8, -1, 1);
    p.gT[0] = gx * w; p.gT[1] = gy * w; p.tT[0] = gx * 0.8 * w; p.tT[1] = gy * 0.7 * w;
  }
  function pose(p, dt) {
    const t = S.time + p.phase;
    p.tiltT = Math.sin(t * 0.37) * 0.025; p.leanT = Math.sin(t * 0.23) * 0.012; p.mouthT = 0; p.wobT = 0;
    switch (p.state) {
      case 'sleep':
        p.tiltT = 0.16 * p.s.look.hand + Math.sin(t * 0.8) * 0.012; p.tT[0] = 0; p.tT[1] = -0.8; p.gT[0] = p.gT[1] = 0; p.leanT = 0.03 * p.s.look.hand;
        p.mouthT = p.s.traits.sleepy > 0.5 ? 0.25 + 0.2 * Math.sin(t * 1.6) : 0; break;
      case 'read':
        p.gT[0] = ((t * 0.5) % 1) * 1.2 - 0.6; p.gT[1] = -1; p.tT[0] = 0; p.tT[1] = -1; p.lidT = 0.35; p.tiltT = 0.05; break;
      case 'chat': {
        const q = p.partner; if (!q || !q.at) break;
        const sd = q.at === p.at ? Math.sign(q.x - p.x) || 1 : sideOf(p.at, q.at);
        p.gT[0] = sd; p.gT[1] = q.at === p.at ? 0 : clamp((q.at.pos[1] - p.at.pos[1]) * 0.5, -0.8, 0.8); p.tT[0] = sd; p.tT[1] = 0;
        p.leanT = -sd * 0.035; p.tiltT = -sd * 0.06 + Math.sin(t * 2.1) * 0.02;
        if (p.talk) { p.mouthT = Math.max(0, Math.sin(t * 11) * 0.5 + Math.sin(t * 7.3) * 0.4 + 0.2); p.wobT = Math.sin(t * 3) * 0.08; }
        else p.tT[1] = Math.sin(t * 3) * 0.25;
        break;
      }
      case 'leaving': case 'arriving': {
        const sd = Math.sign(p.tx - p.x) || 1;
        p.gT[0] = sd; p.gT[1] = 0; p.tT[0] = sd; p.tT[1] = 0; p.leanT = -sd * 0.06 * Math.min(2, p.speed); p.tiltT = 0;
        if (agitation > 0.3) p.mouthT = 0.5 + 0.4 * Math.sin(t * 9);
        break;
      }
      case 'watch': case 'react':
        if (p.target) lookAt(p, p.target[0], p.target[1], p.target[2]);
        if (p.state === 'react') {
          const k = p.reactT;
          switch (p.react) {
            case 'greet': p.wobT = Math.sin(t * 9) * 0.16; p.mouthT = 0.3 + 0.3 * Math.sin(t * 8); p.tiltT = 0.08; break;
            case 'scold': p.wobT = Math.sin(t * 16) * 0.1; p.mouthT = 0.5 + 0.5 * Math.sin(t * 13); p.leanT = Math.sin(t * 20) * 0.015; break;
            case 'startle': p.mouthT = 0.9; p.lidT = 0; p.leanT = 0.05 * Math.sin(k * 3); p.hop = Math.max(p.hop, 0); break;
            case 'nod': p.tT[1] = Math.sin(t * 7) * 0.9; break;
            case 'shun': p.tT[0] = -p.gT[0] || 1; p.gT[0] = p.tT[0]; p.tT[1] = 0.7; p.lidT = 0.6; p.tiltT = -p.tT[0] * 0.1; break;
            case 'talk': p.mouthT = Math.max(0, Math.sin(t * 11) * 0.5 + Math.sin(t * 6.1) * 0.4 + 0.25); p.tiltT = Math.sin(t * 1.3) * 0.06; break;
            case 'cheer': p.wobT = Math.sin(t * 10) * 0.15; p.mouthT = 0.7; p.hop = Math.abs(Math.sin(t * 7)) * 0.25; break;
            default: break;
          }
        }
        break;
      default:
        p.look -= dt;
        if (p.look <= 0 || dt > 5) { p.look = R.range(1.5, 5); const c = R() < 0.5; p.gT[0] = c ? 0 : R.range(-1, 1); p.gT[1] = c ? 0 : R.range(-0.5, 0.5); p.tT[0] = p.gT[0] * 0.6; p.tT[1] = p.gT[1] * 0.5; }
        if (p.prop === PROPS.fan) p.wobT = Math.sin(t * 8) * 0.07;
        if (agitation > 0.2) { p.mouthT = Math.max(0, Math.sin(t * 10)) * agitation; p.gT[0] = Math.sin(t * 2.3); p.tT[0] = p.gT[0]; p.leanT = Math.sin(t * 5) * 0.03 * agitation; }
    }
  }

  function react(p, kind, dur = 3, target = S.eye) {
    if (!p.at || p.state === 'leaving' || p.state === 'arriving') return false;
    const wasAsleep = p.state === 'sleep';
    endChat(p);
    p.resume = wasAsleep ? 'sleep' : null;
    enter(p, 'react', dur); setProp(p, -1);
    p.react = kind; p.reactT = 0; p.target = target; p.cool = 12;
    const side = 1;
    if (kind === 'greet') setProp(p, PROPS.wave, side);
    if (kind === 'scold') setProp(p, R() < 0.5 ? PROPS.fist : PROPS.point, side);
    if (kind === 'cheer') setProp(p, R() < 0.5 ? PROPS.goblet : PROPS.wave, side);
    if (kind === 'startle') p.hop = 0.5;
    return true;
  }
  const temperReact = (p) => ({ genial: 'greet', jovial: 'greet', curious: 'greet', gossipy: 'talk', haughty: 'shun', stern: 'nod', scholarly: 'nod', irascible: 'scold', melancholy: 'nod', drowsy: 'nod' })[p.s.temper] || 'nod';

  // ---------------------------------------------------------------- per-person step
  function step(p, dt, near) {
    p.t -= dt; p.cool -= dt;
    const f = p.at;
    if (p.state === 'transit') {
      if (p.t <= 0) { const d = p.dest; d.incoming = Math.max(0, (d.incoming || 1) - 1); arrive(p, d, d.dist > ACTIVE_R); if (d.dist > ACTIVE_R) snap(p); }
      return;
    }
    if (!f) return;
    // locomotion
    const dx = p.tx - p.x;
    const moving = p.state === 'leaving' || p.state === 'arriving';
    if (Math.abs(dx) > 1e-4) {
      const v = (moving ? 4.2 * p.speed : 1.5) * p.k * dt;
      p.x += clamp(dx, -v, v);
      if (moving) { p.walk += dt * 9 * Math.min(1.8, p.speed); p.hop = Math.abs(Math.sin(p.walk)) * 0.14 * Math.min(1.6, p.speed); }
    }
    if (p.state === 'leaving' && Math.abs(p.tx - p.x) < 1e-3) {
      const d = Math.hypot(p.dest.pos[0] - f.pos[0], p.dest.pos[1] - f.pos[1], p.dest.pos[2] - f.pos[2]);
      remove(p); p.state = 'transit'; p.t = clamp(d / (6 * p.speed), 0.3, 6); p.hop = 0; return;
    }
    if (p.state === 'arriving' && Math.abs(p.tx - p.x) < 0.02) {
      p.hop = 0;
      if (agitation > 0.05) enter(p, 'idle', R.range(0.3, 2.5));
      else { const q = p.at !== p.home ? findPartner(p) : null; if (q) startChat(p, q); else enter(p, night() ? 'sleep' : 'idle'); }
    }
    if (!moving) {
      p.hop = damp(p.hop, 0, 6, dt);
      if (p.t <= 0) {
        if (p.state === 'react' && p.resume && night()) enter(p, 'sleep');
        else if (p.state === 'react' || p.state === 'watch') enter(p, 'idle', R.range(2, 6));
        else choose(p);
      }
    }
    if (!near) { if (p.at) { p.lid = p.lidT; p.propA = p.propT; } return; }

    // awareness
    if (p.state === 'idle' || p.state === 'read' || p.state === 'watch' || (p.state === 'chat' && agitation < 0.1)) perceive(p, f, dt);
    else if (p.state === 'sleep' && f.dist < 3 && S.speed > 5 && p.cool <= 0) react(p, 'startle', 2.5);

    if (p.state === 'chat') {
      if (!p.partner || !p.partner.at) enter(p, 'idle', 1);
      else if (p.talk && (p.turnT -= dt) <= 0) { p.talk = 0; p.partner.talk = 1; p.partner.turnT = R.range(1.5, 4); }
    }
    if (p.state === 'react') p.reactT += dt;
    pose(p, dt);
    // blink
    p.blink -= dt; if (p.blink <= 0) { p.blink = R.range(2, 6); p.blinkT = 0.16; }
    p.blinkT -= dt;
    const lidT = p.blinkT > 0 ? 1 : p.lidT;
    p.lid = damp(p.lid, lidT, p.blinkT > -0.2 && p.state !== 'sleep' ? 30 : 5, dt);
    p.gaze[0] = damp(p.gaze[0], p.gT[0], 14, dt); p.gaze[1] = damp(p.gaze[1], p.gT[1], 14, dt);
    p.turn[0] = damp(p.turn[0], p.tT[0], 4, dt); p.turn[1] = damp(p.turn[1], p.tT[1], 5, dt);
    p.tilt = damp(p.tilt, p.tiltT, 3, dt); p.lean = damp(p.lean, p.leanT, 3, dt);
    p.mouth = damp(p.mouth, clamp(p.mouthT, 0, 1), 18, dt);
    p.wob = damp(p.wob, p.wobT, 15, dt);
    p.propA = clamp(p.propA + Math.sign(p.propT - p.propA) * Math.min(Math.abs(p.propT - p.propA), dt * 2.2), 0, 1);
    if (p.nextProp && p.propA <= 0.05) { const [id, sd] = p.nextProp; p.nextProp = null; setProp(p, id, sd); }
    f.dirty = true;
  }

  function perceive(p, f, dt) {
    if (p.hold > S.time) return;
    const e = S.eye, front = (e[0] - f.pos[0]) * f.n[0] + (e[2] - f.pos[2]) * f.n[2];
    const dy = Math.abs(e[1] - f.pos[1]);
    const range = 5 + p.s.traits.curious * 4;
    if (front > 0.2 && f.dist < range && dy < 6) {
      if (p.state === 'chat' && !(f.dist < 3 && p.s.traits.curious > 0.6)) return;
      if (p.state === 'read' && f.dist > 3.5) return;
      if (p.cool <= 0 && f.dist < 4.5) {
        if (S.speed > 5.2) { if (R() < 0.5) { react(p, p.s.temper === 'jovial' ? 'cheer' : 'scold', 2.5); return; } p.cool = 5; }
        else if (f.dist < 3.2) {
          // is the player looking at this painting?
          const lx = f.pos[0] - e[0], ly = f.pos[1] - e[1], lz = f.pos[2] - e[2];
          const facing = (lx * S.fwd[0] + ly * S.fwd[1] + lz * S.fwd[2]) / (f.dist || 1);
          p.stare = facing > 0.93 ? (p.stare || 0) + dt : 0;
          if (p.stare > 1.2) { p.stare = 0; react(p, temperReact(p), 3); p.cool = 20; return; }
        }
      }
      if (p.state !== 'watch') { if (R() > dt * (1 + p.s.traits.curious * 3)) return; enter(p, 'watch', 4); }
      p.target = e; p.t = Math.max(p.t, 1.5);
      return;
    }
    if (p.state === 'chat' || p.state === 'read') return;
    // passing students
    if (S.npcs.length && (p.state === 'watch' || R() < dt * 2)) {
      let best = null, bd = 7;
      for (const a of S.npcs) {
        const ax = a.x - f.pos[0], az = a.z - f.pos[2], ay = a.y - f.pos[1];
        if (Math.abs(ay) > 5 || ax * f.n[0] + az * f.n[2] < 0.3) continue;
        const d = Math.hypot(ax, az); if (d < bd) { bd = d; best = a; }
      }
      if (best) { if (p.state !== 'watch') enter(p, 'watch', 3); p.npcT = p.npcT || [0, 0, 0]; p.npcT[0] = best.x; p.npcT[1] = best.y; p.npcT[2] = best.z; p.target = p.npcT; p.t = Math.max(p.t, 1); }
    }
  }

  // ---------------------------------------------------------------- GPU records
  function write(f) {
    const o = f.i * FRAME_STRIDE * 4;
    data[o] = f.f.w / 2; data[o + 1] = f.f.h / 2; data[o + 2] = f.seed; data[o + 3] = SHAPES[f.f.shape];
    data[o + 8] = atlas.rect(atlas.bg(f.i), data, o + 4);
    data[o + 9] = f.age; data[o + 10] = Math.min(MAX_OCC, f.occ.length); data[o + 11] = f.varnish;
    data[o + 12] = f.tint[0]; data[o + 13] = f.tint[1]; data[o + 14] = f.tint[2]; data[o + 15] = f.glow;
    // host drawn last (in front)
    const n = Math.min(MAX_OCC, f.occ.length);
    let k = 0;
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < n; j++) {
      const p = f.occ[j]; if ((p.home === f) !== (pass === 1)) continue;
      const b = o + (FRAME_HEAD + k++ * OCC_STRIDE) * 4;
      data[b] = p.x; data[b + 1] = p.y + p.hop * p.k - (p.state === 'sleep' ? 0.15 * p.k : 0); data[b + 2] = p.k; data[b + 3] = p.flip;
      data[b + 12] = atlas.rect(atlas.body(p.i), data, b + 4);
      data[b + 13] = atlas.rect(atlas.head(p.i), data, b + 8);
      data[b + 14] = p.lean; data[b + 15] = p.tilt;
      data[b + 16] = p.turn[0]; data[b + 17] = p.turn[1]; data[b + 18] = p.gaze[0]; data[b + 19] = p.gaze[1];
      data[b + 20] = p.lid; data[b + 21] = p.mouth; data[b + 22] = p.propSide; data[b + 23] = p.prop >= 0 ? smoothstep(0, 1, p.propA) : 0;
      data[b + 24] = p.i; data[b + 25] = p.alpha; data[b + 26] = p.wob;
      data[b + 27] = atlas.rect(atlas.prop(Math.max(0, p.prop)), data, b + 28);
    }
    f.dirty = false;
  }
  const upload = (all) => {
    if (all) { for (const f of frames) write(f); ctx.gpu.write(buf, data); return; }
    const st = FRAME_STRIDE * 4;
    let lo = -1, hi = -1, runs = 0;
    for (let i = 0; i < N; i++) {
      if (!frames[i].dirty) continue;
      write(frames[i]);
      if (lo >= 0 && i - hi > 24 && runs < 6) { ctx.device.queue.writeBuffer(buf, lo * st * 4, data, lo * st, (hi - lo + 1) * st); runs++; lo = -1; }
      if (lo < 0) lo = i;
      hi = i;
    }
    if (lo >= 0) ctx.device.queue.writeBuffer(buf, lo * st * 4, data, lo * st, (hi - lo + 1) * st);
  };

  // ---------------------------------------------------------------- events
  S.onJump(() => { settle(); upload(true); });
  S.onSpell((sp) => {
    let n = 0;
    if (!sp.player && (R() < 0.8 || Math.hypot(sp.pos[0] - S.eye[0], sp.pos[2] - S.eye[2]) > 30)) return;
    for (const f of frames) {
      const d = Math.hypot(f.pos[0] - sp.pos[0], f.pos[1] - sp.pos[1], f.pos[2] - sp.pos[2]);
      if (d > 9) continue;
      for (const p of f.occ) {
        if (n > 8) return;
        const kind = sp.spell === 'patronus' || sp.spell === 'lumina' ? 'cheer' : sp.spell === 'nox' ? 'shun' : d < 4 ? 'startle' : p.s.temper === 'stern' || p.s.temper === 'irascible' ? 'scold' : 'startle';
        if (react(p, kind, R.range(2, 3.5), sp.pos)) n++;
      }
    }
  });
  ctx.events.on('bell:ring', (e) => { if (e?.kind === 'alarm') agitate(1, 20); else if (e?.kind === 'lesson_end' && agitation < 0.3) agitate(0.35, 15); else if (e?.kind === 'curfew') for (const p of people) if (p.at && p.at !== p.home) goHome(p, 1.5); });
  ctx.events.on('stairs:moving', () => { if (agitation < 0.2 && R() < 0.3) agitate(0.25, 8); });

  function agitate(level = 1, duration = 0) {
    if (level && typeof level === 'object') { duration = level.duration || 0; level = level.level ?? 1; }
    agitation = clamp(+level || 0, 0, 1); agitT = duration > 0 ? duration : 0;
    if (agitation > 0) for (const p of people) {
      if (!p.at || p.state === 'leaving' || p.state === 'arriving') continue;
      if (R() < agitation * 0.9 + 0.1) { if (p.state === 'sleep' || p.state === 'read' || p.state === 'chat') enter(p, 'idle', 0); p.t = Math.min(p.t, R.range(0, 2.5) / (0.5 + agitation)); }
    } else for (const p of people) if (p.at && p.at !== p.home && p.state !== 'leaving') p.t = Math.min(p.t, R.range(1, 8));
    return agitation;
  }

  // ---------------------------------------------------------------- interaction
  function register(f) {
    if (f.item) { ctx.interact.unregister(f.item); f.item = null; }
    if (f.hidden || f.pos[1] - f.slot.floorY > 4.5) return;
    f.item = ctx.interact.register({
      id: 'enchanted.' + f.id, kind: 'portrait', position: [f.pos[0] + f.n[0] * 0.1, Math.min(f.pos[1], f.slot.floorY + 2.2), f.pos[2] + f.n[2] * 0.1], radius: Math.max(0.4, f.f.w * 0.45), room: f.slot.room, reach: 3.5,
      tags: ['portrait'], state: {}, prompt: () => { const p = f.occ[0]; return p ? '交谈 | Talk to ' + p.s.name : '查看空画框 | Inspect empty frame'; },
      actions: { use: () => { talk(f); return true; } },
    });
  }
  for (const f of frames) register(f);
  function talk(f) {
    const p = f.occ.find((q) => q.home === f) || f.occ[0];
    if (!p) { const s = people[f.i].s; S.say([`${s.name}（${s.year}–${s.died}）出门串门去了。`, `${s.name} (${s.role}, ${s.year}–${s.died}) has stepped out.`]); return null; }
    const asleep = p.state === 'sleep';
    const [zh, line] = R.pick(LINES[asleep ? 'drowsy' : p.s.temper] || LINES.genial);
    react(p, asleep ? 'startle' : 'talk', 3.5);
    S.say([zh, line], 4, p.s.name);
    ctx.events.emit('portrait:say', { id: f.id, name: p.s.name, text: line, zh, en: line, position: f.pos, temper: p.s.temper, sex: p.s.sex, sitter: p.home.id, asleep });
    return line;
  }

  // ---------------------------------------------------------------- public API
  const describe = (f) => {
    const p = people[f.i], s = p.s;
    return {
      id: f.id, name: s.name, title: `${s.name}, ${s.role}`, role: s.role, born: s.year, died: s.died, temperament: s.temper, sex: s.sex, room: f.slot.room,
      position: f.pos.slice(), pos: f.pos.slice(), normal: f.n.slice(), width: f.f.W, height: f.f.H, frame: f.f.id, background: bgs[f.i].kind,
      state: p.state === 'arriving' || p.state === 'leaving' || p.state === 'transit' ? 'travelling' : p.state, activity: p.state === 'react' ? p.react : p.state,
      home: f.id, location: p.at ? p.at.id : null, destination: p.dest ? p.dest.id : null, atHome: p.at === p.home, empty: f.occ.length === 0,
      occupants: f.occ.map((q) => ({ id: q.home.id, name: q.s.name, state: q.state })), partner: p.partner ? p.partner.home.id : null, visits: p.visits,
    };
  };
  const find = (id) => byId.get(id) || (typeof id === 'number' ? frames[id] : null) || frames.find((f) => people[f.i].s.name === id);
  Object.assign(api, {
    list: (filter) => frames.filter((f) => !f.hidden && (!filter || (typeof filter === 'function' ? filter(describe(f)) : typeof filter === 'string' ? f.slot.room === filter : !filter.room || f.slot.room === filter.room))).map(describe),
    get: (id) => { const f = find(id); return f ? describe(f) : null; },
    agitate,
    count: () => N - hiddenN,
    nearest: (pos = S.eye) => { let b = null, bd = 1e9; for (const f of frames) { if (f.hidden) continue; const d = Math.hypot(f.pos[0] - pos[0], f.pos[1] - pos[1], f.pos[2] - pos[2]); if (d < bd) { bd = d; b = f; } } return b && describe(b); },
    /** Send a sitter visiting (to a given frame or a neighbour). */
    visit: (id, to) => { const f = find(id); if (!f) return false; const p = people[f.i]; const d = to ? find(to) : pickDest(p); return !!(d && travel(p, d, 1.3)); },
    recall: () => { let n = 0; for (const p of people) if (p.at && p.at !== p.home && goHome(p, 1.6)) n++; return n; },
    setState: (id, state, dur = 30) => {
      const f = find(id); if (!f) return false; const p = people[f.i]; if (!p.at) return false;
      if (p.state === 'leaving' && p.dest) { p.dest.incoming = Math.max(0, (p.dest.incoming || 1) - 1); p.dest = null; p.state = 'idle'; p.hop = 0; arrange(p.at); }
      if (state === 'chat') { const q = findPartner(p) || p.at.nb[0]?.b.occ[0]; if (!q) return false; startChat(p, q, dur); }
      else if (['greet', 'scold', 'startle', 'nod', 'shun', 'talk', 'cheer'].includes(state)) react(p, state, dur);
      else if (state === 'watch') { enter(p, 'watch', dur); p.target = S.eye; }
      else enter(p, state, dur);
      p.cool = dur; p.hold = S.time + dur; snap(p); return true;
    },
    talk: (id) => { const f = find(id); return f ? talk(f) : null; },
    // for the voice service: animate a sitter speaking, and find an awake sitter who can see `pos`
    speak: (id, dur = 3) => { const f = find(id), p = f && people[f.i]; if (!p?.at) return false; if (p.state === 'react' && p.react === 'talk') { p.t = Math.max(p.t, dur); return true; } return react(p, 'talk', dur) !== false; },
    sitter: (pos = S.eye, r = 5) => { let b = null, bd = r; for (const f of frames) { if (f.hidden || !f.occ.length) continue; const dx = pos[0] - f.pos[0], dy = pos[1] - f.pos[1], dz = pos[2] - f.pos[2], d = Math.hypot(dx, dy, dz); if (d >= bd || Math.abs(dy) > 3.5 || dx * f.n[0] + dz * f.n[2] < 0.3) continue; const p = f.occ.find((q) => q.state !== 'sleep' && q.state !== 'leaving' && q.state !== 'arriving'); if (p) { bd = d; b = { id: f.id, sitter: p.home.id, name: p.s.name, temperament: p.s.temper, sex: p.s.sex, state: p.state, position: f.pos.slice(), normal: f.n.slice(), room: f.slot.room }; } } return b; },
    stats: () => { const m = {}; for (const p of people) m[p.state] = (m[p.state] || 0) + 1; m.away = people.filter((p) => p.at !== p.home).length; m.active = active.length; m.hidden = hiddenN; return m; },
  });
  // Object.assign copies getter values; redefine live
  Object.defineProperty(api, 'agitation', { get: () => agitation, enumerable: true, configurable: true });

  ctx.control('agitate', { type: 'range', label: '画像骚动 Portrait agitation', min: 0, max: 1, step: 0.05, get: () => agitation, set: (v) => agitate(v) });
  ctx.control('recall', { type: 'button', label: '画像归位 Recall portraits', action: () => api.recall() });
  ctx.stats('portraits', () => N);

  // ---------------------------------------------------------------- frame loop
  let active = [], scanT = 0, slowI = 0, tick = 0;
  const lastCam = [1e9, 0, 0];
  function scan(burst) {
    const c = S.viewOverride || ctx.camera.position, fw = ctx.camera.forward;
    active = [];
    for (const f of frames) {
      const dx = f.pos[0] - c[0], dy = f.pos[1] - c[1], dz = f.pos[2] - c[2];
      f.dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (f.dist < ACTIVE_R && !f.hidden) {
        active.push(f);
        const facing = -(dx * f.n[0] + dz * f.n[2]);
        const inView = (dx * fw[0] + dy * fw[1] + dz * fw[2]) / (f.dist || 1);
        f.seen = facing > -0.5 && (inView > 0.3 || f.dist < 4 || !!S.viewOverride);
        f.score = facing < -0.5 ? 1e9 : (f.dist / Math.sqrt(f.f.h)) * (inView < 0.2 && !S.viewOverride ? 2.5 : 1);
      }
    }
    S.watchers = active.length > 0 || !!S.armourNear;
    active.sort((a, b) => a.score - b.score);
    // only the most prominent frames run at full rate
    for (let k = 0; k < active.length; k++) { const f = active[k]; f.every = !f.seen ? 10 : f.dist < FULL_R && k < 40 ? 1 : k < 120 ? 4 : 8; }
    const want = [];
    for (let k = 0; k < props.length; k++) want.push(atlas.prop(k));
    for (const f of active) {
      if (f.dist > HI_R * Math.max(1, f.f.h / 1.4) || f.score > 1e8) continue;
      if (want.length + 1 + f.occ.length * 2 > atlas.capacity) break;
      want.push(atlas.bg(f.i));
      for (const p of f.occ) want.push(atlas.head(p.i), atlas.body(p.i));
    }
    atlas.frame();
    const ch = atlas.request(want, burst ? 64 : 2);
    for (const id of ch) {
      if (id >= atlas.bg(0)) frames[id - atlas.bg(0)].dirty = true;
      else if (id < 2 * N) { const p = people[id % N]; if (p.at) p.at.dirty = true; }
    }
  }

  function update(dt) {
    const c = S.viewOverride || ctx.camera.position;
    const jump = Math.hypot(c[0] - lastCam[0], c[1] - lastCam[1], c[2] - lastCam[2]) > 6;
    scanT -= Math.max(dt, 1 / 60);
    if (jump || scanT <= 0) { scanT = 0.25; lastCam[0] = c[0]; lastCam[1] = c[1]; lastCam[2] = c[2]; scan(jump && (ctx.isCapture || S.cut)); if (started && pending) { conform(active, 8); if (++conformN > 400) pending = false; } }
    if (dt > 0) {
      dt = Math.min(dt, 0.25);
      if (agitT > 0 && (agitT -= dt) <= 0) agitate(0);
      tick++;
      for (const f of active) {
        // distant or unseen frames animate at a reduced rate
        const every = f.every;
        f.acc = (f.acc || 0) + dt;
        if (every > 1 && (tick + f.i) % every) continue;
        const sdt = Math.min(f.acc, 0.3); f.acc = 0;
        for (let j = f.occ.length - 1; j >= 0; j--) { const p = f.occ[j]; if (p) { p.last = S.time; step(p, sdt, true); } }
      }
      // everyone else ticks coarsely
      const slice = Math.ceil(N / 40);
      for (let k = 0; k < slice; k++) {
        const p = people[slowI]; slowI = (slowI + 1) % N;
        const el = S.time - (p.last ?? S.time); p.last = S.time;
        if (p.state === 'transit') { step(p, el, false); continue; }
        if (!p.at || p.at.dist < ACTIVE_R || el <= 0) continue;
        if (p.state === 'leaving' || p.state === 'arriving') p.x = p.tx;
        const before = p.state, at = p.at;
        step(p, Math.min(el, 5), false);
        if (p.at && (p.state !== before || p.at !== at)) { if (p.state !== 'leaving') { if (p.at.dist < 70) snap(p); else { p.lid = p.lidT; p.propA = p.propT; p.x = p.tx; p.at.dirty = true; } } }
      }
    }
    upload(false);
  }

  /** Snap frames onto the wall surfaces other teams actually built. Frames left over an opening the plan did not show are withdrawn. */
  let started = false, hiddenN = 0, pending = false, conformN = 0;
  const PROBES = [[0, 0], [-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]];
  const probeAt = (f, du, dv, own) => { const c = f.slot.pos; return probeWall(ctx, [c[0] + f.right[0] * du, c[1] + dv, c[2] + f.right[2] * du], f.n, 1.0, 0.6, f.slot.room, own); };
  function conform(list = frames, budget = 1e9) {
    started = true;
    let moved = 0;
    const tagged = new Map();
    const hasOwn = (r) => {
      if (tagged.has(r)) return tagged.get(r);
      const R0 = ctx.plan.room(r);
      const yes = !!R0 && R0.shape !== 'round' && r !== 'stair_well' && ctx.collision.query(R0.bounds.min, R0.bounds.max, 1, []).some((q) => ownsTag(q, r) && !q.walkable && q.type === 'box');
      tagged.set(r, yes); return yes;
    };
    for (const f of list) {
      if (f.fitted) continue;
      if (budget-- <= 0) break;
      const strict = hasOwn(f.slot.room);
      const retry = () => { if ((f.tries = (f.tries || 0) + 1) > 20) f.fitted = true; };
      if (!strict && probeAt(f, 0, 0, false) === null) { retry(); continue; }
      const offs = [];
      for (const [u, v] of PROBES) { const d = probeAt(f, u * f.f.W, v * f.f.H, strict); if (d !== null) offs.push(d); }
      if (strict && offs.length < 4) {
        f.fitted = f.hidden = true; hiddenN++; moved++;
        f.batch.setVisible(f.bi, false); register(f);
        for (const q of f.occ.slice()) {
          const dst = pickDest(q); if (!dst) continue;
          if (q.dest) q.dest.incoming = Math.max(0, (q.dest.incoming || 1) - 1);
          endChat(q); remove(q); arrive(q, dst, true); snap(q);
        }
        continue;
      }
      if (offs.length < 3) { retry(); continue; }
      f.fitted = true;
      offs.sort((a, b) => a - b);
      const d = offs[offs.length >> 1];
      if (Math.abs(d) < 0.01 || d > 0.7) continue;
      const c = f.slot.pos;
      f.pos = [c[0] + f.n[0] * d, c[1], c[2] + f.n[2] * d];
      f.batch.setPosition(f.bi, f.pos[0], f.pos[1], f.pos[2]);
      register(f);
      moved++;
    }
    if (moved) buildCanvases();
    if (list === frames) pending = frames.some((f) => !f.fitted);
    return moved;
  }

  settle(); upload(true);
  ctx.gpu.owner = prevOwner;
  void canvasOffset; void frameBatches;
  return { update, conform, frames, people, atlas, cfg, setCfg: (i, v) => { cfg[i] = v; ctx.gpu.write(cfgBuf, cfg); }, rescan: () => { lastCam[0] = 1e9; } };
}
