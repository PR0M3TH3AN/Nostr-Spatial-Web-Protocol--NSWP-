import type { Model, Part } from "./studio-model.js";
import { chrChain, chrMeasure, chrPoint, type ChrPoint, type ChrRig } from "../../../packages/sdk/src/characters/index.js";

const chrBottom = (p: Part) => p.y - p.height / 2;
const chrTop = (p: Part) => p.y + p.height / 2;
const chrVolume = (p: Part) => p.width * p.height * p.depth;
const chrNamed = (p: Part, re: RegExp) => re.test(p.name.toLowerCase());
function chrNearest(parts: Part[], p: Part) {
  const gap = (q: Part) => Math.hypot(q.x - p.x, q.z - p.z);
  return parts.slice().sort((a, b) => gap(a) - gap(b))[0] as Part | undefined;
}

// Match across the midline, then front to back. A row always has the right
// limb first. Do not turn a single pedestal into a pair of legs.
function chrPairs(parts: Part[], center: number, tolerance: number) {
  const pairs: Part[] = [];
  for (const a of parts.filter((p) => p.x < center).sort((a, b) => b.z - a.z)) {
    const b = chrNearest(
      parts.filter((q) => q.x > center && !pairs.includes(q)),
      { ...a, x: 2 * center - a.x },
    );
    if (b && Math.hypot(a.x + b.x - 2 * center, a.z - b.z, a.y - b.y, a.height - b.height, a.width - b.width) <= tolerance)
      pairs.push(a, b);
    if (pairs.length === 8) break;
  }
  return pairs;
}
export function chrPropose(model: Model, scale: number): ChrRig {
  const parts = model.parts,
    unit = scale / 1000;
  const bottom = Math.min(...parts.map(chrBottom)),
    top = Math.max(...parts.map(chrTop)),
    height = top - bottom;
  const largest = (re: RegExp) => parts.filter((p) => chrNamed(p, re)).sort((a, b) => chrVolume(b) - chrVolume(a))[0];
  const { x: center, body } = chrOrigin(model);
  const at = (x: number, y: number, z: number) => chrPoint((x - center) * unit, (y - bottom) * unit, z * unit);
  const tol = Math.max(6, height * 0.08);
  const named = parts.filter((p) => chrNamed(p, /\b(foot|paw|hoof|boot|shoe)\b/));
  // Toe caps often sit just above another part. Use only the lowest
  // support under each column, even if all the labels are missing.
  const contacts: Part[] = [];
  for (const p of parts.slice().sort((a, b) => chrBottom(a) - chrBottom(b))) {
    if (chrBottom(p) - bottom > Math.max(2, height * 0.007) || p.height >= height * 0.6) continue;
    if (
      !contacts.some((q) => Math.abs(q.x - p.x) < (q.width + p.width) / 3 && Math.abs(q.z - p.z) < (q.depth + p.depth) / 3)
    )
      contacts.push(p);
  }
  const feet = chrPairs(named.length ? named : contacts, center, tol);
  const heads = largest(/\b(head|face|skull)\b/);
  const tail = largest(/\btail\b/);
  const upper = parts.filter((p) => chrNamed(p, /\b(thigh|upper leg)\b/));
  const lower = parts.filter((p) => chrNamed(p, /\b(shin|lower leg|calf)\b/));
  const sleeves = parts.filter((p) => chrNamed(p, /\b(upper arm|sleeve|shoulder)\b/));
  const tall = (p: Part) => p.height > p.width && p.height > height * 0.09;
  const guessedArms =
    feet.length === 2
      ? parts.filter((p) => tall(p) && Math.abs(p.x - center) > body.width * 0.45 && p.y > body.y - height * 0.06)
      : [];
  const arms = chrPairs(sleeves.length ? sleeves : guessedArms, center, tol).slice(0, 2);
  const hipY = upper.length ? Math.max(...upper.map(chrTop)) : feet.length ? bottom + height * 0.48 : body.y;
  const rig: ChrRig = { bones: [], legs: [], arms: [], parts: {}, notes: [], confidence: 1 };
  const bone = (name: string, parent: number, rest: ChrPoint, limit = Math.PI / 3) =>
    rig.bones.push({ name, parent, rest, limit });
  bone("pelvis", -1, at(center, hipY, 0));
  bone("chest", 0, at(center, body.y, body.z));
  bone("head", 1, heads ? at(heads.x, heads.y, heads.z) : at(center, bottom + 0.84 * height, 0), (80 * Math.PI) / 180);
  bone("tail", 0, tail ? at(tail.x, tail.y, tail.z + tail.depth * 0.4) : at(center, body.y, body.z - body.depth / 2));
  function doubt(reason: string, by: number) {
    rig.notes.push(reason);
    rig.confidence -= by;
  }
  if (!heads) doubt("Check the head point.", 0.15);
  if (!feet.length) doubt("No paired feet. Try hovering or mark matching feet.", 0.25);
  if (named.length !== feet.length) doubt("Check the matching feet and their names.", 0.25);
  if (feet.length && (upper.length !== feet.length || lower.length !== feet.length)) doubt("Check the guessed knees.", 0.25);
  if (!sleeves.length && arms.length) doubt("Check the shoulders and hands.", 0.15);
  if (feet.length > 4) doubt("Check the spread of the knees.", 0.15);
  for (const foot of feet) {
    const sign = Math.sign(foot.x - center);
    const column = parts
      .filter(
        (p) =>
          p !== foot &&
          tall(p) &&
          p.y > foot.y &&
          p.y < body.y &&
          Math.abs(p.x - foot.x) < foot.width * 0.5 &&
          Math.abs(p.z - foot.z) < foot.depth * 0.6,
      )
      .sort((a, b) => a.y - b.y);
    const available = (p: Part) => !(p.id in rig.parts) && Math.sign(p.x - center) === sign;
    const shin = chrNearest(lower.filter(available), foot) ?? column.filter(available)[0];
    const thigh =
      chrNearest(upper.filter(available), foot) ?? column.find((p) => available(p) && p !== shin && p.y > (shin?.y ?? 0));
    const x = shin?.x ?? foot.x,
      z = shin?.z ?? foot.z;
    const hy = thigh ? chrTop(thigh) : hipY;
    const kneeY = shin && shin !== foot ? chrTop(shin) : (hy + foot.y) / 2;
    const rear = feet.length === 4 && rig.legs.length >= 2;
    const wide = feet.length > 4;
    const first = chrChain(
      rig,
      false,
      at(thigh?.x ?? x, hy, thigh?.z ?? z),
      at(x, kneeY, z),
      at(foot.x, foot.y, foot.z),
      wide ? chrPoint(sign, 1, 0) : chrPoint(0, 0, feet.length === 4 && !rear ? -1 : 1),
      (foot.height * unit) / 2,
      (Math.max(foot.depth, foot.width) * unit) / 2 + 0.006,
    );
    if (thigh) rig.parts[thigh.id] = first;
    if (shin) rig.parts[shin.id] = first + 1;
    rig.parts[foot.id] = first + 2;
  }
  for (const sleeve of arms) {
    const side = parts.filter((p) => (p.x - center) * (sleeve.x - center) > 0);
    const forearm =
      chrNearest(
        side.filter((p) => chrNamed(p, /\b(forearm|lower arm)\b/)),
        sleeve,
      ) ?? side.find((p) => p.y < sleeve.y && Math.abs(p.x - sleeve.x) < sleeve.width * 0.4 && tall(p));
    const hand = chrNearest(
      side.filter((p) => chrNamed(p, /\b(palm|hand|mitten)\b/)),
      sleeve,
    );
    const end = hand ?? forearm;
    if (!end) {
      doubt("Mark the hands to enable reaching.", 0.15);
      continue;
    }
    const first = chrChain(
      rig,
      true,
      at(sleeve.x, chrTop(sleeve), sleeve.z),
      at(sleeve.x, chrBottom(sleeve), sleeve.z),
      at(end.x, hand ? hand.y : chrBottom(end), end.z),
      chrPoint(Math.sign(sleeve.x - center) * 0.55, -1, -0.55),
    );
    rig.parts[sleeve.id] = first;
    if (forearm) rig.parts[forearm.id] = first + 1;
    if (hand) rig.parts[hand.id] = first + 2;
  }
  for (const p of parts) {
    if (p.id in rig.parts) continue;
    let index = 1;
    if (chrNamed(p, /\btail\b/)) index = 3;
    else if (chrNamed(p, /\b(pelvis|belt|hip|buckle)\b/)) index = 0;
    else if (chrNamed(p, /\b(body|chest|coat|bib|pearl|tag|collar|torso)\b/)) index = 1;
    else if (
      chrNamed(p, /\b(head|eye|eyes|hat|cap|ear|muzzle|brow|nose|hair|cheek|mouth|beard|visor|chin|face|crown)\b/) ||
      (heads &&
        p.y >= chrBottom(heads) &&
        Math.abs(p.z - heads.z) < heads.depth / 2 &&
        Math.abs(p.x - heads.x) < heads.width / 2)
    )
      index = 2;
    else if ((p.y <= hipY && feet.length) || chrNamed(p, /\b(cuff|wrist|elbow|glove)\b/)) {
      let best = Infinity;
      for (let i = 4; i < rig.bones.length; i++) {
        const q = rig.bones[i].rest,
          point = at(p.x, p.y, p.z);
        const d = Math.hypot(q.x - point.x, q.y - point.y, q.z - point.z);
        if (d < best) {
          index = i;
          best = d;
        }
      }
    }
    rig.parts[p.id] = index;
  }
  rig.confidence = Math.max(0, Math.round(100 * rig.confidence));
  chrFit(rig, model, scale);
  return rig;
}

