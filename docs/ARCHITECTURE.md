# PROJECT HOGWARTS — Architecture & API

Practical reference for module authors. Ownership and cross-module contracts are in [WORKSTREAMS.md](WORKSTREAMS.md).

## 1. Running and capturing

```
start.bat                                   # serves on the first free port in 8740-8799 and opens the browser
npm start                                   # same, without opening a browser
npm test                                    # validates plan / terrain / nav / collision / module list (node only)
npm run test:gpu                            # engine feature + failure isolation test, then the full-world smoke test
npm run test:engine                         # engine part only
npm run test:smoke                          # full world only; fails on any module error (--live, --modules, --out)
npm run bench                               # load, VRAM and frame times along a fixed route (--out f.json --presets)
npm run map                                 # regenerates docs/maps/*.png
```

No build step and no runtime dependencies. Plain ES modules; WGSL lives in template strings (or `.wgsl` files loaded with `await ctx.loadText('x.wgsl')`).

Default controls: drag to look, WASD move, Q/E down/up, Shift fast, `` ` `` (Backquote) slow, wheel speed, **Space** freeze, `.` step one frame, F9 screenshot. The gameplay placeholder adds F3 stats, F4 debug view, V view, T +1h, N weather, J season.

### URL parameters
`?modules=castle,water` (only these, plus core `rendering`) · `exclude=a,b` · `nocore` · `view=lake` · `cam=x,y,z&look=x,y,z` · `yaw= pitch= fov=` · `time=18:30` · `weather=rain` · `season=winter|0.8` · `snow=0..1` · `wet=0..1` · `debug=normals` · `freeze` · `daylength=600` · `scale=0.75` · `stats` · `errors=0`. Unknown params reach modules through `ctx.params`.

### Capture harness
Each run starts its own server on a free port and its own headless Chrome with a throwaway profile, so parallel runs are safe.

```
node tools/capture.mjs --view lake --time 18:30 --weather cloudy --season autumn --out captures/castle/a.png
node tools/capture.mjs --view lake,aerial,front --out captures/castle/{view}.jpg --res 1280x720
node tools/capture.mjs --modules castle --cam 0,120,300 --look 0,100,0 --fov 50 --debug wireframe
node tools/capture.mjs --batch tools/shots/phase1.json            # [{out, view, time, weather, season, cam, look, eval, ...}]
node tools/capture.mjs --view courtyard --eval "h.service('roomLights').setAll(1)" --sim 5
node tools/capture.mjs --eval @tools/my-setup.js                  # @file works for --eval, --state, --script
node tools/capture.mjs --video out.mp4 --path lake,establishing --duration 8 --fps 30 --timelapse 3
node tools/capture.mjs --frames tmp/seq --duration 2 --script "h.setSeason(t)"   # vars: t, time, i, n, h
node tools/capture.mjs --view establishing --bench 5              # uncapped throughput + GPU timings
node tools/capture.mjs --list                                     # viewpoints, modules, weathers, services
```
Add `--strict` to fail on any error, `--stats` to print stats, `--ui` to include DOM. `--help` lists everything.

### `window.hogwarts`
```js
await hogwarts.ready;
hogwarts.view('lake');  hogwarts.view('s3_window', true /* also apply its time/weather */);
hogwarts.setCamera({ position:[0,80,300], target:[0,100,0], fov:50 });   // or yaw/pitch (deg), focalLength, aperture, focusDistance, exposure
hogwarts.setTime('21:15'); hogwarts.setWeather('storm', 10); hogwarts.setSeason('winter');
hogwarts.setOverride('snowCover', 0.7); hogwarts.setOverride('wetness', null);
hogwarts.freeze(true); await hogwarts.step(1); hogwarts.setTimeScale(4); hogwarts.advance(30);
hogwarts.lightning({ position:[0,1200,-2000] }); hogwarts.setDebug('lod'); hogwarts.debugLayer('nav');
await hogwarts.apply({ view:'front', time:9, weather:'fog' });
hogwarts.getStats(); hogwarts.getState(); hogwarts.getErrors(); hogwarts.list();
await hogwarts.screenshot('mine.png', { width:3840, height:2160 });
hogwarts.emit('bell:ring', {}); hogwarts.service('water'); hogwarts.engine;
// deterministic stepping
hogwarts.beginFixedStep(1/30); await hogwarts.stepFrames(1); const url = await hogwarts.capture(); hogwarts.endFixedStep();
```

## 2. Layout of the code

```
src/main.js            boot, URL params
src/engine/            renderer, scene, materials, lights, particles, post, clock, world state, modules
src/engine/shaders/    shared WGSL + fallback chunks
src/world/             master plan, terrain contract, collision, nav, interaction registry
src/modules/<id>/      one folder per workstream module (index.js = entry)
tools/                 server, capture harness, tests
```

## 3. Modules

Any `src/modules/<id>/index.js` is discovered automatically. Folders starting with `_` load only when named in `?modules=`.

```js
// src/modules/castle/index.js
export default {
  id: 'castle',
  order: 20,              // lower loads first (rendering 0, terrain 10, castle 20, water 30, interiors 40, characters 50, gameplay 90)
  deps: [],               // hard deps; pulled in automatically under ?modules=
  alwaysUpdate: false,    // true => update() also runs while frozen (dt = 0)
  async prepare(ctx) {},  // optional; runs for all modules at once before any init. No GPU work, no other modules. Result: ctx.prepared
  async init(ctx) {},     // create resources. May be async.
  start(ctx) {},          // after every module initialised; resolve optional services here
  update(dt, ctx) {},     // dt = scaled simulation seconds
  lateUpdate(dt, ctx) {},
};
```
An exception in import/init/start disables that module and removes everything it created. Repeated exceptions in `update` stop its updates. Shader errors disable only the offending shader or material function. Errors appear in the console, in `hogwarts.getErrors()` and in the harness output.

`ctx` members: `gpu device renderer scene materials lights particles post debug camera clock world plan terrain nav collision interact events services input math MeshBuilder mesh() gothicArch LAYERS BLEND formats params isCapture stats() control() addViewpoint() gotoView() registerController() setController() addSystem() ui loadText() listFiles() hasModule() log() error() cache progress() defer()`.

Loading helpers:
- `await ctx.cache.get(key, make, {deps})` stores generated, structured-cloneable data in IndexedDB and reuses it until the module's sources (or those of `deps`, the engine or the world) change. `?nocache` disables it.
- `ctx.defer(fn)` runs non-critical work after the first frame in live play. In capture mode it runs at once and loading waits for it.
- `ctx.progress(0..1)` advances the loading bar inside a long init.
- Pipelines for geometry already in the scene compile in the background while later modules load (`?noearly` disables this). `hogwarts.getBoot()` reports load timings.
- `ctx.gpu.claimLabels(ctx.id, 'prefix.')` charges resources allocated outside your hooks to your module in the VRAM report.
- Preset changes emit `quality:changed {level}` and set `renderer.settings.quality`.
- Add new modules to `FALLBACK_MODULES` in `src/modules/manifest.js`; absent entries are skipped.

## 4. Time and world state

**All animation must derive from simulation time** (`dt`, `ctx.clock.time`, WGSL `world.time.x`). Never use `performance.now()` or `world.time.z` for world motion, or freezing breaks.

```js
ctx.clock.time; ctx.clock.dt; ctx.clock.freeze(true); ctx.clock.step(1); ctx.clock.timeScale = 10;
ctx.clock.realDt;                                   // camera & UI only
ctx.addSystem((dt) => {...});                       // sim-time system; {realTime:true} for UI/camera

