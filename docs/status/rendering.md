# Rendering & atmosphere (`rendering`)

Code lives in `src/modules/rendering/`. `index.js` loads `main.js` and falls back to the phase-1 pipeline (`legacy_*.js`) if the full one cannot start; `?legacyrender` forces that fallback. Captures are in `captures/rendering/`. `before/` holds the shots from before the art-direction round. Other teams changed their content in between, so `before_same_content/` repeats six interior shots with the previous renderer on today's content.

The light scale is unchanged from phase 1: clear-noon sun is about 5.6, torches stay in the 10-40 range, and base exposure is about 0.66 at noon and 3.4 at night. The art-direction round raises clear-weather sun by 6% and lowers ambient by 10%; colour shifts preserve luminance.

## SPEC section 17 techniques

| Technique | Status | How |
|---|---|---|
| Physically Based Rendering | Implemented | GGX specular with height-correlated Smith visibility, multiple-scattering compensation, Burley diffuse, Charlie cloth sheen, geometric specular AA, area-widened lobes for sized lights, env cubemap with specular occlusion. |
| HDR Rendering | Implemented | `rgba16float` throughout, up to the tonemapper. |
| Volumetric Clouds | Implemented | Three raymarched models. Cumulus grows from an authored 48 km layout of connected formations, with flat bases, column towers, billow and wisp erosion, seven-tap self-shadowing and multi-scatter. Overcast and storm use a layered deck with scud and distant rain curtains. The cloud sea is a heightfield of broad swells with finer billows and long cast shadows. A high cirrus layer sits above. Half resolution (0.65 over the cloud sea) with temporal reprojection, plus a cloud shadow map. |
| Volumetric Fog | Implemented | 160x90x64 froxel grid with temporal reprojection: height fog, lake and valley mist, shadowed sun shafts through clouds and geometry, local lights. Indoor window shafts use a separate half-res raymarch. Beyond 900 m the fog is analytic. A separate valley haze layer pools between ridges. |
| Atmospheric Scattering | Implemented | Hillaire 2020: transmittance, multiple-scattering and sky-view LUTs plus a 32³ aerial-perspective volume. The same medium drives sun colour and ambient on the CPU. Art-directed gains and glows sit on top. |
| Dynamic Global Illumination | Approximated | No ray tracing. Combination of baked terrain and shelter-map sky visibility, a camera-centred 48x24x48 irradiance volume fed by local lights and sunlit floors, per-room window and bounce ambient, and quarter-res one-bounce screen-space GI. |
| Cascaded Shadow Maps | Implemented | Four texel-snapped cascades to 1 km, PCSS contact hardening in the two nearest, blended splits, staggered far updates. A baked terrain shadow-height field covers the distance beyond. |
| Contact Shadows | Implemented | Screen-space raymarch toward the sun. Indoors, each pixel marches toward its two strongest local lights; outdoors the four dominant lights share one term. |
| Local Light Shadows | Implemented | Cached 512² cube shadow maps for up to six dominant interior lights (3 on medium, 8 on ultra, none on low), with contact-hardening soft filtering. |
| Ambient Occlusion | Implemented | GTAO (horizon-based, cosine-weighted) at half resolution with bilateral and temporal filtering and multi-bounce tint, plus large-scale sky visibility. |
| Screen Space Reflections | Implemented | Half-res glossy SSR with binary refinement and a mip chain of the previous frame, for roughness below 0.6. Falls back to the env cubemap or a box-projected room probe. |
| Water Refraction | Implemented | Owned by the water team. The engine provides scene colour and depth copies; the lake refracts through them. |
| Subsurface Scattering | Approximated | Per-pixel only, no screen-space diffusion. Thin transmission for foliage and cloth; per-channel wrapped diffuse and back-lighting for skin and wax (`subsurface` material flag). |
| Clustered Lighting | Implemented | 16x9x24 clusters, up to 16384 lights and 255 per cluster. Dense small lights are split into a near part and a merged far aggregate. Overflow is deterministic. |
| Dynamic Wetness | Implemented | Wetness builds with rain and dries patchily over time. Porosity-based darkening, runoff streaks, shelter masking, puddles with rain ripples that shrink as they dry. |
| Procedural Snow Accumulation | Implemented | Cover depends on slope, aspect, wind exposure, altitude, crevices and shelter. Drifts at three scales, blue shade and sparse glints. Footprints persist in a camera-following map. Shading only, no geometric displacement. |
| Temporal Anti-Aliasing | Implemented | Halton jitter, variance clipping in YCoCg, Catmull-Rom history, contrast-adaptive sharpening. Reprojection uses camera motion only. |
| Cinematic Depth of Field | Implemented | Thin-lens circle of confusion, separate near and far fields, tile dilation, 48-tap seven-blade bokeh. |
| Motion Blur | Approximated | Camera motion blur from depth reprojection with foreground rejection. There are no per-object velocity vectors. Off by default. |
| Filmic Tone Mapping | Implemented | ACES fit blended with AgX, histogram auto exposure, per-look grading, thresholded bloom. |
| GPU Instancing | Implemented | Every mesh is drawn instanced. |
| GPU Driven Rendering | Implemented | Compute culling and LOD selection per instance and per view, filling indirect draw arguments. Draw submission is still one indirect call per batch. |
| Compute Shader Particles | Implemented | Engine pool of 131k particles, plus up to 160k precipitation particles (rain, snow, splashes, drips) simulated and lit in compute. |
| Hierarchical Level of Detail | Approximated | Up to four per-instance LODs chosen on the GPU, and hierarchical light LOD. No engine-level merged HLOD; the terrain team runs its own quadtree. |
| Occlusion Culling | Implemented | Conservative single-phase Hi-Z test against the previous frame's depth pyramid, main view only. |
| Dynamic World Streaming | Missing in the engine | The world is resident. Terrain, interiors and halls stream their own content by camera distance. |

