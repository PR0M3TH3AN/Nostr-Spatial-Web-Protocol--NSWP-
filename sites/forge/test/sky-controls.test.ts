import { expect, it } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { studio, layout } from "../src/voxel/studio.js";
import { appearance } from "../src/appearance-tools.js";
import { brightness, previewSky } from "../src/sky-controls.js";
import { noon } from "../src/environment.js";
import { skyGroup, skyGroups, palettes } from "../src/workspace.js";

function controls() {
  const actions = new Map<string, UiAction>();
  const blockout = { state: studio() };
  const history = [blockout.state];
  appearance({ blockout } as Forge, a => actions.set(a.id, a), async change => {
    const copy = structuredClone(blockout.state);
    change(copy);
    blockout.state = layout(copy);
    history.push(blockout.state);
  }, () => {}).sky();
  return { blockout, history, actions, row: (name: string) => actions.get("fg-day-" + name)! };
}

it("switches a legacy sky directly to solar time without resetting a dim level", async () => {
  const { row, blockout, history } = controls();
  blockout.state.sun = 20;
  blockout.state.fill = 45;
  expect(row("time").hidden?.()).toBe(false);
  await row("time").act("371");
  expect(history).toHaveLength(2);
  expect(blockout.state).toMatchObject({ sun: 20, fill: 45, atmosphere: { minutes: 371 } });
  await row("brightness").act("50");
  expect(brightness(blockout.state)).toBe(50);
  expect(blockout.state).toMatchObject({ sun: 98, fill: 58, atmosphere: { minutes: 371 } });
  await row("brightness").act("301");
  expect(history).toHaveLength(3);
});

it("edits cloud cover, weather, light, fog and wind in the same panel and keeps them across time presets", async () => {
  const { row, blockout, actions } = controls();
  for (const id of actions.keys()) {
    expect(palettes.Sky.test(id)).toBe(true);
    expect(skyGroups).toContain(skyGroup(id));
  }
  await row("clouds").act("81");
  expect(blockout.state.atmosphere?.clouds).toBe(81);
  await row("weather-Rain").act();
  await row("fog").act("47");
  await row("wind-strength").act("68");
  await row("bearing").act("215");
  await row("preset-dusk").act();
  expect(blockout.state).toMatchObject({
    atmosphere: { minutes: 1050, clouds: 81 }, azimuth: 215,
    climate: { kind: "Rain", fog: 47 }, wind: { strength: 68 },
  });
  await row("weather-Clear").act();
  expect(blockout.state.climate).toBeUndefined();
  expect(blockout.state.atmosphere?.minutes).toBe(1050);
  await row("toggle").act();
  expect(blockout.state.atmosphere).toBeUndefined();
  await row("weather-Snow").act();
  expect(blockout.state.atmosphere).toEqual(noon);
});

it("previews sky drags without changing the source studio or requesting shadow work", () => {
  const source = { ...studio(), atmosphere: { ...noon, shadows: true } };
  expect(previewSky(source, "fg-day-time", 0)?.atmosphere).toMatchObject({ shadows: false, minutes: 0 });
  expect(previewSky(source, "fg-day-scale", 0)?.atmosphere?.scale).toBe(1);
  expect(previewSky(source, "fg-day-brightness", 0)).toMatchObject({ fill: 0, sun: 0 });
  expect(source).toEqual({ ...studio(), atmosphere: { ...noon, shadows: true } });
});

it("edits a ringed sky on the shared controls and restores paused weather after leaving space", async () => {
  const { row, blockout } = controls();
  await row("weather-Rain").act();
  await row("orbit-space").act();
  expect(row("weather-Rain").hidden!()).toBe(true);
  await row("orbit-body-Planet").act();
  await row("orbit-rings").act();
  await row("orbit-phase").act("25");
  await row("orbit-cycle").act("4");
  await row("orbit-diameter").act("18");
  const s = blockout.state;
  expect(s.atmosphere).toMatchObject({ space:true, body:"Planet", rings:true, diameter:19, phase:25, cycle:4 });
  expect(previewSky(s, "fg-day-orbit-diameter", 22)?.atmosphere?.diameter).toBe(23);
  expect(s.atmosphere?.diameter).toBe(19);
  await row("orbit-space").act();
  expect(row("weather-Rain").on!()).toBe(true);
  await row("orbit-body-None").act();
  expect(row("orbit-rings").hidden!()).toBe(true);
  expect(row("orbit-phase").hidden!()).toBe(true);
  expect(row("orbit-stars").hidden!()).toBe(false);
  expect(skyGroup("fg-day-orbit-cycle")).toBe("Stars & planets");
});
