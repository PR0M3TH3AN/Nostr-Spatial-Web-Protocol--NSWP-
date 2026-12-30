/**
 * The daily counts of our own levels (sites/shared/level-counts.ts), against BitPulse's own script as the Tour and the
 * Arcade ship it: nothing goes before its words were shown, the names it sends are ones the script takes, and the
 * switch, Do Not Track and another address each send nothing.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { arrivalDevice, boardButtons, boardPlace, boardPress, countLevel, deviceWord, MENU_PART, pageParts, shareWord, Smoothness } from "../../../sites/shared/level-counts.js";

/** The kit's own part (arrival-time.ts, tested there): it gives each figure once, those known already at once. */
const arrival = vi.hoisted(() => ({ known: [] as [string, number][], hear: (_figure: string, _ms: number) => {} }));
vi.mock("nswp-sdk/three", () => ({ onArrivalTimed(run: typeof arrival.hear) { for (const [figure, ms] of arrival.known) run(figure, ms); arrival.hear = run; return () => {}; } }));

const script = (site: string) => readFileSync(fileURLToPath(new URL(`../../../sites/${site}/src/usage-client.js`, import.meta.url)), "utf8");

function visit(site: "tour" | "arcade", o: { told?: boolean; origin?: string; dnt?: boolean; webdriver?: boolean; unseen?: boolean; cookie?: string; agent?: string } = {}) {
  let clock = 0;
  const sent: Record<string, string>[] = [];
  const kept = new Map<string, string>([...(o.told ? [["bitpulse.usage.words", "3"]] : []), ...(o.unseen ? [["nswp:unseen", "1"]] : [])] as [string, string][]);
  const jar = new Map(o.cookie ? [o.cookie.split("=") as [string, string]] : []);
  const document = {
    get cookie() { return [...jar].map((c) => c.join("=")).join("; "); },
    set cookie(said: string) {
      const [name, value] = said.split(";")[0]!.split("=") as [string, string];
      if (/Max-Age=0$/.test(said)) jar.delete(name); else jar.set(name, value);
    }, visibilityState: "visible", body: {}, addEventListener() {}, removeEventListener() {},
    createElement: () => ({ getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? (s: string) => ({ width: s.length * 16 }) : () => {}), set: () => true }) }) };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {} };
  window.top = window;
  const globals = {
    window, document, innerWidth: 1600, innerHeight: 900,
    location: { origin: o.origin ?? `https://${site}.bitblocks.network`, ancestorOrigins: [] },
    navigator: { userAgent: o.agent ?? "Mozilla/5.0 (X11; Linux x86_64) Chrome/150", doNotTrack: o.dnt ? "1" : null, webdriver: !!o.webdriver, userActivation: { isActive: true } },
    localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
    performance: { now: () => clock },
    fetch: (_url: string, init: { body: string }) => (sent.push(JSON.parse(init.body)), Promise.resolve()),
    setInterval: () => 0, clearInterval() {},
    HTMLElement: class {},
  };
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v);
  // eslint-disable-next-line no-new-func
  Function(script(site))();
  let row: { on(): boolean; act(): void; label(): string; detail(): string } | undefined;
  let said = "";
  let panel: { onPress(x: number, y: number): void; onClose(): void; aspect: number } | undefined;
  let place: ReturnType<typeof boardPlace> | undefined;
  let hung = 0;
  const xr = { isPresenting: false, getSession: () => null };
  const scene = new THREE.Scene();
  const kit = {
    scene, accent: new THREE.Color(0xffffff), head: new THREE.Vector3(0, 1.6, 5), sound() {}, crossingActive: () => false, editorCovered: () => false,
    editorXR: () => xr,
    controls: { add: (r?: typeof row) => { if (r) row = r; }, say(text: string) { said = text; } },
    panel: (content: NonNullable<typeof panel>, at: typeof place) => { panel = content; place = at; hung++; return () => content.onClose(); },
  };
  const level = countLevel(kit as unknown as Parameters<typeof countLevel>[0], site);
  const camera = new THREE.PerspectiveCamera();
  camera.position.copy(kit.head);
  camera.updateMatrixWorld();
  /** A headset's eye as three gives it: no parent, its own matrix in the room, and where the visitor stands only in `matrixWorld`. */
  const eye = new THREE.PerspectiveCamera();
  eye.position.set(0, 1.6, 0);
  eye.updateMatrix();
  eye.matrixWorld.makeTranslation(0, 1.6, 5);
  eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
  return {
    level, sent, kept, scene, xr, eye, said: () => said, place: () => place!, hung: () => hung, row: () => row, panel: () => panel,
    names: () => sent.map((b) => [b.count, b.a, b.b].filter(Boolean).join(" ")),
    wait(seconds: number) { for (let i = 0; i < seconds * 10; i++) { clock += 100; level.update(); } },
    look(seconds: number) { for (let i = 0; i < seconds * 10; i++) { clock += 100; level.update(); for (const c of [...scene.children]) (c as THREE.Mesh).onBeforeRender(null as never, null as never, xr.isPresenting ? eye : camera, null as never, null as never, null as never); } },
  };
}
afterEach(() => {
  vi.unstubAllGlobals();
  arrival.known = [];
  arrival.hear = () => {};
});

