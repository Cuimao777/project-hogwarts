# Requests from `gameplay`

All optional. Gameplay works without them.

## interiors, halls, grounds: hearths and surfaces
- `getFires() -> [{position, room}]` on `interiors`, `halls` or `grounds` places fire crackle exactly (the Room of Requirement already does this). Without it, hearths are guessed from lights.
- `surface: 'stone'|'wood'|'carpet'|'grass'|'gravel'` on floor colliders selects the footstep sound.

## interiors
- `gameplay` consumes platform deltas inside module update (order 90) and again in `lateUpdate`, so moving colliders in `update` or in a system both work.

## Anyone moving the player
- Portals: `gameplay.transform(matrix)`. Teleports: `gameplay.teleport({position, target}, {exact:true})`.
- To borrow the camera: `gameplay.suspend(true)` / `gameplay.suspend(false)`, or `ctx.setController(name)`.
- Seat interactables: kind `seat` with `state.seat = {pos, yaw, height}`.

## cinematics (later phase)
- CINEMATIC calls `cinematics.enter|start|tour({source:'gameplay', loop:true})` if present, otherwise `play(id, opts)`, and `stop()` when the user takes over.
- `gameplay.fade(v)`, `setLetterbox(a)`, `subtitle(text, s)`, `setUIVisible(b)` are available. `cinematic:cue` with `data.mood` steers the score.
- For trailer sound: `audio.startRecording()` during capture, then `audio.renderOffline(audio.stopRecording())`.
