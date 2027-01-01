// In-frame letterbox, fades and titles. Drawn after tonemapping, so exposure metering never sees them
// and both screenshots and offline renders include them.

const WGSL = /* wgsl */`
struct U { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: bar y, bar x, fade amount, edge   b: fade rgb, title alpha   c: title rect (x0,y0,x1,y1)   d: title rgb, softness
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var m = 0.0;
  if (u.a.x > 0.0) { m = max(m, 1.0 - smoothstep(u.a.x - u.a.w, u.a.x, min(i.uv.y, 1.0 - i.uv.y))); }
  if (u.a.y > 0.0) { m = max(m, 1.0 - smoothstep(u.a.y - u.a.w, u.a.y, min(i.uv.x, 1.0 - i.uv.x))); }
  var col = u.b.rgb * u.a.z;
  var al = u.a.z;
  if (u.b.w > 0.001) {
    let q = (i.uv - u.c.xy) / (u.c.zw - u.c.xy);
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
      let s = textureSampleLevel(tex, smp, q, 0.0);
      let sh = min(0.8, s.g * 1.1) * u.b.w;
      col = col * (1.0 - sh); al = al + sh * (1.0 - al);
      let k = smoothstep(u.d.w, u.d.w + 0.5, s.r * 1.5) * u.b.w;
      col = u.d.rgb * k + col * (1.0 - k); al = k + al * (1.0 - k);
    }
  }
  col = col * (1.0 - m); al = al + m * (1.0 - al);
  return vec4f(col, al);
}`;

const TW = 2048, TH = 512;

export async function createOverlay(ctx) {
  const O = { aspect: 0, bars: 1, fade: 0, color: [0, 0, 0], title: 0, titleKey: null, titleColor: [0.96, 0.9, 0.78], titleY: 0.5, titleW: 0.62, reveal: 0 };
  const g = ctx.gpu;
  let pass = null, tex = null;
  try {
    const pipe = await g.fullscreen('cinema.overlay', WGSL, { format: ctx.formats.output, source: ctx.id, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } });
    if (pipe) {
      const ubo = g.createBuffer({ label: 'cinema.overlay', size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: ctx.id });
      tex = g.createTexture({ label: 'cinema.title', size: [TW, TH], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT, tag: ctx.id });
      const bg = g.bindGroup(pipe, [ubo, tex.createView(), g.samplers.linear]), arr = new Float32Array(16);
      pass = ctx.renderer.addPass({ name: 'cinema.overlay', stage: 'afterPost', order: 900, owner: ctx.id, enabled: false, execute(c) {
        const a = c.width / c.height; let by = 0, bx = 0;
        if (O.aspect > 0) { if (O.aspect > a) by = ((1 - a / O.aspect) / 2) * O.bars; else bx = ((1 - O.aspect / a) / 2) * O.bars; }
        const w = O.titleW, h = (w * a * TH) / TW;
        arr.set([by, bx, O.fade, 1 / c.height, O.color[0], O.color[1], O.color[2], O.title, 0.5 - w / 2, O.titleY - h / 2, 0.5 + w / 2, O.titleY + h / 2, ...O.titleColor, O.reveal]);
        g.write(ubo, arr);
        const p = c.beginPass('cinema.overlay', { depth: null, target: c.outputView });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      } });
    }
  } catch (e) { console.warn('[cinema] overlay unavailable:', e?.message || e); }

  const cache = new Map();
  function paint(spec) {
    const cv = new OffscreenCanvas(TW, TH), x = cv.getContext('2d', { willReadFrequently: true });
    const serif = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Times New Roman", serif';
    const cjk = '"STKaiti", "KaiTi", "STSong", "SimSun", "Noto Serif CJK SC", "Songti SC", serif';
    const draw = (style, blur) => {
      x.save(); x.fillStyle = style; x.strokeStyle = style; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (blur) x.filter = `blur(${blur}px)`;
      const spaced = (s, y, px, font, track, weight = '') => {
        x.font = `${weight} ${px}px ${font}`;
        if ('letterSpacing' in x) x.letterSpacing = `${track}px`;
        x.fillText(s, TW / 2 + track / 2, y);
      };
      const main = spec.main || '', sub = spec.sub || '';
      const isC = /[\u3400-\u9fff]/.test(main);
      spaced(main, sub ? 215 : 256, spec.size || (isC ? 150 : 140), isC ? cjk : serif, isC ? 48 : 36, '600');
      if (sub) {
        x.lineWidth = 2; x.beginPath(); x.moveTo(TW / 2 - 330, 322); x.lineTo(TW / 2 - 22, 322); x.moveTo(TW / 2 + 22, 322); x.lineTo(TW / 2 + 330, 322); x.stroke();
        x.beginPath(); x.moveTo(TW / 2, 312); x.lineTo(TW / 2 + 10, 322); x.lineTo(TW / 2, 332); x.lineTo(TW / 2 - 10, 322); x.fill();
        const sc = /[\u3400-\u9fff]/.test(sub);
        spaced(sub, 392, sc ? 64 : 50, sc ? cjk : serif, sc ? 22 : 16);
      }
      x.restore();
    };
    x.fillStyle = '#000'; x.fillRect(0, 0, TW, TH);
    x.globalCompositeOperation = 'lighter';
    draw('#0f0', 26); draw('#0f0', 10); draw('#f00', 1.2);
    return x.getImageData(0, 0, TW, TH).data;
  }

  return Object.assign(O, {
    get ok() { return !!pass; },
    setTitle(spec) {
      if (!spec || !tex) { O.title = 0; return; }
      const L = globalThis.hogwartsLang, cjkRe = /[\u3400-\u9fff]/;
      if (L && spec.main && spec.sub && cjkRe.test(spec.main) !== cjkRe.test(spec.sub)) {
        const [zh, en] = cjkRe.test(spec.main) ? [spec.main, spec.sub] : [spec.sub, spec.main];
        spec = { ...spec, main: L.tr(zh, en), sub: '' };
      }
      const key = (spec.main || '') + '|' + (spec.sub || '');
      if (key !== O.titleKey) {
        try {
          let d = cache.get(key); if (!d) { d = paint(spec); if (cache.size > 6) cache.clear(); cache.set(key, d); }
          ctx.device.queue.writeTexture({ texture: tex }, d, { bytesPerRow: TW * 4 }, [TW, TH]);
          O.titleKey = key;
        } catch (e) { O.title = 0; return; }
      }
      O.titleY = spec.y ?? 0.5; O.titleW = spec.w ?? 0.62; O.titleColor = spec.color || [0.96, 0.9, 0.78];
    },
    sync() { if (pass) pass.enabled = O.fade > 0.001 || (O.aspect > 0 && O.bars > 0.001) || O.title > 0.001; },
    clear() { O.fade = 0; O.aspect = 0; O.title = 0; O.bars = 1; O.color = [0, 0, 0]; O.sync(); },
    dispose() { pass?.remove(); },
  });
}
