import { expect, it } from "vitest";
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { appearance } from "../src/appearance-tools.js";
import { Atmosphere } from "../src/atmosphere.js";
import { noon, type Climate } from "../src/environment.js";
import type { Forge } from "../src/forge.js";
import { resolveSky } from "../src/solar.js";
import { layout, studio } from "../src/voxel/studio.js";

const at = (minutes: number, light?: "soft", more = {}) => ({ ...studio(), atmosphere: { ...noon, minutes, ...more }, ...(light ? { light } : {}) });
const parts = (minutes: number, light?: "soft", weather?: Climate, more = {}) => { const s = resolveSky(at(minutes, light, more), weather); return [s.sunPower, s.fillPower]; };

it("gives more of the light to the sun by day, and leaves night, cloud and airless worlds as they were", () => {
  const [deep, sky] = parts(720), [soft, fill] = parts(720, "soft");
  expect(deep / soft).toBeGreaterThan(1.3); expect(sky / fill).toBeLessThan(.85); expect(sky / fill).toBeGreaterThan(.7);
  expect(deep / sky).toBeGreaterThan(1.6 * soft / fill);
  expect(parts(0)).toEqual(parts(0, "soft"));
  const rain: Climate = { kind: "Rain", amount: 100, fog: 65, channel: 0, sound: 0 };
  const [a, b] = [parts(720, undefined, rain), parts(720, "soft", rain)]; for (const i of [0, 1]) expect(a[i] / b[i]).toBeCloseTo(1, 1);
  const shade = (light?: "soft", weather?: Climate) => resolveSky(at(720, light), weather).shade;
  expect(shade()).toBeGreaterThan(.75); expect(shade(undefined, rain)).toBeLessThan(.3); expect([shade("soft"), shade("soft", rain)]).toEqual([.74, .74]);
  // The deep light without shadows is the same light.
  expect(resolveSky({ ...at(720), light: "bare" })).toEqual(resolveSky(at(720)));
  expect(parts(720, undefined, undefined, { space: true })).toEqual(parts(720, "soft", undefined, { space: true }));
});

it("sends warm light up from the ground, and lights a soft world exactly as before", () => {
  const fill = new T.HemisphereLight(), sun = new T.DirectionalLight(), a = new Atmosphere(new T.Scene(), new T.Group(), sun, fill);
  a.apply(at(720), new T.Color(), new T.Vector4()); expect(fill.groundColor.r).toBeGreaterThan(fill.groundColor.b * .9);
  const deep = fill.groundColor.r / fill.groundColor.b;
  a.apply(at(720, "soft"), new T.Color(), new T.Vector4()); expect(deep).toBeGreaterThan(fill.groundColor.r / fill.groundColor.b);
  const was = new T.Color(0x636979).lerp(resolveSky(at(720, "soft")).fill, .45);
  expect(fill.groundColor.toArray()).toEqual(was.toArray()); expect(sun.shadow.intensity).toBe(.74);
});

it("is one choice beside the brightness, and one step for Undo", async () => {
  const rows = new Map<string, UiAction>(), blockout = { state: layout(at(720)) }, steps: string[] = [];
  appearance({ blockout } as Forge, a => rows.set(a.id, a), async change => { const c = structuredClone(blockout.state); change(c); blockout.state = layout(c); steps.push(blockout.state.light ?? "deep"); }, () => {}).sky();
  const row = (n: string) => rows.get("fg-day-light-" + n)!;
  expect([row("deep").on!(), row("soft").on!(), row("deep").hidden!()]).toEqual([true, false, false]);
  await row("soft").act(); expect([row("deep").on!(), row("soft").on!()]).toEqual([false, true]);
  await row("deep").act(); expect(steps).toEqual(["soft", "deep"]); expect(blockout.state).toEqual(layout(at(720)));
  // A flat sky has no time of day; its builder sets the sun and the fill by hand.
  delete blockout.state.atmosphere; expect(row("deep").hidden!()).toBe(true);
});
