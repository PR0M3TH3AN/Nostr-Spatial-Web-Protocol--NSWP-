import { chrFitSkin, type ChrFigure } from "./character-skin.js";
import { chrPropose, chrFit } from "./character-rig.js";
import { decodeDraft, limit as chrPartLimit, type Model } from "./studio-model.js";
import {
  chrManners,
  chrMotion,
  chrPoint,
  type ChrPoint,
  type ChrMotion,
  type ChrRig,
  type ChrBlock,
} from "../../../packages/sdk/src/characters/index.js";

export const chrGestures = { wave: "Wave", bow: "Bow", wag: "Wag", nod: "Nod", hop: "Hop" };
export const chrTimes = { near: "When somebody comes near", press: "When I press it", often: "Now and then" };
export type ChrGesture = keyof typeof chrGestures;
export type ChrWhen = keyof typeof chrTimes;
export type ChrDraft = {
  figure?: ChrFigure;
  gesture?: ChrGesture;
  when?: ChrWhen;
  hand?: number;
  size?: number;
  tempo?: number;
  example?: string;
  model: Model;
  scale: number;
  rig: ChrRig;
  motion: ChrMotion;
  pins: Record<string, ChrPoint>;
  labels: Record<number, string>;
};
export type ChrCommand =
  | { do: "gesture"; name: ChrGesture; hand?: number; size?: number; tempo?: number }
  | { do: "when"; trigger: ChrWhen }
  | { do: "propose" }
  | { do: "model"; model: Model }
  | { do: "move"; bone: string; at: ChrPoint; mirror: boolean }
  | { do: "hang"; part: number; bone: string }
  | { do: "manner"; name: keyof typeof chrManners }
  | { do: "dial"; name: keyof ChrMotion["dials"]; value: number }
  | { do: "add"; block: ChrBlock }
  | { do: "change"; index: number; block: ChrBlock }
  | { do: "remove"; index: number }
  | { do: "try"; moments: number[] };
