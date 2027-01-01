// Shared dimensions of the Great Hall (room-local metres; +x east, +z south).
import { catmullRom } from '../../../engine/math.js';

export const HX = 14.8, HZ = 43.8, TOP = 38;
export const BAYS = Array.from({ length: 9 }, (_, i) => -36 + i * 9);
export const PIERS = Array.from({ length: 10 }, (_, i) => -40.5 + i * 9);
export const TABLE_H = 0.78, TABLE_W = 1.3, BENCH_X = 1.02, BENCH_H = 0.46;
export const DAIS = { x: 11.4, z0: 34.8, z1: 41.2, h: 0.8, steps: 4, tread: 0.42 };
export const HIGH = { z: 38.75, seat: 39.9, hw: 10.2, d: 1.25, h: 0.8 };
export const BACKWALL = 43.45; // inner face of the lower south wall behind the dais
export const GAL = 5.5;      // gallery floor
export const SPRING = 17.2;  // vault springing
export const FIRES = [[1, -9], [1, 18], [-1, -9], [-1, 18]]; // [side, z]

export function layout(room) {
  const L = room.plan.layout;
  const tables = L.tables.map((t) => { const a = room.L(t.from), b = room.L(t.to); return { house: t.house, x: a[0], z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]) }; }).sort((a, b) => a.x - b.x);
  const rail = (room.ctx.plan.rails?.candle_galaxy || []).map((r) => room.L(r.pos));
  const pts = [];
  if (rail.length > 1) {
    for (let i = 0; i <= 200; i++) pts.push(catmullRom(rail, i / 200));
    for (let i = 0; i < rail.length - 1; i++) for (let j = 0; j <= 30; j++) { const t = j / 30; pts.push(rail[i].map((v, k) => v + (rail[i + 1][k] - v) * t)); }
  }
  const near = pts.filter((p) => Math.abs(p[0]) < HX + 4);
  const railDist = (x, y, z) => { let b = 1e9; for (const p of near) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
  // banners hung over the tables in two shallow ranks
  const hanging = [];
  tables.forEach((t, i) => {
    const inner = Math.abs(t.x) < 5;
    for (const z0 of [-15, 17]) {
      const b = { house: t.house, x: t.x, y: inner ? 19.5 : 18.5, z: z0 + (inner ? 4 : 0), w: 2.6 };
      b.h = b.w * 3;
      if (railDist(b.x, b.y - b.h, b.z) > 3) hanging.push(b);
    }
  });
  const avoid = hanging.map((b) => [b.x, b.y - b.h, b.z, b.w / 2 + 0.6, b.y + 0.5]);
  return { tables, rail, railDist, hanging, avoid };
}
