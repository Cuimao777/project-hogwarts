// Secret doors on the hidden stair gates, plus a few concealed attic entrances.
import { opening } from '../../lib.js';
import { portalSpan } from '../../layout/collide.js';
import { stoneLeaf, panelLeaf, panelFace, tapestryLeaf, tapestryRod, booksLeaf, dresserLeaf, moonLeaf, swing } from './leaves.js';

const LOOKS = {
  trick_stair: { kind: 'tapestry', h: 2.7, prompt: '掀开挂毯 Draw back the tapestry', tint: [1, 0.92, 0.85] },
  cellar_secret: { kind: 'stone', h: 2.5, prompt: '按压松动的石块 Press the loose stone', mark: 'cellar' },
  bookcase_stair: { kind: 'books', prompt: '拉动那本红书 Pull the red book' },
  servants_stair: { kind: 'dresser', prompt: '推开碗柜 Push the dresser aside' },
  panel_stair_e: { kind: 'panel', h: 2.6, prompt: '转动雕花 Turn the carved rosette', linen: true },
  panel_stair_n: { kind: 'panel', h: 2.6, prompt: '推开滑板 Slide the panel', mat: 'walnut' },
  moon_stair: { kind: 'moon', h: 2.9, prompt: '触碰月纹 Touch the moon sigil' },
};
const EXTRA = [
  { kind: 'panel', h: 2.5, prompt: '推开暗板 Push the hidden panel' },
  { kind: 'tapestry', h: 2.6, prompt: '掀开挂毯 Draw back the tapestry', tint: [0.8, 0.9, 1] },
  { kind: 'books', h: 2.7, prompt: '拉动歪斜的书 Pull the tilted book' },
  { kind: 'stone', h: 2.5, prompt: '按压松动的石块 Press the loose stone' },
];

/** World positions of the vault shafts standing on the wall through edge e. */
export function vaultShafts(cell, e) {
  const C = cell?.ceil, S = cell?.S, out = [];
  if (!C || (C.type !== 'rib' && C.type !== 'groin') || cell.style.shafts === false) return out;
  const r = S.inner, nl = S.F.ld(e.n[0], e.n[1]), alongX = Math.abs(nl[1]) > 0.7, cnt = alongX ? C.nx : C.nz, bay = alongX ? C.bx : C.bz;
  const m = S.F.l(e.a[0], e.a[1]);
  for (let i = 1; i < cnt; i++) out.push(alongX ? S.F.w(r[0] + i * bay, m[1]) : S.F.w(m[0], r[1] + i * bay));
  return out;
}

/** Where the shell actually cuts portal P, and the wall texture coordinate there. */
export function gateFrame(W, P) {
  const S = P.space, spec = W.doorSpec(P);
  let best = null;
  for (const e of S.edges) { const sp = portalSpan(P, e); if (sp && (!best || Math.min(sp[1], e.len) - Math.max(sp[0], 0) > best.ov)) best = { e, sp, ov: Math.min(sp[1], e.len) - Math.max(sp[0], 0) }; }
  const n = [P.n[0], P.n[1]];
  const out = { P, S, spec, p: P.p.slice(), n, y: P.y ?? S.y, u: 0, left: 3, right: 3, fits: false, w: spec.w };
  if (!best) return out;
  const { e, sp } = best, F = S.F, nl = F.ld(e.n[0], e.n[1]);
  const sgn = (e.d[0] * F.c - e.d[1] * F.s) * nl[1] + (e.d[0] * F.s + e.d[1] * F.c) * -nl[0] > 0 ? 1 : -1;
  const hl = e.len / 2, tc = (sp[0] + sp[1]) / 2, sw = sp[1] - sp[0];
  let w = spec.w; if (Math.abs(sw - spec.w) > 0.25 && (P.tunnel || P.fwidth)) w = Math.min(sw, e.len);
  const u = Math.max(-hl + w / 2, Math.min(hl - w / 2, (tc - hl) * sgn)), t = u * sgn + hl;
  Object.assign(out, { e, n: [e.n[0], e.n[1]], p: [e.a[0] + e.d[0] * t, e.a[1] + e.d[1] * t], u, w, fits: sp[0] > -0.02 && sp[1] < e.len + 0.02 && Math.abs(w - spec.w) < 0.01 });
  // free wall either side, in the frame facing into the room (+X to the right)
  const tx = e.n[1], tz = -e.n[0];
  out.left = hl + u - w / 2; out.right = hl - u - w / 2;
  const cut = (q, qw) => {
    const dx = q[0] - out.p[0], dz = q[1] - out.p[1]; if (Math.abs(dx * e.n[0] + dz * e.n[1]) > 1.2) return;
    const x = dx * tx + dz * tz, gap = Math.abs(x) - qw / 2 - w / 2;
    if (x > 0) out.right = Math.min(out.right, gap); else out.left = Math.min(out.left, gap);
  };
  for (const Q of S.portals) if (Q !== P && !Q.link.off) cut(Q.p, Q.width + 0.4);
  const cell = W.bySpace.get(S);
  for (const q of cell?.windows || []) if (q.sill < 3) cut(q.p, q.width + 0.3);
  for (const q of cell?.slots || []) cut([q.pos[0], q.pos[2]], q.width);
  out.shafts = [];
  for (const q of vaultShafts(cell, e)) {
    const x = (q[0] - out.p[0]) * tx + (q[1] - out.p[1]) * tz;
    if (Math.abs(x) < w / 2 + 0.3) { out.shafts.push(x); continue; }
    cut(q, 0.5);
  }
  return out;
}
export const clash = (cell, P) => (cell?.slots || []).some((s) => Math.hypot(s.pos[0] - P.p[0], s.pos[2] - P.p[1]) < (s.width + P.width) / 2 + 0.1);

