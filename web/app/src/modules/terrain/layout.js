// World layout of the baked terrain grids. Grids are square with n x n samples, spacing = size / (n - 1).
export const LEVELS = {
  near: { x0: -448, z0: -704, size: 1024, n: 1025 },      // 1 m : castle crag, gorge, inner grounds
  mid: { x0: -4096, z0: -4096, size: 8192, n: 2049 },     // 4 m : playable world
  far: { x0: -16384, z0: -16384, size: 32768, n: 1025 },  // 32 m : vista
};
// Derived + ecology fields share the extents of mid / far.
export const FIELDS = {
  mid: { x0: -4096, z0: -4096, size: 8192, n: 1025 },
  far: { x0: -16384, z0: -16384, size: 32768, n: 513 },
};
export const CACHE_VERSION = 5;
