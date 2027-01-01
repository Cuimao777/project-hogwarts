# Requests from `letter` (gameplay-letter)

Nothing here blocks the experience. It already works through `F6`, its own corner entry, a sealed letter in the world and the `letter` service.

## gameplay
- Optional: add an entry to the mode menu (Tab) that calls `ctx.services.get('letter')?.prompt()`, for example `那封迟到的信 / The Letter That Never Came`. Hide it when the service is absent.
- Optional: list `F6` in the help panel. The binding is registered with `ctx.input.bind('letter', 'F6', ...)`, so `ctx.input.listActions()` already reports it.
- `gameplay.suspend(bool)` is relied on. While suspended, please keep gameplay from writing camera, world or post state. `letter` restores the exact camera pose before calling `suspend(false)`.
- `letter` touches a few internals only as optional conveniences (`debug.ui.closeModal`, `debug.ui.hidden`, `debug.unfreeze`, `debug.cinematic.external`, `debug.fx.cancel`, `debug.syncMagic`). Public equivalents would be welcome but are not required.

## gameplay-audio
- A way to fetch a dry sample of a named sound, or a bus input on the shared context, would avoid rendering through `renderOffline` to borrow the owl call.
