// Hidden module that fails on purpose, to prove failure isolation.
export default {
  id: '_selftest_broken', order: 61,
  async init(ctx) {
    await ctx.materials.registerFunction('broken_fn', 'this is not wgsl;');
    await ctx.renderer.createShader({ name: 'broken', surface: 'fn customSurface() {}' });
    ctx.scene.add(ctx.mesh().box(0, 0, 0, 1, 1, 1));
    throw new Error('intentional failure from _selftest_broken');
  },
};