describe("a visitor told before", () => {
  it("walks the Tour: each part once, the finish with its time, and the door", () => {
    const v = visit("tour", { told: true });
    v.wait(1);
    expect(v.panel()).toBeUndefined();
    for (const a of ["looking", "moving", "doors", "before-you-go", "home", "home"]) v.level.area(`tour.${a}`);
    v.wait(75);
    v.level.finished();
    v.level.next("arcade");
    expect(v.names()).toEqual(["level-start tour desktop", "level-area tour.looking", "level-area tour.moving", "level-area tour.doors",
      "level-area tour.before-you-go", "level-area tour.home", "level-end tour finished", "level-time tour 1-2m", "level-next tour arcade"]);
    expect(v.sent.every((b) => b.app === "worlds")).toBe(true);
  });
  it("plays the Arcade twice, and any door but our two is only 'other'", () => {
    const v = visit("arcade", { told: true });
    v.wait(1);
    for (const a of ["first", "four", "eight", "twelve"]) v.level.area(`arcade.${a}`);
    v.level.finished(28_000);
    v.level.again();
    expect(v.names().slice(-3)).toEqual(["level-end arcade finished", "level-time arcade under-30s", "level-again arcade"]);
    const t = visit("tour", { told: true });
    t.level.next("main");
    expect(t.names()).toEqual(["level-next tour other"]);
  });
  it("can switch it off in the menu, and nothing goes after", () => {
    const v = visit("tour", { told: true });
    expect(v.row()!.on()).toBe(true);
    v.row()!.act();
    v.wait(1);
    expect(v.row()!.on()).toBe(false);
    expect(v.sent).toEqual([]);
  });
});

describe("a browser that asks sites not to count", () => {
  it("counts nothing until their own press, then says so, shows the words first, and counts for this site", () => {
    const v = visit("tour", { dnt: true });
    v.wait(1);
    expect(v.row()!.on()).toBe(false);
    expect(v.row()!.label()).toBe("Daily counts on this site");
    expect(v.row()!.detail()).toContain("You can turn it on for this site.");
    expect(v.panel()).toBeUndefined();
    v.row()!.act();
    expect(v.row()!.on()).toBe(true);
    expect(v.row()!.detail()).toContain("You turned counting on for this site.");
    expect(v.sent, "not before the words").toEqual([]);
    v.panel()!.onPress(0.2, 0.9);
    v.level.area("tour.looking");
    expect(v.names()).toEqual(["level-start tour desktop", "level-area tour.looking"]);
    v.row()!.act();
    v.level.area("tour.moving");
    expect(v.names()).toHaveLength(2);
  });
  it("stays off, and says so, where the press wasn't in this page", () => {
    const v = visit("tour", { dnt: true });
    v.wait(1);
    (navigator as unknown as { userActivation: { isActive: boolean } }).userActivation.isActive = false;
    v.row()!.act();
    expect(v.row()!.on()).toBe(false);
    expect(v.said()).toBe("Daily counts are still off");
    expect(v.panel()).toBeUndefined();
  });
});

