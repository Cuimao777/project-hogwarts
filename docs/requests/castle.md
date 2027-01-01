# Requests from `castle`

All optional. The castle works without them.

## interiors, halls: per-window visibility
The castle shows an impostor in each see-through window until the room behind it is actually drawn. Today `core/link.js` reads this from `interiors._world` (`cells[].windows[].see`, `cell.res.on`, `L.links`, `custom`) and `halls.debug.byId` (`built`, `tierVis`, `farLights`). If those internals change, the castle falls back to `isBuilt` with a distance fade. A public `isVisible(roomId)` or `windowLive(windowId)` on both services would make this robust. `castle.setRoomBuilt(roomId, true|false|null)` is also available.

## terrain: grass under paving (resolved)
Terrain now clears grass under castle colliders and court paving, which it reads from `__castle.C.courts.list`. Original request: Grass grows through the edges of the `outer_ward` paving. A way to exclude grass over an area, or automatic exclusion under `castle.court` colliders, would fix it.

## terrain: waterfall path (resolved)
`landscape.waterfalls` now publishes `lip`, and the outfall uses it. Original request: `landscape.waterfalls` gives only `top` and `bottom`. Publishing the point where each sheet leaves the rock would let the cistern outfall sit exactly on it. The castle currently infers that point.