function reshape(W, P, o) {
  const spec = W.doorSpec(P);
  if (o.shape) spec.shape = o.shape;
  if (o.h) spec.h = Math.min(spec.h, o.h);
  spec.pts = opening(spec.shape, spec.w, spec.h, 8, o.rise);
  spec.leaf = true;
  if (o.plain !== undefined) spec.plain = o.plain;
  return spec;
}

export function setupDoors(K) {
  const W = K.W, list = (K.secrets = []);
  const add = (st, core, P, look, extra) => {
    const cell = K.cellOf(P.space); if (!cell || P.space.external) return;
    let kind = look.kind;
    const hero = !!cell.def || P.space.hero;
    if (kind === 'books' && hero) kind = 'stockbooks';
    if (kind === 'dresser' && !P.channel) kind = 'panel';
    const stock = W.doorSpec(P);
    if (kind === 'moon') reshape(W, P, { shape: 'pointed', h: look.h, rise: 0.9, plain: true });
    else if (kind === 'stockbooks') stock.leaf = true;
    else reshape(W, P, { shape: 'flat', h: look.h, plain: true });
    const G = gateFrame(W, P);
    const side = G.left >= G.right ? -1 : 1;
    const id = core.type === 'channel' ? `${P.link.id}.${P.space.id}` : P.link.id;
    const D = { id, st, core, P, G, cell, kind, look, side, extra: !!extra, door: null, room: P.space.room?.id || P.space.id };
    list.push(D);
    dress(K, D);
  };
  for (const st of K.L.stairs) {
    if (!st.hidden || st.well || st.foreign) continue;
    const look = LOOKS[st.key] || { kind: 'stone', h: 2.6, prompt: '推开暗门 Open secret door' };
    for (const f of st.flights) {
      const seen = new Set();
      for (const P of f.core?.gates || []) { if (seen.has(P.space)) continue; seen.add(P.space); add(st, f.core, P, look, false); }
    }
  }
  // concealed ways up to the attics
  let n = 0;
  const cands = K.L.cores.filter((c) => c.type === 'helix' && c.enclosed && c.flight && !c.flight.stair.key && !c.flight.stair.extra && c.stops.some((s) => s.S.kind === 'attic'));
  for (const c of cands) {
    if (n >= EXTRA.length) break;
    const P = c.gates.find((q) => q.space.kind === 'corridor' && !q.space.named && !q.space.external);
    if (!P || c.gates.filter((q) => q.space === P.space).length > 1) continue;
    const cell = K.cellOf(P.space); if (!cell || cell.def || clash(cell, P)) continue;
    if (P.axis && Math.abs(P.axis[0] * P.n[0] + P.axis[1] * P.n[1]) < 0.97) continue;
    const G = gateFrame(W, P); if (!G.fits || Math.max(G.left, G.right) < 0.6) continue;
    add(c.flight.stair, c, P, EXTRA[n++], true);
  }

  K.inits.push(() => { for (const D of list) try { realise(K, D); } catch (e) { W.fail('secret door ' + D.id, e); } });
  return list;
}

const at = (G, off = 0, x = 0, y = 0) => [G.p[0] + G.n[0] * off + G.n[1] * x, G.y + y, G.p[1] + G.n[1] * off - G.n[0] * x];

/** Continue the skirting up to the jambs of a concealed slab. */
export function plinthFill(g, st, hw, left = 1, right = 1) {
  if (!st.plinth || st.dado) return;
  g.m(st.trim);
  if (left > 0.5) g.mould(-hw - 0.26, -hw - 0.005, 0, 'plinth', 0.08, 0.35, 0);
  if (right > 0.5) g.mould(hw + 0.005, hw + 0.26, 0, 'plinth', 0.08, 0.35, 0);
}

