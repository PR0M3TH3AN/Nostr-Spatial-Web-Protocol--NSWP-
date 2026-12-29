// The ways between the dev world, the places it leads to and the Forge: beside which door one comes back, what goes along,
// and that no way leads to a page this build hasn't got.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { decodeArrival, encodeArrival } from "@nswp/core";
import { arrival, configure } from "nswp-sdk";
import { memory } from "./device-memory.js";
import { doorRows } from "../src/dev-list.js";
import * as menu from "../src/dev-menu.js";
import * as page from "../dev-page.mjs";
import { newRooms, openForgePage } from "../src/opening.js";
import { tour, travelRows } from "../src/quest-tour.js";

const site = "https://forge.bitblocks.network", sites = JSON.parse(readFileSync(join(__dirname, "../../sites.json"), "utf8"));
const halls = [{ id: "rooms", name: "Rooms", color: "#fff" }, { id: "tests", name: "Games and tests", color: "#fff" }];
const doors = [{ id: "orchard", hall: "rooms", name: "Orchard", line: "", to: { path: "/?tour=orchard" } }, { id: "speed", hall: "tests", name: "Speed test, Palm Bay", line: "", to: { path: "/?example=palmbay640" }, test: "nature" as const },
  { id: "camp", hall: "tests", name: "Camp", line: "", to: { path: "/?tour=camp" } }];
