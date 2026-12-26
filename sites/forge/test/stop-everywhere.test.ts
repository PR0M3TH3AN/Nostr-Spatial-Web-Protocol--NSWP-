// While somebody builds, one press reaches Stop, from every page of the wrist. This is the editor's own menu as the page makes it
// (tools.ts), in the kit's own list of rows, over a Forge without a screen. The agent came by the seat's own road.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createControls } from "nswp-sdk/three";
import { guests } from "../src/agent-guest.js";
import { Forge } from "../src/forge.js";
import { authoring } from "../src/tools.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { laySheet } from "../../../packages/sdk/src/menu-drawing.js";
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
  return { f, controls, guest, claude, rows, /** By a hand: never in the first moment after the rows have become others. */
    run: async (id: string) => { vi.advanceTimersByTime(600); const did = controls.run(id); await settle(); return did; } };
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

it("in the large panel one line under the title holds what it does, and Stop, on every page", async () => {
  const w = await building(), sheet = () => w.f.wrist.workspace(), section = () => w.controls.view().sections.find((s) => s.id === "forge")!;
  vi.stubGlobal("Path2D", class {});
  const g = nothing({ measureText: (s: string) => ({ width: s.length * 7 }) });
  const drawn = () => sheet()!.draw(g, section(), null, 0, () => ({ left: 0, wide: 1 }));
  const line = () => { const { fixed, rows } = drawn(); return { strip: fixed.filter((b) => /^act:arm-(guest|stop)$/.test(b.id)), under: rows.filter((r) => /stop/.test(r.id)) }; };
  w.f.wrist.home();
  const { strip } = line(), places = JSON.stringify(strip);
  expect(strip.map((b) => b.label)).toEqual(["Claude is building", "Stop"]);
  for (const tab of w.rows().map((r) => r.id).filter((id) => id.startsWith("fg-tab-"))) {
    w.f.wrist.home();
    await w.run(tab);
    // Pages the kit draws as a list have Stop as their first row.
    if (sheet()) expect([tab, JSON.stringify(line().strip), line().under]).toEqual([tab, places, []]);
  }
  // Nothing of the page's own rows lies under it.
  w.f.wrist.home();
  const { viewport } = drawn();
  for (const b of strip) expect(b.y + b.h).toBeLessThan(viewport.y);
  // It asks something: the line says so, and a press on it leads there.
  await w.claude.put({ id: "s1", call: "say", input: { text: "Shall the door be wider?" } });
  await settle();
  expect(line().strip[0]!.label).toBe("Claude asks you something");
  await w.run("arm-guest");
  expect(w.rows().map((r) => r.label)).toEqual(expect.arrayContaining(["Shall the door be wider?", "Answer", "Stop"]));
  await w.run("fg-wrist-tools");
  await w.run("arm-stop");
  expect([w.guest.halted, line().strip.map((b) => b.label)]).toEqual([true, ["Claude has stopped"]]);
  // On the first page what can be done about it stands above the tools.
  w.f.wrist.home();
  const { viewport: seen, rows } = drawn(), first = rows.filter((r) => r.id.startsWith("act:fg-agent-")), tools = rows.filter((r) => r.id.startsWith("act:fg-tab-"));
  expect(first.map((r) => r.id)).toEqual(expect.arrayContaining(["act:fg-agent-resume", "act:fg-agent-away"]));
  expect(tools.length).toBeGreaterThan(5);
  for (const r of first) for (const t of tools) expect(r.y).toBeLessThan(t.y);
  expect(first[0]!.y).toBeGreaterThanOrEqual(seen.y);
  // Where Stop was there is nothing to press: neither in the line, nor in the list that opens from it.
  const stop = strip[1]!;
  for (const b of [...drawn().fixed, ...rows]) expect([b.id, b.x < stop.x + stop.w && b.x + b.w > stop.x && b.y < stop.y + stop.h && b.y + b.h > stop.y]).toEqual([b.id, false]);
  await w.run("arm-guest");
  await w.run("fg-agent-resume");
  expect(w.guest.building).toBe(true);
}, 60_000);

it("after Stop its place holds two grey lines, and nothing that can be pressed", async () => {
  const w = await building(), measure = (s: string, f: string) => s.length * 0.5 * parseFloat(/([\d.]+)px/.exec(f)![1]!);
  w.f.wrist.opens();
  const boxes = () => laySheet(w.controls.view(), "forge", { measure }).rows;
  const stop = boxes().find((b) => b.id === "act:fg-agent-stop")!;
  await w.run("fg-agent-stop");
  const after = boxes(), said = after.find((b) => b.id === "line:fg-agent-stopped")!;
  expect(said.lines).toEqual(["Stopped", "Nothing more goes up.", ""]);
  expect([said.y, said.w]).toEqual([stop.y, stop.w]);
  expect(after.some((b) => b.id === "act:fg-agent-resume")).toBe(true);
  for (const b of after) if (b.id.startsWith("act:")) expect([b.id, b.y < stop.y + stop.h && b.y + b.h > stop.y]).toEqual([b.id, false]);
  // Under what it says there is no hint about the tool that was open before.
  expect(w.f.wrist.hint).toBe("");
}, 60_000);

it("with nobody building there is no Stop anywhere", async () => {
  const w = await building();
  await w.claude.put({ event: "asleep", how: "crashed" });
  await settle();
  for (const s of ["forge", "my-worlds", "world-settings"]) expect(w.rows(s).map((r) => r.label)).not.toContain("Stop");
  // The line says what became of it, until they have looked: a press on it leads to the choice.
  const line = () => w.controls.view().sections.find((s) => s.id === "forge")!.items.find((r) => r.id === "arm-guest")?.label;
  expect(line()).toBe("Claude had to stop");
  await w.run("arm-guest");
  expect([line(), w.rows().some((r) => r.id === "fg-agent-away")]).toEqual([undefined, true]);
  // The next turn is news again, on every page but its own.
  await w.run("fg-wrist-tools");
  await w.claude.put({ event: "working" });
  await settle();
  expect(line()).toBe("Claude is building");
  await w.claude.put({ event: "asleep", how: "finished" });
  await settle();
  expect(line()).toBe("Claude waits for you");
}, 60_000);

it("a chat with a long name never runs under Stop in the headset", async () => {
  const w = await building();
  vi.stubGlobal("Path2D", class {});
  // Wide letters: a name of this length is cut by its width, not by luck.
  const drawn: [string, number, number][] = [], g = nothing({ measureText: (s: string) => ({ width: s.length * 9 }), fillText: (s: string, x: number, _y: number, most = Infinity) => void drawn.push([s, x, Math.min(s.length * 9, most)]) });
  Object.defineProperty(w.guest, "name", { get: () => "Harbor house plans and everything that belongs to the new wooden pier" });
  w.f.wrist.home();
  const { fixed } = w.f.wrist.workspace()!.draw(g, w.controls.view().sections.find((s) => s.id === "forge")!, null, 0, () => ({ left: 0, wide: 1 })), stop = fixed.find((b) => b.id === "act:arm-stop")!;
  const words = drawn.filter(([s]) => s.endsWith("is building"));
  expect(words.length).toBeGreaterThan(0);
  for (const [s, x, wide] of words) expect([s, x + wide <= stop.x]).toEqual([s, true]);
  expect(words[0]![0]).toBe("Harbor house plans… is building");
}, 60_000);