const W = ctx.world;
W.hour; W.day; W.weekday; W.timeString; W.setTime(18.5); W.dayLength = 4800;   // sim seconds per day (DEFAULT_DAY_LENGTH), 0 holds; W.secondsPerHour
W.season; W.seasonName; W.seasonW;  W.setSeason('autumn'); W.daysPerYear = 28; // phase: 0 = spring equinox; mid-seasons .125 .375 .625 .875
W.setWeather('rain', 20); W.setWeather({ rain: 0.5, fog: 0.3 }, 5); W.weather.rain; W.weatherName;
W.registerWeather('eerie', { cloudCover: 0.6, fog: 0.5 });
W.effectiveWetness; W.effectiveSnow; W.overrides.snowCover = 1;
W.sunDir; W.moonDir; W.daylight; W.night; W.env;
W.setWind({ angle: 1.2, strength: 0.8 }); W.windAt([x,y,z]);
W.addWindSource({ position, radius: 8, strength: 10, direction: [1,0,0] /* omit = radial */, life: 3 });
W.setSeason(0.4, { quiet: true }); // no season:changed event
W.strike({ position:[500,1200,-2500], intensity: 1 }); W.lightning.flash; // also seed, strokes:[[t, amp, decay]]
W.interiorRoom; W.interior;                         // where the camera is
```
Weather presets: `clear partlycloudy cloudy fog overcast rain storm thunderstorm afterrain snow blizzard aftersnow starry moonlit`.
Weather fields: `cloudCover cloudDensity rain snowfall fog mist wind gust storm lightning overcast wetness snow visibility starBoost moonBoost`.

## 5. Rendering architecture

Clustered forward (Forward+), HDR `rgba16float`, reversed-Z infinite `depth32float` (near 5 cm). All geometry is GPU-instanced; a compute pass performs per-instance frustum culling and LOD selection for every view and fills indirect draw arguments.

Frame order: GPU cull → env cubemap → light clustering → particle sim → `compute` → shadow cascades + shelter map → `afterShadows` → secondary views → main view [depth/normal prepass → AO → `afterPrepass` → opaque → `afterOpaque` → sky → `afterSky` → copy colour+depth → water → `afterWater` → transparent/additive/particles/`transparent` → `afterTransparent`] → debug lines → `overlay` → post → `afterPost`.

## 6. Geometry

```js
const b = ctx.mesh();                         // MeshBuilder. Front faces are CCW. UVs are in meters.
b.material('stone').lightGroup('room:library');
b.color(1, 0.95, 0.9).ao(0.8).wind(0).wear(0.2).moss(0.5).user(1, 2);   // "pen" state applied to following vertices
b.box(cx, cy, cz, sx, sy, sz);  b.block(cx, baseY, cz, sx, sy, sz);  b.boxMinMax(x0,y0,z0,x1,y1,z1,'y'); // skip faces
b.quad(p0,p1,p2,p3); b.triangle(p0,p1,p2); b.beam(a, b, w, h);
b.cylinder(x,y,z,r0,r1,h,seg); b.cone(x,y,z,r,h); b.sphere(x,y,z,r);
b.lathe([[r,y],...], { seg:24, x, y, z, flat, smooth, inward });
b.extrude([[x,z],...], y0, y1, { top:true, bottom:false });
b.tube(points, (t)=>0.3*(1-t), { seg:8, onRing:(b,t)=>b.wind(t) });
b.grid(nu, nv, (u,v)=>[x,y,z], { uvScale:[10,10], wrapU, flip });
b.gableRoof(cx,y,cz,sx,sz,h,overhang,gableMat); b.hipRoof(cx,y,cz,sx,sz,h);
b.at([x,y,z], yaw, () => { b.block(0,0,0,1,2,1); });   // push/pop transform
const arch = ctx.gothicArch(2, 4, { pointed: 1 });       // 2D outline
ctx.scene.add(b, { name:'tower' });
```
Vertex channels in WGSL: `si.color`, `si.extra` = (ao, wind, wear, moss), `si.user` (vec2). `extra.y` > 0 enables default wind sway. One builder may mix materials of different render classes; it is split automatically.

For large static worlds, merge per spatial chunk (one `add` per building or ~100 m cell) so chunks can be culled.

## 7. Instances, LOD, animation

```js
const trees = ctx.scene.addInstances(
  [{ mesh: hi, distance: 80 }, { mesh: mid, distance: 300 }, { mesh: lo, distance: 3000 }],   // up to 4 LODs
  { name:'oaks', instances:[{ position:[x,y,z], rotation:yaw, scale:1.2, color:[1,1,1,1], params:[0,0,0,0] }],
    castShadow:true, shadowDistance:400, layers:'default' });