## What else is in place

- **Looks.** Golden hour, blue hour, moonlit night, overcast gloom and misty dawn each have their own medium, light colour, ambient, fog and grade, blended continuously.
- **Clouds elsewhere.** The enchanted ceiling samples the same traced buffer. Reflections, portals and the env cubemap sample a 768x384 cloud panorama refreshed over eight frames.
- **Night sky.** Baked Milky Way with dust lanes and faint nebulae, three star layers drawn as round pixel-space points with a power-law magnitude distribution and blackbody colours, a phased moon with maria, earthshine, corona and a faint 22° halo, and thin tapered meteors.
- **Lightning.** Branching 3D bolts with crawlers along the cloud base. They light the cloud volume, the fog and the landscape, show through the enchanted ceiling and in reflections, and emit delayed thunder. Ground strikes land on visible terrain along the line of sight and are drawn over cloud and rain curtains.
- **Interiors.** A room grid built from the plan gives every pixel its room. Each room gets daylight from its windows, bounce from sunlight entering them and interreflection from the lights inside. Lights are masked between rooms. Unflagged props and characters inside a room are lit as interior.
- **Interior contrast.** Inside rooms, local lights gather into tighter pools, broad fills are eased, bounce is more local and directional, and occlusion is deeper. Shaping, leak masking for ungrouped lights and the cached shadows run inside `lightAttenuation`, so custom shaders receive them. The Great Hall keeps its authored lighting with only light shaping and no cached shadows. Pocket rooms are untouched. `tune.interiorContrast = 0` turns the pass off.
- **Smoke.** Engine particles with `shape: 'smoke'` are soft, lit, eroding wisps that fade with distance and near geometry. The castle's chimney smoke uses the castle team's own shader.
- **Weather.** All 14 presets have their own cloud character and blend smoothly. Rain streaks become droplets when time is frozen. Rain drops vary in length, opacity and depth and brighten when they catch light. In a blizzard, snow travels in gusting sheets and eddies with soft near flakes and spindrift. Splashes, eave drips, frost, dew, glints and a double rainbow after rain. Precipitation stays out of rooms and under shelter.
- **Post.** Histogram auto exposure with wider authority indoors, metered before user effects. Temporal history resets on cuts and time jumps.
- **Materials.** Upgraded `ashlar`, `rubble`, `roof` and `wood` patterns with the same parameters.

## Public API

Service `atmosphere`:

