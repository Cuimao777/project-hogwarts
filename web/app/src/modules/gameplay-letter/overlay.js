// In-frame overlay drawn after tonemapping: fades, letterbox, prompts and titles.
// Because it lives in the frame, recordings carry it too.
import { canvas } from './gpu.js';
import { SERIF } from './ink.js';
import { tr, isZh } from '../../i18n/lang.js';

const SH = /* wgsl */`
struct Q { r: vec4f, uv: vec4f, c: vec4f, k: vec4f }; // r: x y w h in 0..1 ; k.x mode
@group(0) @binding(0) var<storage, read> Qs: array<Q>;
@group(0) @binding(1) var t: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
struct O { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) l: vec2f, @location(2) @interpolate(flat) i: u32 };
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> O {
  var cs = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(1, 1), vec2f(0, 0), vec2f(1, 1), vec2f(0, 1));
  let q = Qs[i]; let l = cs[v]; let p = q.r.xy + l * q.r.zw;
  var o: O; o.p = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); o.uv = mix(q.uv.xy, q.uv.zw, l); o.l = l; o.i = i; return o;
}
@fragment fn fs(i: O) -> @location(0) vec4f {
  let q = Qs[i.i];
  let mode = i32(q.k.x);
  if (mode == 0) { return vec4f(q.c.rgb * q.c.a, q.c.a); }
  if (mode == 1) { let a = textureSampleLevel(t, s, i.uv, q.k.y); return vec4f(a.rgb * q.c.rgb, a.a) * q.c.a; }
  if (mode == 2) { // soft backdrop
    let d = length((i.l - 0.5) * 2.0); let a = (1.0 - smoothstep(0.0, 1.0, d)) * q.c.a; return vec4f(q.c.rgb * a, a);
  }
  // progress ring
  let d = (i.l - 0.5) * 2.0; let r = length(d);
  let ang = fract(atan2(d.x, -d.y) / 6.28318 + 1.0);
  let ring = (1.0 - smoothstep(0.06, 0.12, abs(r - 0.8))) * select(0.25, 1.0, ang < q.k.y);
  let a = ring * q.c.a; return vec4f(q.c.rgb * a, a);
}`;

export const TEXT = {
  approach: { key: 'W', zh: '走近窗边', en: 'Go to the window' },
  take: { key: 'E', zh: '接过这封信', en: 'Take the letter' },
  open: { key: 'E', zh: '拆开信', en: 'Open the letter' },
  title: { title: true, zh: '那封迟到了很多年的信', en: 'The Letter That Never Came' },
  exit: { small: true, zh: 'Esc 离开', en: 'Esc to leave' },
  leave: { small: true, center: true, zh: '按住以离开', en: 'Hold to leave' },
};

const AW = 2048, AH = 1024, MAXQ = 32;

function spaced(g, s, x, y, sp) {
  const ch = Array.from(s), ws = ch.map((c) => g.measureText(c).width), W = ws.reduce((a, b) => a + b, 0) + sp * (ch.length - 1);
  let cx = x - W / 2; g.textAlign = 'left';
  ch.forEach((c, i) => { g.fillText(c, cx, y); cx += ws[i] + sp; });
  return W;
}
const measure = (g, s, sp) => Array.from(s).reduce((a, c) => a + g.measureText(c).width + sp, -sp);

