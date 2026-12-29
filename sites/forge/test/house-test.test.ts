// "Watch a house go up" from its row to its result: nothing starts and nobody is moved without a press, and what is sent.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stressWorld640 } from "../src/stress640.js";
import { checked } from "../src/library.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { houseTest, PLACE, views } from "../src/watch-house.js";
import type { Spawn } from "../src/entities.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
const ran: string[] = [];
vi.mock("../src/builder.js", () => ({ Builder: class {
  landing = { keeps: true, figures: new Map([["in place", { n: 7, ms: 60.5, most: 12.345 }], ["plants", { n: 40, ms: 50, most: 2 }]]) };
  waits = true;
  async run(command: string) { ran.push(command); return command === "ground" ? { ok: true, free: true, lowest: 3, highest: 3.7 } : { ok: true }; }
  gone() { ran.push("gone"); }
} }));

const post = vi.fn(async (_to: string, _init: RequestInit) => ({ status: 204 }));
let time = 0;
beforeEach(() => {
  ran.length = time = 0;
  post.mockClear();
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }, page = {};
  Object.assign(page, { top: page });
  vi.spyOn(performance, "now").mockImplementation(() => time);
  for (const [name, what] of Object.entries({ fetch: post, window: page, localStorage: store, sessionStorage: store, location: new URL("https://forge.bitblocks.network/") })) vi.stubGlobal(name, what);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Row = { id: string; label: string | (() => string); hidden?: () => boolean; act(): void };
function world(o: { root?: string; size?: number; inXR?: boolean; spot?: boolean; opens?: boolean; wide?: () => number } = {}) {
  const rows = new Map<string, Row>(), said: string[] = [], restore = vi.fn();
  const forge = {
    blockout: { planting: { lowPoly: true, middleLOD: false } }, recipe: () => ({ boundsMm: [0, 0, 0, o.size ?? 32000, 0, 0] }), root: o.root ?? "mine", inXR: o.inXR ?? true, ready: true, tileSmoothing: true, settling: false, standing: undefined as undefined | { x: number; z: number },
    arriveAt: vi.fn((places: Iterable<Spawn>) => (o.spot === false ? undefined : [...places][0])), undoMark: () => restore, leaveTest: vi.fn(), houseTest: undefined as undefined | (() => void),
    openBellwater: vi.fn(async (a: { land(): boolean }) => { if (o.opens === false) return false; a.land(); return true; }),
  };
  const kit = { editorXR: () => ({ getSession: () => ({ frameRate: 72, renderState: { layers: [{ fixedFoveation: 0 }] } }), getFoveation: () => 1, getCamera: () => ({ cameras: [{ viewport: { z: o.wide?.() ?? 1680, w: 1760 } }] }) }), controls: { say: (t: string) => said.push(t), signal: vi.fn(), addSection: vi.fn(), add: (...all: Row[]) => all.forEach((a) => rows.set(a.id, a)) } };
  const update = houseTest(kit as never, forge as never);
  const shown = () => Object.fromEntries([...rows.values()].filter((r) => !r.hidden?.()).map((r) => [r.id.replace("fg-house-", ""), typeof r.label === "string" ? r.label : r.label()]));
  const pass = async (ms: number) => { for (const end = time + ms; time < end; ) { time += 100; update(time); await new Promise((r) => setImmediate(r)); } };
  const press = (id: string) => { expect(Object.keys(shown())).toContain(id); rows.get("fg-house-" + id)!.act(); };
  return { forge, kit, said, restore, shown, pass, press };
}
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body as string));