// dynamic set, updated every frame
const crowd = ctx.scene.addInstances(bodyMesh, { capacity: 1000, count: 0, dynamic: true, layers:'characters' });
crowd.setCount(n); crowd.setTRS(i, x,y,z, yaw, scale); crowd.setMatrix(i, m); crowd.setParams(i, phase, speed, 0, 0);
crowd.setColor(i, r,g,b); crowd.setMaterial(i,'cloth_red'); crowd.setVisible(i,false);
batch.visible = false; batch.remove();
```
Options: `maxDistance minDistance boundsPadding noCull shadowOnly shelter material lightGroup view bindGroup shader renderClass doubleSided`.
Allocate dynamic capacity once; adding/removing batches rebuilds culling tables.
Layers: `default interior exterior fx noReflect hidden portalOnly characters user0..3`. `hidden` and `portalOnly` are excluded from normal views.

**Skinning / rigid parts** (up to 256 bones per skeleton, 4 influences):
```js
b.bone(3);                 // rigid
b.bone(3, 4, 0.25);        // blend
b.skin([1,2,3,4],[.4,.3,.2,.1]);
const bones = ctx.scene.allocBones(20 * 100);                       // 100 characters x 20 bones
const herd = ctx.scene.addInstances(b, { count:100, dynamic:true, bones, bonesPerInstance:20, boundsPadding:2 });
bones.set(charIndex*20 + k, skinMatrix);                            // model-space skinning matrix
```
For procedural animation without bones, write a `customVertex` that reads `instParams`, `user`, or your own storage buffer.

## 8. Materials

```js
ctx.materials.register('castle_mossy_ashlar', { base:'stone', color:'#7d776b', color2:'#5f5a50', roughness:0.85, moss:0.6, params:[1.0,0.45,0.3,0.7] });
ctx.materials.register('magic_glow', { emissive:[1,0.7,0.3], emissiveIntensity:5, unlit:true, renderClass:'additive' });
ctx.materials.update('castle_mossy_ashlar', { roughness:0.7 });
```
Prefix your material names with your module id. Fields: `color color2 opacity scale roughness metallic bump specular emissive emissiveIntensity pattern params params2 wet snow season moss translucency sheen alphaCutoff ior renderClass doubleSided castShadow shader fn` and flags `unlit interior triplanar groupEmissive nightOnly flicker noFog`. Hex strings are sRGB; arrays are linear.

Patterns: `flat noise ashlar rubble roof wood rock cloth marble foliage stainedGlass window cobble bark`. `params` for ashlar/rubble = [blockW, blockH, variation, streaks], roof = [tileW, tileH, variation], wood = [plankW].
Render classes: `opaque cutout transparent additive water portal skywindow`. `ctx.materials.names()` lists the built-ins. Use `interior:true` on indoor surfaces.

**Shared custom function** (mixes freely inside merged meshes):
```js
// Runs after the base pattern. Optional third argument: helper WGSL (prefix helper names).
await ctx.materials.registerFunction('castle_runes', `
  let glow = step(0.9, vnoise2(si.uv * 4.0));
  (*s).emissive += vec3f(1.0, 0.7, 0.3) * glow * (2.0 + sin(world.time.x));`);