export type ChrPreview = (
  draft: ChrDraft,
  moments: number[],
) => {
  pictures: string[];
  balanceMm: number | null;
  slipMm: number;
  reachMm: number | null;
  supportFraction: number;
  cost: { basis: string; ms: number; triangles: number; draws: number; textureSlots: number };
};
function chrFields(v: unknown, fields: string) {
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.getPrototypeOf(v) !== Object.prototype ||
    Object.keys(v).some((k) => !fields.split(" ").includes(k))
  )
    throw Error("Use only these fields — " + fields + ".");
}
function chrNumber(v: number, lo: number, hi: number) {
  if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Use a number from " + lo + " to " + hi + ".");
  return v;
}
function chrPosition(p: ChrPoint) {
  chrFields(p, "x y z");
  return chrPoint(chrNumber(p.x, -4, 4), chrNumber(p.y, -4, 4), chrNumber(p.z, -4, 4));
}
function chrIndex(r: ChrRig, name: string) {
  const i = r.bones.findIndex((b) => b.name === name);
  if (i < 0) throw Error("Choose a bone from " + r.bones.map((v) => v.name).join(", ") + ".");
  return i;
}
function chrCheckBlock(r: ChrRig, b: ChrBlock) {
  chrFields(b, "kind bone strength tempo phase when axis point");
  const i = chrIndex(r, b.bone);
  if (!["always", "moving", "still", "greeting"].includes(b.when) || !["x", "y", "z"].includes(b.axis))
    throw Error("Choose always, moving, greeting or still and an axis x, y or z.");
  chrNumber(b.strength, 0, 1);
  chrNumber(b.tempo, 0.1, 6);
  chrNumber(b.phase, 0, 1);
  if (b.kind !== "hold" && b.point !== undefined) throw Error("Only Hold takes a point.");
  switch (b.kind) {
    case "hold":
      chrPosition(b.point!);
    // fall through
    case "reach":
      if (!r.arms.some((a) => i === a.first + 2)) throw Error("Choose a hand for this movement.");
      break;
    case "look":
      if (i !== 2) throw Error("Choose head to look.");
      break;
    case "bounce":
      if (i > 3 && !r.legs.some((l) => l.first + 2 === i)) throw Error("Choose a body part or a foot in the air.");
      break;
    case "follow":
      if (i === 0 || i > 3) throw Error("Follow with the chest, head or tail.");
      break;
    case "noise":
    case "swing":
      if (i >= 4 && !r.arms.some((a) => (i === a.first && b.axis !== "y") || (i === a.first + 1 && b.axis === "z")))
        throw Error("Swing a shoulder on x or z, an elbow on z, the body, head or tail.");
      break;
    default:
      throw Error("Choose swing, bounce, follow, look, reach, hold or noise.");
  }
  if (i === 3 && !Object.values(r.parts).includes(3)) throw Error("Hang a part on the tail first.");
}
function chrRead(model: Model) {
  if (!model || !Array.isArray(model.parts) || model.parts.length > chrPartLimit)
    throw Error("Choose a Studio model with 1 to " + chrPartLimit + " parts.");
  const read = decodeDraft(JSON.stringify(model));
  // A character is drawn from the plain shapes, and is saved in a form that knows no others.
  if (read.version === 2) throw Error("Characters take models of plain shapes for now, without full meshes, moving parts or own materials.");
  return read;
}
export function chrDraft(model: Model, scale = 1): ChrDraft {
  chrNumber(scale, 0.25, 4);
  const checked = chrRead(model);
  return {
    model: checked,
    scale,
    rig: chrPropose(checked, scale),
    motion: chrMotion(),
    pins: {},
    labels: Object.fromEntries(checked.parts.map((p) => [p.id, p.name])),
  };
}
// Refit dimensions after modelling. Identity belongs to a part, never its list
// position, label or shape. A lost chain must be resolved before applying.
function chrRefit(d: ChrDraft, model: Model) {
  const old = d.rig;
  // Retain the first fitting names as hints. A cosmetic rename must not
  // remove a limb or move every part into the new label's group.
  const fitted = { ...model, parts: model.parts.map((p) => ({ ...p, name: d.labels[p.id] ?? p.name })) };
  const rig = chrPropose(fitted, d.scale);
  d.labels = Object.fromEntries(fitted.parts.map((p) => [p.id, p.name]));
  for (const p of model.parts) {
    const i = old.parts[p.id];
    if (i !== undefined) rig.parts[p.id] = chrIndex(rig, old.bones[i].name);
  }
  for (const [name, p] of Object.entries(d.pins)) rig.bones[chrIndex(rig, name)].rest = p;
  for (const block of d.motion.blocks) chrCheckBlock(rig, block);
  chrFit(rig, fitted, d.scale);
  d.rig = rig;
  d.model = model;
}
// Presets are ordinary editable blocks. Only replace the greeting on this
// character. Its walk, breathing and other continuous layers keep playing.
function chrGesture(d: ChrDraft, a: Extract<ChrCommand, { do: "gesture" }>) {
  chrFields(a, "do name hand size tempo");
  if (typeof a.name !== "string" || !Object.hasOwn(chrGestures, a.name)) throw Error("Choose wave, bow, wag, nod or hop.");
  const hand = a.hand ?? 0;
  if (hand !== 0 && hand !== 1) throw Error("Choose hand 0 or 1.");
  const size = chrNumber(a.size ?? 1, 0.5, 1.5),
    tempo = chrNumber(a.tempo ?? 1, 0.5, 2);
  d.motion.blocks = d.motion.blocks.filter(
    (b) => b.when !== "greeting" && !(a.name === "wag" && b.bone === "tail" && b.kind === "swing"),
  );
  const swing = (bone: string, axis: ChrBlock["axis"], strength: number, rate: number, kind: ChrBlock["kind"] = "swing") =>
    chrApply(d, {
      do: "add",
      block: { kind, bone, axis, strength: Math.min(1, strength * size), tempo: rate * tempo, phase: 0, when: "greeting" },
    });
  switch (a.name) {
    case "wave": {
      const arm = d.rig.arms[hand];
      if (!arm) throw Error("Choose an arm with a hand, or try Nod.");
      const p = d.rig.bones[arm.first].rest,
        l = arm.upper + arm.lower;
      chrApply(d, {
        do: "add",
        block: {
          kind: "hold",
          bone: "hand" + hand,
          axis: "x",
          point: { x: p.x + (hand ? 1 : -1) * 0.52 * l, y: p.y + 0.48 * l, z: p.z + 0.38 * l },
          strength: 1,
          phase: 0,
          tempo,
          when: "greeting",
        },
      });
      swing("elbow" + hand, "z", 0.48, 2);
      break;
    }
    case "bow":
      swing("chest", "x", 0.47, 0.35);
      swing("head", "x", 0.34, 0.35);
      break;
    case "wag":
      swing("tail", "y", 0.65, 2);
      break;
    case "nod":
      swing("head", "x", 0.26, 1.35);
      break;
    case "hop":
      swing("pelvis", "y", 0.6, 1, "bounce");
      break;
  }
  d.gesture = a.name;
  d.hand = hand;
  d.size = size;
  d.tempo = tempo;
  d.when ??= "near";
}
function chrApply(d: ChrDraft, a: ChrCommand) {
  const r = d.rig;
  if (d.figure && (a?.do === "hang" || a?.do === "model" || a?.do === "propose"))
    throw Error("Use Joints for this surface. Choose a Studio parts model to change its shape.");
  switch (a?.do) {
    case "gesture":
      chrGesture(d, a);
      break;
    case "when":
      chrFields(a, "do trigger");
      if (!d.gesture) throw Error("Choose a movement first.");
      if (typeof a.trigger !== "string" || !Object.hasOwn(chrTimes, a.trigger)) throw Error("Choose near, press or often.");
      d.when = a.trigger;
      break;
    case "model":
      chrFields(a, "do model");
      chrRefit(d, chrRead(a.model));
      delete d.example;
      break;
    case "propose":
      chrFields(a, "do");
      chrRefit(d, d.model);
      break;
    case "move": {
      chrFields(a, "do bone at mirror");
      const b = r.bones[chrIndex(r, a.bone)],
        p = chrPosition(a.at);
      if (typeof a.mirror !== "boolean") throw Error("Set mirror to true or false.");
      b.rest = d.pins[b.name] = p;
      if (a.mirror) {
        if (b.mirror === undefined) throw Error("Choose a paired joint or turn off mirror.");
        const other = r.bones[b.mirror];
        other.rest = d.pins[other.name] = chrPoint(-p.x, p.y, p.z);
      }
      if (d.figure) chrFitSkin(r, d.figure);
      else chrFit(r, d.model, d.scale);
      break;
    }
    case "hang":
      chrFields(a, "do part bone");
      if (!Number.isSafeInteger(a.part) || !Object.hasOwn(r.parts, a.part)) throw Error("Choose a part in this model.");
      r.parts[a.part] = chrIndex(r, a.bone);
      chrFit(r, d.model, d.scale);
      break;
    case "manner":
      chrFields(a, "do name");
      if (typeof a.name !== "string" || !Object.hasOwn(chrManners, a.name))
        throw Error("Choose plain, careful, hurried or sneaking.");
      d.motion.dials = { ...chrManners[a.name] };
      break;
    case "dial": {
      chrFields(a, "do name value");
      if (
        typeof a.name !== "string" ||
        (!Object.hasOwn(chrManners.plain, a.name) && !["pace", "weight", "limp"].includes(a.name))
      )
        throw Error("Choose pace, weight, limp, rate, lift, ground, sway or arms.");
      const [lo, hi] =
        a.name === "pace"
          ? [0.35, 1.5]
          : a.name === "weight" || a.name === "limp"
            ? [0, 1]
            : a.name === "rate"
              ? [0.5, 2]
              : a.name === "ground"
                ? [-0.2, 0.2]
                : [0, 3];
      d.motion.dials[a.name] = chrNumber(a.value, lo, hi);
      break;
    }
    case "change":
    case "add": {
      chrFields(a, a.do === "change" ? "do index block" : "do block");
      chrCheckBlock(r, a.block);
      const index = a.do === "change" ? a.index : d.motion.blocks.length;
      if (a.do === "change") {
        if (!Number.isInteger(index) || !d.motion.blocks[index])
          throw Error("Choose an existing movement block, starting at 0.");
        d.motion.blocks.splice(index, 1);
      }
      if (
        (a.block.kind === "hold" || a.block.kind === "reach" || a.block.kind === "look") &&
        d.motion.blocks.some(
          (b) =>
            b.bone === a.block.bone &&
            (b.kind === "hold" || b.kind === "reach" || b.kind === "look") &&
            (a.block.when === "always" || b.when === "always" || b.when === a.block.when),
        )
      )
        throw Error("Choose another hand or time, or remove the previous target.");
      if (d.motion.blocks.length >= 16) throw Error("Remove a block before adding another. Use up to 16.");
      d.motion.blocks.splice(index, 0, structuredClone(a.block));
      break;
    }
    case "remove":
      chrFields(a, "do index");
      if (!Number.isInteger(a.index) || !d.motion.blocks[a.index])
        throw Error("Choose an existing movement block, starting at 0.");
      d.motion.blocks.splice(a.index, 1);
      break;
    default:
      throw Error("Choose model, propose, move, hang, manner, dial, add, change, remove or try.");
  }
}

