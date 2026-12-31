// X10 only. Keep v17's map, levels, wire format and validators untouched.
import { figuresOf, fitsTurn, freshHex, knownBuild, rateOf, type RunHead } from "./room-costs-body.js";
import type { CostTurn } from "./room-costs-plan.js";

export type EnginePath = "angle-gles" | "angle-vulkan";
export type EngineHead = Pick<RunHead, "run" | "ran" | "session" | "hz" | "hzSource" | "lamps"> &
  { build: string; backendPath: EnginePath };
// The two narrower centers are local trials only. Keep the v18 order and limits.
export type Focus = 6 | 7;
export const levels = [0,3,4,5,0,5,4,3,0,0,0,0,0] as const;
export const choices = {none:"Not at all", little:"A little", much:"Too much"} as const;
export type Blur = keyof typeof choices;
export const copyAt = (i: number) => i === 10 || i === 11;
export const whole = (n: unknown, max: number, min = 0) =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
type Reading = Record<string, unknown>;
function counters(r: Reading) {
  const target = whole(r.targetReturns,39), flush = whole(r.flushBetween,39);
  const depth = whole(r.depthBeforeBreak,39), split = whole(r.splitPictures,39);
  if (r.pictures === 39 && target !== null && flush !== null && depth !== null && split !== null &&
      Math.max(target,flush,depth) <= split && split <= target + flush)
    return {pictures:39, targetReturns:target, flushBetween:flush, depthBeforeBreak:depth, splitPictures:split};
  return {pictures:null, targetReturns:null, flushBetween:null, depthBeforeBreak:null, splitPictures:null};
}

// What the driver can report while the picture still got the asked strength (BitBrowser's docs/gpu-time.md, foveationWhy).
// These it can't: an eye's points or the least detail failed, a point left at full detail, it holds nothing or can't say,
// the GL doesn't offer it, or it never reached the picture.
const untaken = 64 | 128 | 256 | 512 | 1024 | 16384 | 32768;
/** Preserve a negative answer without crediting the previous strength or exposing a saved preference. */
export function engineStep(i: number, reply: Reading, turn: CostTurn<string>, requested: boolean, local?: 5 | Focus) {
  const r: Reading = requested ? reply : {}, level = local ?? levels[i]!, copyTrial = local === undefined && copyAt(i);
  const limit = local === undefined ? 5 : 7;
  const width = whole(r.width,8192,1), height = whole(r.height,8192,1);
  const drawing = {
    foveation: !requested ? null : r.foveation === "refused" ? "refused" : whole(r.foveation,limit),
    foveationDriver: whole(r.foveationDriver,limit), foveationWhy: whole(r.foveationWhy,65535),
    foveationTest: whole(r.foveationTest,100), pointTest: whole(r.pointTest,400,1),
  };
  // A step without its numbers isn't confirmed: it would hold back the two or three around it.
  const counted = requested && fitsTurn(turn) ? [...figuresOf(turn,true), whole(r.interrupted,60000)] as const : null;
  const accepted = counted !== null && r.copyTrial === copyTrial && drawing.foveation === level &&
    (level ? drawing.foveationDriver === level && drawing.foveationWhy !== null && (drawing.foveationWhy & untaken) === 0 :
      (r.foveationDriver === null || r.foveationDriver === 0) && (r.foveationWhy === null || r.foveationWhy === 0));
  return {
    level, copyTrial, accepted,
    picture: [height === null ? null : width, width === null ? null : height, r.samples===1 || r.samples===2 || r.samples===4 ? r.samples : null,
      r.route==="base" || r.route==="projection" ? r.route : null, r.resolve==="inPlace" || r.resolve==="copy" ? r.resolve : null, null] as const,
    drawing, stale:whole(r.stale,4000),
    counted,
    ...counters(r),
  };
}
export type EngineStep = ReturnType<typeof engineStep>;
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
export function enginePiece(h: EngineHead, first: number, steps: readonly EngineStep[], blur: Blur | null = null) {
  if (!knownBuild(h.build) || !knownBuild(h.run) || bytes(h.ran)>512 ||
      (h.backendPath === "angle-vulkan" ? first !== 9 : ![0,3,6,9,13].includes(first)) ||
      (first === 13 ? !blur || !Object.hasOwn(choices,blur) || steps.length : blur !== null || steps.length !== (first === 9 ? 4 : 3)) ||
      !Array.from(steps).every((s,j) => s && s.level === levels[first+j] && s.copyTrial === copyAt(first+j) &&
        (!s.accepted || s.counted !== null) && bytes(s)<=640)) return;
  const body = {
    v:18, project:"forge", test:"softer-edges", map:"x10-control", synthetic:"__xr" in globalThis,
    nonce:freshHex(), run:h.run, build:h.build, ran:h.ran, session:h.session, load:null, ...rateOf(h),
    lamps:h.lamps, backendPath:h.backendPath, first, steps, blur,
  } as const;
  if (bytes({...body, steps:[]}) <= 1024 && bytes(body) <= 4096) return body;
}
export type EnginePiece = NonNullable<ReturnType<typeof enginePiece>>;
