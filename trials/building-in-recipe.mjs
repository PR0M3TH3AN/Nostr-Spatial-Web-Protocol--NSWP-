// Finds the building in a Forge recipe, for pictures of it: the largest group of pieces that stand together, and its door.
const REACH = 300, ways = { "+Z": [0, 1], "+X": [1, 0], "-Z": [0, -1], "-X": [-1, 0] };
/** A piece may stand turned about a point (sites/forge/src/voxel/frame.ts): where a spot of it is on the map, and which way a side of it looks. */
const turn = (f, x, z) => { const a = (f?.angle ?? 0) * Math.PI / 18000, c = Math.cos(a), s = Math.sin(a); return [c * x - s * z, s * x + c * z]; };
const onMap = (f, x, z) => { if (!f) return [x, z]; const [dx, dz] = turn(f, x - f.x, z - f.z); return [f.x + dx, f.z + dz]; };
const inPiece = (b, x, z) => { const [u, v] = b.frame ? onMap({ ...b.frame, angle: -b.frame.angle }, x, z) : [x, z]; return u > b.x && u < b.x + b.w && v > b.z && v < b.z + b.d; };
function box(b) {
  const at = [[b.x, b.z], [b.x + b.w, b.z], [b.x, b.z + b.d], [b.x + b.w, b.z + b.d]].map(([x, z]) => onMap(b.frame, x, z));
  return { b, x0: Math.min(...at.map((p) => p[0])), x1: Math.max(...at.map((p) => p[0])), z0: Math.min(...at.map((p) => p[1])), z1: Math.max(...at.map((p) => p[1])) };
}
const near = (a, b) => a.x0 <= b.x1 + REACH && b.x0 <= a.x1 + REACH && a.z0 <= b.z1 + REACH && b.z0 <= a.z1 + REACH;
/** In metres: its middle and size, `front` = its door's place in the wall, and `out` = the way that door looks. Null: nothing is built. */
export function buildingIn(recipe) {
  const left = (recipe.studio?.blocks ?? []).map(box), groups = [];
  while (left.length) {
    const all = [left.pop()];
    for (let i = 0; i < all.length; i++) for (let k = left.length - 1; k >= 0; k--) if (near(all[i], left[k])) all.push(...left.splice(k, 1));
    const x0 = Math.min(...all.map((p) => p.x0)), z0 = Math.min(...all.map((p) => p.z0)), w = Math.max(...all.map((p) => p.x1)) - x0, d = Math.max(...all.map((p) => p.z1)) - z0, pieces = all.map((p) => p.b);
    groups.push({ pieces, x0, z0, w, d, h: Math.max(...pieces.map((b) => b.y + b.h)) - Math.min(...pieces.map((b) => b.y)), rooms: pieces.filter((b) => b.type === "room") });
  }
  // A building has rooms, or else walls: a long fence is none while there is a room anywhere.
  const g = groups.sort((a, b) => !!b.rooms.length - !!a.rooms.length || b.w * b.d - a.w * a.d)[0];
  if (!g) return null;
  const doorOf = (b) => { const [dx, dz] = ways[b.door ?? "+Z"]; return { front: onMap(b.frame, b.x + b.w / 2 + dx * b.w / 2, b.z + b.d / 2 + dz * b.d / 2), out: turn(b.frame, dx, dz) }; };
  // The door that leads out: two metres before it no other room of the building stands. The lowest one, of the largest room.
  const doors = g.rooms.sort((a, b) => a.y - b.y || b.w * b.d - a.w * a.d).map((b) => ({ b, ...doorOf(b) }));
  const own = doors.find(({ b, front, out }) => !g.rooms.some((o) => o !== b && inPiece(o, front[0] + out[0] * 2000, front[1] + out[1] * 2000))) ?? doors[0];
  const x = g.x0 + g.w / 2, z = g.z0 + g.d / 2, front = own?.front ?? [x, g.z0 + g.d], m = (v) => Math.round(v) / 1000;
  return { x: m(x), z: m(z), w: m(g.w), d: m(g.d), h: m(g.h), front: { x: m(front[0]), z: m(front[1]) }, out: own?.out ?? [0, 1], pieces: g.pieces.length };
}