let tab: ReturnType<typeof memory>, went: string[];
beforeEach(() => {
  tab = memory();
  went = [];
  vi.stubGlobal("sessionStorage", tab.store);
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("location", Object.assign(new URL(site + "/"), { assign: (to: string) => went.push(to) }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.doUnmock("three"); });
const said = () => { const got = decodeArrival(new URL(went.at(-1)!).hash.replace(/^#nswp=/, "")); return got.ok ? got.value : null; };
/** A visit that a client of ours began. */
function visit() {
  configure({ defaultAirlock: sites.airlock, defaultSigner: sites.signer });
  const airlock = sites.airlock as string, main = { title: "Cyberspace", url: new URL("/cyberspace", airlock).href };
  tab.store.setItem("nswp:return-airlock", airlock);
  tab.store.setItem("nswp:main-place", JSON.stringify(main));
  return { airlock, main };
}

it("comes back beside the door of the place one is in, after Next and Previous too", () => {
  const go = vi.fn(), rows = travelRows(tour[1]!, go), press = (id: string) => rows.find((r) => r.id === id)!.act();
  tab.store.setItem("forge:dev-door", tour[1]!.id);
  press("fg-tour-next");
  expect(tab.store.getItem("forge:dev-door")).toBe(tour[2]!.id);
  press("fg-tour-previous");
  expect(tab.store.getItem("forge:dev-door")).toBe(tour[0]!.id);
  expect(go).toHaveBeenCalledTimes(2);
});

it("takes the visit along to our own pages, and nothing of it to another site", () => {
  const { airlock, main } = visit();
  expect([arrival.returnAirlock(), arrival.mainPlace()]).toEqual([airlock, main]);
  openForgePage("/?tour=orchard" as never, true);
  expect(said()).toMatchObject({ airlock, main, immersive: true });
  openForgePage(newRooms, true);
  expect(new URL(went.at(-1)!).origin).not.toBe(site);
  expect(said()).toEqual({ v: expect.any(String), immersive: true });
});

it("shows what a test sends and its switch over the tests, while searching too", () => {
  const notes = [{ id: "goes", section: "s", kind: "line" as const, label: "Goes", act() {} }], rows = doorRows(halls, doors, () => {}, () => {}, { section: "s", head: { tests: notes } });
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => r.id).filter((id) => /^(goes|dev-door-)/.test(id)), find = (text: string) => rows.find((r) => r.id === "dev-find")!.act(text);
  expect(shown()).toEqual(["dev-door-orchard", "goes", "dev-door-speed", "dev-door-camp"]);
  find("palm");
  expect(shown()).toEqual(["goes", "dev-door-speed"]);
  // Nothing found starts a test: nothing is sent.
  find("orchard");
  expect(shown()).toEqual(["dev-door-orchard"]);
  // The halls' own Travel list has them, and so has the list at every stop.
  for (const file of ["dev-world.ts", "main.ts"]) expect(readFileSync(join(__dirname, "../src", file), "utf8"), file).toMatch(/head: \{ tests: testNotes\(kit, "/);
});

it("has its ways out before anything of a test's page is loaded", () => {
  vi.stubGlobal("__devWorld", { halls, doors });
  const go = vi.fn(), rows = menu.waysOut(go, () => "/");
  for (const row of rows) row.act();
  expect([rows.map((r) => [r.id, r.section]), go.mock.calls]).toEqual([[["back-to-dev", "travel"], ["back-to-forge", "travel"]], [["/dev/"], ["/"]]]);
  const main = readFileSync(join(__dirname, "../src/main.ts"), "utf8"), out = main.indexOf("highlands || pump) kit.controls.add(...waysOut(");
  expect(out).toBeGreaterThan(0);
  expect(out).toBeLessThan(main.indexOf("const hands: (XRInputSource"));
});

it("leads to no dev world in a build without one", () => {
  expect(menu.waysOut(() => {}, () => "/").map((r) => r.id)).toEqual(["back-to-forge"]);
  expect(travelRows(tour[0]!, () => {}).find((r) => r.id === "fg-tour-dev")!.hidden?.()).toBe(true);
  const html = readFileSync(join(__dirname, "../src/empty-room.html"), "utf8");
  expect(page.roomPage(html, true)).toBe(html);
  expect(page.roomPage(html, false)).not.toContain("/dev/");
  expect(page.roomPage(html, false)).toContain('<p><a href="/">Back to Forge</a></p>');
});

it("leaves the Empty room in VR with what the visit had", async () => {
  const three = await vi.importActual<typeof import("three")>("three"), hands = [new three.Group(), new three.Group()];
  let frame = () => {}, session: object | null = null;
  class WebGLRenderer {
    domElement = { addEventListener() {} };
    xr = { enabled: false, isPresenting: false, setReferenceSpaceType() {}, getController: (i: number) => hands[i], getCamera: () => new three.PerspectiveCamera(), getSession: () => session,
      setSession: async (s: object) => { session = s; this.xr.isPresenting = true; } };
    setPixelRatio() {} setSize() {} render() {} setAnimationLoop(fn: () => void) { frame = fn; }
  }
  vi.doMock("three", () => ({ ...three, WebGLRenderer }));
  const { airlock, main } = visit();
  const drawn = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 1 }) : () => {}), set: () => true });
  const part = () => ({ getContext: () => drawn, addEventListener() {}, append() {}, replaceChildren() {}, hidden: false });
  const nothing = Object.assign(part(), { href: "", content: "0123456789" });
  vi.stubGlobal("document", { body: part(), documentElement: { dataset: {} }, getElementById: part, createElement: part, querySelector: () => nothing, addEventListener() {} });
  Object.assign(location, { search: "?tour=empty-room", pathname: "/empty-room/" });
  for (const [name, value] of Object.entries({ innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, addEventListener() {} })) vi.stubGlobal(name, value);
  const enter = Promise.resolve({ addEventListener() {}, visibilityState: "visible" });
  vi.stubGlobal("navigator", { xr: { isSessionSupported: async () => true, addEventListener() {}, requestSession: () => enter } });
  vi.stubGlobal("__devWorld", { halls, doors: [] });
  location.hash = "#nswp=" + encodeArrival({ airlock, main, immersive: true });
  vi.stubGlobal("history", { state: null, replaceState() {} });
  await import("../src/empty-room.js");
  await vi.waitFor(() => expect(session).toBeTruthy());
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < 8; i++) frame();
  const sign = hands[0]!.parent!.children.find((o) => (o as { geometry?: { type: string } }).geometry?.type === "PlaneGeometry" && o.visible)!;
  // At the middle one of its three buttons.
  sign.updateMatrixWorld(true);
  const at = sign.localToWorld(new three.Vector3(0, -0.42, 0)), from = sign.localToWorld(new three.Vector3(0, -0.42, 0.5));
  hands[0]!.matrixWorld.copy(new three.Matrix4().lookAt(from, at, new three.Vector3(0, 1, 0)).setPosition(from));
  hands[0]!.dispatchEvent({ type: "select" } as never);
  expect(new URL(went[0]!).pathname).toBe("/dev/");
  expect(said()).toMatchObject({ airlock, main, immersive: true });
}, 20000);
