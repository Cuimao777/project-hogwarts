// Single source of truth for uniform block layouts (generates WGSL + a JS writer).

const SIZES = { f32: 1, u32: 1, i32: 1, vec2f: 2, vec3f: 3, vec4f: 4, vec4u: 4, vec4i: 4, mat4x4f: 16 };

/** fields: [[name, type, arrayLen?], ...]. Only 16-byte aligned types are used for simplicity, except scalars which must be grouped in fours. */
export class UniformBlock {
  constructor(structName, fields) {
    this.structName = structName;
    this.fields = {};
    let off = 0;
    const lines = [];
    for (const [name, type, len] of fields) {
      const size = SIZES[type];
      if (!size) throw new Error('bad uniform type ' + type);
      if (size >= 4 && off % 4) off = Math.ceil(off / 4) * 4;
      const count = size * (len || 1);
      this.fields[name] = { off, size, count, type, int: type.endsWith('u') || type === 'u32' || type === 'i32' || type === 'vec4i' };
      lines.push(`  ${name}: ${len ? `array<${type}, ${len}>` : type},`);
      off += count;
    }
    this.length = Math.ceil(off / 4) * 4;
    this.byteLength = this.length * 4;
    this.f32 = new Float32Array(this.length);
    this.u32 = new Uint32Array(this.f32.buffer);
    this.wgsl = `struct ${structName} {\n${lines.join('\n')}\n};\n`;
  }
  clone() { const c = Object.create(UniformBlock.prototype); Object.assign(c, this); c.f32 = new Float32Array(this.length); c.u32 = new Uint32Array(c.f32.buffer); return c; }
  set(name, a, b = 0, c = 0, d = 0) {
    const f = this.fields[name];
    const arr = f.int ? this.u32 : this.f32;
    if (typeof a === 'number') {
      arr[f.off] = a;
      if (f.size > 1) arr[f.off + 1] = b;
      if (f.size > 2) arr[f.off + 2] = c;
      if (f.size > 3) arr[f.off + 3] = d;
    } else arr.set(a.length > f.count ? a.subarray(0, f.count) : a, f.off);
    return this;
  }
  setAt(name, i, a, b = 0, c = 0, d = 0) {
    const f = this.fields[name];
    const arr = f.int ? this.u32 : this.f32;
    const o = f.off + i * f.size;
    if (typeof a === 'number') { arr[o] = a; arr[o + 1] = b; arr[o + 2] = c; arr[o + 3] = d; } else arr.set(a, o);
    return this;
  }
}

export const MAX_CASCADES = 4;
export const MAX_WIND_SOURCES = 16;
export const USER_SLOTS = 32;

export const VIEW_BLOCK = new UniformBlock('ViewUniforms', [
  ['view', 'mat4x4f'],
  ['proj', 'mat4x4f'],
  ['viewProj', 'mat4x4f'],
  ['invViewProj', 'mat4x4f'],
  ['invView', 'mat4x4f'],
  ['invProj', 'mat4x4f'],
  ['prevViewProj', 'mat4x4f'],
  ['camPos', 'vec4f'],      // xyz, w = near plane
  ['camFwd', 'vec4f'],      // xyz, w = tan(fovY/2)
  ['camRight', 'vec4f'],    // xyz, w = aspect
  ['camUp', 'vec4f'],       // xyz, w = fovY
  ['viewport', 'vec4f'],    // w, h, 1/w, 1/h
  ['clipPlane', 'vec4f'],   // keep where dot(n,p)+d >= 0
  ['jitter', 'vec4f'],      // xy current jitter in NDC, zw previous
  ['clusterZ', 'vec4f'],    // near, far, scale, bias
  ['clusterDim', 'vec4u'],  // x, y, z, maxLightsPerCluster
  ['info', 'vec4u'],        // x = view kind (0 main, 1 reflection, 2 portal, 3 shadow, 4 custom), y = debug mode, z = flags, w = frame
  ['params', 'vec4f'],      // x = exposure multiplier (informational; applied in post), y = lod scale
]);

export const WORLD_BLOCK = new UniformBlock('WorldUniforms', [
  ['time', 'vec4f'],          // x simTime, y simDt, z realTime, w realDt
  ['clock', 'vec4f'],         // x timeOfDay hours, y dayFraction 0..1, z timeScale, w frozen (0/1)
  ['sunDir', 'vec4f'],        // xyz towards sun, w sun elevation sin
  ['sunColor', 'vec4f'],      // rgb sun radiance (after atmosphere), w intensity
  ['moonDir', 'vec4f'],       // xyz towards moon, w moon phase 0..1
  ['moonColor', 'vec4f'],     // rgb, w intensity
  ['lightDir', 'vec4f'],      // dominant shadow-casting light dir (sun or moon), w = shadow strength
  ['lightColor', 'vec4f'],    // rgb radiance of dominant light, w = 1 if moon
  ['skyZenith', 'vec4f'],     // ambient sky color from above, w ambient intensity
  ['skyHorizon', 'vec4f'],    // ambient horizon color, w night factor 0..1
  ['groundColor', 'vec4f'],   // ambient bounce from below, w daylight 0..1
  ['wind', 'vec4f'],          // xy direction (x,z), z strength 0..2, w gustiness
  ['windOffset', 'vec4f'],    // xy accumulated wind scroll offset, z gust phase, w turbulence
  ['weather', 'vec4f'],       // x cloudCover, y rain, z snowfall, w fog amount
  ['weather2', 'vec4f'],      // x wetness, y snowCover, z puddles, w storminess
  ['weather3', 'vec4f'],      // x cloud density, y cloud speed accum x, z cloud accum z, w mist (lake mist)
  ['season', 'vec4f'],        // x phase 0..1, y temperature C, z foliage amount, w autumn amount
  ['seasonW', 'vec4f'],       // weights spring, summer, autumn, winter
  ['lightning', 'vec4f'],     // x flash intensity, yzw direction/position
  ['lightningPos', 'vec4f'],  // xyz world pos of strike, w seed
  ['fogColor', 'vec4f'],      // rgb inscatter tint, w density
  ['fogParams', 'vec4f'],     // x height falloff, y base height, z anisotropy g, w max opacity
  ['fogParams2', 'vec4f'],    // x aerial perspective strength, y start distance, z noise amount, w overcast
  ['world', 'vec4f'],         // x water level, y exposure (linear multiplier), z frame index, w interior factor of camera
  ['camInterior', 'vec4f'],   // rgb interior ambient, w interior blend
  ['shadowSplits', 'vec4f'],  // far distance of each cascade
  ['shadowParams', 'vec4f'],  // x texel size (1/res), y cascade count, z softness, w enabled
  ['shadowTexel', 'vec4f'],   // world texel size per cascade
  ['shadowMats', 'mat4x4f', MAX_CASCADES],
  ['shelterMat', 'mat4x4f'],  // top-down occlusion map
  ['shelterParams', 'vec4f'], // x enabled, y depth range meters, z texel world size, w 0
  ['counts', 'vec4u'],        // x light count, y wind source count, z starBoost*100, w overcast*1000
  ['render', 'vec4f'],        // x ao strength, y in-shader fog on, z env mip count, w gi strength
  ['windSrcPos', 'vec4f', MAX_WIND_SOURCES], // xyz pos, w radius
  ['windSrcDir', 'vec4f', MAX_WIND_SOURCES], // xyz velocity (or 0 for radial), w strength
  ['user', 'vec4f', USER_SLOTS],             // named extension slots
]);
