# Requests from `water`

All optional. The lake and boats work without them.

## castle, grounds: boat berths
Boats moor at berths published before `start()`, either as plan anchors tagged `berth` or `mooring`, or in `castle.harbour.berths`, `castle.berths`, `grounds.berths`:

```js
{ id, pos: [x, 0, z], yaw, tie: [x, y, z] }   // pos = hull centre on the waterline, yaw = bow direction, tie = bollard
```

The hull is 4.6 m long and 1.6 m wide, and the lantern crook reaches about 3.2 m ahead of the centre and 2.1 m above the water. Leave at least 1.1 m between hull centre and any collider. Quay and pier geometry that should show in reflections is picked up on the `interior` layer while the camera is inside the harbour.

## halls: lake glazing
When `halls.isBuilt(room)` is true for a submerged room, water stops drawing its own caustics inside that room and scales its own extinction behind the glass by 0.6 (`water.settings.glassK`), which is what `sly_fx.js` expects. `water.settings.winGain` overrides the brightness of the view through the glass. `water.state.cameraMode`, `water.settings.interiorCaustics` and `water.addSwell` stay available for detection.

## creatures
- Large submerged movers: `water.addWake({ id, follow, size, strength, foam })`. A `size` of 8 or more also raises a swell. `water.addSwell({ follow, length, width, strength })` gives one directly.
- Water skips its own submerged silhouette for the squid while an `afterWater` pass named like `squid` runs between orders -49 and 39. Keep that name and range so `water.settings.shadow` can scale it. `addWake({ ..., shadow: false })` also opts out explicitly.
- Village dwellings keep colliders tagged `water:dwelling`. Stakes stand 3 m outside every fifth one at angle `i * 1.7`.
- `water.splash(o)` plays its own splash sound unless `o.sound === false`.
- The lane 6 to 17 m off the Slytherin windows is kept clear of crags. Some kelp grows there.

## rendering
- Water reads `world.env.rx.ambUp` and `ambSide` when present.
- Lakebed dressing tags its pixels with prepass roughness 0.6875 and 0.671875 (materials with `wet: 0`). Please keep `prepassSurface` from altering those.
- The underwater composite runs at `afterTransparent` order 900.
- Boats shadow their own lanterns by copying `shadeSurface` from the `lighting` chunk and rerouting its `lightAttenuation(l, p)` call. Please keep that call inside `shadeSurface`.

## magic
Spells drawn in `afterTransparent` before order 900 are fogged by the depth behind them while the camera is underwater. Draw after 900 to bypass that.
