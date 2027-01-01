// Assembles every asset of the experience.
import { Kit, canvas } from './gpu.js';
import { bakeTextures } from './tex.js';
import { bakeCity } from './city.js';
import { buildAtlas } from './atlas.js';
import { Stage } from './render.js';
import { buildRoom } from './room.js';
import { createWindow } from './window.js';
import { Owl } from './owl.js';
import { Envelope, createInkTexture } from './envelope.js';
import { buildBoat } from './boat.js';
import { createFx, extractCells } from './fx.js';
import { FLOOR, ROOM, WIN } from './layout.js';
import { M, add, sub, mul, norm, nextFrame, rng, PI } from './util.js';

function pageTex() {
  // four columns of handwritten pages: r ink, g tone
  const [c, g] = canvas(1024, 340); const R = rng(5);
  g.fillStyle = 'rgb(0,128,0)'; g.fillRect(0, 0, 1024, 340);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,${R() < 0.5 ? 60 : 200},0,0.12)`; g.beginPath(); g.arc(R() * 1024, R() * 340, 10 + R() * 50, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgb(255,0,0)'; g.lineCap = 'round';
  for (let p = 0; p < 4; p++) {
    const x0 = p * 256 + 28;
    if (p === 3) { // a star chart
      g.lineWidth = 1.5; for (let r = 30; r < 110; r += 25) { g.beginPath(); g.arc(x0 + 100, 170, r, 0, 7); g.stroke(); }
      let pts = []; for (let i = 0; i < 12; i++) { const a = R() * 6.28, r = R() * 100; pts.push([x0 + 100 + Math.cos(a) * r, 170 + Math.sin(a) * r]); }
      g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); pts.forEach(([x, y], i) => { g.fillRect(x - 2, y - 2, 4, 4); if (i % 4) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      continue;
    }
    g.lineWidth = 1.6;
    for (let y = 40; y < 310; y += p === 1 ? 14 : 18) {
      let x = x0 + (R() < 0.15 ? 20 : 0); const end = x0 + (R() < 0.2 ? R() * 150 : 195);
      while (x < end) {
        const w = 10 + R() * 30;
        if (p === 1) { g.fillStyle = 'rgba(255,0,0,.7)'; g.fillRect(x, y, Math.min(w, end - x), 3); }
        else { g.beginPath(); g.moveTo(x, y); for (let k = 0; k < w; k += 2.5) g.lineTo(x + k, y - Math.sin(k * 1.3) * 3 - (R() < 0.1 ? 7 : 0) + (R() < 0.06 ? 6 : 0)); g.stroke(); }
        x += w + 7;
      }
    }
  }
  return c;
}

export async function buildScene(ctx, progress = () => {}, name = '') {
  const kit = new Kit(ctx);
  const S = { kit, ctx };
  const t0 = performance.now();
  const texP = bakeTextures(kit);
  await kit.initMips();
  const cityP = bakeCity(kit);
  await nextFrame();
  const atlas = buildAtlas();
  const tex = await texP;
  tex.atlas = kit.canvasTex('atlas', atlas.cv).createView();
  tex.city = await cityP;
  progress(0.15); await nextFrame();
  S.ink = createInkTexture(kit); S.ink.setName(name); S.ink.upload();
  tex.ink = S.ink.view;
  tex.ink2 = kit.canvasTex('pages', pageTex(), { srgb: false }).createView();
  progress(0.3);
  const st = (S.stage = new Stage(ctx, kit));
  await st.init(tex);
  await nextFrame();
  const room = (S.room = buildRoom(atlas.rects));
  progress(0.5);
  S.roomObj = st.add('room', room.geo, { grp: -1, worldCells: true });
  S.sash = st.add('sash', room.sash, { grp: 0, worldCells: true, m: M.t(room.hinge) });
  S.hand = st.add('hand', room.hand, { grp: 7, m: room.clock.m, cast: false });
  S.win = await createWindow(st, kit, room);
  setSash(S, 0);
  const cells = extractCells(room.geo);
  extractCells(room.sash, (p) => add(p, room.hinge), 0, cells);
  room.geo = null; room.sash = null; room.hand = null;
  progress(0.6); await nextFrame();
  const [owl, env, fx] = await Promise.all([Owl.create(st), Envelope.create(st, S.ink), createFx(st, kit, cells)]);
  S.owl = owl; owl.visible = false; S.env = env; S.fx = fx;
  progress(0.85); await nextFrame();
  const bt = (S.boat = buildBoat());
  bt.obj = st.add('boat', bt.g, { mode: 1, visible: false, outK: 1 });
  bt.lantern = st.add('lantern', bt.lg, { mode: 1, visible: false, outK: 1, cast: false });
  bt.g = bt.lg = null;
  setupRoomLights(S);
  st.attach(); st.passes.push(fx.effect);
  S.buildMs = performance.now() - t0;
  return S;
}

function setupRoomLights(S) {
  const st = S.stage, r = S.room, L = (S.L = {});
  const wc = [(WIN.x0 + WIN.x1) / 2, FLOOR + (WIN.y0 + WIN.y1) / 2, ROOM.z0];
  // desk lamp
  L.lamp = st.light({ type: 'spot', pos: r.lamp.pos, dir: r.lamp.dir, col: [1.0, 0.84, 0.66], I: 0.9, range: 5, size: 0.03, outer: 62, inner: 28, shadow: 0 });
  st.spotShadow(0, r.lamp.pos, add(r.lamp.pos, r.lamp.dir), 130, 0.04, 6);
  L.lampBase = L.lamp.I;
  L.lampFill = st.light({ pos: add(r.lamp.pos, [0, -0.25, 0]), col: [1.0, 0.85, 0.7], I: 0.16, range: 5, size: 0.4, spec: 0 });
  // monitor
  L.screen = st.light({ type: 'rect', pos: add(r.screen.pos, mul(r.screen.n, 0.01)), dir: r.screen.n, col: [0.72, 0.84, 1.0], I: 0.9, range: 6, size: 0.22, hw: r.screen.hw, hh: r.screen.hh, shadow: 1 });
  st.spotShadow(1, add(r.screen.pos, mul(r.screen.n, 0.03)), add(r.screen.pos, add(r.screen.n, [0, -0.25, 0])), 150, 0.05, 7);
  // soft city light through the window
  L.win = st.light({ type: 'rect', pos: [wc[0], wc[1], ROOM.z0 - 0.05], dir: [0, 0, 1], col: [0.55, 0.68, 0.95], I: 2.2, range: 10, size: 0.7, hw: 0.9, hh: 0.7, spec: 0.0, only: 'set' });
  // a street lamp somewhere above, throwing the window's shadow and the rain across the room
  const sd = norm([0.42, -0.5, 0.75]);
  L.street = st.light({ type: 'dir', dir: sd, col: [0.62, 0.74, 1.0], I: 0.9, shadow: 2, rain: true, only: 'set' });
  st.orthoShadow(2, [0, 1.5, 0], sd, 4.2, 8);
  for (const k of ['lamp', 'lampFill', 'screen', 'win', 'street']) L[k].base = L[k].I;
  // hero lights, driven by the director
  L.key = st.light({ I: 0, range: 4, size: 0.3, col: [0.8, 0.86, 1.0], only: 'hero', spec: 0.3 });
  L.rim = st.light({ I: 0, range: 4, size: 0.3, col: [0.6, 0.72, 1.0], only: 'hero', spec: 0.0 });
  L.magic = st.light({ I: 0, range: 7, size: 0.15, col: [1.0, 0.62, 0.28] });
  L.lantern = st.light({ I: 0, range: 9, size: 0.06, col: [1.0, 0.6, 0.28] });
  L.fill = st.light({ I: 0, range: 6, size: 0.5, col: [1.0, 0.75, 0.5], spec: 0.3 });
}

export function setSash(S, a) {
  const m = M.mul(M.t(S.room.hinge), M.ry(a));
  S.sash.m = m; S.win.sash.m = m;
}