ctx.materials.register('castle_runestone', { base:'stone', fn:'castle_runes' });
```

**Custom shader** (own pipeline; needed for vertex animation, custom lighting or private resources):
```js
const sh = await ctx.renderer.createShader({
  name: 'banner',
  code: `@group(3) @binding(0) var<uniform> cfg: vec4f;`,
  bindings: [{ type:'uniform', resource: cfgBuffer }],     // uniform|storage|texture|texture3d|textureArray|cube|depth|sampler
  vertex:  `fn customVertex(v: ptr<function, VertexData>) { let w = windAt((*v).worldPos); (*v).worldPos += w * 0.05 * (*v).extra.y * sin(world.time.x*4.0 + (*v).uv.x); }`,
  surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { evalMaterial(si, s); }`,
  // shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return defaultShade(si, s); }`,
  // alpha: `fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {...}`,
});
ctx.scene.add(mesh, { shader: sh });          // or materials.register('x', { shader: sh })
```
Structs are in `src/engine/shaders/common.js` and `mesh.js`. Useful WGSL: `windAt tnoise tnoise3 fbm2 vnoise3 voronoi2 hash* skyExposure sampleEnv skyRadiance skyBackground sunShadow shadeSurface applyFog fogEval ambientDiffuse lightGroup clusterIndex/clusterCount/clusterLight/lightAttenuation`. Derivatives (`dpdx`, implicit `textureSample`) are unavailable in material code; use `textureSampleLevel` and `si.footprint` / `detailFade`.

Transparent output is premultiplied alpha. In `water`, `transparent` and `additive` classes you can read `sceneColorAt(uv)` and `sceneDepthAt(si.fragCoord)`.

## 9. Lights

```js
const l = ctx.lights.add({ position:[x,y,z], color:[1,0.6,0.3], intensity:20, radius:12, flicker:0.15, group:'room:library' });
ctx.lights.add({ position, direction:[0,-1,0], angle:30, penumbra:0.4, intensity:100, radius:30 });   // spot
l.intensity = 5; l.enabled = false; l.position = p; l.remove();
// thousands of lights, no per-light objects:
ctx.lights.addProvider((w) => { for (const c of candles) w.push(c.x, c.y, c.z, 6, r, g, b); });
// groups drive both lights and emissive window materials
ctx.services.get('roomLights').set('library', 0, 1.0);
ctx.lights.setGroup('grounds:hut', 1, { fade: 2 });
```
Scale: noon sun ≈ 6; a torch ≈ 10–40 with radius 10–15; emissive windows ≈ 1.5. Exposure is ~0.65 at noon and ~3 at night. Limit 16384 active lights, 255 per cluster. Punctual lights cast no shadows.

## 10. Particles

```js
ctx.particles.emit({ position, count:200, speed:4, life:1.5, size:0.05, sizeEnd:0, color:[1,0.8,0.4], colorEnd:[1,0.3,0.1],
  intensity:8, shape:'spark', gravity:2, drag:1, turbulence:1 });