| Member | Description |
|---|---|
| `env`, `settings`, `post`, `shadows` | Environment state, renderer settings, post settings, shadow provider. |
| `strike({position?, intensity?, hold?, target?, ground?, seed?, strokes?})` | Lightning. `seed` repeats the same bolt; `strokes` is `[[time, amplitude, decay], ...]`. `hold` is seconds (or `true` for 3 s). Without `position` it strikes ahead of the camera. Without `target` the landing point may shift along the line of sight. |
| `meteor({count, dir?, hold?, duration?, intensity?, spread?, scatter?})` | Up to 12 meteors. `spread` staggers them in seconds; `scatter` is the angular scatter in radians. |
| `addFootprint(pos, yaw, size, {kind?, length?, width?, depth?})`, `clearFootprints()` | `size` below 0.6 is a length in metres; otherwise a scale where 1 is an adult boot. `kind: 'paw'` or `'hoof'` is round. |
| `setCloudSea(k, seconds?)`, `cloudSea` | 0..1. The deck spans y 420-820, so y=900 is above it. |
| `setGrade({preset?, weight?, ...})`, `getGrade()`, `getGradeOverride()` | Keys: `exposure contrast saturation vibrance temperature tint lift gamma gain shadows highlights split vignette bloom grain sharpen aberration fade scotopic`. Presets: `day golden dawn blue night overcast storm interior neutral noir sepia cold warm dream`. `null` resets. `getGradeOverride` returns what was passed to `setGrade`. |
| `setQuality(level)`, `quality` | `low`, `medium`, `high` (default), `ultra`, or 0-3. |
| `setExposureBias(ev)`, `refresh()` | Exposure offset; reset temporal history. |
| `getExposure()` | `{exposure, base, correction, luminance, log2Luminance, valid}`. `correction` is in EV. Metering starts on the first call and lags a few frames. |
| `setRoomDust(roomId, k)` | Scale indoor dust in one room; `null` restores the automatic value, which thins dust in rooms longer than 50 m. |
| `setMoonDir(dir)`, `setMoonPhase(p)` | Stage the moon; `null` restores the default. |
| `tune` | Multipliers: `sun ambient sky aerial fog mist shafts clouds stars moon indoorDust gi localFog haze interiorContrast`. |
| `features` | `{clouds, fog, volumetrics, localShadows}`. |
| `roomAt(pos)` | Room id at a point, or null. |

Events: listens to `sky:meteor`, `surface:footprint`, `lightning:strike` (through core); emits `audio:play` `thunder`.

Controls: quality, exposure, bloom, the main `tune` multipliers, cloud sea, moon phase, and toggles for shadows, interior light shadows, AO, clouds, volumetrics, occlusion culling and TAA, plus strike and meteor buttons.

Post settings added: `sharpen`, `motionBlur`. Depth of field follows `camera.aperture`; motion blur follows `camera.shutter`.

URL flags: `?rq=low|medium|high|ultra`, `?cloudsea=1`, `?notaa`, `?nohiz`, `?legacyrender`, `?rdebug` (adds debug views `rooms gi skyvis indirect lshadow contact`).

Stats: `extraParticles_rendering`, `renderCpuMs`.

### Engine additions (all backward compatible)
- `renderer.onBeforeRender(fn)`, pass stage `preCompute`, extension slots `rx*` via `setExtResource` / `extBindGroup`.
- `post.setBackend(b)`; `lights.filter`, `lights.priority`, `lights.rawCount`; `world.moonDirOverride`.
- Material flag `subsurface`; batch option `occlusionCull: false`.
- WGSL: `gMeshPass`, `gMeshCustom`, `gNormalVar`, optional `prepassSurface` hook, `cullViewIndex` and `cullOccludable` in `customCull`.
- `particles.createPlume({position, scale, strength})` and WGSL `smokeDensity smokeLight smokeShade smokeFade smokeSoft` for custom smoke shaders.
- `renderer.setLocalShadowProvider`, cull mode 3, ext slot `rxShadow`, WGSL `lightFalloff`, the `lightHook` a library may define, and `gSurfN gSurfPix gSurfTrans`.
- Other teams read `env.rx` (`day night golden ambUp ambSide`), the helpers `rxFarShadow rxPrint rxPuddleMask rxLightVolN rxFindRoom rxRoomSpec rxRoomSDF rxHG`, the parameters `RX_GI RX_SCREEN2 RX_FLASH* RX_FOG3 RX_FOG4 RX_FOG6 RX_CAMROOM`, and `_debug.post.readExposure` and `_debug.rooms.byId`. Water reroutes the `lightAttenuation` call inside `shadeSurface` and tags pixels with prepass roughness 0.67-0.69. Keep those stable.
- `adapters.js` adds a little snow hold to the castle's roof snow expression when its shader is created, and falls back to the original source if that fails.

## Viewpoints

| Look | View | Time, weather, season |
|---|---|---|
| Daylight | `establishing` | 15.5, partlycloudy, summer |
| Golden hour | `s5_year` / `west` | 16.6 autumn / 18.7 summer, partlycloudy |
| Backlit golden hour | `east` | 18.8, partlycloudy, summer |
| Blue hour | `lake` | 17.8, partlycloudy, autumn |
| Moonlit night | `lake_low` | 22, moonlit, autumn |
| Milky Way | cam (200, 30, 500) → (0, 330, -300), fov 72 | 23, starry, autumn |
| Misty dawn | `s5_year` | 8.3, clear, autumn |
| Overcast | `establishing` | 13, overcast, autumn |
| Thunderstorm | cam (250, 60, 560) → (45, 190, -20) | 18.6, thunderstorm, summer, `strike({position:[-1400,900,-1500], hold:5})` |
| Cloud sea | `s4_clouds` | 10.5 or 17.8, cloudy, summer, `setCloudSea(1)` |
| Window shafts | `library` | 13, partlycloudy, autumn |
| Enchanted ceiling | `great_hall_ceiling`, `s2_candles` | 13 partlycloudy / 22.5 starry |