it("turned off on the board and on again in the menu, it shows the words again, and only what comes after is counted", () => {
  const v = visit("tour");
  v.wait(1);
  v.panel()!.onPress(0.5, 0.9);
  v.row()!.act();
  v.level.area("tour.looking");
  expect(v.sent).toEqual([]);
  v.panel()!.onPress(0.2, 0.9);
  expect(v.names()).toEqual(["level-area tour.looking"]);
});

describe("how long the arrival took", () => {
  const BITBROWSER = "Mozilla/5.0 (Linux; Android 10; K) Chrome/150.0.0.0 Mobile VR BitBrowser/1.5";
  it.each(["tour", "arcade"] as const)("counts each figure the kit gives in %s, as a step, with BitBrowser by its name", (site) => {
    arrival.known = [["drawn", 1200]];
    const v = visit(site, { told: true, agent: BITBROWSER });
    arrival.hear("headset", 2100);
    arrival.hear("busy", 0);
    expect(v.names()).toEqual(["world-drawn 700ms-1.5s bitbrowser", "world-headset 1.5-3s bitbrowser", "world-busy none bitbrowser"]);
  });
  it("waits for the words like every other count, and sends nothing for a figure that isn't one or isn't given", () => {
    arrival.known = [["drawn", 9000]];
    const v = visit("tour");
    v.wait(1);
    arrival.hear("busy", NaN);
    expect(v.sent).toEqual([]);
    v.panel()!.onPress(0.2, 0.9);
    expect(v.names()).toEqual(["world-drawn over-8s desktop", "level-start tour desktop"]);
  });
  it("names the Quest's own browser as one, and BitBrowser before the headset it says", () => {
    expect([arrivalDevice("X11; Linux x86_64; Quest 3S) OculusBrowser/40"), arrivalDevice("Android 14; Quest 3S) VR BitBrowser/1.5"), arrivalDevice("Android 15 Mobile")]).toEqual(["quest-3s", "bitbrowser", "phone"]);
  });
});

it("counts no view before the words were shown", () => {
  for (const site of ["tour", "arcade"]) expect(script(site)).toContain("sent.has(slot) || needsNotice() || !ready()");
});

