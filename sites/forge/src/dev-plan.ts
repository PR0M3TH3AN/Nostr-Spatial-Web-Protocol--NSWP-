/**
 * Where everything in the dev world stands (dev-world.ts), as sums and nothing drawn: a round floor, five halls going out
 * from its front half, and who may stand where. A hall runs along its own -Z from its mouth, as the kit's do.
 */
export const HALLS = 5;
/** Each hall is turned this much from the next: their mouths, 5.5 m wide, stand side by side. */
export const STEP = Math.PI / 5;
/** From the middle of the floor to each mouth. */
export const RADIUS = 8.6;
/** The floor one walks on, and the wall behind it: round, and drawn out this much at the back. */
export const FLOOR = 8.3, BACK = 9.1, DEEP = 3.2;
/** Where one arrives: far enough back that all five names are in one eye's view in a headset, without turning. */
export const ENTRY = 10.5;
/**
 * How much one sees from top to bottom, in degrees: more on an upright screen. A phone's view is so narrow that a hall's
 * first doors stood out of it on both sides, and one with two doors looked empty.
 */
export const viewFor = (width: number, height: number) => (width < height ? 96 : 70);
export const onEntrance = (x: number, z: number) => (z > 0 && z < DEEP ? Math.abs(x) : Math.hypot(x, z > 0 ? z - DEEP : z)) <= FLOOR;
/** The kit's own measures of a hall (door-hall.ts): the first row, the next one, a door's place out from the middle. */
export const FIRST = 3, SPACING = 2.5, SIDE = 2.2, HALF = 2.05;

export interface Doored { id: string; hall: string }

export const turnOf = (hall: number) => (hall - (HALLS - 1) / 2) * STEP;
/** How far along a hall its floor's last row ends. */
export const endOf = (doors: number) => FIRST + (Math.max(1, Math.ceil(doors / 2)) - 1) * SPACING + SPACING / 2;

/** (x, z) in the world as (out from the hall's middle, along its own z: negative inside). */
export function inHall(hall: number, x: number, z: number): [number, number] {
  const a = turnOf(hall), dx = x - Math.sin(a) * RADIUS, dz = z + Math.cos(a) * RADIUS;
  return [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];
}
export function fromHall(hall: number, x: number, z: number): [number, number] {
  const a = turnOf(hall);
  return [Math.sin(a) * RADIUS + x * Math.cos(a) - z * Math.sin(a), -Math.cos(a) * RADIUS + x * Math.sin(a) + z * Math.cos(a)];
}

/** A sign says all it has to within `FULL` meters along the hall (the two nearest pairs, from the mouth), its name alone within `NAME`. */
export const FULL = 6.8, NAME = 9.25, LOWER = 0.2;
/** 2: the name and its line. 1: the name. 0: nothing, where signs would stand on one another. Kept a little past its edge. */
export function signLevel(far: number, was: 0 | 1 | 2): 0 | 1 | 2 {
  const past = (edge: number, level: number) => far <= edge + (was >= level ? 0.15 : 0);
  return past(FULL, 2) ? 2 : past(NAME, 1) ? 1 : 0;
}

/** Along a hall's floor, from a little before its mouth to its end. */
export function onHallFloor(hall: number, doors: number, x: number, z: number) {
  const [out, along] = inHall(hall, x, z);
  return Math.abs(out) < HALF && along <= FIRST && along >= -(endOf(doors) + 0.6);
}

/** The hall somebody stands in or before, kept until they are well out of it, so a step back and forth changes nothing. */
export function hallAt(x: number, z: number, was: number): number {
  const near = (hall: number, before: number, out: number) => {
    const [dx, along] = inHall(hall, x, z);
    return along < before && Math.abs(dx) < out ? Math.abs(dx) : Infinity;
  };
  if (was >= 0 && near(was, 4.4, 3.6) < Infinity) return was;
  let at = -1, best = Infinity;
  for (let i = 0; i < HALLS; i++) {
    const far = near(i, 2.6, 2.75);
    if (far < best) { best = far; at = i; }
  }
  return at;
}

/**
 * How many doors each hall may have standing, first rows first, never more than `most` together. The hall one is in has
 * all of its own; what is left goes a row at a time to the others, those in the middle first.
 */
export function shares(counts: readonly number[], most: number, active: number): number[] {
  const out = counts.map(() => 0);
  let left = most;
  if (active >= 0) left -= out[active] = Math.min(counts[active]!, most);
  const middle = (counts.length - 1) / 2;
  const order = counts.map((_, i) => i).filter((i) => i !== active).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  for (let gave = true; gave; ) {
    gave = false;
    for (const i of order) {
      const row = Math.min(2, counts[i]! - out[i]!);
      if (row <= 0 || row > left) continue;
      out[i]! += row;
      left -= row;
      gave = true;
    }
  }
  return out;
}

/** Where one stands having come back through a door: beside it, facing the longer part of its hall. Metres and degrees. */
export function atDoor(hall: number, index: number, doors: number) {
  const row = Math.floor(index / 2), side = index % 2 ? 1 : -1, deep = Math.ceil(doors / 2) - 1 - row >= row + 1;
  const [x, z] = fromHall(hall, side * 0.6, -(FIRST + row * SPACING) + (deep ? 0.5 : -0.5));
  const yaw = (-turnOf(hall) * 180) / Math.PI + (deep ? 0 : 180);
  return { position: [x, 0, z] as [number, number, number], yaw: ((yaw % 360) + 360) % 360 };
}
