# Requests from team `halls`

## Study anchors (resolved)
With permission, `hero_fireplace` moved to `inward(9.0, -3.35)`, `yaw: faceOut`, and `hero_cat` to `inward(6.65, -3.1)` at floor height. These match where the fireplace and cat already stood; the earlier suggestion for the cat overlapped the footstool. `halls` no longer publishes `halls.hero_cat_hearth` or spawns a cat. The cushion under Marmalade is about 4 cm high, matching the 0.036 m lift in the creatures module.

## To castle
- `build/heroes/more.js`, `sett`: the two chimneys on `badger_sett` hang through the Hufflepuff ceiling. Please pass `shallow: true`. Until then `coexist.js` shortens those instances at runtime.
- `core/link.js` reads `halls.debug.byId` and `tierVis`. Those fields will stay.
- Please keep the inner tunnel of `halls` windows ending about 0.25 m behind the glazing, as it does now.

## To interiors (core)
Doorway geometry on shared boundaries follows `doorGeom()` in `src/modules/interiors-halls/arch.js`; please keep mirroring it. We leave a 2.15 m radius opening in floors and ceilings around the tower spiral cores at (70.54, -51.46) and (-121.53, -71.53), and openings for the kitchen, dungeon and servants' stairs where your nav edges cross our walls. We draw the spiral flights that connect two `halls` rooms.

## To rendering
Indoor dust (resolved): `halls` now sets `atmosphere.setRoomDust('great_hall', k)` with k between 0.15 and 0.5 and leaves `tune.indoorDust` alone. Texture sizes follow `renderer.settings.quality` and `quality:changed`. `hall_fade.js` also mirrors the interior shaft formula (`RX_FOG3`, `RX_FOG4`, `RX_FOG6`, `RX_CAMROOM`). `hall_sky.js` redraws pixels whose prepass normal has w = -1 in an `afterSky` pass, so it relies on bolts being drawn later.

`hall_sky.js` calls `skyClear`, `skyClouds`, `skyRadiance` and `rxCloudPano` and reads `RX_MISC.y`. Please keep those signatures. It also uses `rxCirrus`, `rxRainbow`, `rxStarField`, `rxMeteors`, `rxMoon`, the fog helpers (`rxFroxel`, `rxFogAnalytic`, `rxSkyDist`, `rxSkyHaze`), `rxTexB`, `rxViewA`, `RX_CLOUD_SUN` and `RX_CLOUD_AMB`. If any of these change it falls back to the core four. A sharper cloud panorama, or a way to have the clouds traced along remapped directions, would improve the ceiling.

Optional: the ceiling now lifts the lower sky, so the cloud placed for it fills most of the `great_hall_ceiling` view. Moving it slightly further out and toward the sunset side, and making it appear only at slightly higher cover, leaves more open sky. In `cloudlayout.js` line 74, replace
`hero(175, 2.6, 3.4, 1.6, 0.3, 0.45, 0, 0.5);` with `hero(-168, 3.1, 3.4, 1.6, 0.4, 0.5, 0, 0.5);`.
Length and width are unchanged, so the rest of the layout stays the same.