describe("a visitor not told yet", () => {
  it("sends nothing until OK, then what was held", () => {
    const v = visit("tour");
    v.wait(3);
    v.level.area("tour.looking");
    expect(v.sent).toEqual([]);
    v.panel()!.onPress(0.9, 0.9);
    expect(v.sent, "turning the page answers nothing").toEqual([]);
    v.panel()!.onPress(0.2, 0.9);
    expect(v.names()).toEqual(["level-start tour desktop", "level-area tour.looking"]);
    expect(v.scene.children).toHaveLength(0);
  });
  it("counts the words as shown after ten seconds in view, not before", () => {
    const v = visit("tour");
    v.wait(1);
    v.look(9);
    expect(v.sent).toEqual([]);
    v.look(2);
    expect(v.names()).toEqual(["level-start tour desktop"]);
  });
  it("goes by itself ten seconds after that, and counting stays on", () => {
    const v = visit("tour");
    v.look(19);
    expect(v.scene.children).toHaveLength(1);
    v.look(3);
    expect(v.scene.children).toHaveLength(0);
    expect(v.row()!.on()).toBe(true);
    expect(v.kept.get("bitpulse.usage.words")).toBe("3");
  });
  it("stays while its whole text is open beside them", () => {
    const v = visit("tour");
    v.wait(1);
    v.panel()!.onPress(0.9, 0.9);
    v.look(60);
    expect(v.scene.children).toHaveLength(1);
    v.panel()!.onPress(0.9, 0.9);
    v.look(12);
    expect(v.scene.children).toHaveLength(0);
  });
  it("never seen, it stays, and nothing is counted", () => {
    const v = visit("tour");
    v.wait(120);
    expect(v.scene.children).toHaveLength(1);
    expect(v.sent).toEqual([]);
  });
  it("in a headset the words count as shown too, and looking whether they are in view leaves the headset's camera alone", () => {
    const v = visit("tour");
    v.xr.isPresenting = true;
    const [world, inverse] = [v.eye.matrixWorld.clone(), v.eye.matrixWorldInverse.clone()];
    v.look(12);
    expect(v.eye.matrixWorld.equals(world) && v.eye.matrixWorldInverse.equals(inverse)).toBe(true);
    expect(v.names()).toEqual(["level-start tour desktop"]);
  });
  it("stands anew once for a headset put on while it stands, with what was seen of it, and answers nothing by that", () => {
    const v = visit("tour");
    v.look(6);
    const flat = v.place();
    v.xr.isPresenting = true;
    v.look(2);
    expect(v.hung()).toBe(2);
    expect(v.place()).not.toEqual(flat);
    expect(v.sent).toEqual([]);
    expect(v.kept.get("bitpulse.usage.words")).toBeUndefined();
    v.look(3);
    expect(v.names()).toEqual(["level-start tour desktop"]);
    v.look(12);
    expect(v.hung()).toBe(2);
    expect(v.scene.children).toHaveLength(0);
  });
  it("told on another page of bitblocks.network, finds no board here", () => {
    const v = visit("tour", { cookie: "__Secure-bpTold=3" });
    v.wait(1);
    expect(v.panel()).toBeUndefined();
    expect(v.names()).toEqual(["level-start tour desktop"]);
  });
  it("where the browser asks sites not to count: nothing until they switch it on themselves, and then the board first", () => {
    const v = visit("tour", { dnt: true });
    v.wait(1);
    expect(v.panel()).toBeUndefined();
    v.row()!.act();
    expect(v.row()!.on()).toBe(true);
    expect(v.sent).toEqual([]);
    v.panel()!.onPress(0.2, 0.9);
    expect(v.names()).toEqual(["level-start tour desktop"]);
  });
  it("sends nothing after Turn off", () => {
    const v = visit("tour");
    v.wait(1);
    v.panel()!.onPress(0.5, 0.9);
    v.level.area("tour.looking");
    v.wait(5);
    expect(v.sent).toEqual([]);
    expect(v.kept.get("bitpulse.usage.v1")).toBe("off");
  });
});

it.each([["another address", { origin: "https://tour.test" }], ["Do Not Track", { dnt: true }], ["a browser driven by a script", { webdriver: true }], ["a browser set aside for our own looks", { unseen: true }]])(
  "sends nothing and stands no board with %s", (_name, o) => {
    const v = visit("tour", { told: false, ...o });
    v.wait(2);
    v.level.area("tour.looking");
    v.level.finished();
    expect(v.sent).toEqual([]);
    expect(v.panel()).toBeUndefined();
  });

it("reads a press only on the board's buttons", () => {
  expect(boardPress(0.2, 0.9, 1.4)).toBe("ok");
  expect(boardPress(0.5, 0.9, 1.4)).toBe("off");
  expect(boardPress(0.8, 0.9, 1.4)).toBe("more");
  expect(boardPress(0.2, 0.4, 1.4)).toBeNull();
});

