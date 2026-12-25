// While somebody builds, one press reaches Stop, from every page of the wrist. This is the editor's own menu as the page makes it
// (tools.ts), in the kit's own list of rows, over a Forge without a screen. The agent came by the seat's own road.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createControls } from "nswp-sdk/three";
import { guests } from "../src/agent-guest.js";
import { Forge } from "../src/forge.js";
import { authoring } from "../src/tools.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { memory } from "./device-memory.js";
import { helper, now, Relay, settle, time } from "./seat-relay.js";

/** Whatever plays no role here: nothing there, and calling it does nothing. */
const nothing = (own: object = {}): any => new Proxy(own, { get: (o: any, k) => (k in o ? o[k] : k === "then" || typeof k === "symbol" ? undefined : () => undefined) });
beforeEach(() => {
  vi.useFakeTimers();
  time.now = 1_900_000_000;
  guests.open = true;
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  const element = () => nothing({ width: 1, height: 1, style: {}, dataset: {}, getContext: () => pen });
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("document", nothing({ baseURI: "https://forge.test/", createElement: element, addEventListener() {}, querySelector: () => null }));
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("window", nothing({ addEventListener() {} }));
  vi.stubGlobal("location", new URL("https://forge.test/"));
});
afterEach(() => { guests.open = false; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function building() {
  const controls = createControls({ title: "Forge" });
  const kit: any = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), head: new THREE.Vector3(0, 1.6, 0), controls, sign: () => new THREE.Sprite(), editView: (c: () => void) => c(), sound() {}, note() {}, audio: nothing({ context: nothing(), voices: [] }) };
  const f = new Forge(kit, normalize(newRecipe(7)));
  Object.defineProperty(f, "inXR", { get: () => true });
  controls.addSection({ id: "my-worlds", label: "My Worlds" });
  controls.addSection({ id: "world-settings", label: "World Settings" });
  authoring(kit, f, []);
  controls.add({ id: "fg-open", section: "my-worlds", label: "Open", act() {} }, { id: "fg-refresh", section: "world-settings", label: "Refresh", act() {} });
  const relay = new Relay(), guest = f.guest!;
  Object.assign((guest as unknown as { road: object }).road, { socket: relay.socket, now });
  f.keepAside = async () => {};
  // Its ground is never drawn here, so it never says that it is ready.
  const page = f.workshopPage.bind(f);
  f.workshopPage = () => ({ ...page(), busy: () => undefined });
  guest.awaits("Claude", "c1");
  const invitation = await guest.invite("Claude", { x: 0, z: 0 });
  if (!invitation || invitation === "busy") throw Error("Nobody was invited.");
  await settle();
  const claude = helper(relay, invitation.page);
  await claude.put({ seat: invitation.seat, name: "Claude", session: "House" });
  const rows = (section = "forge") => controls.view().sections.find((s) => s.id === section)!.items.filter((i) => !i.id.startsWith("arm-"));
  return { f, controls, guest, claude, rows, run: async (id: string) => { const did = controls.run(id); await settle(); return did; } };
}

it("from every page of the wrist one press stops whoever builds", async () => {
  const w = await building(), seen: string[] = [];
  expect(w.guest.building).toBe(true);
  /** Stop is on this page, once; it is the first thing to press (beside the comments only the way back is above), and pressing it stops them. */
  const stops = async (page: string, section?: string) => {
    const all = w.rows(section), stop = all.filter((r) => r.label === "Stop"), first = all.find((r) => r.kind !== "line" && !(page === "fg-tab-comments" && r.id === "fg-wrist-back"));
    expect([page, stop.length, first?.label]).toEqual([page, 1, "Stop"]);
    await w.run(stop[0]!.id);
    expect([page, w.guest.halted, w.claude.last()]).toEqual([page, true, expect.objectContaining({ event: "paused" })]);
    expect([page, w.rows(section).some((r) => r.label === "Stop")]).toEqual([page, false]);
    await w.run("fg-agent-resume");
    if (w.guest.halted) { w.f.wrist.home(); await w.run("fg-agent-resume"); }
    expect([page, w.guest.building]).toEqual([page, true]);
    seen.push(page);
  };
  await stops("the first page");
  await stops("My Worlds", "my-worlds");
  await stops("World Settings", "world-settings");
  const tabs = w.rows().map((r) => r.id).filter((id) => id.startsWith("fg-tab-") || id.startsWith("fg-quick-"));
  expect(tabs.length).toBeGreaterThan(10);
  for (const tab of tabs) {
    const come = async () => { w.f.wrist.home(); await w.run(tab); };
    await come();
    await stops(tab);
    await come();
    for (const page of w.rows().map((r) => r.id).filter((id) => /^fg-wrist-(?!back|home|tools)/.test(id))) {
      await come();
      await w.run(page);
      await stops(tab + " " + page);
    }
  }
  // As the wrist opens, and on foot.
  w.f.wrist.home();
  w.f.wrist.opens();
  await stops("as it opens");
  w.f.wrist.tools();
  w.f.exploring = true;
  await stops("on foot");
  expect(seen.length).toBeGreaterThan(20);
}, 60_000);

it("with nobody building there is no Stop anywhere", async () => {
  const w = await building();
  await w.claude.put({ event: "asleep" });
  await settle();
  for (const s of ["forge", "my-worlds", "world-settings"]) expect(w.rows(s).map((r) => r.label)).not.toContain("Stop");
}, 60_000);
