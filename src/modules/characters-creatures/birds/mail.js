// Letters, parcels, newspapers and the odd howler: carried, dropped and left lying for a while.
import { Geo, K } from '../core/geo.js';
import { qEuler, qMul, qAxis } from '../core/rig.js';
import { col, rng } from '../core/util.js';

export const MAIL = ['letter', 'parcel', 'paper', 'howler', 'scroll'];

/** Rounded box via superellipsoid-ish loft. */
export function rbox(g, c, h, o = {}) {
  const e = o.e ?? 0.25, n = o.n ?? 3;
  const f = (v) => Math.sign(v) * Math.abs(v) ** e;
  g.patch(n * 4, n * 2, (u, v) => {
    const th = u * Math.PI * 2 + Math.PI / 4, ph = (v - 0.5) * Math.PI;
    const cp = f(Math.cos(ph));
    return [c[0] + f(Math.cos(th)) * cp * h[0], c[1] + f(Math.sin(ph)) * h[1], c[2] + f(Math.sin(th)) * cp * h[2]];
  }, { wrap: true, inside: c, uv: (u, v) => [u * 0.5, v * 0.3] });
}

function build(kind) {
  const g = new Geo(512); g.bone(0);
  const paper = col('#cdbb94'), twine = col('#6b5638');
  if (kind === 'letter' || kind === 'howler') {
    const c = kind === 'howler' ? col('#8e1c14') : paper;
    g.solid(c); rbox(g, [0, 0, 0], [0.085, 0.006, 0.058], { e: 0.15 });
    g.solid(c.map((v) => v * 0.8));
    // flap
    const a = g.vert([-0.083, 0.0068, -0.056], [0, 1, 0]), b = g.vert([0.083, 0.0068, -0.056], [0, 1, 0]), d = g.vert([0, 0.0075, 0.012], [0, 1, 0]);
    g.tri(a, d, b);
    g.solid(kind === 'howler' ? col('#2a0a08') : col('#6e1410'), 0.6); g.blob([0, 0.008, 0.008], [0.014, 0.005, 0.014], { seg: 8, rings: 4 });
  } else if (kind === 'parcel') {
    g.solid(col('#8a6a48')); rbox(g, [0, 0, 0], [0.13, 0.08, 0.1], { e: 0.3 });
    g.solid(twine); rbox(g, [0, 0, 0], [0.134, 0.084, 0.006], { e: 0.3, n: 2 }); rbox(g, [0, 0, 0], [0.006, 0.084, 0.104], { e: 0.3, n: 2 });
    g.solid(paper); rbox(g, [0.06, 0.082, 0.05], [0.035, 0.003, 0.022], { e: 0.2, n: 1 });
  } else {
    const L = kind === 'paper' ? 0.15 : 0.11, r = kind === 'paper' ? 0.03 : 0.02;
    g.solid(kind === 'paper' ? col('#b9b3a4') : paper);
    g.loft([[-L, 0, 0, r, r], [0, 0, 0, r * 1.03, r], [L, 0, 0, r, r]], { seg: 10, rings: 4, capStart: 0.02, capEnd: 0.02 });
    g.solid(kind === 'paper' ? twine : col('#6e1410')); g.loft([[-0.008, 0, 0, r * 1.1, r * 1.1], [0.008, 0, 0, r * 1.1, r * 1.1]], { seg: 10, rings: 1 });
  }
  return g;
}
const REST = { letter: 0.008, howler: 0.008, parcel: 0.08, paper: 0.03, scroll: 0.02 };

export function pickMail(r = Math.random()) { return r < 0.62 ? 'letter' : r < 0.78 ? 'parcel' : r < 0.9 ? 'paper' : r < 0.985 ? 'scroll' : 'howler'; }

export class Mail {
  constructor(R, cap = 160) {
    this.herds = {}; this.items = []; this.cap = cap;
    for (const k of MAIL) this.herds[k] = R.herd('mail_' + k, [{ geo: build(k), distance: 120 }], { capacity: k === 'letter' ? cap : 64, bones: 1, shadowDistance: 30, pad: 0.1 });
  }
  begin() { for (const k of MAIL) this.herds[k].begin(); }
  end() { for (const k of MAIL) this.herds[k].end(); }
  draw(kind, p, q, interior, s = 1) { this.herds[kind]?.push(p, q, s, 0, interior); }
  drop(kind, p, v, floorY, interior, yaw = 0) {
    if (this.items.length > 90) this.items.shift();
    this.items.push({ kind, p: p.slice(), v: [v[0] * 0.5, Math.min(v[1], 0), v[2] * 0.5], floor: floorY + REST[kind], interior, yaw, spin: Math.random() * 6, t: 0, rest: false, life: 25 + Math.random() * 20 });
  }
  update(dt) {
    let w = 0;
    for (const it of this.items) {
      it.t += dt;
      if (it.t > it.life) continue;
      if (!it.rest) {
        const light = it.kind === 'letter' || it.kind === 'howler';
        it.v[1] -= 9.8 * dt * (light ? 0.45 : 1);
        if (light) { it.v[1] = Math.max(it.v[1], -2.6); it.v[0] *= 1 - dt * 1.5; it.v[2] *= 1 - dt * 1.5; it.p[0] += Math.sin(it.t * 7 + it.spin) * 0.5 * dt; }
        else { it.v[0] *= 1 - dt * 0.8; it.v[2] *= 1 - dt * 0.8; }
        it.p[0] += it.v[0] * dt; it.p[1] += it.v[1] * dt; it.p[2] += it.v[2] * dt;
        it.yaw += dt * 2;
        if (it.p[1] <= it.floor) { it.p[1] = it.floor; it.rest = true; }
      }
      this.items[w++] = it;
    }
    this.items.length = w;
  }
  render(cam) {
    for (const it of this.items) {
      if (Math.abs(it.p[0] - cam[0]) > 100 || Math.abs(it.p[2] - cam[2]) > 100) continue;
      const wob = it.rest ? 0 : Math.sin(it.t * 8 + it.spin) * 0.6;
      const s = Math.min(1, (it.life - it.t) / 1.5);
      this.draw(it.kind, it.p, qEuler(it.yaw + it.spin, wob, wob * 0.5), it.interior, s);
    }
  }
  clear() { this.items.length = 0; }
}
