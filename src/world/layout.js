// Room layout, in meters. Origin = floor center of the forge room. Y up.
// X: -4.5 (left wall) .. +4.5 (right wall, door to the yard). Z: -3.5 (back wall, forge) .. +4.5 (front wall; room grown 1 m deeper in round 6).
// Station positions live in each station file; keep them inside these bounds.
export const ROOM = {
  minX: -4.5, maxX: 4.5, minZ: -3.5, maxZ: 4.5,
  height: 3.4,     // ceiling
  wallT: 0.4,      // wall thickness (built outward from the inner face)
};

// Openings. Door: in the right wall (x = maxX), cold blue light and the yard beyond.
export const DOOR = { wall: 'right', center: 0.1, width: 1.4, height: 2.3 };
// Window: in the back wall (z = minZ), moon visible through it.
export const WINDOW = { wall: 'back', center: -2.4, width: 1.1, sill: 1.35, height: 1.05 };

// The yard: small fenced snowy patch right outside the door.
export const YARD = { minX: 4.9, maxX: 10.5, minZ: -2.0, maxZ: 5.0, dummy: [7.6, 0, 1.5] };

// Player
export const PLAYER = { eye: 1.65, radius: 0.24, walk: 2.4, run: 4.0, start: [0.2, 2.1, 0] /* x, z, yaw */ };
