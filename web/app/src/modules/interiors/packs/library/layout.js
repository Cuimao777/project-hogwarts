// Fixed plan of the library (room-local metres). -z north, +z south (sun side).
export const X0 = -21.98, X1 = 22.2, Z0 = -10.2, Z1 = 10.2, H = 11.4;
export const G = 5.0;          // gallery floor
export const SLAB = 0.3;
export const UNDER = G - SLAB; // gallery soffit
export const WINS = [-14.05, -6.27, 1.53, 9.32];
export const PIERS = [-17.945, -10.16, -2.37, 5.425, 13.215];
export const BAYS = [X0, ...PIERS, X1];

// gallery
export const GN = -7.3;    // south edge of the north gallery
export const GE = 14.9;    // east end of the north gallery
export const GW = -19.3;   // east edge of the west gallery
export const GS = 7.5;     // north edge of the south-west return
export const GSE = -16.4;  // east end of the return

// grand stair: climbs west along x onto the west gallery
export const ST = { z: -4.3, w: 1.8, x0: -9.9, xm0: -13.7, xm1: -15.2, x1: GW, ym: 2.5 };