export function chrOrigin(model: Model) {
  const parts = model.parts;
  const biggest = (ps: Part[]) => ps.slice().sort((a, b) => chrVolume(b) - chrVolume(a))[0];
  const body = biggest(parts.filter((p) => chrNamed(p, /\b(chest|body|torso|coat)\b/))) ?? biggest(parts);
  return { x: body.x, y: Math.min(...parts.map(chrBottom)), body };
}

// A moved ankle changes the lever from the sole to its pivot. Fit it again
// from the parts on that foot so a correction cannot raise the shoe.
export function chrFit(rig: ChrRig, model: Model, scale: number) {
  chrMeasure(rig);
  const origin = chrOrigin(model),
    unit = scale / 1000;
  for (const leg of rig.legs) {
    const index = leg.first + 2;
    const ankle = rig.bones[index].rest;
    const parts = model.parts.filter((p) => rig.parts[p.id] === index);
    if (!parts.length) throw Error("Hang a sole on " + rig.bones[index].name + " first.");
    const sole = parts.reduce((lowest, p) => (chrBottom(p) < chrBottom(lowest) ? p : lowest));
    leg.sole = ankle.y - (chrBottom(sole) - origin.y) * unit;
    if (leg.sole < 0) throw Error("Place the ankle above the bottom of the foot.");
    const offset = sole.z * unit - ankle.z;
    const radius = (sole.depth * unit) / 2;
    leg.heel = offset - radius;
    leg.toe = offset + radius;
    leg.halfDepth =
      (Math.max(sole.depth, sole.width) * unit) / 2 +
      0.006 +
      Math.hypot(ankle.x - (sole.x - origin.x) * unit, ankle.z - sole.z * unit);
  }
}
