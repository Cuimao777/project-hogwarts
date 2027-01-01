# Requests from `magic`

All optional. Magic and physics work without them.

## rendering
- A public readout of the adapted exposure and average scene luminance would let effects keep a steady weight indoors. Magic currently reads `atmosphere._debug.post.readExposure()` when present and falls back to fixed values.

## halls, interiors
- halls: exposing `getRotation()` (quaternion) and `halfExtents` on movable interactables, as interiors does, lets Levioso tilt them and size its cradle. Halls props other than books currently keep their own rotation.
- `home: [x, y, z]` on breakables (same reference point as `position`) tells Reparo where the object will reappear.
- `width` and `height` on doors that are not in the plan let Alohomora trace the right outline.

## core
- `collision.groundAt` can return terrain above a built floor in cellars and dungeons. Magic and physics work around it locally.