export async function createOverlay(ctx, kit) {
  const [cv, g] = canvas(AW, AH);
  const R = {};
  let y = 0, x = 0, rowH = 0;
  const slot = (id, w, h, draw) => {
    if (x + w > AW) { x = 0; y += rowH; rowH = 0; }
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(w, h); g.restore();
    R[id] = { uv: [x / AW, y / AH, (x + w) / AW, (y + h) / AH], w, h };
    x += w; rowH = Math.max(rowH, h);
  };
  const shadow = () => { g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 10; };
  for (const [id, T] of Object.entries(TEXT)) {
    if (T.title) slot(id, 1600, 300, (w, h) => {
      shadow(); g.fillStyle = '#f1e6cc'; g.font = `64px ${SERIF}`; spaced(g, tr(T.zh, T.en), w / 2, 120, isZh() ? 22 : 6);
      g.fillStyle = '#d8bd86'; g.fillRect(w / 2 - 160, 160, 320, 1.5);
      g.save(); g.translate(w / 2, 161); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore();

    });
  }
  for (const [id, T] of Object.entries(TEXT)) {
    if (T.title) continue;
    if (T.small) { slot(id, 520, 70, (w, h) => { shadow(); g.fillStyle = '#efe4cc'; g.font = `26px ${SERIF}`; g.textAlign = T.center ? 'center' : 'right'; g.fillText(tr(T.zh, T.en), T.center ? w / 2 : w - 16, 44); }); continue; }
    slot(id, 900, 110, (w, h) => {
      const txt = tr(T.zh, T.en), sp = isZh() ? 6 : 2;
      g.font = `36px ${SERIF}`; const wz = measure(g, txt, sp);
      const tot = 48 + 22 + wz; let cx = (w - tot) / 2;
      shadow();
      g.strokeStyle = '#d8bd86'; g.lineWidth = 2; g.beginPath(); g.arc(cx + 24, h / 2, 23, 0, 7); g.stroke();
      g.fillStyle = '#f6e7c1'; g.font = `26px ${SERIF}`; g.textAlign = 'center'; g.fillText(T.key, cx + 24, h / 2 + 9);
      cx += 70;
      g.fillStyle = '#f3e9d2'; g.font = `36px ${SERIF}`; spaced(g, txt, cx + wz / 2, h / 2 + 12, sp);
    });
  }
  const tex = kit.tex('overlay', AW, AH, { format: 'rgba8unorm', mips: 6 });
  kit.device.queue.copyExternalImageToTexture({ source: cv }, { texture: tex, premultipliedAlpha: true }, [AW, AH]);
  kit.genMips(tex);
  const L = kit.layout(['b', 't', 's']);
  const data = new Float32Array(MAXQ * 16), buf = kit.buf('overlay', data.byteLength, GPUBufferUsage.STORAGE);
  const bg = kit.bg(L, [buf, tex.createView(), kit.sLin]);
  const mod = await kit.mod('overlay', SH);
  const pipe = await kit.pipe({ label: 'overlay', layout: kit.pl(L), vertex: { module: mod, entryPoint: 'vs' },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format: ctx.formats.output, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] } });

  const O = { fade: 0, bars: 0, items: [], n: 0 };
  const push = (r, uv, c, k) => { if (O.n >= MAXQ) return; data.set([...r, ...uv, ...c, ...k], O.n++ * 16); };
  O.clear = () => { O.items.length = 0; };
  /** text(id, cx, cy, alpha, scale) in 0..1 screen coords; scale 1 => atlas px at 1080p * 0.75 */
  O.text = (id, cx, cy, a, s = 1, o = {}) => { if (a > 0.003) O.items.push({ id, cx, cy, a, s, ...o }); };
  O.ring = (cx, cy, k, a) => O.items.push({ ring: k, cx, cy, a });

  O.pass = ctx.renderer.addPass({ name: 'letter.overlay', stage: 'afterPost', order: 1100, owner: ctx.id, enabled: false, execute(c) {
    O.n = 0;
    const W = c.width, H = c.height, asp = W / H, u = H / 1080;
    if (O.bars > 0.001) { push([0, 0, 1, O.bars], [0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 0]); push([0, 1 - O.bars, 1, O.bars], [0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 0]); }
    if (O.fade > 0.001) push([0, 0, 1, 1], [0, 0, 0, 0], [0, 0, 0, Math.min(1, O.fade)], [0, 0, 0, 0]);
    for (const it of O.items) {
      if (it.ring !== undefined) { const s = 44 / 1080; push([it.cx - s / asp / 2, it.cy - s / 2, s / asp, s], [0, 0, 0, 0], [0.94, 0.88, 0.75, it.a], [3, it.ring, 0, 0]); continue; }
      const r = R[it.id]; if (!r) continue;
      const k = 0.75 * it.s, h = (r.h * k) / 1080; let w = (r.w * k) / 1080 / asp, hh = h;
      if (w > 0.96) { hh *= 0.96 / w; w = 0.96; }
      const x0 = it.right ? it.cx - w : it.cx - w / 2, y0 = it.cy - hh / 2;
      if (it.back) push([x0 - w * 0.1, y0 - hh * 0.6, w * 1.2, hh * 2.2], [0, 0, 0, 0], [0.02, 0.015, 0.01, it.back * it.a], [2, 0, 0, 0]);
      const lod = Math.max(0, Math.log2(1 / (k * u)) - 0.3);
      push([x0, y0, w, hh], r.uv, [1, 1, 1, it.a], [1, lod, 0, 0]);
    }
    if (!O.n) return;
    kit.gpu.write(buf, data, 0, O.n * 64);
    const p = c.beginPass('letter.overlay', { depth: null, target: c.outputView });
    p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(6, O.n); p.end();
  } });
  return O;
}