## Measured cost

RTX 5080, 1920x1080, `high`. The previous and the current renderer were run on the same scene (terrain, castle and water outdoors; castle, interiors and halls indoors). Other teams were using the GPU at the same time, so figures are the sum of per-pass timings (second lowest of six half-second runs). "Rendering" covers this module's passes, sky, shadows and post. Target for this round: about 3 ms. Original budget: 5 ms GPU, 0.5 ms CPU.

| Scene | Rendering before | Rendering now | Whole frame before | Whole frame now |
|---|---|---|---|---|
| Day (01) | 0.86 ms | 1.14 ms | 2.86 ms | 3.36 ms |
| Golden hour (02) | 0.83 ms | 1.11 ms | 2.96 ms | 3.46 ms |
| Moonlit (06) | 0.87 ms | 1.16 ms | 2.96 ms | 3.36 ms |
| Misty dawn (08) | 0.79 ms | 1.19 ms | 2.87 ms | 3.54 ms |
| Thunderstorm (10) | 0.89 ms | 1.32 ms | 2.76 ms | 3.36 ms |
| Cloud sea, evening (12) | 1.45 ms | 2.05 ms | 2.67 ms | 3.45 ms |
| Winter (13) | 0.77 ms | 1.15 ms | 3.20 ms | 3.97 ms |
| Blizzard (17) | 0.82 ms | 0.93 ms | 2.93 ms | 3.67 ms |
| Great Hall, night (20) | 1.20 ms | 1.34 ms | 3.92 ms | 4.51 ms |
| Library, day (22) | 1.40 ms | 1.63 ms | 3.08 ms | 4.09 ms |
| Gryffindor common room, night | 1.23 ms | 1.41 ms | 2.55 ms | 3.52 ms |

- Clouds cost 0.4 ms in the day view (was 0.2), 0.43 ms in the storm and 1.35 ms over the cloud sea, which is traced at 0.65 scale. Valley haze adds 0.05-0.1 ms to the fog composite.
- Some cost lands outside the "Rendering" column. Six shadowed interior lights add 0.35-0.6 ms to the opaque pass and light shaping adds about 0.1 ms. Snow drifts and glints add about 0.3 ms in winter, and blizzard sprites add 0.25 ms to the transparent pass. Counting those, the heaviest cases are near 2.3 ms.
- Rebuilding one cached shadow map costs under 1 ms, spread over several frames.
- CPU: the per-frame hook measures 0.03-0.05 ms in isolation.
- VRAM: about 40 MB more for cloud and cirrus textures, plus 48 MB for local shadow maps once the camera enters a room.
- Load: module init about 2-3 s.
- The full published world loads and renders without errors at all four quality levels, and `tools/selftest-gpu.mjs` passes.

## Known issues

- No per-object motion vectors, so fast-moving objects can ghost slightly under TAA and get no motion blur.
- Only a few interior lights cast real shadows. The maps are cached, so characters and moving lights rely on contact shadows, and geometry within about 0.4-1.3 m of a light does not occlude. A little light still crosses between neighbouring rooms on the same storey.
- The irradiance volume covers 96x48x96 m and has no visibility test beyond room masking.
- SSR uses prepass roughness and normals, so custom shaders whose roughness differs from their material may miss it. Off-screen content falls back to probes.
- Hi-Z is single-phase. Objects revealed by a moving occluder can appear one frame late. Characters and `fx` layers are exempt.
- Fog on opaque surfaces is composited in a full-screen pass, so the `noFog` material flag only affects transparent and additive materials.
- Secondary views get analytic fog and panorama clouds. Distant portals are outside the shadow cascades and the GI volume; they do get the same light shaping.
- Snow and footprints are shading only. Footprints show within about 24 m.
- The cloud layout is composed for the start of a session and drifts with the wind afterwards.
- In heavy storm haze the ridge a bolt lands on can be faint.
- Rain streaks and precipitation are drawn in the main view only.

## Artistic inventions

- The moon crosses the northern sky behind the castle as seen from the lake, and the Milky Way's core arches over the same view.
- Aerial perspective is several times denser than real air, held back near the camera so far ridges separate into layers.
- Long-range shadows of distant massifs are shortened at low sun so golden hour reaches the castle.
- Cloud shadows are kept off the castle in broken cloud, and at low sun only the nearest stretch of cloud casts them.
- Evening arrives early over the cloud sea, and its light keeps some rake even at midday.
- Low sunlight is lifted and warmed, twilight is stretched and pulled from magenta toward blue, and moonlight carries a soft fill and haze for readability.
- An extra scattering medium carries sun shafts without veiling clear air.