const smoke = ctx.particles.createEmitter({ position, rate:10, velocity:[0,2,0], life:6, size:0.5, sizeEnd:3,
  color:[0.5,0.5,0.5], alpha:0.3, additive:false, shape:'smoke', wind:0.6, maxDistance:500 });
smoke.rate = 20; smoke.follow = () => pos; smoke.remove();
```
Shapes: `glow smoke spark flake streak leaf ring`. `additive` accepts 0..1. Shared pool of 131072, simulated on the GPU. For bespoke systems (e.g. 500k snowflakes with collision) write your own compute + render pass.

## 11. Custom passes, views, portals

```js
const r = ctx.renderer;
r.addPass({ name:'myFog', stage:'afterTransparent', order:0, views:'main' /* 'all' | ['main','reflection'] */,
  execute(c) {                       // c.encoder c.view c.colorView c.depthView c.normalView c.globalBG c.width c.height
    const src = c.copyColor();
    const pass = c.beginPass('myFog', { depth:null });   // 'read' | 'write' | null
    pass.setPipeline(pipe); pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, bg); pass.draw(3); pass.end();
  } });
const layout = r.createPipelineLayout(myBgl);            // group 0 = engine globals
const code = r.libraryWGSL() + myWGSL;                   // gives access to view, world, lights, fog...
const pipe = await ctx.gpu.fullscreen('myFog', code, { layout });
```
In stage `transparent`, draw into the open `c.pass` (HDR target, read-only depth, compare `greater`). `normalView` holds world normal in xyz and roughness in w (w < 0 marks enchanted-ceiling pixels).

**Planar reflection**
```js
const refl = r.createReflectionView({ y: 0, scale: 0.5 });
ctx.scene.add(waterMesh, { view: refl });     // in WGSL: if (hasViewTex()) { c = viewTexAt(reflectionUV(si.fragCoord)).rgb; }
```
**Portal** (frames: `{position, yaw}`, front faces local +Z)
```js
const portal = r.createPortalView({ from:{ position:doorPos, yaw:Math.PI }, to:{ position:destPos, yaw:0 },
  layers:['portalOnly'], enabled:(cam)=>near(cam) });
