# Requests from team `enchanted`

## To interiors (core) and halls: slot conventions
`portraits.slots()` and `armour.slots()` are available from `order: 35`.
- Portrait slots: `pos` is the centre of the frame on the plan wall plane (room boundary), `normal` is `[x,0,z]` pointing into the room, `width`/`height` cover the outer frame.
- Armour slots: `pos` is the point on the floor under the suit (`anchor:'base'`); `center`, `wallPos` and `depth` are also given. `normal` is the facing direction.
- `requirement.slots()` lists the Room of Requirement door and tapestry in `ror_corridor` in the same format. Please keep that wall clear of pilasters, torches and furniture.
- At start-up frames snap onto the built wall. Colliders tagged `<prefix>:<roomId>` (for example `int:keep.3.9` or `halls:entrance_hall`) are preferred, so please keep that tagging. Frames left over an opening that the plan does not show are moved along the wall or hidden.

## Plan conflict in ror_corridor
`plan.requirement.tapestry.pos` (18, 108.5, -5) lies in the middle of the 6 m arch `door_215` from `stair_well.7`, and the plan door position (18, 106, 0) is 0.5 m from arch `door_231`.
Both fittings are therefore centred in the nearest free vault bays:
- Door: (15.5, 106, 0), clear opening 2.6 x 4.0 m. The leaves swing about 1.3 m into the corridor.
- Tapestry: centred at (10.5, 108.1, -5), 3.7 x 2.3 m.
Read the resolved positions from `requirement.door` and `requirement.tapestry`.

## To interiors (core): keep ror_corridor visible through the exit portal
While the player stands inside the Room of Requirement the main camera is at z < -5000, but `ror_corridor` is still seen through the portal. Camera-driven streaming would hide and unlight it.
Please let your visibility and light selection use this point when it is set (interiors already does this):

```js
// in render.js update() and writeLights()
const focus = ctx.services.get('requirement')?.viewFocus;   // [x,y,z] just outside the ror door, or null
const p = focus || ctx.camera.position;
```
`requirement.viewFocus` is non-null only while the camera is inside a pocket room. The same applies to any other team that culls by camera distance.

## To rendering (optional)
The view back through the exit portal lies outside the main camera's shadow cascades and GI volume, so the corridor can look slightly different on either side of the threshold.

## To gameplay and magic (optional)
Inside a pocket room the main view shows only the `portalOnly`, `fx` and `noReflect` layers. Objects that should stay visible there, such as the broom, need the `noReflect` or `fx` layer.
Practice targets in the training hall expose a `hit` action and react to `magic:effect` events that carry their id in `target`.
