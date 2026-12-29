import { toPlan } from "./frame.js";
import { onFace, pieceBasis, placingLimits, type Look } from "./skins.js";
import type { Block } from "./studio.js";

// A pattern of its own (`Look`) lies in the piece's plan, measured from the middle of the world, with one offset for all sides. So a
// piece that is moved takes it along by that offset. A floor and a path carry what lies on top, a straight wall what is on its front,
// and a room only its height: its four walls would each need another one. A wall traced by hand is measured along itself already.

const lengthwise = (b: Block) => b.w >= b.d;
/** The way the side faces whose pattern goes along. */
const shows = (b: Block): [number, number, number] => (b.type === "floor" ? [0, 1, 0] : lengthwise(b) ? [0, 0, 1] : [1, 0, 0]);
const within = (n: number) => n >= placingLimits.x[0] && n <= placingLimits.x[1];

function put(b: Block, x: number, y: number) {
  const { x: _x, y: _y, ...rest } = b.look!;
  b.look = { ...rest, ...(x ? { x } : {}), ...(y ? { y } : {}) };
}

/** Takes the pattern of a moved piece along, in millimetres. `b` is this caller's own copy. */
export function carryLook(b: Block, dx: number, dy: number, dz: number) {
  if (!b.look) return;
  const { x = 0, y = 0 } = b.look;
  let [right, up] = [0, dy];
  if (b.type === "floor") [right, up] = [dx, -dz];
  else if (b.type === "wall" && !b.sketch) right = lengthwise(b) ? dx : -dz;
  // Nothing is refused for a pattern that got too far: there it stays where it lies in the world.
  if ((right || up) && within(x + right) && within(y + up)) put(b, x + right, y + up);
}

const alike = (a: Block, b: Block) => {
  const same = (k: keyof Look) => a.look![k] === b.look![k];
  return a.type === b.type && !a.sketch && !b.sketch && !!a.look && !!b.look && same("pattern") && same("joint") && same("turn") && same("scale") &&
    a.tint === b.tint && a.finish === b.finish && (a.frame?.angle ?? 0) === (b.frame?.angle ?? 0);
};
const touch = 20;
const place = (b: Block, x: number, z: number) => { const p = toPlan(b.frame, x, z); return [p.x, p.z] as const; };
const ends = (b: Block) => (lengthwise(b) ? [place(b, b.x, b.z + b.d / 2), place(b, b.x + b.w, b.z + b.d / 2)] : [place(b, b.x + b.w / 2, b.z), place(b, b.x + b.w / 2, b.z + b.d)]);
function meet(a: Block, b: Block) {
  if (a.type === "wall") return lengthwise(a) === lengthwise(b) && ends(a).some((p) => ends(b).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= touch));
  if (a.type !== "floor" || Math.abs(a.y + a.h - b.y - b.h) > touch) return false;
  // Both lie the same way, so in the plan of one the other is a rectangle too.
  const [x, z] = place(b, b.x, b.z), p = toPlan(a.frame, x, z, true);
  return p.x <= a.x + a.w + touch && a.x <= p.x + b.w + touch && p.z <= a.z + a.d + touch && a.z <= p.z + b.d + touch;
}
/** Moved up to a piece with the same pattern, it goes on from that one. `moved`: what came along and isn't there to go on from. */
export function runOn(blocks: Block[], index: number, moved: { has(i: number): boolean }) {
  const b = blocks[index]!;
  if (!b.look || b.sketch) return;
  const o = blocks.find((p, i) => !moved.has(i) && alike(p, b) && meet(p, b));
  if (!o) return;
  const face = pieceBasis(shows(b)), [x, z] = place(b, b.x, b.z);
  const at = (p: Block) => { const q = toPlan(p.frame, x, z, true); return onFace(face, [q.x, 0, q.z]); };
  const mine = at(b), theirs = at(o), right = Math.round(mine[0] - theirs[0] + (o.look!.x ?? 0)), up = Math.round(mine[1] - theirs[1] + (o.look!.y ?? 0));
  if (within(right) && within(up)) put(b, right, up);
}