ctx.scene.add(doorQuad, { position:doorPos, rotation:Math.PI, view:portal });   // quad uses material 'portal'
ctx.scene.add(innerWorld, { layers:'portalOnly' });
// on entering: r.mainView.mask = ctx.LAYERS.portalOnly; transform the camera by portal.portalTransform
```
**Arbitrary view**: `r.createView({ name, kind:'custom', width, height, lazy, layers, clipPlane:[nx,ny,nz,d], update(view, cam){ view.setLookAt(eye, target, 60); } })`.

**Enchanted ceiling**: give inward-facing ceiling geometry the material `enchanted_ceiling`. It shows the same sky function as the outside and still occludes and casts shadow.

### Extension points for the rendering workstream
```js
await r.overrideChunk('fog', wgsl);  await r.overrideChunks({ sky, lighting });   // sky shadow weather ambient lighting fog vertexAnim patterns
await r.addLibrary('gi', wgslHelpers);
r.setGlobalResource('gTex0', texture);        // gTex0-3, gTexArray, gTex3D, gTex3D1, gData, env
r.setUser('clouds', a, b, c, d);              // WGSL: world.user[USER_CLOUDS]
r.configureShadows({ size:4096, cascades:4 }); r.setShadowProvider({ update(ctx){ return [{view,proj,split,texel}] } });
r.setAOProvider({ render(c){ return aoView } }); r.setSkyProvider({ render(c){...} });
ctx.world.environmentModel = (W, E) => {...};
r.settings.inShaderFog = false;               // when compositing volumetrics in a pass instead
await ctx.scene.setCullingExtension(wgslDefiningCustomCull, extraLayout, () => extraGroup);   // e.g. Hi-Z occlusion
```
Chunk signatures are defined in `src/engine/shaders/fallbacks.js`.

Added in phase 2: `r.onBeforeRender(fn)`, pass stage `preCompute`, `post.setBackend(b)`, `lights.filter`, `world.moonDirOverride`, material flag `subsurface`, batch option `occlusionCull: false`. See [status/rendering.md](status/rendering.md).

## 12. Post-processing and camera

```js
Object.assign(ctx.post.settings, { bloom:0.05, bloomThreshold:1.5, vignette:0.3, saturation:1, contrast:1.05, exposureBias:0.3, tonemapper:0 });
await ctx.post.setTonemapper(`fn tonemap(c: vec3f, mode: f32) -> vec3f {...} fn grade(c: vec3f, uv: vec2f) -> vec3f { return c; }`);
await ctx.post.createEffect({ name:'grade', slot:'custom', globals:true, params:(c)=>[1,0,0,0],
  code:`@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(fxSrc, fxSmp, i.uv, 0.0) * fxParams[0].x; }` });
