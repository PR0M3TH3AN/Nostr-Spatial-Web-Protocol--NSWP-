// Part two of the added-load test: does it pay to draw the ground after the solid things that hide it? Two places of
// Bellwater, one where that should save graphics time and one where it should cost some, each measured four times.
// "Drawing order" under Quest tests asks the same by itself, with a third order: the ground, then the far plants.
import type { Material, Mesh, Object3D } from "three";
import { TerrainMesh } from "./visibility.js";

/** Name, x, z and turn. The fires are the speed test's own. The ridge was chosen because ground last was slower there on a laptop. */
export const orderViews = [["fires", 0, 0, -24], ["ridge", -15, -75, 180]] as const;
/** Whether the ground is drawn last. There and back, so a headset that warms up touches both orders alike. */
export const orderSteps = [false, true, true, false] as const;
/** Seconds counted in a step. */
export const orderS = 12;
/** Set before any run on a headset (Performance, 22 December). */
const apartMs = 0.5, apartClock = 5, readings = 8, saves = 1, costs = 0.5;

/** One way to draw: the ground after the solid things near by or not, and then the plants farther off after the ground. */
export type Way = { last: boolean; far?: boolean };
/** "Drawing order": three ways, there and back. Eight counted seconds each, so that both places take about two minutes. */
export const threeWays: readonly Way[] = [{ last: false }, { last: true }, { last: true, far: true }, { last: true, far: true }, { last: true }, { last: false }];
export const waysS = 8;
/** Of those eight seconds: the browser reads the chip once a second, and the first or last reading may fall outside. */
const waysReadings = 6;

/**
 * Solid plants and placed things in their two simpler forms. See-through things keep their order: it shows in the picture. So do
 * things near by, which are drawn before the walls whatever the test asks (studio-instances.ts).
 */
const farPlant = (o: Object3D) => {
  if (o.renderOrder < 0) return false;
  const { detail } = o.userData, material = (o as Mesh).material as Material | Material[] | undefined;
  return (detail === 0 || detail === 1) && !!material && ![material].flat().some((m) => m.transparent);
};
const place = (o: Object3D, last: boolean, far: boolean) => (o instanceof TerrainMesh ? (last ? 1 : 0) : farPlant(o) ? (far ? 2 : 0) : null);
/** three.js sorts solid things by material age before distance, and the ground's material is the oldest. */
export function groundLast(scene: Object3D, last: boolean, far = false) {
  scene.traverse((o) => { const at = place(o, last, far); if (at !== null) o.renderOrder = at; });
}
/** Every piece of ground, and every far plant, is in this order. One that was built since is in today's. */
export function groundIs(scene: Object3D, last: boolean, far = false) {
  let n = 0, all = true;
  scene.traverse((o) => {
    const at = place(o, last, far);
    if (at === null) return;
    if (o instanceof TerrainMesh) n++;
    all &&= o.renderOrder === at;
  });
  return n > 0 && all;
}

export type OrderStep = {
  place: string; last: boolean; far?: boolean; frames: number;
  /** What the middle frame drew. It moves a little with the wearer's head. */
  calls: number; triangles: number;
  gpuMs: number | null; MHz: number | null; busy: number | null;
  /** One-second readings the browser's figures come from. */
  seconds: number | null;
};
/** One step as it is sent: frames, graphics in hundredths of a millisecond, clock in MHz. */
export type Order = [number, number | null, number | null];

const four = (steps: readonly OrderStep[], place: string) => steps.filter((s) => s.place === place);
/** Lowest and highest are at most this many hundredths of the highest apart. */
const within = (n: number[], percent: number) => (Math.max(...n) - Math.min(...n)) * 100 <= percent * Math.max(...n);
/**
 * Only the order may differ, as far as the counts can tell. The place is fixed, but the wearer's head turns freely: the
 * same views in two runs of one build on a Quest (23 December) differed by up to 16% in triangles and 38% in draws. So
 * draws say nothing here, and the triangles may be a tenth apart. `unlike` catches the rest.
 */
