// Woven hanging: a hapless dancing master instructs three trolls. Figures are separate woven sprites that sway.
import { rng } from '../../../engine/math.js';
import { Geo } from '../kit/geo.js';
import { mipPipeline, genMips, mipCount } from '../gpuutil.js';

const TW = 2048, TH = 2048, BW = 2048, BH = 1280; // background occupies the top; four 512x768 figure cells below

function paint() {
  const c = new OffscreenCanvas(TW, TH), x = c.getContext('2d'), R = rng('tapestry');
  const blob = (cx, cy, rx, ry, col, rot = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); };
  const poly = (pts, col, stroke) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); if (col) { x.fillStyle = col; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = 5; x.stroke(); } };
  const limb = (pts, w, col) => { x.lineCap = 'round'; x.lineJoin = 'round'; for (const [ww, cc] of [[w + 8, '#2a2018'], [w, col]]) { x.strokeStyle = cc; x.lineWidth = ww; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.stroke(); } };
  const ink = '#2a2018';
  // ground
  x.fillStyle = '#27332c'; x.fillRect(0, 0, BW, BH);
  const B = 120;
  // sky band and hills
  const sky = x.createLinearGradient(0, B, 0, 600); sky.addColorStop(0, '#5d6a78'); sky.addColorStop(1, '#b7a888'); x.fillStyle = sky; x.fillRect(B, B, BW - 2 * B, 520);
  for (let i = 0; i < 26; i++) { const cx = R.range(B, BW - B), cy = R.range(B + 30, 330); x.strokeStyle = 'rgba(230,220,190,.35)'; x.lineWidth = 6; x.beginPath(); for (let k = 0; k < 5; k++) x.arc(cx + k * 26, cy, 16, PI, 0); x.stroke(); }
  for (const [y, col, a] of [[430, '#6f7a6a', 60], [500, '#56654a', 50], [580, '#3f5236', 30]]) {
    x.fillStyle = col; x.beginPath(); x.moveTo(B, BH); for (let i = 0; i <= 40; i++) x.lineTo(B + ((BW - 2 * B) * i) / 40, y + Math.sin(i * 0.5 + y) * a + Math.sin(i * 1.3 + y) * a * 0.3); x.lineTo(BW - B, BH); x.fill();
  }
  // distant castle
  x.fillStyle = '#8d8676'; for (const [cx, w, h] of [[1500, 160, 90], [1440, 40, 170], [1560, 44, 150], [1500, 50, 200]]) { x.fillRect(cx - w / 2, 470 - h, w, h); poly([[cx - w / 2 - 6, 470 - h], [cx, 470 - h - w * 1.1], [cx + w / 2 + 6, 470 - h]], '#4c5466'); }
  x.fillStyle = '#34452c'; x.fillRect(B, 600, BW - 2 * B, BH - B - 600);
  // trees
  const tree = (cx, cy, s) => {
    x.fillStyle = '#4a3626'; x.fillRect(cx - 14 * s, cy - 200 * s, 28 * s, 260 * s);
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 130 * s; blob(cx + Math.cos(a) * r, cy - 260 * s + Math.sin(a) * r * 1.1, 26 * s, 18 * s, R.pick(['#2f4428', '#3d5530', '#4d6638', '#26381f', '#5d7040']), R() * 3); }
    for (let i = 0; i < 14; i++) blob(cx + R.range(-110, 110) * s, cy - 260 * s + R.range(-110, 110) * s, 9 * s, 9 * s, '#a8452e');
  };
  tree(300, 720, 1.3); tree(1760, 740, 1.35); tree(760, 600, 0.7); tree(1180, 590, 0.6);
  // millefleurs
  for (let i = 0; i < 900; i++) {
    const cx = R.range(B, BW - B), cy = R.range(610, BH - B), s = 0.5 + (cy - 600) / 500;
    x.strokeStyle = R.pick(['#58703e', '#6b8048', '#48603a']); x.lineWidth = 3 * s; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + R.range(-6, 6), cy - 26 * s); x.moveTo(cx, cy - 8 * s); x.lineTo(cx - 10 * s, cy - 18 * s); x.moveTo(cx, cy - 8 * s); x.lineTo(cx + 10 * s, cy - 18 * s); x.stroke();
    const col = R.pick(['#c9b48a', '#b5523c', '#c79a3e', '#8d93b5', '#d8cdb0']);
    for (let k = 0; k < 5; k++) blob(cx + Math.cos(k * 1.257) * 5 * s, cy - 28 * s + Math.sin(k * 1.257) * 5 * s, 4.5 * s, 4.5 * s, col);
    blob(cx, cy - 28 * s, 3 * s, 3 * s, '#7a4a1e');
  }
  // rabbits
  for (const [cx, cy, f] of [[420, 1060, 1], [1640, 1090, -1], [980, 1110, 1]]) { blob(cx, cy, 26, 17, '#b8ab94'); blob(cx + 24 * f, cy - 14, 13, 12, '#b8ab94'); blob(cx + 22 * f, cy - 36, 5, 16, '#b8ab94', 0.2 * f); blob(cx + 30 * f, cy - 34, 5, 15, '#a89a84', 0.5 * f); }
  // border
  x.fillStyle = '#6e2a22'; x.fillRect(0, 0, BW, B); x.fillRect(0, BH - B, BW, B); x.fillRect(0, 0, B, BH); x.fillRect(BW - B, 0, B, BH);
  x.strokeStyle = '#b08a48'; x.lineWidth = 10; x.strokeRect(14, 14, BW - 28, BH - 28); x.strokeRect(B - 12, B - 12, BW - 2 * B + 24, BH - 2 * B + 24);
  const orn = (cx, cy, a) => { x.save(); x.translate(cx, cy); x.rotate(a); x.strokeStyle = '#c2a060'; x.lineWidth = 5; x.beginPath(); x.moveTo(-50, 0); x.bezierCurveTo(-25, -40, 25, 40, 50, 0); x.stroke(); blob(-22, 12, 14, 8, '#5f7a4a', 0.6); blob(22, -12, 14, 8, '#5f7a4a', 0.6); for (let k = 0; k < 6; k++) blob(Math.cos(k) * 10, Math.sin(k * 1.047) * 10, 7, 7, '#d0c0a0'); blob(0, 0, 6, 6, '#b08030'); x.restore(); };
  for (let i = 170; i < BW - 150; i += 100) { orn(i, B / 2, 0); orn(i, BH - B / 2, 0); }
  for (let i = 170; i < BH - 150; i += 100) { orn(B / 2, i, PI / 2); orn(BW - B / 2, i, PI / 2); }
  for (const [cx, cy] of [[B / 2, B / 2], [BW - B / 2, B / 2], [B / 2, BH - B / 2], [BW - B / 2, BH - B / 2]]) { blob(cx, cy, 40, 40, '#2c3a55'); blob(cx, cy, 26, 26, '#b08a48'); blob(cx, cy, 12, 12, '#6e2a22'); }
  // cartouche
  x.fillStyle = '#cbbb98'; x.strokeStyle = ink; x.lineWidth = 5; x.beginPath(); x.roundRect(BW / 2 - 330, 150, 660, 74, 30); x.fill(); x.stroke();
  x.fillStyle = '#4a2a1c'; x.font = 'italic bold 44px Georgia, serif'; x.textAlign = 'center'; x.fillText('Magister Saltandi et Trolli', BW / 2, 202);

  // ---- figures
  const cell = (i, fn) => { x.save(); x.translate(i * 512 + 256, BH + 740); x.beginPath(); x.rect(-250, -735, 500, 760); x.clip(); fn(); x.restore(); };
  const troll = (skin, tutu, pose) => {
    const dk = '#4e4a40';
    // legs
    if (pose === 0) { limb([[-50, -250], [-70, -130], [-60, -30]], 78, skin); limb([[50, -250], [150, -200], [120, -110]], 74, skin); blob(-70, -22, 62, 26, dk); blob(130, -100, 55, 26, dk, 0.5); }
    else if (pose === 1) { limb([[-50, -250], [-130, -140], [-150, -30]], 78, skin); limb([[50, -250], [120, -150], [170, -40]], 78, skin); blob(-165, -22, 62, 26, dk); blob(185, -30, 60, 26, dk, -0.2); }
    else { limb([[-40, -260], [-30, -140], [-20, -40]], 78, skin); limb([[50, -260], [160, -290], [215, -380]], 70, skin); blob(-30, -26, 50, 28, dk); blob(222, -395, 30, 50, dk, 0.5); }
    // back arm
    const armUp = pose !== 1;
    limb([[-110, -470], [-200, armUp ? -560 : -400], [armUp ? -120 : -215, armUp ? -680 : -300]], 62, skin);
    // club
    if (pose !== 2) { const hx = armUp ? -120 : -215, hy = armUp ? -680 : -300; limb([[hx, hy], [hx + (armUp ? 150 : -10), hy + (armUp ? -30 : 200)]], 30, '#6a4a2c'); blob(hx + (armUp ? 160 : -10), hy + (armUp ? -32 : 210), 40, 34, '#5a3c22'); }
    // body
    x.lineWidth = 6; x.strokeStyle = ink;
    blob(0, -370, 150, 165, ink); blob(0, -370, 145, 160, skin); blob(25, -330, 95, 100, 'rgba(255,240,210,.13)');
    for (let i = 0; i < 18; i++) blob(R.range(-110, 110), R.range(-480, -280), R.range(4, 10), R.range(4, 9), 'rgba(40,35,30,.3)');
    // tutu
    for (let l = 0; l < 3; l++) { const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * PI; const r = (i % 2 ? 215 : 240) - l * 28; pts.push([Math.cos(a) * r, -290 + l * -14 + Math.sin(a) * (70 - l * 12) + 10]); } pts.push([-150, -320], [150, -320]); poly(pts, l === 1 ? '#e3c9c4' : tutu, ink); }
    x.strokeStyle = 'rgba(90,40,50,.4)'; x.lineWidth = 4; for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(i * 22, -315); x.lineTo(i * 34, -240 - Math.abs(i) * 5); x.stroke(); }
    // front arm
    limb([[115, -460], [205, -520 + pose * 40], [pose === 1 ? 150 : 190, pose === 1 ? -640 : -650 + pose * 60]], 62, skin);
    // head
    blob(-62, -575, 26, 16, skin, -0.4); blob(66, -575, 26, 16, skin, 0.4);
    blob(5, -570, 68, 72, ink); blob(5, -570, 63, 67, skin);
    blob(10, -600, 50, 14, 'rgba(40,30,25,.35)');
    blob(-14, -585, 9, 8, '#e8dcc0'); blob(30, -585, 9, 8, '#e8dcc0'); blob(-12, -584, 4, 5, ink); blob(32, -584, 4, 5, ink);
    blob(12, -560, 20, 17, dk); x.strokeStyle = ink; x.lineWidth = 6; x.beginPath(); x.arc(10, -545, 30, 0.2, PI - 0.2); x.stroke();
    poly([[-8, -520], [-2, -536], [4, -518]], '#e8dcc0'); poly([[22, -518], [28, -534], [33, -522]], '#e8dcc0');
    for (let i = 0; i < 7; i++) limb([[i * 8 - 20, -632], [i * 12 - 34, -665]], 5, '#3a3028');
    if (pose === 2) for (let k = 0; k < 7; k++) blob(-45 + k * 16, -628 + Math.abs(k - 3) * 5, 11, 11, k % 2 ? '#e0c060' : '#f0e6d0');
  };
  cell(0, () => troll('#8a8474', '#c98a94', 0));
  cell(1, () => troll('#7d8270', '#d3a0a8', 1));
  cell(2, () => troll('#8f7f70', '#c48aa0', 2));
  cell(3, () => { // the dancing master
    x.scale(0.95, 0.95);
    limb([[-20, -260], [-30, -140], [-25, -20]], 30, '#d8d0b8'); limb([[20, -260], [110, -200], [190, -190]], 30, '#d8d0b8');
    blob(-15, -14, 34, 13, ink); blob(205, -195, 30, 12, ink, -0.6);
    limb([[-50, -420], [-130, -470], [-150, -570]], 30, '#7a2e3a'); blob(-152, -585, 18, 18, '#d9b08c');
    limb([[-152, -590], [-190, -700]], 6, '#4a3020');
    poly([[-60, -450], [60, -450], [50, -320], [110, -220], [-110, -220], [-50, -320]], '#7a2e3a', ink);
    poly([[-8, -450], [8, -450], [14, -222], [-14, -222]], '#c09a48');
    for (let i = 0; i < 6; i++) blob(0, -430 + i * 36, 6, 6, '#e0c070');
    x.fillStyle = '#c09a48'; x.fillRect(-54, -335, 108, 16);
    limb([[50, -420], [140, -430], [200, -500]], 30, '#7a2e3a'); blob(208, -512, 18, 18, '#d9b08c');
    for (let i = -4; i <= 4; i++) blob(i * 16, -458, 16, 14, '#e6e0d0');
    blob(0, -515, 44, 52, ink); blob(0, -515, 40, 48, '#d9b08c');
    blob(-14, -522, 5, 6, ink); blob(14, -522, 5, 6, ink); blob(0, -508, 8, 11, '#c08a6a');
    x.strokeStyle = '#4a3020'; x.lineWidth = 8; x.beginPath(); x.moveTo(-34, -500); x.quadraticCurveTo(-15, -488, 0, -496); x.quadraticCurveTo(15, -488, 34, -500); x.stroke();
    poly([[-12, -478], [12, -478], [0, -440]], '#4a3020');
    blob(0, -556, 80, 16, '#2e3a5c'); poly([[-42, -556], [42, -556], [20, -660], [50, -700], [-10, -670]], '#2e3a5c', ink);
    x.fillStyle = '#c09a48'; x.fillRect(-40, -578, 80, 14);
    limb([[30, -575], [90, -640], [120, -700]], 12, '#e6e0d0');
  });
  return c;
}
const PI = Math.PI;