export class ChrStudio {
  private history: ChrDraft[] = [];
  constructor(
    public current: ChrDraft,
    private preview?: ChrPreview,
  ) {}
  undo() {
    const d = this.history.pop();
    if (!d) return false;
    this.current = d;
    return true;
  }
  // Submit one press or all steps of one job. Workshop owns author, job id
  // and conflict checks outside this isolated, synchronous edit.
  run(steps: readonly ChrCommand[], dry = false) {
    let step = 0;
    try {
      if (!Array.isArray(steps) || !steps.length || steps.length > 64) throw Error("Give 1 to 64 steps together.");
      const { figure, ...editable } = this.current;
      const d: ChrDraft = structuredClone(editable);
      if (figure) d.figure = figure;
      let preview: ReturnType<ChrPreview> | undefined;
      for (const a of steps) {
        if (a?.do === "try") {
          chrFields(a, "do moments");
          if (step !== steps.length - 1 || !Array.isArray(a.moments) || !a.moments.length || a.moments.length > 8)
            throw Error("End with one preview of 1 to 8 moments in a stride.");
          for (const n of a.moments) chrNumber(n, 0, 1);
          if (!this.preview) throw Error("Open the character stage to take pictures.");
          preview = this.preview(d, a.moments);
        } else chrApply(d, a);
        step++;
      }
      if (!dry && steps.some((a) => a.do !== "try")) {
        if (this.history.length === 32) this.history.shift();
        this.history.push(this.current);
        this.current = d;
      }
      return { ok: true as const, try: dry, rig: structuredClone(d.rig), motion: structuredClone(d.motion), preview };
    } catch (e) {
      return { ok: false as const, step, error: e instanceof Error ? e.message : "Check this step.", nothingChanged: true };
    }
  }
}