ctx.post.addEffect({ name:'taa', slot:'taa', execute(c){ /* read c.input, c.depth; write c.output */ } });
r.settings.jitter = true;                     // subpixel jitter; view.prevViewProj available for reprojection
Object.assign(ctx.camera, { fov:40, exposure:0.5, focusDistance:8, aperture:2.8, shutter:0.5, near:0.02 });
ctx.camera.focalLength = 85;
```
Slots run in order `taa → motionBlur → dof → custom → preTonemap`, then exposure, bloom, tonemap, FXAA.

## 13. Debug

`hogwarts.setDebug(mode)`: `none normals depth albedo material shadows cascades lod ao roughness lights shelter vertex uv lighting lightgroups wireframe`.
```js
ctx.renderer.registerDebugMode('wetness', 'return vec3f(s.wetMask);');
ctx.debug.line(a, b, [1,0,0]); ctx.debug.box(min,max); ctx.debug.sphere(c,r); ctx.debug.arrow(a,b);   // this frame only
ctx.debug.layer('npcPaths', (L) => { for (const p of paths) L.path(p, [0,1,0]); }, { onTop:true, dynamic:true });
```
Debug views use their own pipelines, compiled the first time a debug view is opened; `hogwarts.settle()` waits for them.

Built-in layers: `nav colliders rooms windows`. `{ follow: metres }` rebuilds a layer when the camera has moved that far. Immediate lines drawn from `update` vanish while frozen; use a retained layer for those.

## 14. The master plan (`ctx.plan`)

Meters, +Y up, **+X east, +Z south**. Lake y = 0. Castle ground floor `plan.G` = 64, storey 6 m. `plan.levelY(n)`: 0 = G, 1..7 main floors, 8+ towers, -1 basement, -2 dungeons, -3 deep stair, -4 under-lake, -5 chamber.
`yaw` follows `m4.compose`: local +Z faces `(sin yaw, cos yaw)`. (Camera yaw is the opposite convention: camera forward = `(-sin, -cos)`.)

```js
const P = ctx.plan;
const b = P.building('astronomy_tower');   // {id,name,kind,tier,shape,center,size,radius,facets,yaw,footprint,baseY,minY,topY,apexY,foundationY,floors,roof,style,era,materials,wall,features,rooms,enterable,parent}
const r = P.room('great_hall');            // {id,name,kind,building,floor,y,height,shape,center,size,radius,yaw,bounds,footprint,doors,connections,windows,lightGroup,tags,house,subject,capacity,canon}
P.roomAt(x,y,z); P.buildingAt(x,y,z); P.insideInterior(x,y,z,margin);
P.findRooms({ kind:'classroom' }); P.findRooms({ house:'slytherin', kind:'dorm' }); P.findRooms({ tag:'hero' });
P.roomsIn('keep', 3); P.windowsOf('library'); P.doorsOf('library'); P.pointInRoom(r, 0.5, -0.5); P.toWorld(b, lx, ly, lz);
const w = P.window('w_hero');              // {pos (centre, outer face), normal, width, height, sill, depth, shape, glass, room, lightGroup, open, seeThrough, hero}
const d = P.door('front_doors');           // {a,b,pos,normal,width,height,kind,secret,via,exterior}
const s = P.stair('stair_017') || P.stair('marble_stair');   // {kind,width,from,to,stops,flights,moving,hidden,trick,conditional,alternates}
const a = P.anchor('study_desk');          // {pos,yaw,facing,tags,room}
P.findAnchors('perch'); P.viewpoints.s1_reveal; P.rails.black_lake; P.spectacles;
P.grounds.quidditch_pitch; P.lake; P.harbour; P.boatRoute; P.forest; P.village; P.railway; P.paths; P.streams; P.waterfalls; P.bridges; P.courtyards; P.passages; P.requirement; P.pockets;
// append-only additions at runtime
P.extend.anchor('owl_roost_3', { pos:[x,y,z], tags:['roost'] }); P.extend.room({...}); P.extend.window({...});
```
Maps: `docs/maps/world.png`, `grounds.png`, `castle.png`.

## 15. Terrain, collision, navigation, interaction

```js
const T = ctx.terrain;
T.heightAt(x,z); T.heightFast(x,z); T.normalAt(x,z); T.waterDepthAt(x,z); T.buildingDistance(x,z);
T.masksAt(x,z);            // {height,water,depth,shore,path,building,forest,woods,rock,lock,slope,grass}
T.sample(x,z,out);         // cheap: height + {lock,rock,path}
T.forestAt(x,z); T.woodsAt(x,z); T.isHole(x,y,z); T.raycast(o,d);
T.setRefinement((x,z,h,info) => h + detail);   // terrain owner only; attenuated where the plan locks the ground