// figure placement in tapestry uv: x, foot y, height, phase
const FIGS = [[0.25, 0.86, 0.56, 0.0], [0.43, 0.84, 0.50, 1.7], [0.60, 0.87, 0.58, 3.1], [0.78, 0.85, 0.55, 4.4]];
const ORDER = [0, 3, 1, 2];

export async function createTapestry(ctx, kit, T) {
  const gpu = ctx.gpu, cv = paint();
  const tex = gpu.createTexture({ label: 'ench.tapestry', size: [TW, TH], format: 'rgba8unorm', mipLevelCount: mipCount(TW, TH), usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  gpu.device.queue.copyExternalImageToTexture({ source: cv }, { texture: tex, premultipliedAlpha: true }, [TW, TH]);
  genMips(gpu, await mipPipeline(gpu, 'rgba8unorm'), tex);
  const ubo = gpu.createBuffer({ data: new Float32Array(4), usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const asp = T.width / T.height;
  const figs = FIGS.map(([fx, fy, fh, ph], i) => `c = enFig(c, uv, vec4f(${fx}, ${fy}, ${fh}, ${ph.toFixed(2)}), ${ORDER[i]}.0, lod);`).join('\n  ');
  const sh = await ctx.renderer.createShader({
    name: 'ench_tapestry', bindings: [{ type: 'texture', resource: tex.createView() }, { type: 'uniform', resource: ubo }],
    code: `@group(3) @binding(0) var enTap: texture_2d<f32>;
@group(3) @binding(1) var<uniform> enTU: vec4f;
fn enFig(c: vec3f, uv: vec2f, f: vec4f, cell: f32, lod: f32) -> vec3f {
  let t = world.time.x * (1.0 + enTU.x) + f.w;
  let h = f.z; let w = h * ${(512 / 768).toFixed(4)} / ${asp.toFixed(4)};
  var q = vec2f((uv.x - f.x) / w, (f.y - uv.y) / h);
  if (abs(q.x) > 0.75 || q.y < -0.1 || q.y > 1.2) { return c; }
  let sh = exp(-q.x * q.x * 14.0 - q.y * q.y * 900.0);
  var o = c * (1.0 - 0.45 * sh);
  let beat = sin(t * 2.2);
  q.y -= abs(sin(t * 2.2)) * 0.025 * (1.0 + enTU.x * 2.0);
  q.x -= beat * 0.07 * q.y * (1.0 + enTU.x);
  q.x += sin(t * 4.4 + q.y * 5.0) * 0.012 * smoothstep(0.5, 0.9, q.y);
  let l = vec2f(q.x + 0.5, 1.0 - q.y * 0.96 - 0.03);
  if (any(l < vec2f(0.01)) || any(l > vec2f(0.99))) { return o; }
  let s = textureSampleLevel(enTap, linearClamp, vec2f((cell + l.x) * 0.25, ${(BH / TH).toFixed(4)} + l.y * ${(768 / TH).toFixed(4)}), lod);
  return s.rgb + o * (1.0 - s.a);
}`,
    vertex: `fn customVertex(v: ptr<function, VertexData>) {
      let k = (*v).uv.y; let t = world.time.x;
      (*v).worldPos += (*v).worldNormal * (sin(t * 0.7 + (*v).uv.x * 5.0) * 0.012 + sin(t * 1.3 + (*v).uv.x * 11.0) * 0.004) * k * k;
    }`,
    surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let uv = si.uv;
  let lod = clamp(log2(max(si.footprint / ${T.width.toFixed(2)} * 2048.0, 1e-3)) + 0.8, 0.8, 6.0);
  var c = textureSampleLevel(enTap, linearClamp, vec2f(uv.x, min(uv.y, 0.995) * ${(BH / TH).toFixed(4)}), lod).rgb;
  ${figs}
  // weave
  let m = uv * vec2f(${T.width.toFixed(2)}, ${T.height.toFixed(2)});
  let fade = detailFade(si, 0.006);
  let wv = vec2f(m.x * 160.0, m.y * 220.0);
  let rib = sin(wv.y * TAU) * 0.5 + 0.5; let thr = hash12(floor(vec2f(wv.x * 0.25, wv.y)));
  let wmod = mix(1.0, 0.78 + 0.3 * rib + (thr - 0.5) * 0.25, fade);
  let age = tnoise(uv * vec2f(1.3, 0.8)).r; let ab = tnoise(vec2f(0.3, uv.y * 3.0)).g;
  var lin = pow(c, vec3f(2.2));
  let l = luminance(lin);
  lin = mix(vec3f(l), lin, 0.6) * vec3f(1.0, 0.92, 0.78); lin = lin * 0.8 + vec3f(0.012, 0.010, 0.007);
  lin *= wmod * (0.75 + 0.4 * age) * (0.9 + 0.2 * ab) * 0.85;
  (*s).albedo = lin; (*s).roughness = 0.95; (*s).sheen = 0.5; (*s).specular = 0.2; (*s).interior = 1.0;
  (*s).normal = perturbNormal(si, vec2f(0.0, (rib - 0.5) * 0.5 * fade));
  (*s).emissive = lin * 0.03;
}`,
  });
  const g = new Geo({ tap: ctx.materials.register('ench_tapestry', { shader: sh, interior: true, castShadow: false, roughness: 0.95 }) }, 2048);
  g.m('tap');
  const W = T.width, H = T.height;
  g.surf(96, 12, (u, v) => [(u - 0.5) * W, (0.5 - v) * H - Math.sin(((u * 8) % 1) * PI) * 0.025 * (1 - v), 0.07 + Math.sin(u * 8 * TAU2 * 2) * 0.018 * (0.4 + v) + Math.sin(u * 23) * 0.008], { dir: [0, 0, 1], uv: (u, v) => [u, v], pen: (u, v) => [0.8 + 0.2 * Math.sin(u * 8 * TAU2 * 2 + 1.5) * 0.5 + 0.1, 0, 0] });
  // rod and fringe
  const r = new Geo(kit.ids.w, 1024);
  r.m('iron'); r.rod([-W / 2 - 0.25, H / 2 + 0.06, 0.08], [W / 2 + 0.25, H / 2 + 0.06, 0.08], 0.025, 0.025, 8);
  r.m('brass');
  for (const s of [-1, 1]) { r.at([s * (W / 2 + 0.25), H / 2 + 0.06, 0.08], [0, 0, -s * PI / 2], () => r.rev([[0.03, 0], [0.06, 0.05], [0.05, 0.1], [0.02, 0.14], [0, 0.2]], { seg: 10 })); }
  r.m('iron'); for (const s of [-0.4, 0, 0.4]) r.box(s * W, H / 2 + 0.06, 0.04, 0.04, 0.05, 0.09);
  r.m('cloth', [0.5, 0.12, 0.08]); for (let i = 0; i <= 8; i++) r.box((i / 8 - 0.5) * (W - 0.08), H / 2 + 0.03, 0.075, 0.09, 0.12, 0.07);
  r.m('cloth', [0.75, 0.55, 0.25]);
  for (let i = 0; i < 180; i++) { const x = (i / 179 - 0.5) * W; r.box(x, -H / 2 - 0.05, 0.07, 0.014, 0.1 + ((i * 7) % 5) * 0.006, 0.01, 'Y'); }
  return { cloth: g, rod: r, excite: (k) => gpu.write(ubo, new Float32Array([k, 0, 0, 0])) };
}
const TAU2 = PI * 2;
