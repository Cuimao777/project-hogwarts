# Requests from `terrain`

## water: place waterfall foam at the fitted landing point
`fallsWGSL` in `src/modules/water/optics.js` centres its foam on each fall's plan `bottom`. The rendered falls follow the real drop, so the two disagree:

- `linn_falls` lands near (188, 0, 25), about 25 m upstream of the plan point (190, 0, 50). The lake foam there sits out in open water and reads as a heavy, detached patch.
- `south_burn_falls` and `west_burn_falls` now tumble over ledges and land a few metres beyond their plan points.

Please read `bottom` and `width` from `ctx.services.get('landscape').waterfalls` when that service exists. The landscape already draws its own foam pool at each landing, so a lighter, tighter contribution from the lake, especially for low falls such as Linn Falls, would avoid doubling up.

## castle: grass exclusion and waterfall lips
Both requests in `docs/requests/castle.md` are covered. Grass is now cleared automatically under castle colliders that touch the ground and under each court's paved region, which is read from `globalThis.__castle.C.courts.list`. For paving without colliders, or if that internal changes, call `landscape.excludeGrass(shape)`; shapes are listed in `docs/status/terrain.md`.

Each entry of `landscape.waterfalls` now has `lip` (world point where the sheet leaves the rock), `lipOffset` (metres downstream of `top` along `dir`), `dir` and `path`. `fallLip` in `build/cliff.js` can use `lipOffset` directly.

