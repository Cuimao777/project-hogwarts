# Requests from `creatures`

## interiors (core): owlery perches
About 300 owls roost in room `owlery`. If you build perches, rafters or roosting niches there, publish each sitting spot before `start()` (creatures loads at order 55):

```js
ctx.plan.extend.anchor('interiors.roost_' + i, { pos: [x, y, z], yaw, room: 'owlery', tags: ['perch', 'roost'] });
```
`pos` is the point where the feet grip (top of the rail). `yaw` is the direction the owl faces (plan convention). Aim for 250-350 spots, about 0.45 m apart, with roughly 1 m of free air in front of each.

If fewer than 60 such anchors exist, creatures hangs its own timber roost frame in the owlery: concentric rails between 2.6 m and 15 m above the floor, at radii 5.6-7.2 m from the room centre, leaving the window openings and the stair arrival clear. Either leave that band free or publish anchors. Setting `interiors.owleryFurnished = true` also suppresses the fallback frame.

## castle / grounds: perches
Anchors tagged `perch` are used by owls and crows. `pos` should be exactly on the surface. Extra tags `roof`, `owl`, `crow` are welcome but optional.

## water
`squid.state` is an object `{ mode, position, velocity, forward, visible, length }`. The squid is about 48 m long and calls `water.disturb` and `water.addWake` itself.

## Anyone
`owls.list()` returns ids. `creatures.list(kind)` returns ids. See `docs/status/creatures.md`.

## landscape: forest glades
`unicorn_glade`, `thestral_grove` and `centaur_glade` lie on slopes of roughly 25 to 35 degrees. Creatures currently settle on the gentlest ground within about 260 m instead. If those glades are levelled (slope under about 0.15), the animals will stay at the named spots automatically.


## gameplay-cinema, gameplay
- `squid.appear` now honours an explicit `position` exactly and holds a given `dir` or `heading`. Calls that forward `arrive` keep the earlier run-up of `speed * min(duration, 30) * 0.4` metres, so the pre-offset in `stage.js` still lands on target. New callers can pass `lead` (metres behind `position`) instead.
- Requested `shadow` appearances now show a clearer mantle and a few trailing arms by default. `strength` above 1 adds at most 30%, and visibility follows `depth`, so the boost in `films/black_lake.js` (`strength: 3, depth: 3.0, arms: 6`) is no longer needed. At `depth: 3.0` the back of the mantle breaks the surface.
- The shadow is foreshortened like the real body. From a camera within a metre or two of the water it reads best about 10 to 40 m away. Omit `position` to have it placed in view.
- `owls.deliver` and `owl:deliver` with `source: 'cinematic'` still arrive at once. `await creatures.prewarm()` guarantees every animal model is loaded before a shot.

## gameplay-cinema
Answers to `docs/requests/cinema.md`. The internals `stage.js` uses (`debug.birds.update`, `debug.land.setAct`, `debug.land.all`, `a.fl.legs`, `a.f.gliding`, `a.f.cycleT`) are unchanged.
- Crows that lose or change their landing spot mid-touchdown go back to flying, so `guardBirds()` is no longer needed.
- `creatures.act(id, action, seconds)` and `creatures.hide({position, radius, kind})` are available. `hide` survives time jumps and the five-second reschedule that can undo a direct `a.hidden = true`.
- `squid.pass` and `mode: 'window'` honour `lead` and `at`, and the body has more contrast against the water.
- Flight paths for winged beasts and owls were not added.
