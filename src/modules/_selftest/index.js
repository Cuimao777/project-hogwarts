// Hidden engine feature test. Run: node tools/selftest-gpu.mjs
// Exercises skinning, custom shaders, cutout, portals, transparency, additive, many lights, debug views.
export default {
  id: '_selftest',
  order: 60,
  async init(ctx) {
    const O = [0, 400, 2600]; // floating test pad far from the castle
    const at = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z];
    const { scene, materials, renderer } = ctx;
    ctx.addViewpoint('selftest', { position: at(0, 6, 22), target: at(0, 3, 0), fov: 60 });

    await materials.registerFunction('selftest_checker', 'let c = floor(si.uv * 2.0); (*s).albedo = select(vec3f(0.8, 0.1, 0.1), vec3f(0.9), (i32(c.x) + i32(c.y)) % 2 == 0);');
    materials.register('st_checker', { fn: 'selftest_checker' });
    await materials.registerFunction('selftest_holes', '(*s).alpha = step(0.3, length(fract(si.uv * 2.0) - 0.5));');
    materials.register('st_holes', { fn: 'selftest_holes', color: [0.2, 0.6, 0.9], renderClass: 'cutout', doubleSided: true });

    const b = ctx.mesh();
    b.material('flagstone').box(O[0], O[1] - 0.5, O[2], 60, 1, 40);
    const names = ['stone', 'stone_rubble', 'slate', 'wood', 'gold', 'st_checker', 'marble', 'cloth_red', 'brick', 'stained_glass'];
    names.forEach((n, i) => { b.material(n); const p = at(-13.5 + i * 3, 0, -8); if (i % 2) b.sphere(p[0], p[1] + 1.2, p[2], 1.2, 24); else b.block(p[0], p[1], p[2], 2, 2.4, 2); });
    b.material('st_holes').quad(at(-14, 0, 2), at(-10, 0, 2), at(-10, 4, 2), at(-14, 4, 2));
    b.material('glass').box(...at(-7, 1.5, 4), 2, 3, 2);
    b.material('glow_additive').sphere(...at(-7, 4.5, 4), 0.6);
    // roof over part of the pad to test shelter
    b.material('wood').box(...at(10, 5, 6), 8, 0.4, 8); for (const [x, z] of [[6.5, 2.5], [13.5, 2.5], [6.5, 9.5], [13.5, 9.5]]) b.block(...at(x, 0, z), 0.4, 5, 0.4);
    scene.add(b, { name: 'pad' });

    // skinned tentacle
    const t = ctx.mesh(); t.material('copper');
    const nb = 8; t.tube(Array.from({ length: 33 }, (_, i) => [0, i * 0.25, 0]), (u) => 0.5 * (1 - u * 0.8), { seg: 10, onRing: (bb, u) => { const f = Math.min(nb - 1.001, u * (nb - 1)), i = Math.floor(f); bb.bone(i, i + 1, f - i); } });
    const bones = scene.allocBones(nb);
    scene.add(t, { position: at(-3, 0, 2), bones, dynamic: true, boundsPadding: 6 });

    // custom shader with its own uniform
    const ubo = ctx.gpu.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, data: new Float32Array([0.1, 0.9, 0.3, 1]) });
    const sh = await renderer.createShader({ name: 'st_custom', bindings: [{ type: 'uniform', resource: ubo }], code: '@group(3) @binding(0) var<uniform> tint: vec4f;',
      vertex: 'fn customVertex(v: ptr<function, VertexData>) { (*v).worldPos.x += sin(world.time.x * 3.0 + (*v).localPos.y * 2.0) * 0.3 * (*v).instParams.x; }',
      surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).albedo = tint.rgb; }' });
    const cb = ctx.mesh(); cb.cylinder(0, 0, 0, 0.6, 0.6, 4, 12);
    scene.addInstances([{ mesh: cb, distance: 100 }, { mesh: ctx.mesh().block(0, 0, 0, 1, 4, 1) }], { shader: sh, instances: [0, 1, 2].map((i) => ({ position: at(-5 + i * 1.6, 0, 10), params: [1, 0, 0, 0] })) });

    // portal into a pocket room
    const pocket = [O[0] + 500, O[1], O[2]];
    const pb = ctx.mesh(); pb.material('marble').box(pocket[0], pocket[1] - 0.5, pocket[2] - 10, 30, 1, 30);
    pb.material('emissive_warm'); for (let i = 0; i < 12; i++) pb.cylinder(pocket[0] + Math.cos(i) * 6, pocket[1], pocket[2] - 10 + Math.sin(i) * 6, 0.4, 0.4, 3 + (i % 4) * 2, 8);
    pb.material('gold').sphere(pocket[0], pocket[1] + 3, pocket[2] - 10, 2.5, 24);
    scene.add(pb, { layers: 'portalOnly' });
    const from = { position: at(2, 0, -2), yaw: 0 }, to = { position: pocket, yaw: Math.PI };
    const view = renderer.createPortalView({ from, to, layers: ['portalOnly'], scale: 0.5 });
    const door = ctx.mesh(); door.material('portal').quad([-2, 0, 0], [2, 0, 0], [2, 5, 0], [-2, 5, 0]);
    scene.add(door, { position: from.position, view });

    // 2000 small lights through the bulk provider + a few objects
    for (let i = 0; i < 16; i++) ctx.lights.add({ position: at(-15 + i * 2, 3.5, -5), color: [0.5 + (i % 3) * 0.25, 0.4, 1 - (i % 2) * 0.6], intensity: 6, radius: 6 });
    ctx.lights.add({ position: at(0, 12, 10), direction: [0, -1, -0.5], angle: 25, intensity: 300, radius: 40, color: [1, 0.9, 0.8] });
    this.many = ctx.params.has('manylights');
    if (this.many) ctx.lights.addProvider((w) => { for (let i = 0; i < 4000; i++) w.push(O[0] - 30 + (i % 80) * 0.75, O[1] + 0.5 + (i % 7) * 0.3, O[2] - 20 + Math.floor(i / 80) * 0.8, 2.5, 0.4, 0.25, 0.1); });

    ctx.particles.createEmitter({ position: at(-11, 0.5, 8), rate: 80, velocity: [0, 3, 0], speed: 1, life: 2.5, size: 0.12, color: [1, 0.6, 0.2], intensity: 6, shape: 'spark', gravity: -0.5, turbulence: 2 });
    ctx.particles.createEmitter({ position: at(-13, 0.5, 9), rate: 8, velocity: [0, 1.5, 0], speed: 0.3, life: 5, size: 0.5, sizeEnd: 2.5, color: [0.6, 0.6, 0.6], alpha: 0.4, additive: false, shape: 'smoke', wind: 0.5 });

    let custom = 0;
    renderer.addPass({ name: 'st_pass', stage: 'afterTransparent', execute() { custom++; } });
    renderer.registerDebugMode('selftest', 'return vec3f(fract(si.worldPos * 0.5));');
    ctx.services.provide('selftest', { passCalls: () => custom, shaderOk: !sh.failed, view });

    const { m4 } = ctx.math;
    this.anim = (time) => {
      // forward kinematics chain
      let M = m4.create();
      for (let i = 0; i < nb; i++) {
        const seg = m4.compose([0, i ? 1.14 : 0, 0], [Math.sin(time + i * 0.6) * 0.25, 0, Math.cos(time * 0.8 + i * 0.5) * 0.3]);
        M = m4.multiply(M, seg);
        bones.set(i, m4.multiply(M, m4.compose([0, -i * 1.14, 0])));
      }
    };
    this.anim(0.5);
  },
  update(dt, ctx) { this.anim(ctx.clock.time); ctx.debug.box([2, 400, 2612], [4, 402, 2614], [0, 1, 1]); },
};
