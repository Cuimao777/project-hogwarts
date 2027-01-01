// The underground harbour: cliff mouth, boat tunnel, basin cavern and the stepped passage to the grounds.
import { setupMaterials, adaptLights, xz } from './harbour/util.js';
import { clearCache } from './harbour/kit.js';
import { planMouth, buildMouth } from './harbour/mouth.js';
import { planTunnel, buildTunnel } from './harbour/tunnel.js';
import { planBasin, buildBasin } from './harbour/basin.js';
import { planPassage, buildPassage, passageLine } from './harbour/passage.js';
import { planExit, buildExit } from './harbour/exit.js';
import { buildShade } from './harbour/shade.js';

export function plan(C) {
  const H = C.plan.harbour; if (!H) return;
  const t0 = performance.now();
  const Mo = planMouth(C, H), Ba = planBasin(C, H), Tu = planTunnel(C, H, Mo, Ba), Pa = planPassage(C, H, Ba), X = planExit(C, H, Pa);
  C.harbourPlan = { Mo, Ba, Tu, Pa, X, planMs: performance.now() - t0 };
  const S = C.site; if (!S?.occupy) return;
  // keep other generators' masses off the gate, the tunnel and the stair-head
  const own = (o) => S.occupy({ ...o, owner: 'harbour' });
  own({ center: xz(Mo.F.w(0, 0, Mo.zf - 2)), size: [44, 26], yaw: Mo.F.yaw, y0: -20, y1: Math.max(30, Mo.tear + 6) });
  for (let s = 0; s < Tu.L; s += 12) { const p = Tu.path.at(s + 6); own({ center: [p.x, p.z], radius: 10, y0: -8, y1: 14 }); }
  own({ center: H.basin.center.slice(), size: [H.basin.size[0] + 6, H.basin.size[1] + 6], yaw: H.basin.yaw || 0, y0: -8, y1: H.basin.ceilY + 4 });
  for (const s of Pa.segs) own({ center: xz(s.F.w(0, 0, s.L / 2)), size: [8, s.L + 4], yaw: s.F.yaw, y0: s.y0 - 2, y1: Math.max(s.y1, s.top || 0) + 7 });
  own({ center: [X.e[0], X.e[2]], radius: X.R + X.t + 5, y0: X.y - 8, y1: X.y + 18 });
}

export function build(C) {
  if (!C.harbourPlan) plan(C);
  const Hb = C.harbourPlan; if (!Hb) return;
  const t0 = performance.now();
  setupMaterials(C); clearCache(); adaptLights(C);
  const { Mo, Ba, Tu, Pa, X } = Hb;
  buildMouth(C, Mo);
  buildTunnel(C, Tu, Mo, Ba);
  buildBasin(C, Ba);
  buildPassage(C, Pa, Ba);
  buildExit(C, X, Pa);
  buildShade(C, Mo, Tu, Ba);
  clearCache();
  reroute(C, Pa, X);

  const r = (p) => p.map((v) => +v.toFixed(2));
  C.views.harbour_gate = { position: r(Mo.F.w(9, 4.5, Mo.zf + 34)), target: r(Mo.F.w(0, 8, Mo.zf)), fov: 60, label: 'Harbour water gate' };
  C.views.harbour_basin = { position: r(Ba.F.w(-13, 4.2, 5.5)), target: r(Ba.F.w(14, 4.5, -6)), fov: 70, label: 'Underground harbour' };
  // stand below a torch so that it frames the climb
  const s = Pa.segs[Math.min(4, Pa.segs.length - 1)], st = s.st?.[0], sd = st ? st.sd : 1, d = st ? Math.max(s.v0 + 0.6, st.d - 4.5) : s.v0 + 1.5;
  C.views.harbour_stair = { position: r(s.F.w(-sd * 1.0, s.floor(d) + 1.8, d)), target: r(s.F.w(sd * 0.5, s.floor(d + 12) + 1.8, d + 12)), fov: 70, label: 'Harbour stair' };
  Hb.ms = performance.now() - t0;
}

/** Lay the nav edge over the built flights and move its head onto the landing inside the gatehouse door. */
function reroute(C, Pa, X) {
  const nav = C.nav, ed = nav?.getEdge?.('harbour_passage');
  if (!ed || !nav.reconnect) return;
  const head = ed.b, pts = [...passageLine(Pa), ...X.line].map((p) => p.map((v) => +v.toFixed(2)));
  const moved = new Set([head]);
  for (const o of nav.neighbors(head)) if (o.edge.kind === 'outdoor' && Math.hypot(o.node.pos[0] - X.e[0], o.node.pos[2] - X.e[2]) < 1) moved.add(o.node.id);
  for (const id of moved) nav.getNode(id).pos = X.stand.slice();
  const touched = new Set();
  for (const id of moved) for (const e of nav.adj.get(id) || []) touched.add(e);
  const dist = (p) => Math.hypot(p[0] - X.e[0], p[2] - X.e[2]), ang = (p) => Math.atan2(p[0] - X.e[0], p[2] - X.e[2]);
  const diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const at = (a, r) => [X.e[0] + Math.sin(a) * r, X.y, X.e[2] + Math.cos(a) * r];
  for (const e of touched) {
    if (e.id === ed.id) { nav.reconnect(e.id, { points: pts, enabled: e.enabled }); continue; }
    const rev = !moved.has(e.a), other = nav.getNode(rev ? e.a : e.b);
    if (moved.has(other.id)) { nav.reconnect(e.id, { enabled: e.enabled }); continue; }
    // leave through the door that serves this edge
    const mid = (e.points || []).slice(); if (rev) mid.reverse();
    const a = ang(mid.find((p) => dist(p) > 3) || other.pos);
    const d = X.doors.reduce((b, q) => (Math.abs(diff(q.a, a)) < Math.abs(diff(b.a, a)) ? q : b));
    const way = [], a0 = ang(X.stand), da = diff(d.a, a0), n = Math.abs(da) > 0.2 ? Math.ceil(Math.abs(da) / 0.5) : 0;
    for (let k = 1; k <= n; k++) way.push(at(a0 + (da * k) / n, (X.Rw + X.R) / 2));
    const out = at(d.a, X.R + X.t + 3); out[1] = C.terrain.heightAt(out[0], out[2]);
    way.push(at(d.a, X.R), out, ...mid.filter((p) => dist(p) > X.R + X.t + 4));
    nav.reconnect(e.id, { points: rev ? way.reverse() : way, enabled: e.enabled });
  }
}