const sameScene = (s: readonly OrderStep[]) => within(s.map((x) => x.triangles), 10);
export const alike = (steps: readonly OrderStep[]) => orderViews.every(([place]) => {
  const s = four(steps, place);
  return s.length === orderSteps.length && sameScene(s);
});
const known = (s: OrderStep) => (s.gpuMs !== null && s.seconds !== null && s.seconds >= readings ? s.gpuMs : null);
/** For the report: every step or nothing. */
export function ordersSent(steps: readonly OrderStep[] | null): Order[] | null {
  if (!steps || !alike(steps) || steps.some((s) => s.frames < 20 || s.frames > 500 * orderS)) return null;
  return steps.map((s) => { const ms = known(s); return [s.frames, ms === null ? null : Math.round(ms * 100), s.MHz]; });
}

/** An order's two steps, in hundredths, must agree: a head that turned in one of them could pass for a saving or hide one. */
const unlike = (order: string, a: number, b: number) =>
  (Math.abs(a - b) > apartMs * 100 ? order + " differs from itself by " + (Math.abs(a - b) / 100).toFixed(2) + " ms" : "");
/**
 * Graphics time ground last saves at a place, or why it can't be told. Counted in whole hundredths of a millisecond, as
 * they are sent, so the panel and whoever reads the report meet every limit alike.
 */
function saved(steps: readonly OrderStep[], place: string): number | string {
  const s = four(steps, place), ms = s.map((x) => (x.gpuMs === null ? null : Math.round(x.gpuMs * 100))), clock = s.map((x) => x.MHz);
  if (ms.includes(null)) return "a step has no graphics time";
  const apart = unlike("today's order", ms[0]!, ms[3]!) || unlike("the ground last", ms[1]!, ms[2]!);
  if (apart) return apart;
  if (clock.includes(null)) return "the graphics clock isn't known";
  if (!within(clock as number[], apartClock)) return "the graphics clock changed";
  return s.some((x) => known(x) === null) ? "too few readings" : (ms[0]! + ms[3]! - ms[1]! - ms[2]!) / 200;
}
const words = (ms: number) => Math.abs(ms).toFixed(1) + " ms " + (ms < 0 ? "more" : "less");
/** "Ground drawn last: 1.4 ms less graphics at the fires, 0.2 ms more at the ridge. That is enough to use it." */
export function orderVerdict(steps: readonly OrderStep[] | null) {
  if (!steps) return "Drawing the ground last: not measured, this part was stopped or something changed.";
  if (!alike(steps)) return "Drawing the ground last: no answer, more than the order changed between the steps.";
  const each = orderViews.map(([place]) => [place, saved(steps, place)] as const), unclear = each.filter(([, s]) => typeof s === "string");
  if (unclear.length) return "Drawing the ground last: not clear. " + unclear.map(([place, why]) => "At the " + place + ", " + why).join(". ") + ".";
  const [fires, ridge] = each.map(([, s]) => s as number);
  return "Ground drawn last: " + words(fires) + " graphics at the fires, " + words(ridge) + " at the ridge. " +
    (fires >= saves && ridge > -costs ? "That is enough to use it." : "Not enough to use it: today's order stays.");
}
/** "fires: today 13.1 ms at 545 MHz, 87% busy, 11 readings · ground last 11.7 ms …" */
export const orderLines = (steps: readonly OrderStep[] | null) => (steps ?? []).length ? orderViews.map(([place]) =>
  place + ": " + four(steps!, place).map((s) => (s.last ? "ground last " : "today ") + (s.gpuMs === null ? "graphics time not known" : s.gpuMs.toFixed(1) + " ms") +
    (s.MHz === null ? "" : " at " + s.MHz + " MHz") + (s.busy === null ? "" : ", " + s.busy + "% busy") + (s.seconds === null ? "" : ", " + s.seconds + " readings")).join(" · ")) : [];

