// Room of Requirement: pacing trigger, materialising door, portal traversal and form selection.
import { m4, v3, clamp, smoothstep } from '../../../engine/math.js';
import { MeshBuilder } from '../../../engine/geometry.js';
import { DEFAULT_VIEW_MASK } from '../../../engine/scene.js';
import { createPocketLighting } from './light.js';
import { Room } from './room.js';
import { DOOR, createDoorKit, buildSurround, buildLeaf } from './door.js';
import { createTapestry } from './tapestry.js';
import { FORMS } from './forms.js';
import { createSky } from './sky.js';
import { probeWall } from '../shared.js';

const ALIAS = { library: 'library', books: 'library', secret_library: 'library', study: 'library', training: 'training', training_room: 'training', practice: 'training', hall: 'training', da: 'training',
  warehouse: 'warehouse', hidden: 'warehouse', hidden_warehouse: 'warehouse', hidden_things: 'warehouse', storage: 'warehouse', junk: 'warehouse',
  lounge: 'lounge', fireside: 'lounge', fireside_lounge: 'lounge', fire: 'lounge', refuge: 'lounge', rest: 'lounge',
  stars: 'stars', star: 'stars', star_chamber: 'stars', observatory: 'stars', astronomy: 'stars', sky: 'stars' };

const SPELL_NEED = { incendio: ['training', 2], ventus: ['training', 2], levioso: ['training', 1.5], patronus: ['training', 2.5], accio: ['library', 2], reparo: ['library', 1.2], runes: ['library', 2.5],
  alohomora: ['warehouse', 2.5], nox: ['warehouse', 2], lumos: ['warehouse', 1], tempestas: ['lounge', 2], lumina: ['stars', 2.5] };