/** Static surround drawn with the host room. */
function dress(K, D) {
  const { G, kind, look, cell } = D, { w, h } = G.spec, hw = w / 2;
  const on = (fn) => K.dress(cell, (g) => g.onWall(G.p[0], G.y, G.p[1], G.n[0], G.n[1], () => fn(g)));
  const flank = Math.max(0, Math.min(G.left, G.right) - 0.15);
  if (kind === 'tapestry') {
    D.over = Math.max(0.1, Math.min(0.5, flank * 2 - 0.4));
    on((g) => tapestryRod(g, w + D.over, h + 0.15, 0.14));
  } else if (kind === 'panel') {
    const mat = look.mat || 'oak_dark', fw = Math.min(1.5, flank - 0.1);
    D.fw = fw > 0.5 ? fw : 0;
    on((g) => {
      g.m(mat);
      const ext = hw + D.fw;
      if (D.fw) for (const s of [-1, 1]) panelFace(g, s < 0 ? -ext : hw, s < 0 ? -hw : ext, 0, h, 0.03, mat, { linen: look.linen, cols: Math.max(1, Math.round(D.fw / 0.75)) });
      else for (const s of [-1, 1]) g.bmm(s * hw - (s < 0 ? 0.1 : 0), 0, 0, s * hw + (s > 0 ? 0.1 : 0), h, 0.07, 0.01, { skip: 'y' });
      const e2 = ext + (D.fw ? 0.04 : 0.14);
      g.m(mat); g.bmm(-e2, h, 0, e2, h + 0.1, 0.1, 0.012); g.mould(-e2 - 0.04, e2 + 0.04, h + 0.1, 'cornice', 0.16, 0.16, 0);
      for (const s of [-1, 1]) g.bx(s * ext - 0.03, 0, 0, s * ext + 0.03, h, 0.06, 'y');
    });
  } else if (kind === 'books') {
    on((g) => {
      g.m('walnut');
      for (const s of [-1, 1]) g.bmm(s > 0 ? hw : -hw - 0.1, 0, 0, s > 0 ? hw + 0.1 : -hw, h, 0.12, 0.012, { skip: 'y' });
      g.bmm(-hw - 0.14, h, 0, hw + 0.14, h + 0.12, 0.16, 0.015); g.mould(-hw - 0.18, hw + 0.18, h + 0.12, 'cornice', 0.22, 0.16, 0);
    });
  } else if (kind === 'stone') {
    on((g) => plinthFill(g, cell.style, hw, G.left, G.right));
  } else if (kind === 'dresser') {
    on((g) => { g.m('oak_dark'); for (const s of [-1, 1]) g.bmm(s > 0 ? hw : -hw - 0.08, 0, 0, s > 0 ? hw + 0.08 : -hw, h, 0.08, 0.01, { skip: 'y' }); g.bmm(-hw - 0.1, h, 0, hw + 0.1, h + 0.1, 0.1, 0.012); });
  }
}

function realise(K, D) {
  const { G, kind, look, cell, side } = D, spec = G.spec, st = cell.style;
  let leaf = null, off = 0, style = kind, extra = {};
  const stoneMat = st.wall && !/panel|plank|board|wood|oak|damask/.test(st.wall) ? st.wall : 'stone';
  switch (kind) {
    case 'stockbooks': style = 'books'; off = 0.05; break; // front flush with the 0.3 m joinery beside it
    case 'stone': leaf = stoneLeaf(spec, { mat: stoneMat, tint: st.tint, trim: st.trim, uv: [G.u, 0], side, mark: look.mark, plinth: st.plinth && !st.dado ? st.trim : null }); off = -0.004; break;
    case 'panel': leaf = panelLeaf(spec, { mat: look.mat, linen: look.linen, side }); off = 0.06; break;
    case 'tapestry': leaf = tapestryLeaf(spec, { over: D.over, z: 0.14, side, tint: look.tint }); extra.sound = 'whoosh'; extra.speed = 1.1; break;
    case 'books': leaf = booksLeaf(spec, { side }); off = 0.1; break;
    case 'dresser': leaf = dresserLeaf(spec, { motion: swing(side * spec.w / 2, 1.55, 0) }); off = 0.06; break;
    case 'moon': leaf = moonLeaf(spec); off = -0.03; extra.speed = 0.45; break;
  }
  const o = { id: D.id, pos: at(G, off), dir: G.n, spec, style, leaf, cell, room: D.room, secret: true, prompt: look.prompt, tags: ['stair', D.st.key || 'hidden'], autoClose: 25, stair: D.st.id, ...extra, ...(D.opts || {}) };
  if (D.P.channel) o.colW = spec.w + 0.2;
  D.door = K.W.doors.add(o);
  D.onReady?.(D.door);
}
export { at as gateAt };