it("tells first, opens the world before the place on a press, and measures only once they stand there", async () => {
  const w = world();
  w.forge.houseTest!();
  expect(w.kit.controls.signal).toHaveBeenCalledWith("show:forge-house-test");
  expect(Object.keys(w.shown())).toEqual(["what", "where", "goes", "share", "start", "not"]);
  expect(w.shown().what).toMatch(/about three minutes/);
  expect(w.shown().where).toMatch(/Bellwater.*14 metres in front of the place.*Once there, stay where you are and look at the place, all six times/);
  expect(w.shown().goes).toMatch(/goes to BitPulse by itself/);
  await w.pass(1000);
  expect([w.forge.openBellwater.mock.calls.length, w.forge.arriveAt.mock.calls.length]).toEqual([0, 0]);
  w.press("start");
  await w.pass(3000);
  expect(w.forge.openBellwater).toHaveBeenCalledWith(expect.objectContaining({ x: PLACE[0], z: PLACE[1] + 14 }));
  // Not there yet: nobody builds.
  expect([ran, w.shown().now]).toEqual([[], "One moment…"]);
  const [first] = views(PLACE);
  w.forge.standing = { x: first!.x / 1000, z: first!.z / 1000 };
  await w.pass(2500);
  // One long picture of the opening: the three calm seconds begin again.
  time += 2000;
  await w.pass(2500);
  expect(w.shown().now).toBe("One moment…");
  await w.pass(1000);
  expect(w.shown().now).toMatch(/^Nothing is built for 20 seconds, 1 of 3/);
  expect(w.forge.blockout.planting).toEqual({ lowPoly: false, middleLOD: true });
  await w.pass(130_000);
  expect(ran.filter((c) => c === "take_back")).toHaveLength(3);
  expect([ran.at(-1), w.restore.mock.calls.length, w.forge.arriveAt.mock.calls.length]).toEqual(["gone", 1, 1]);
  expect(w.forge.blockout.planting).toEqual({ lowPoly: true, middleLOD: false });
  const [body] = sent();
  expect(body).toMatchObject({ v: 11, project: "forge", test: "house", map: "bellwater640", session: "xr", hz: 72, without: { rate: 100 }, with: { rate: 100 }, pieces: [{ part: "in place", times: 7, ms: 6050, most: 1235 }, { part: "plants", times: 40, ms: 5000, most: 200 }] });
  expect(body).toMatchObject({ width: 1680, height: 1760, samples: 4, route: "projection", backend: null, foveationAsked: 100, tileSmoothing: true });
  expect(JSON.stringify(body).length).toBeLessThan(3072);
  // What the receiver holds it to.
  expect(new Set(body.pieces.map((p: { part: string }) => p.part)).size).toBe(body.pieces.length);
  for (const p of body.pieces) expect(p.most).toBeLessThanOrEqual(p.ms);
  expect(w.shown().status).toMatch(/^Done and sent\./);
  expect(w.shown()["result-0"]).toMatch(/^No answer: only \d+ pictures without building/);
  expect(w.shown()["result-3"]).toBe("Longest pieces of building work in ms: in place 12.3, plants 2.0.");
});

it("says nothing of the picture where it changed while the house went up", async () => {
  const w = world({ wide: () => (time > 60_000 && time < 70_000 ? 1200 : 1680) }), [first] = views(PLACE);
  w.forge.houseTest!();
  w.press("start");
  w.forge.standing = { x: first!.x / 1000, z: first!.z / 1000 };
  await w.pass(135_000);
  const [body] = sent();
  expect(body.v).toBe(11);
  for (const k of ["width", "height", "samples", "route", "backend", "foveationAsked", "tileSmoothing"]) expect(body).not.toHaveProperty(k);
});

it("in Bellwater itself nobody is moved before they press Start", async () => {
  const w = world({ size: 320_000, root: await stateRoot(checked(stressWorld640())) });
  w.forge.standing = { x: 40, z: 40 };
  w.forge.houseTest!();
  await w.pass(1000);
  expect(w.forge.arriveAt).not.toHaveBeenCalled();
  w.press("start");
  await vi.waitFor(() => expect(w.forge.arriveAt).toHaveBeenCalledTimes(1), 10_000);
  expect(w.forge.openBellwater).not.toHaveBeenCalled();
}, 20_000);

it("says so and measures nothing where nobody can stand, or where the world doesn't open", async () => {
  for (const [o, words] of [[{ spot: false }, /no clear, flat ground to stand on/], [{ opens: false }, /didn't open/]] as const) {
    const w = world(o);
    w.forge.houseTest!();
    w.press("start");
    await w.pass(1000);
    expect([ran, sent(), w.said]).toEqual([[], [], [expect.stringMatching(words)]]);
    expect(w.shown()["result-0"]).toMatch(words);
  }
});

it("sends nothing from a screen, with sharing off, or when it was stopped", async () => {
  for (const how of ["screen", "off", "stopped"]) {
    const w = world({ inXR: how !== "screen" });
    w.forge.standing = { x: PLACE[0], z: PLACE[1] + 14 };
    w.forge.houseTest!();
    if (how === "screen") expect(w.shown().stays).toMatch(/only stands here/);
    if (how === "off") w.press("share");
    w.press("start");
    await w.pass(30_000);
    if (how === "stopped") w.press("stop");
    await w.pass(115_000);
    expect(w.shown()["result-0"], how).toMatch(how === "stopped" ? /^No answer: it was stopped before its end\.$/ : /^No answer: only/);
    expect(w.shown()["result-1"], how).toMatch(/^Without building/);
    expect(sent(), how).toEqual([]);
    expect(w.shown().send, how).toBe(how === "off" ? "Send this one" : undefined);
    localStorage.setItem("forge:share-tests", "1");
  }
});