export async function createRequirement(ctx, Q, kit, S, api) {
  const R = ctx.renderer, cam = ctx.camera;
  const [lighting, doorKit, tap] = await Promise.all([createPocketLighting(ctx, kit), createDoorKit(ctx, kit), createTapestry(ctx, kit, Q.tapestry)]);
  const env = { kit, lighting, S, DOOR, sky: await createSky(ctx, kit, lighting) };
  const forms = FORMS.filter((f) => ctx.plan.room(f.id));
  const rooms = new Map();
  const resolve = (f) => {
    if (f && typeof f === 'object') f = f.form || f.id || f.name;
    if (typeof f === 'number') return forms[f] || null;
    if (!f) return null;
    const k = String(f).toLowerCase().trim().replace(/^ror_/, '').replace(/[\s-]+/g, '_');
    const s = ALIAS[k] || k;
    return forms.find((d) => d.short === s || d.id === 'ror_' + k) || forms.find((d) => d.id.includes(k)) || null;
  };

  // ------------------------------------------------------------ frames
  const door = { pos: Q.door.pos.slice(), yaw: Q.door.yaw, n: Q.door.normal.slice() };
  const A = { position: [0, 0, 0], yaw: 0 }; // corridor-side portal frame
  const setA = () => { A.position = [door.pos[0] + door.n[0] * DOOR.z, door.pos[1], door.pos[2] + door.n[2] * DOOR.z]; A.yaw = door.yaw; };
  setA();
  const toLocal = (F, p) => { const dx = p[0] - F.position[0], dz = p[2] - F.position[2], c = Math.cos(F.yaw), s = Math.sin(F.yaw); return [dx * c - dz * s, p[1] - F.position[1], dx * s + dz * c]; };
  const toWorld = (F, l) => m4.transformPoint(m4.compose(F.position, F.yaw), l);
  const xform = (from, to) => m4.multiply(m4.compose(to.position, to.yaw + Math.PI), m4.invert(m4.compose(from.position, from.yaw)));
  const inPocket = (p) => p[2] < -5000;

  // ------------------------------------------------------------ door objects
  const tapPos = Q.tapestry.pos.slice();
  const tapB = [ctx.scene.add(tap.cloth, { name: 'ench_tapestry', position: tapPos, rotation: Q.tapestry.yaw, layers: 'interior', castShadow: false, maxDistance: 80 }),
    ctx.scene.add(tap.rod, { name: 'ench_tapestry_rod', position: tapPos, rotation: Q.tapestry.yaw, layers: 'interior', castShadow: false, maxDistance: 60 })];
  const dopt = { shader: doorKit.sh, renderClass: 'cutout', layers: 'interior', castShadow: false, visible: false, dynamic: true, boundsPadding: 1 };
  const surround = ctx.scene.add(buildSurround(kit.ids.w), { ...dopt, name: 'ench_ror_surround', position: door.pos, rotation: door.yaw });
  const leaves = [1, -1].map((s) => ctx.scene.add(buildLeaf(kit.ids.w, s), { ...dopt, name: 'ench_ror_leaf' }));
  const spill = ctx.lights.add({ position: door.pos, color: [1, 0.7, 0.4], intensity: 0, radius: 9, enabled: false, tag: 'enchanted' });
  const placeDoor = (open) => {
    const M = m4.compose(door.pos, door.yaw);
    surround.setMatrix(0, M);
    const a = smoothstep(0, 1, open) * 1.75;
    [1, -1].forEach((s, i) => leaves[i].setMatrix(0, m4.multiply(M, m4.compose([-s * DOOR.w / 2, 0, DOOR.hinge], -s * a))));
  };
  placeDoor(0);

  // ------------------------------------------------------------ portal
  const hw = DOOR.w / 2, ar = hw * (1 + DOOR.pointed), acx = ar - hw;
  const psh = await R.createShader({
    name: 'ench_portal',
    code: `fn enInArch(p: vec2f) -> f32 {
      let x = abs(p.x); var d = max(x - ${hw.toFixed(4)}, -p.y - 0.02);
      if (p.y > ${DOOR.spring.toFixed(4)}) { d = max(d, length(vec2f(x + ${acx.toFixed(4)}, p.y - ${DOOR.spring.toFixed(4)})) - ${ar.toFixed(4)}); }
      return d; }`,
    // instParams.x > 0.5: the eye is at the threshold, so cover the screen just past the near plane and ray-test the opening.
    vertex: `fn customVertex(v: ptr<function, VertexData>) {
      (*v).user = vec2f((*v).model[2].x, (*v).model[2].z);
      if ((*v).instParams.x > 0.5) {
        let d = view.camPos.w * 1.5; let q = (*v).uv * 1.2;
        let ty = view.camFwd.w * d; let tx = ty * view.camRight.w;
        (*v).worldPos = view.camPos.xyz + view.camFwd.xyz * d + view.camRight.xyz * q.x * tx + view.camUp.xyz * q.y * ty;
      }
    }`,
    surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
      let n = vec3f(si.user.x, 0.0, si.user.y); let r = vec3f(n.z, 0.0, -n.x);
      let o = view.camPos.xyz - si.instOrigin; let d = -si.V;
      let oz = dot(o, n); let dz = dot(d, n);
      var ok = false;
      if (dz < -1e-5) { let t = -oz / dz; let h = o + d * max(t, 0.0); ok = enInArch(vec2f(dot(h, r), h.y)) < 0.0; }
      (*s).alpha = select(0.0, 1.0, ok);
    }`,
    shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
      if (!hasViewTex()) { return vec4f(0.01, 0.008, 0.006, 1.0); }
      return vec4f(viewTexAt(si.fragCoord * view.viewport.zw).rgb, 1.0); }`,
  });
  const pmesh = new MeshBuilder(64);
  pmesh.mat = ctx.materials.register('ench_portal', { shader: psh, renderClass: 'cutout', doubleSided: true, castShadow: false, roughness: 1 });
  pmesh.quad([-hw - 0.05, -0.05, 0], [hw + 0.05, -0.05, 0], [hw + 0.05, DOOR.h + 0.05, 0], [-hw - 0.05, DOOR.h + 0.05, 0], [[-1, -1], [1, -1], [1, 1], [-1, 1]]);

  const st = { form: null, room: null, phase: 'closed', reveal: 0, open: 0, inside: false, savedMask: null, want: null, choice: 'auto', idle: 0, reason: '', pending: null };
  const B = { position: [0, 1200, -9000], yaw: Math.PI };
  let viewOn = false;
  const view = R.createPortalView({ name: 'rorPortal', lazy: true, from: A, to: B, layers: ['portalOnly'], enabled: () => viewOn, features: { sky: false, water: false, ao: false } });
  const portal = ctx.scene.add(pmesh, { name: 'ench_ror_portal', view, layers: 'interior', castShadow: false, visible: false, dynamic: true, noCull: true, boundsPadding: 1 });

  // ------------------------------------------------------------ collision through the corridor wall
  let carved = null;
  function carve(on) {
    const C = ctx.collision;
    if (!on) { if (carved) { for (const c of carved.off) c.enabled = true; for (const c of carved.add) C.remove(c); carved = null; C.world.version++; } return; }
    if (carved) return;
    carved = { off: [], add: [] };
    const F = { position: door.pos, yaw: door.yaw };
    const box = (x0, x1, y0, y1, z0, z1, o = {}) => carved.add.push(C.addBox(toWorld(F, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]), [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], { yaw: door.yaw, tag: 'enchanted:door', walkable: false, ...o }));
    const p0 = toWorld(F, [-hw + 0.05, 0.5, -1.2]), p1 = toWorld(F, [hw - 0.05, 2.4, 0.5]);
    const list = C.query([Math.min(p0[0], p1[0]), p0[1], Math.min(p0[2], p1[2])], [Math.max(p0[0], p1[0]), p1[1], Math.max(p0[2], p1[2])], 9, []);
    for (const c of list) {
      if (c.owner === ctx.id || c.dynamic || (typeof c.tag === 'string' && c.tag.startsWith('shell:'))) continue;
      if (c.max[1] < door.pos[1] + 0.5) continue;
      // extent in door space
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const X of [c.min[0], c.max[0]]) for (const Z of [c.min[2], c.max[2]]) { const l = toLocal(F, [X, 0, Z]); x0 = Math.min(x0, l[0]); x1 = Math.max(x1, l[0]); z0 = Math.min(z0, l[2]); z1 = Math.max(z1, l[2]); }
      if (x1 < -hw + 0.05 || x0 > hw - 0.05 || z1 < -1.2 || z0 > 0.5) continue;
      c.enabled = false; carved.off.push(c);
      const y0 = c.min[1] - door.pos[1], y1 = c.max[1] - door.pos[1], o = { walkable: c.walkable, layer: c.layer };
      if (x0 < -hw) box(x0, -hw, y0, y1, z0, z1, o);
      if (x1 > hw) box(hw, x1, y0, y1, z0, z1, o);
      if (z0 < -1.5) box(Math.max(x0, -hw), Math.min(x1, hw), y0, y1, z0, -1.5, o);
    }
    // jambs and a sill to stand on
    for (const s of [-1, 1]) box(s > 0 ? hw : -hw - 0.45, s > 0 ? hw + 0.45 : -hw, 0, 3, -1.5, DOOR.depth);
    box(-hw - 0.5, hw + 0.5, -0.5, 0, -2, 0.6, { walkable: true });
    C.world.version++; carved.v = C.world.version;
  }

  // ------------------------------------------------------------ rooms
  function ensure(def) {
    let r = rooms.get(def.id);
    if (r) return r;
    const prevOwner = ctx.gpu.owner; ctx.gpu.owner = ctx.id;
    try {
      r = new Room(ctx, env, def);
      const t0 = performance.now();
      def.build(r);
      // threshold behind the exit so feet stay supported while crossing
      r.solid(0, -0.5, -1.0, DOOR.w + 1, 0.5, 2.4, 0, { noOcc: true });
      for (const s of [-1, 1]) r.solid(s * (hw + 0.25), 0, -0.6, 0.5, 4, 1.6, 0, { noOcc: true, walk: false });
      r.solid(0, 0, -1.8, DOOR.w + 1, 4, 0.4, 0, { noOcc: true, walk: false });
      r.finish();
      r.buildMs = performance.now() - t0;
      rooms.set(def.id, r);
    } finally { ctx.gpu.owner = prevOwner; }
    return r;
  }

  // ------------------------------------------------------------ need
  function need() {
    const W = ctx.world, h = W.hour, w = W.weather, sc = { library: 0.2, training: 0.2, warehouse: 0.1, lounge: 0.1, stars: 0 }, why = {};
    const add = (k, v, r) => { sc[k] += v; if (!why[k] || why[k][0] < v) why[k] = [v, r]; };
    if (h >= 6 && h < 11) add('training', 1.2, 'morning practice');
    else if (h >= 11 && h < 17) { add('library', 1.1, 'an afternoon of study'); add('training', 0.6, 'afternoon'); }
    else if (h >= 17 && h < 20.5) { add('lounge', 1.0, 'evening rest'); add('library', 0.7, 'evening study'); }
    else if (h >= 20.5 && h < 23.5) { add('stars', 1.5, 'a clear night'); add('lounge', 0.6, 'late evening'); }
    else { add('warehouse', 1.5, 'secrets after curfew'); add('stars', 1.0, 'the small hours'); }
    const wet = Math.max(w.rain || 0, w.storm || 0), cold = Math.max(w.snowfall || 0, (W.effectiveSnow || 0) * 0.7);
    if (wet > 0.15) { add('lounge', 1.0 + wet * 1.5, 'shelter from the rain'); sc.stars -= 1.2; }
    if (cold > 0.2) add('lounge', 0.6 + cold, 'warmth against the cold');
    if ((w.fog || 0) > 0.4) add('warehouse', 0.8, 'a fog to hide in');
    if ((w.cloudCover || 0) > 0.7) sc.stars -= 0.6; else if (W.night > 0.5) add('stars', 0.5 + (w.starBoost > 1 ? 0.8 : 0), 'a clear night');
    if (W.weekday >= 5) add('lounge', 0.3, 'the weekend');
    const now = ctx.clock.time; let n = 0;
    for (const s of S.spells) {
      if (!s.player) continue; const age = now - s.t; if (age > 240) continue;
      const m = SPELL_NEED[s.spell]; if (!m) continue;
      add(m[0], m[1] * (1 - age / 300), `recent ${s.spell}`); n++;
    }
    if (n >= 5) add('training', 1.5, 'a flurry of spellwork');
    if (pace.speed > 5) add('warehouse', 1.3, 'haste: somewhere to hide');
    else if (pace.speed > 0 && pace.speed < 1.8) add('library', 0.5, 'an unhurried step');
    if (lastForm && sc[lastForm] !== undefined) sc[lastForm] -= 0.4;
    let best = 'library'; for (const k in sc) if (sc[k] > sc[best]) best = k;
    return { form: resolve(best), reason: why[best]?.[1] || 'a quiet hunch', scores: sc };
  }
  let lastForm = null;

  // ------------------------------------------------------------ open / close
  function activate(def) {
    if (st.room && st.room.def !== def) st.room.show(false);
    const r = ensure(def);
    st.form = def; st.room = r; lastForm = def.short;
    B.position = r.origin.slice(); B.yaw = r.yaw;
    r.show(true); r.update(0, ctx.clock.time);
    spill.color = def.spill || [1, 0.7, 0.4];
    api.current = def.id;
    if (st.inside) expose(def.ev || 0);
  }
  function open(f, o = {}) {
    if (f && typeof f === 'object' && !f.form && !f.id) { o = f; f = null; }
    let def = resolve(f), reason = 'chosen';
    if (f && f !== 'auto' && !def) { console.warn(`[enchanted] unknown Room of Requirement form '${f}'`); return null; }
    if (!def && st.choice !== 'auto') def = resolve(st.choice);
    if (!def) { const n = need(); def = n.form; reason = n.reason; }
    if (!def) return null;
    o = o || {};
    const instant = o.instant ?? (ctx.isCapture && !o.animate);
    const was = st.form;
    if (st.inside && was && was !== def) {
      // swap the room around the visitor
      activate(def); moveTo(toWorld(B, [0, 1.65, 2.5]), toWorld(B, [0, 1.65, 10]));
      ctx.events.emit('ror:closed', { form: was.id }); ctx.events.emit('ror:opened', { form: def.id, reason });
      return def.id;
    }
    if (was === def && (st.phase === 'opening' || st.phase === 'open')) { if (instant) finishOpen(); return def.id; }
    try { activate(def); } catch (e) { ctx.error(e); return null; }
    st.reason = reason; st.idle = 0; st.visited = false;
    if (was && was !== def) ctx.events.emit('ror:closed', { form: was.id });
    st.phase = 'opening';
    if (was && st.reveal > 0.5 && !instant) st.open = Math.min(st.open, 0.2);
    showDoor(true);
    if (instant || ctx.clock.frozen) finishOpen();
    else { S.audio('secret_open', toWorld(A, [0, 2, 0.5]), 0.9); burst(60); }
    doorItem.state.open = true;
    ctx.events.emit('ror:opened', { form: def.id, name: def.name, reason });
    if (!o.silent) S.toast(def.zh, def.name);
    return def.id;
  }
  function finishOpen() { st.reveal = 1; st.open = 1; st.phase = 'open'; carve(true); sync(); }
  function close(o = {}) {
    if (!st.form || st.phase === 'closing') return false;
    o = o || {};
    if (st.inside) moveTo(toWorld(A, [0, 1.65, 2.5]), toWorld(A, [0, 1.65, -5]));
    if (st.inside) setInside(false);
    const instant = o.instant ?? ctx.isCapture;
    st.phase = 'closing'; carve(false); doorItem.state.open = false;
    ctx.events.emit('ror:closed', { form: st.form.id });
    S.audio('door_close', toWorld(A, [0, 1.5, 0.3]), 0.6);
    if (instant || ctx.clock.frozen) finishClose();
    return true;
  }
  function finishClose() {
    st.reveal = 0; st.open = 0; st.phase = 'closed';
    st.room?.show(false); st.room = null; st.form = null; api.current = null;
    showDoor(false); sync(); resetPace();
  }
  const showDoor = (on) => { surround.visible = on; for (const l of leaves) l.visible = on; };
  function burst(n) {
    if (!ctx.particles) return;
    for (let i = 0; i < 6; i++) ctx.particles.emit({ position: toWorld(A, [(Math.random() - 0.5) * 3, Math.random() * 4, 0.3]), count: Math.ceil(n / 6), speed: 0.6, life: 1.8, size: 0.025, sizeEnd: 0, color: [1, 0.75, 0.4], colorEnd: [1, 0.4, 0.1], intensity: 5, shape: 'spark', gravity: -0.2, drag: 1.5, radius: 0.5 });
  }

  // ------------------------------------------------------------ traversal
  function setInside(on, walked = false) {
    if (st.inside === on) return;
    st.inside = on; api.inside = on;
    const mv = R.mainView;
    if (on) { st.savedMask = mv.mask; mv.mask = ctx.LAYERS.portalOnly | ctx.LAYERS.fx | ctx.LAYERS.noReflect; st.savedLightDist = ctx.lights.maxDistance; ctx.lights.maxDistance = Math.max(ctx.lights.maxDistance, 20000); api.viewFocus = toWorld(A, [0, 1.6, 1.5]); }
    else { mv.mask = st.savedMask ?? DEFAULT_VIEW_MASK; st.savedMask = null; if (st.savedLightDist) ctx.lights.maxDistance = st.savedLightDist; api.viewFocus = null; S.viewOverride = null; shelter.visible = false; R.shelterDirty = true; }
    if (on && st.room) { const c = st.room.w([0, st.room.H + 30, st.room.D / 2]); shelter.setPosition(0, c[0], c[1], c[2]); shelter.visible = true; R.shelterDirty = true; }
    st.visited = true;
    expose(on ? st.form?.ev || 0 : 0, walked);
    ctx.events.emit(on ? 'ror:entered' : 'ror:exited', { form: st.form?.id });
    try { ctx.services.get('interiors')?.refresh?.(); } catch { /* optional */ }
  }
  // Ease each room toward its intended brightness against auto exposure, so that crossing the threshold stays seamless.
  let evOff = 0, evGoal = 0, evWrote = null;
  function expose(ev, walked = false) { evGoal = ev; if ((ctx.isCapture && !walked) || ctx.clock.frozen) stepExposure(1e3); }
  function stepExposure(dt) {
    const ps = ctx.post?.settings; if (!ps || typeof ps.exposureBias !== 'number' || evOff === evGoal) return;
    if (evWrote !== null && Math.abs(ps.exposureBias - evWrote) > 1e-6) evOff = 0; // someone else took over
    const next = evOff + clamp(evGoal - evOff, -dt * 0.8, dt * 0.8);
    ps.exposureBias += next - evOff; evOff = next; evWrote = next === 0 ? null : ps.exposureBias;
  }
  // keeps rain out for renderers that do not know about pockets
  const sm = new MeshBuilder(8); sm.box(0, 0, 0, 400, 1, 400);
  const shelter = ctx.scene.add(sm, { name: 'ench_shelter', shadowOnly: true, visible: false, position: [0, 1300, -9000] });

  function applyX(M) {
    const g = S.gameplay();
    let done = false;
    if (g?.transform && g.active !== false) { try { done = g.transform(M) !== false; } catch (e) { done = false; } }
    if (!done) {
      const f = m4.transformDir(M, cam.forward);
      cam.position = m4.transformPoint(M, cam.position); cam.lookAt(v3.add(cam.position, f)); cam.cut = true;
      const c = ctx.engine.activeController; if (c?.vel && c.vel.length === 3) { const v = m4.transformDir(M, c.vel); c.vel[0] = v[0]; c.vel[1] = v[1]; c.vel[2] = v[2]; }
    }
    S.resetMotion();
  }
  function moveTo(eye, look) {
    const g = S.gameplay();
    if (g?.teleport && g.active) { try { if (g.teleport({ position: eye, target: look }, { exact: true, walk: true }) !== false) { S.resetMotion(); track(); return; } } catch { /* fall through */ } }
    cam.position = eye.slice(); cam.lookAt(look); cam.cut = true; S.resetMotion(); track();
  }
  let prev = null;
  function track() {
    const p = cam.position, ins = inPocket(p);
    if (ins) {
      // arrived by teleport or viewpoint: adopt the nearest form
      let best = null, bd = 1e9;
      for (const d of forms) { const r = ctx.plan.room(d.id), dd = Math.abs(r.center[0] - p[0]); if (dd < bd) { bd = dd; best = d; } }
      if (best && bd < 200 && (!st.form || st.form !== best || st.phase !== 'open')) {
        if (st.inside) setInside(false);
        const was = st.form;
        try { activate(best); } catch (e) { ctx.error(e); return; }
        showDoor(true); finishOpen(); doorItem.state.open = true;
        if (was && was !== best) ctx.events.emit('ror:closed', { form: was.id });
        if (was !== best) ctx.events.emit('ror:opened', { form: best.id, name: best.name, reason: 'arrived' });
      }
      if (st.form && bd < 200) setInside(true);
    } else if (st.inside) setInside(false);
    else if (evOff !== evGoal && ctx.isCapture) stepExposure(1e3);
    prev = p.slice();
  }

  function traverse() {
    const p = cam.position;
    if (!prev) { track(); return; }
    const jump = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    if (inPocket(p) !== st.inside || jump > 30) { track(); return; }
    if (st.form && st.open > 0.5) {
      const F = st.inside ? B : A, T = st.inside ? A : B;
      const a = toLocal(F, prev), b = toLocal(F, p);
      if (a[2] >= 0 && b[2] < 0) {
        const t = a[2] / (a[2] - b[2]), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        if (Math.abs(x) < hw + 0.1 && y > -0.5 && y < DOOR.h) {
          const M = xform(F, T);
          // land a hair beyond the plane
          applyX(M);
          const l = toLocal(T, cam.position);
          if (l[2] < 0.002) { const q = toWorld(T, [l[0], l[1], 0.002]); const N = m4.compose(v3.sub(q, cam.position)); applyX(N); }
          setInside(!st.inside, true);
        }
      }
    }
    prev = cam.position.slice();
  }

  // ------------------------------------------------------------ per-frame sync
  function sync() {
    const vis = st.phase !== 'closed';
    if (vis) { doorKit.set(st.reveal, 1 - smoothstep(0.85, 1, st.reveal) * 0.7, door.pos, door.yaw); placeDoor(st.open); }
    const live = vis && st.open > 0.01 && !!st.room;
    spill.enabled = live || (vis && st.reveal < 1);
    if (spill.enabled) {
      spill.position = toWorld(A, [0, 1.8, 1.2]);
      spill.intensity = live ? 7 * st.open : 5 * Math.sin(st.reveal * Math.PI);
      spill.color = live ? st.form.spill || [1, 0.7, 0.4] : [1, 0.65, 0.3];
    }
    let on = false;
    if (live) {
      const F = st.inside ? B : A, l = toLocal(F, cam.position), d = Math.hypot(l[0], l[2]);
      if (l[2] > -0.05 && d < (st.inside ? 90 : 60)) {
        // is the doorway potentially in view?
        const f = cam.forward, c = toWorld(F, [0, 2, 0]), tc = v3.sub(c, cam.position), tl = v3.len(tc) || 1;
        on = d < 4 || v3.dot(f, tc) / tl > 0.2 - Math.min(0.6, 3 / tl) - (cam.fov > 70 ? 0.3 : 0);
      }
      if (on) {
        view.from = F; view.to = st.inside ? A : B;
        view.mask = st.inside ? (st.savedMask ?? DEFAULT_VIEW_MASK) : ctx.LAYERS.portalOnly;
        view.features.sky = st.inside; view.features.water = false;
        portal.setMatrix(0, m4.compose(F.position, F.yaw));
        const L = st.inside ? ctx.LAYERS.portalOnly : ctx.LAYERS.interior;
        if (portal.layers !== L) portal.setLayers(L);
        portal.setParams(0, l[2] < Math.max(0.35, cam.near * 4) && Math.abs(l[0]) < hw + 0.4 ? 1 : 0);
      }
      if (st.inside) S.viewOverride = on ? api.viewFocus : null;
    }
    viewOn = on; if (portal.visible !== on) portal.visible = on;
    // exposure compensation so that pocket rooms look alike at any hour
    if (st.room) {
      const ex = ctx.world.env?.exposure || 2;
      const comp = clamp(2.0 / ex, 0.4, 2.5);
      if (Math.abs((st.room.rig.comp || 1) - comp) > 0.01) { st.room.rig.comp = comp; st.room.rig.update(); }
      S.particles = st.room.particles || 0;
    } else S.particles = 0;
  }

  // ------------------------------------------------------------ pacing
  const P0 = Q.pacing.from, P1 = Q.pacing.to, PL = Math.hypot(P1[0] - P0[0], P1[2] - P0[2]), PD = [(P1[0] - P0[0]) / PL, (P1[2] - P0[2]) / PL];
  const need3 = Q.pacing.passes || 3, MINRUN = Math.min(7, PL * 0.4);
  const pace = { passes: 0, dir: 0, start: 0, ext: 0, counted: false, t: 0, last: null, speed: 0, acc: 0, accT: 0 };
  function resetPace() { Object.assign(pace, { passes: 0, dir: 0, counted: false, t: 0, last: null, acc: 0, accT: 0 }); }
  function trackPace(dt) {
    if (dt <= 0 || st.phase !== 'closed') return;
    const p = S.eye, rx = p[0] - P0[0], rz = p[2] - P0[2];
    const u = rx * PD[0] + rz * PD[1], off = Math.abs(-rx * PD[1] + rz * PD[0]);
    if (off > 3.2 || Math.abs(p[1] - P0[1] - 1.6) > 2.5 || u < -6 || u > PL + 6) { if (pace.last !== null && (pace.t += dt) > 4) resetPace(); return; }
    if (pace.last === null || Math.abs(u - pace.last) > 5) { pace.last = u; pace.start = pace.ext = u; pace.dir = 0; pace.counted = false; return; }
    const du = u - pace.last; pace.last = u;
    if (Math.abs(du) > 1e-4) { pace.acc += Math.abs(du); pace.accT += dt; pace.t = 0; } else if ((pace.t += dt) > 30) { resetPace(); return; }
    pace.speed = pace.accT > 0.5 ? pace.acc / pace.accT : 0;
    if (pace.dir === 0) { if (Math.abs(u - pace.start) > 0.5) { pace.dir = Math.sign(u - pace.start); pace.ext = u; } return; }
    if ((u - pace.ext) * pace.dir > 0) pace.ext = u;
    else if ((pace.ext - u) * pace.dir > 0.8) { pace.start = pace.ext; pace.dir = -pace.dir; pace.ext = u; pace.counted = false; }
    if (!pace.counted && Math.abs(pace.ext - pace.start) >= MINRUN) {
      pace.counted = true; pace.passes++;
      ctx.events.emit('ror:pace', { passes: pace.passes, needed: need3 });
      if (pace.passes >= need3) { const sp = pace.speed; open(null, { animate: true, source: 'pacing' }); pace.speed = sp; resetPace(); }
      else if (pace.passes === need3 - 1) { S.audio('magic_chime', toWorld(A, [0, 2, 0]), 0.25); burst(12); }
    }
  }

  // ------------------------------------------------------------ interaction
  const doorItem = ctx.interact.register({
    id: 'enchanted.ror_door', kind: 'secret', position: toWorld(A, [0, 1.5, 0.25]), radius: 1.3, room: Q.room, tags: ['ror', 'requirement'], reach: 4,
    state: { open: false, locked: false },
    prompt: (it, action) => (action === 'close' || st.phase === 'open' || st.phase === 'opening' ? '关闭 | Close the Room of Requirement' : '叩门 | Ask the Room of Requirement'),
    actions: {
      open: (c) => !!open(c?.form, { animate: !ctx.isCapture }),
      unlock: (c) => !!open(c?.form, { animate: !ctx.isCapture }),
      use: (c) => (st.form && st.phase !== 'closing' ? close() : !!open(c?.form, { animate: !ctx.isCapture })),
      close: () => close(),
    },
  });
  const order = ['auto', ...forms.map((f) => f.short)];
  const label = (k) => { const d = resolve(k); return k === 'auto' || !d ? ['随心所需', 'Whatever I need'] : [d.zh, d.name]; };
  const choose = (k) => {
    st.choice = k === 'auto' || !resolve(k) ? 'auto' : resolve(k).short;
    const [zh, en] = label(st.choice); S.toast('心中所想：' + zh, 'In mind: ' + en);
    ctx.events.emit('ror:choice', { form: st.choice === 'auto' ? null : resolve(st.choice).id });
    return st.choice;
  };
  ctx.interact.register({
    id: 'enchanted.ror_tapestry', kind: 'switch', position: [tapPos[0] + Q.tapestry.normal[0] * 0.3, Q.door.pos[1] + 1.6, tapPos[2] + Q.tapestry.normal[2] * 0.3], radius: 1.6, room: Q.room, tags: ['ror', 'tapestry'], reach: 4, state: {},
    prompt: () => { const [zh, en] = label(st.choice); return `改变心愿：${zh} | Change wish: ${en}`; },
    actions: { use: () => { choose(order[(order.indexOf(st.choice) + 1) % order.length]); excite = 1; S.audio('page', tapPos, 0.5); if (st.form && st.choice !== 'auto' && !st.inside) open(st.choice, { animate: true }); return true; } },
  });
  let excite = 0;
  ctx.events.on('door:open', (e) => { if (e?.id === 'ror_door') open(e.form, { animate: !ctx.isCapture }); });
  ctx.events.on('door:close', (e) => { if (e?.id === 'ror_door') close(); });
  ctx.events.on('ror:open', (e) => open(e?.form, e || {}));
  ctx.events.on('ror:close', () => close());

  // ------------------------------------------------------------ API
  const strict = (id) => { id = typeof id === 'object' ? id?.id : id; return typeof id === 'string' ? forms.find((d) => d.id === id) || (!ctx.plan.roomById[id] ? forms.find((d) => d.short === id) : null) : null; };
  Object.assign(api, {
    open, close, forms: forms.map((f) => f.id), current: null, inside: false, viewFocus: null,
    aliases: Object.fromEntries(forms.map((f) => [f.short, f.id])),
    info: (f) => { const d = f ? resolve(f) : st.form; return d ? { id: d.id, short: d.short, name: d.name, zh: d.zh, description: d.desc } : null; },
    list: () => forms.map((f) => api.info(f.id)),
    need: () => { const n = need(); return { form: n.form.id, reason: n.reason, scores: n.scores }; },
    choose,
    isBuilt: (id) => !!strict(id),
    getView: (id) => { const d = strict(id) || (typeof id === 'string' ? resolve(id) : null); if (!d) return null; const r = ctx.plan.room(d.id), M = m4.compose(r.portal.position, r.portal.yaw), v = d.view; return { position: m4.transformPoint(M, v.pos), target: m4.transformPoint(M, v.at), fov: v.fov || 70 }; },
    getSpawnPoints: (id) => { const d = strict(id); if (!d) return []; const r = ensure(d); return r.spawns; },
    getSeats: (id) => { const d = strict(id); return d ? ensure(d).seats : []; },
    getFires: () => (st.room ? (st.room.fires || []).map((p) => ({ position: st.room.w(p), room: st.room.id })) : []),
    /** Step straight into a form. */
    enter: (f) => { const id = open(f || st.form?.id, { instant: true }); if (!id) return false; moveTo(toWorld(B, [0, 1.65, 2.0]), toWorld(B, [0, 1.8, 12])); sync(); return true; },
    leave: () => { if (!st.inside) return false; moveTo(toWorld(A, [0, 1.65, 2.2]), toWorld(A, [-6, 1.6, 2.5])); sync(); return true; },
    preload: (f) => { for (const d of f ? [resolve(f)] : forms) if (d) ensure(d); return true; },
    state: () => ({ phase: st.phase, form: st.form?.id || null, inside: st.inside, reveal: st.reveal, open: st.open, passes: pace.passes, reason: st.reason, choice: st.choice, portal: viewOn, mask: R.mainView.mask }),
  });
  Object.defineProperty(api, 'choice', { get: () => st.choice, enumerable: true, configurable: true });
  Object.defineProperty(api, 'isOpen', { get: () => st.phase === 'open' || st.phase === 'opening', enumerable: true, configurable: true });

  ctx.control('rorForm', { type: 'select', label: '有求必应屋 Room of Requirement', options: order.map((k) => ({ value: k, label: label(k).join(' ') })), get: () => st.choice, set: (v) => { choose(v); } });
  ctx.control('rorOpen', { type: 'button', label: '开启有求必应屋 Open Room of Requirement', action: () => open(null, { animate: true }) });
  ctx.control('rorEnter', { type: 'button', label: '进入 Enter the room', action: () => api.enter(st.choice === 'auto' ? st.form?.id : st.choice) });
  ctx.control('rorClose', { type: 'button', label: '关闭有求必应屋 Close Room of Requirement', action: () => close() });

  for (const d of forms) {
    const r = ctx.plan.room(d.id), M = m4.compose(r.portal.position, r.portal.yaw), v = d.view || { pos: [0, 1.7, 2], at: [0, 3, 20], fov: 70 };
    ctx.addViewpoint('ench_' + d.id, { position: m4.transformPoint(M, v.pos), target: m4.transformPoint(M, v.at), fov: v.fov || 70, interior: true, room: d.id, label: d.name });
  }
  ctx.addViewpoint('ench_ror_door', { position: toWorld(A, [-5.5, 1.7, 3.6]), target: toWorld(A, [0, 2.1, 0]), fov: 65, interior: true, room: Q.room, label: 'Room of Requirement door' });

  S.onSpell((rec, e) => {
    const r = st.room; if (!r?.spellFns || !inPocket(rec.pos)) return;
    if (Math.abs(rec.pos[0] - r.origin[0]) > 200) return;
    const l = r.l(rec.pos), o = rec.origin ? r.l(rec.origin) : null, d = e.dir && e.dir.length === 3 ? v3.norm(v3.sub(r.l(v3.add(r.origin, e.dir)), [0, 0, 0])) : null;
    for (const fn of r.spellFns) { try { fn({ spell: rec.spell, pos: l, origin: o, dir: d, player: rec.player, e }); } catch (err) { ctx.error(err); } }
  });

  // ------------------------------------------------------------ loop
  function update(dt) {
    trackPace(dt);
    if (excite > 0) { excite = Math.max(0, excite - dt * 0.5); tap.excite(excite); }
    if (st.phase === 'opening') {
      if (st.reveal < 1) { st.reveal = Math.min(1, st.reveal + dt / 3.2); if (Math.random() < dt * 8) burst(6); if (st.reveal >= 1) S.audio('door_open', toWorld(A, [0, 1.5, 0.3]), 0.8); }
      else { st.open = Math.min(1, st.open + dt / 1.8); if (st.open > 0.5) carve(true); if (st.open >= 1) st.phase = 'open'; }
    } else if (st.phase === 'closing') {
      if (st.open > 0) st.open = Math.max(0, st.open - dt / 1.2);
      else { st.reveal = Math.max(0, st.reveal - dt / 2.0); if (st.reveal <= 0) finishClose(); }
    } else if (st.phase === 'open' && !st.inside && !ctx.isCapture && dt > 0) {
      // the room withdraws once its visitor has wandered off
      const d = v3.dist(cam.position, A.position);
      if (d < 20) st.visited = true;
      st.idle = d > 45 && st.visited ? st.idle + dt : 0;
      if (st.idle > 20) close();
    }
    if (st.room && dt > 0 && (st.inside || viewOn)) st.room.update(dt, ctx.clock.time);
  }
  let carveT = 0;
  function lateUpdate(dt) {
    traverse(); sync(); if (dt > 0) stepExposure(dt);
    // colliders of neighbouring rooms may stream in after the door opened
    if (carved && (carveT += 1) > 45) {
      carveT = 0; const C = ctx.collision;
      if (C.world.version !== carved.v) {
        carved.v = C.world.version;
        const hit = C.raycast(toWorld(A, [0, 1.2, 0.6]), [-door.n[0], 0, -door.n[2]], 1.8, { terrain: false, mask: 9, filter: (c) => c.owner !== ctx.id && !c.dynamic && !(typeof c.tag === 'string' && c.tag.startsWith('shell:')) });
        if (hit) { carve(false); carve(true); }
      }
    }
  }

  function conform() {
    const d = probeWall(ctx, [Q.door.pos[0], Q.door.pos[1] + 1.5, Q.door.pos[2]], door.n, 1.5, 1.0, Q.room);
    if (d !== null && Math.abs(d) > 0.005 && Math.abs(d) < 0.8) { door.pos = [Q.door.pos[0] + door.n[0] * d, Q.door.pos[1], Q.door.pos[2] + door.n[2] * d]; setA(); placeDoor(st.open); }
    const t = probeWall(ctx, Q.tapestry.pos, Q.tapestry.normal, 1.5, 1.0, Q.room);
    if (t !== null && Math.abs(t) < 0.8) for (const b of tapB) b.setPosition(0, tapPos[0] + Q.tapestry.normal[0] * t, tapPos[1], tapPos[2] + Q.tapestry.normal[2] * t);
  }
  const pre = ctx.params.get('ror');
  return { update, lateUpdate, conform, start() { if (pre) open(pre, { instant: true, silent: true }); }, ensure, rooms, st, view, A, B };
}
