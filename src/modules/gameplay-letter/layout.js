// Shared dimensions of the stage. Stage space: origin on the water, -Z toward the castle, +X right, +Y up.
export const FLOOR = 0.18;                 // room floor above the water
export const ROOM = { x0: -2.0, x1: 2.0, z0: -2.4, z1: 2.2, h: 2.7, wall: 0.22 };
// window opening in the -Z wall (y relative to floor)
export const WIN = { x0: -0.75, x1: 1.15, y0: 0.95, y1: 2.35, split: 0.05, gz: -2.4 - 0.1 };
// desk against the -X wall; w runs along Z
export const DESK = { x: -1.62, z: -1.25, w: 1.75, d: 0.72, h: 0.75 };
export const SEAT = [-0.98, FLOOR + 1.2, -1.2];
export const STAND = [0.5, FLOOR + 1.52, -1.62];
export const OWL_OUT = [0.62, FLOOR + WIN.y0 - 0.035, ROOM.z0 - ROOM.wall - 0.08];
export const OWL_IN = [0.6, FLOOR + WIN.y0 + 0.0, ROOM.z0 + 0.02];
export const OWL_S = 1.12;
// where the envelope is held when the magic begins
export const DIS_O = [0.42, FLOOR + 1.22, -1.75];
// boat origin in stage space: the seat ends up beneath the standing player
export const BOAT_AT = [0.45, 0, -1.85];