const C = ctx.collision;
C.addBox(center, half, { yaw, tag:'x' }); C.addAABB(min,max); C.addCylinder(base,r,h); C.addSphere(c,r);
C.addRamp(a,b,width); C.addWall([x0,z0],[x1,z1],y0,y1,thick);
const plat = C.addBox(c, half, { dynamic:true }); C.move(plat, newCenter, newYaw);
C.groundAt(x,z,maxY);      // {y, collider}. Inside an enclosed room a built floor wins over terrain above it; {terrain:true} opts out
C.raycast(o, dir, 100);    // {distance,point,normal,collider|null}
C.moveCharacter(body, dt); // body = {position, velocity, radius, height}; rides moving colliders

const N = ctx.nav;
const path = N.findPath('great_hall', [x,y,z], { allowSecret:false, filter:(e)=>!e.house || e.house===me.house });
// path.points, path.edges, path.length
N.addNode({ id:'npc.spot1', pos, kind:'poi' }); N.addEdge('npc.spot1', N.nearest(pos).id, { kind:'walk' });
N.setEdgeEnabled('stair_012.0', false, 'moving'); N.reconnect(edgeId, { b: otherNode });
N.setCondition(edgeId, (c, agent) => c.world.hour > 20);
if (!N.isPathValid(path, agent)) replan();

ctx.interact.register({ id:'candle.12', kind:'candle', position:p, radius:0.3, room:'library', state:{ lit:false },
  actions:{ ignite(c){...}, extinguish(c){...} } });
ctx.interact.query(pos, 10, { action:'ignite' }); ctx.interact.raycast(o, d, 20); ctx.interact.act(item, 'ignite', { source:'player' });
```
Stair edges are `${stairId}.${flightIndex}`; door edges `door:${doorId}`; outdoor nodes `ext:<id>`.

## 16. Events, services, stats, input, UI

```js
ctx.events.emit('bell:ring', { kind:'lesson_end' }); const off = ctx.events.on('weather:*', (e, type) => {});
ctx.services.provide('owls', { count: () => n, follow(id){} });
ctx.services.get('water')?.heightAt(x,z);  ctx.services.use('npcs', (npcs) => {...});
ctx.stats('npcs', () => agents.length);    // standard keys: buildings npcs animals extraParticles* (summed)
ctx.control('density', { type:'range', label:'Crowd', min:0, max:2000, step:50, get:()=>n, set:(v)=>{n=v} });
ctx.input.bind('lumos', 'KeyL', () => cast(), 'Wand light'); ctx.input.on('mousedown', (e) => { ...; return true; }, 10);
ctx.input.down('KeyW'); ctx.input.mouse;
ctx.registerController('walk', { enter(cam){}, update(realDt, cam, input){}, exit(cam){} }); ctx.setController('walk');
const el = ctx.ui.panel('passthrough', 'position:absolute;inset:0');
ctx.addViewpoint('my_shot', { position, target, fov:50 });
```

## 17. What is implemented, and limits

This section describes phase 1. For the current renderer (TAA, volumetric clouds and fog, GI approximation, SSR, GTAO, Hi-Z) see [status/rendering.md](status/rendering.md).

Implemented: GPU device/limits, VRAM tracking, timestamp queries, clustered forward lighting, GPU frustum culling + LOD with indirect draws, 4-influence skinning, cascaded PCF shadows, top-down shelter map driving snow/wetness, half-res SSAO, analytic sky with stars/moon and a 2.5D cloud layer, env cubemap, height fog, planar water reflection with refraction, GPU particles, precipitation, bloom, partial auto-exposure, ACES/AgX, FXAA, DOF, camera motion blur, portals, debug views.

Not implemented (hooks only): TAA, per-object motion vectors, GI, SSR, contact/punctual shadows, Hi-Z occlusion, volumetric clouds/froxel fog, streaming. Transparency is sorted per batch only. Shadow cascades follow the main camera, so distant portal destinations are unshadowed. The shelter map covers 600 m around the camera.