it("names its buttons where a press finds them, all on the picture and none over another", () => {
  const found = boardButtons(1.4);
  expect(found.map((b) => boardPress(b.x + b.w / 2, b.y + b.h / 2, 1.4))).toEqual(["ok", "off", "more"]);
  for (const b of found) for (const x of [b.x + 0.001, b.x + b.w - 0.001]) for (const y of [b.y + 0.001, b.y + b.h - 0.001]) expect(boardPress(x, y, 1.4)).toBe(b.id);
  expect(found[0]!.x + found[0]!.w).toBeLessThan(found[1]!.x);
  expect(found[1]!.x + found[1]!.w).toBeLessThan(found[2]!.x);
  expect(found[2]!.x + found[2]!.w).toBeLessThan(1);
  expect(found.map((b) => b.careful)).toEqual([undefined, undefined, false]);
});

describe("where the board stands", () => {
  const eye = { x: 0, y: 1.6, z: 5 };
  // The Tour's guide and first ring, and what else may be there: the main door on either side, the first sign.
  const guide = { at: [-2.2, 1.4], half: 0.4, high: 1.8 } as const;
  const ring = { at: [0, 1], half: 1.05, flat: true } as const;
  const door = (x: number, z: number) => ({ at: [x, z] as const, half: 1.28, high: 4 });
  const bearing = (x: number, z: number, from: { x: number; z: number }) => (Math.atan2(x - from.x, from.z - z) * 180) / Math.PI;
  /** The directions the board covers, in degrees across and up. */
  const covers = (p: ReturnType<typeof boardPlace>, from: { x: number; y: number; z: number }) => {
    const a = bearing(p.position[0], p.position[2], from);
    return { left: a - 12, right: a + 12, low: p.pitch - 9, high: p.pitch + 9 };
  };
  it("low and to the right at a desk, turned to whoever arrives", () => {
    const p = boardPlace(eye, 16 / 9, 1.4, [guide, ring]);
    expect(p.pitch).toBeLessThan(-10);
    expect(p.position[0]).toBeGreaterThan(0.7);
    expect(p.yaw).toBeCloseTo(-bearing(p.position[0], p.position[2], eye), 5);
  });
  it.each([[16 / 9, 0], [4 / 3, 0], [1.2, 0], [16 / 9, -2.4], [16 / 9, 2.4], [0.51, 0], [0.46, 0], [0.51, 1.2]])("covers neither the guide nor the first ring (screen %f, arrived at %f)", (screen, x) => {
    const from = { ...eye, x };
    const c = covers(boardPlace(from, screen, 1.4, [guide, ring]), from);
    const g = bearing(-2.2, 1.4, from);
    const inWay = (at: number, half: number, low: number, high: number) => c.left < at + half && c.right > at - half && c.low < high && c.high > low;
    expect(inWay(g, 5, -23, 2)).toBe(false);
    expect(inWay(bearing(0, 1, from), 11, -24, -19)).toBe(false);
  });
  it("covers no door, on whichever side it stands", () => {
    for (const [x, z] of [[3.08, 1.06], [-3.08, 1.06], [2.5, 0.67], [4.2, 0]] as const) {
      const c = covers(boardPlace(eye, 16 / 9, 1.4, [guide, ring, door(x, z)]), eye);
      const far = Math.hypot(x, z - 5);
      const half = (Math.atan(1.28 / far) * 180) / Math.PI;
      const at = bearing(x, z, eye);
      const floor = (-Math.atan(1.6 / far) * 180) / Math.PI;
      const top = (Math.atan(2.4 / far) * 180) / Math.PI;
      expect(c.left < at + half && c.right > at - half && c.low < top - 1 && c.high > floor + 1, `door at ${x}, ${z}`).toBe(false);
    }
  });
  it.each([[1280, 720], [1100, 700], [1920, 950], [1024, 768], [390, 760], [360, 640], [844, 390]])("all of it in view, its title too, and under nothing the page draws there (%i by %i)", (wide, high) => {
    for (const doors of [[], [door(3.08, 1.06)], [door(-3.08, 1.06)]]) {
      const p = boardPlace(eye, wide / high, 1.55, [guide, ring, ...doors], pageParts(wide, high));
      const o = new THREE.Object3D();
      o.position.set(...p.position);
      o.rotation.set((p.pitch * Math.PI) / 180, (p.yaw * Math.PI) / 180, 0, "YXZ");
      o.scale.setScalar(p.width);
      o.updateMatrixWorld();
      const c = new THREE.PerspectiveCamera(70, wide / high, 0.05, 700);
      c.position.set(eye.x, eye.y, eye.z);
      c.updateMatrixWorld();
      // The kit's title bar stands on the picture: 0.012 and 0.085 of its width (panels.ts), and a frame all round.
      const on = [[-0.515, 0.5 / 1.55 + 0.112], [0.515, 0.5 / 1.55 + 0.112], [-0.515, -0.5 / 1.55 - 0.015], [0.515, -0.5 / 1.55 - 0.015]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(o.matrixWorld).project(c));
      const [l, r, b, t] = [Math.min(...on.map((q) => q.x)), Math.max(...on.map((q) => q.x)), Math.min(...on.map((q) => q.y)), Math.max(...on.map((q) => q.y))];
      expect(l > -1 && r < 1 && b > -1 && t < 1).toBe(true);
      for (const [pl, pr, pb, pt] of pageParts(wide, high)) expect(l < pr - 1e-6 && r > pl + 1e-6 && b < pt - 1e-6 && t > pb + 1e-6).toBe(false);
    }
  });
  it("in a headset, clear of the menu, which is open as somebody first arrives", () => {
    // The Arcade as it stands: its lantern ahead, a door on either side, the main door, and its two signs.
    const sign = (y: number, w: number, h: number) => ({ at: [0, -4.5] as const, half: w / 2, low: y - h / 2, high: y + h / 2, light: true });
    const arcade = [{ at: [0, -1.6] as const, half: 2, low: 0.4, high: 2.1 }, door(-6.5, -3), door(6.5, -3), door(4.18, 0.02), sign(3.9, 4.2, 1.35), sign(2.45, 3.2, 0.8)];
    for (const keep of [arcade, [guide, ring, door(3.08, 1.06)], []]) for (const y of [1.15, 1.6, 1.8]) {
      const from = { ...eye, y };
      const c = covers(boardPlace(from, 1.2, 1.55, keep, [MENU_PART]), from);
      // The menu as the made-up headset drew it: 12 degrees left to 20 right, from 8 under level down.
      expect(c.left < 20 && c.right > -12 && c.low < -8).toBe(false);
    }
  });
  it("in a headset, never in front of the face", () => {
    for (const y of [1.15, 1.6, 1.8]) {
      const c = covers(boardPlace({ ...eye, y }, 1.2, 1.4, [guide, ring]), { ...eye, y });
      expect(c.left < 8 && c.right > -8 && c.low < 8 && c.high > -8).toBe(false);
    }
  });
});

it("tells how smooth a headset ran once, after half a minute, and takes no pause for a slow picture", () => {
  const s = new Smoothness();
  let now = 0;
  const told: number[] = [];
  const run = (seconds: number, ms: number) => { for (let i = 0; i < (seconds * 1000) / ms; i++) { now += ms; const r = s.frame(now, 72); if (r !== null) told.push(r); } };
  run(10, 1000 / 72);
  now += 60_000;
  run(40, 1000 / 36);
  expect(told).toHaveLength(1);
  expect(shareWord(told[0]!)).toBe("50-80");
  expect(new Smoothness().frame(1, undefined)).toBeNull();
});

it("names a device by four words only", () => {
  expect([deviceWord("Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/40"), deviceWord("Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/40"), deviceWord("Android 15 Mobile"), deviceWord("X11; Linux x86_64"),
    deviceWord("Mozilla/5.0 (Linux; Android 10; K) Chrome/150.0.0.0 Mobile VR BitBrowser/1.5"), deviceWord("Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5")])
    .toEqual(["quest-3s", "unknown", "phone", "desktop", "unknown", "unknown"]);
});