// ---- "Drawing order": three ways, at the same two places and by the same limits.
type Saved = { ground: number; far: number };
const hundredths = (s: OrderStep) => Math.round(s.gpuMs! * 100);
/** What each of the two new orders saves at a place, or why it can't be told. */
function savedBoth(steps: readonly OrderStep[], place: string): Saved | string {
  const s = four(steps, place), today = s.filter((x) => !x.last), clock = s.map((x) => x.MHz);
  if (s.some((x) => x.gpuMs === null)) return "a step has no graphics time";
  const pair = (order: string, of: OrderStep[]) => unlike(order, hundredths(of[0]!), hundredths(of[1]!)), last = (far: boolean) => s.filter((x) => x.last && !!x.far === far);
  const apart = pair("today's order", today) || pair("the ground last", last(false)) || pair("the far plants last", last(true));
  if (apart) return apart;
  if (clock.includes(null)) return "the graphics clock isn't known";
  if (!within(clock as number[], apartClock)) return "the graphics clock changed";
  if (s.some((x) => x.seconds === null || x.seconds < waysReadings)) return "too few readings";
  const sum = (of: OrderStep[]) => of.reduce((n, x) => n + hundredths(x), 0);
  const by = (far: boolean) => (sum(today) - sum(last(far))) / 200;
  return { ground: by(false), far: by(true) };
}
/** Nothing but the order may differ between the six steps of a place. */
const alikeWays = (steps: readonly OrderStep[]) => orderViews.every(([place]) => {
  const s = four(steps, place);
  return s.length === threeWays.length && sameScene(s);
});
/** For the report: all twelve steps, or nothing where more than the order changed or no step's graphics were timed. */
export function waysSent(steps: readonly OrderStep[]): Order[] | null {
  if (!alikeWays(steps) || steps.some((s) => s.frames < 20 || s.frames > 500 * waysS)) return null;
  const sent = steps.map((s): Order => [s.frames, s.gpuMs === null || (s.seconds ?? 0) < waysReadings ? null : hundredths(s), s.MHz]);
  return sent.some(([, ms]) => ms !== null) ? sent : null;
}
/** The answer in one line. The far plants after the ground only count where the ground last by itself costs too much at the ridge. */
export function waysVerdict(steps: readonly OrderStep[]) {
  if (!alikeWays(steps)) return "No answer: more than the order changed between the steps.";
  const each = orderViews.map(([place]) => [place, savedBoth(steps, place)] as const), unclear = each.filter(([, s]) => typeof s === "string");
  if (unclear.length) return "Not clear. " + unclear.map(([place, why]) => "At the " + place + ", " + why).join(". ") + ".";
  const [fires, ridge] = each.map(([, s]) => s as Saved) as [Saved, Saved];
  const tells = (way: keyof Saved) => words(fires[way]) + " graphics at the fires, " + words(ridge[way]) + " at the ridge.";
  const pays = (way: keyof Saved) => fires[way] >= saves && ridge[way] > -costs;
  if (pays("ground")) return "Draw the ground last: " + tells("ground");
  if (ridge.ground <= -costs && pays("far")) return "Draw the ground last, then the far plants: " + tells("far");
  return "Keep today's order. The ground last: " + tells("ground");
}
/** "Fires: today 13.0 and 13.2 ms · ground last 11.6 and 11.8 · then far plants 11.9 and 12.0", and the clock's range. */
export function waysLines(steps: readonly OrderStep[]) {
  const ms = (of: OrderStep[]) => of.map((s) => (s.gpuMs === null ? "not known" : s.gpuMs.toFixed(1))).join(" and ");
  const clock = steps.flatMap((s) => (s.MHz === null ? [] : [s.MHz]));
  return [
    ...orderViews.map(([place]) => {
      const s = four(steps, place);
      return place[0]!.toUpperCase() + place.slice(1) + ": today " + ms(s.filter((x) => !x.last)) + " ms · ground last " + ms(s.filter((x) => x.last && !x.far)) + " · then far plants " + ms(s.filter((x) => x.far));
    }),
    clock.length ? "Graphics clock " + Math.min(...clock) + " to " + Math.max(...clock) + " MHz" : "The browser didn't give the graphics clock.",
  ];
}
