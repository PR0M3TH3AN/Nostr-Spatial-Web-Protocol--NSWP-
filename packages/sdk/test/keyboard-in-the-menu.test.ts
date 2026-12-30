/**
 * Writing in a field of the menu in a headset (key-sheet.ts, console-sheet.ts, in-front.ts): the keys are the lower part
 * of the menu's own sheet. Here nobody has a hand tracked, so it stands in front of the eyes meanwhile (on an arm: written-on-the-arm.test.ts).
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createConsole } from "../src/console.js";
import { createInFront, IN_FRONT } from "../src/in-front.js";
import { createKeyboard } from "../src/keyboard.js";
import { createMenuAim } from "../src/menu-aim.js";
import { createControls } from "../src/ui/model.js";
import type { WorldSigner } from "../src/signer.js";
import type { Voice, VoiceState } from "../src/speech.js";
import { useWorldSigner } from "../src/ui/identity.js";

const g = globalThis as Record<string, unknown>;
/** How many canvas pixels were drawn over anew, by the size of the canvas. */
let cleared: number[] = [];
/** What was drawn: each colour filled with, and each word with the colour it had. */
let fills: string[] = [];
let written: [string, string][] = [];
const canvas = () => {
  const c: Record<string, unknown> = { width: 0, height: 0, style: {}, addEventListener() {}, remove() {}, focus() {} };
  let ink = "";
  const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "canvas" ? c : key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "clearRect" ? () => void cleared.push((c.width as number) * (c.height as number)) : key === "fillText" ? (s: string) => void written.push([s, ink]) : () => pen), set: (_t, key, value) => (key === "fillStyle" && typeof value === "string" && fills.push((ink = value)), true), apply: () => pen });
  c.getContext = () => pen;
  return c;
};
beforeEach(() => {
  cleared = [];
  fills = [];
  written = [];
  g.addEventListener = g.removeEventListener = () => {};
  g.Path2D = class {};
  g.document = { createElement: canvas, body: { append() {} } };
});
afterEach(() => {
  for (const k of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[k];
  vi.useRealTimers();
});

function world(o: { olderPage?: boolean; session?: EventTarget } = {}) {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const heard = new Set<() => void>();
  let to: Parameters<Voice["toggle"]>[0] | null = null;
  const voice = {
    source: null as Voice["source"], state: "idle" as VoiceState, cancelled: 0,
    toggle(into: Parameters<Voice["toggle"]>[0]) {
      to = into;
      voice.go(voice.state === "listening" ? "working" : "listening");
    },
    cancel: () => void voice.cancelled++,
    subscribe: (fn: () => void) => (heard.add(fn), () => heard.delete(fn)),
    go(state: VoiceState) {
      voice.state = state;
      heard.forEach((fn) => fn());
    },
    get to() { return to!; },
  };
  const controls = createControls({ title: "A world" });
  const ran: string[] = [];
  controls.add({ id: "look-for", section: "play", kind: "field", about: "search", label: "Search the songs", act: (typed) => void ran.push(typed ?? "") });
  controls.add({ id: "other", section: "play", label: "Something else", act: () => void ran.push("other") });
  const keyboard = createKeyboard({ scene, camera, voice: voice as unknown as Voice, ...(o.session ? { session: () => o.session as XRSession } : {}) });
  const renderer = { xr: { getControllerGrip: () => new THREE.Group(), getSession: () => null, isPresenting: true } } as unknown as THREE.WebGLRenderer;
  const xr = createConsole(controls, { renderer, rig, ask: (a) => keyboard.ask(a) });
  scene.add(xr.group);
  const menus = createMenuAim(scene, { console: xr, panels: { keyboard, pick: (r) => keyboard.pick(r), aim: (h) => keyboard.aim(h), press: (h) => keyboard.press(h), boards: () => keyboard.boards() } });
  let t = 1;
  let aside = false;
  const ray = () => {
    const from = new THREE.Vector3(0.1, 1.2, 0);
    return { at: (p: THREE.Vector3) => new THREE.Raycaster(from.clone(), p.clone().sub(from).normalize()) };
  };
  const frames = (seconds = 1 / 72, hand?: THREE.Raycaster) => {
    for (const end = t + seconds; t < end - 1e-9; ) {
      t += 1 / 72;
      if (o.olderPage && keyboard.open && !aside) xr.setOpen(!(aside = true));
      keyboard.update(t);
      xr.update(1 / 72, camera, true);
      if (o.olderPage && keyboard.open) xr.group.visible = false;
      scene.updateMatrixWorld(true);
      if (hand) menus.update(1 / 72, camera, [{ hand: 0, down: false }], { ray: () => hand });
    }
  };
  controls.signal("show:play");
  frames(1);
  const press = (label: string) => xr.pressLabelled(label);
  const key = (id: string) => ray().at(keyboard.pointOf(`kb:${id}`)!);
  const strike = (...ids: string[]) => {
    for (const id of ids) {
      menus.down(key(id), 0);
      menus.up(key(id), 0);
    }
  };
  return { scene, rig, camera, controls, keyboard, xr, menus, voice, ran, frames, press, key, strike, ray };
}

describe("a field of the menu, written in", () => {
  it("has its keys on the menu's own sheet, and the words go where the row sends them", async () => {
    const w = world();
    expect(w.press("Search the songs")).toBe(true);
    w.frames(1);
    expect(w.keyboard.open).toBe(true);
    expect(w.keyboard.inMenu).toBe(true);
    expect(w.keyboard.group.visible).toBe(false);
    expect(w.xr.open).toBe(true);
    const on = w.keyboard.boards()[0]!;
    expect(on.surface.name).toContain("sheet");
    expect(w.xr.group.getObjectById(on.surface.id)).toBe(on.surface);
    w.strike("o", "w", "l");
    expect(w.keyboard.info().value).toBe("Owl");
    w.strike("done");
    await Promise.resolve();
    await new Promise((r) => setTimeout(r));
    expect(w.ran).toEqual(["Owl"]);
    expect(w.keyboard.open).toBe(false);
    expect(w.xr.open).toBe(true);
  });

  it("has keys that fit what is asked: a pad for a number or a color, and an address as it is written", async () => {
    const w = world();
    const got: string[] = [];
    for (const fits of ["number", "color", "plain"] as const) w.controls.add({ id: fits, section: "play", kind: "field", fits, does: "Set", label: `The ${fits}`, act: (typed) => void got.push(typed ?? "") });
    const sizes = new Set<number>();
    const field = async (label: string, ...ids: string[]) => {
      w.frames(1);
      expect(w.press(label)).toBe(true);
      w.frames(1);
      const { boxes, height } = w.keyboard.boards()[0]!;
      const keys = boxes.filter((b) => b.id !== "kb:words");
      for (const [i, a] of keys.entries()) for (const b of keys.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.id} and ${b.id}`).toBe(true);
      sizes.add(height);
      w.strike(...ids);
      const { value } = w.keyboard.info();
      w.strike("done");
      await new Promise((r) => setTimeout(r));
      return value;
    };
    expect(await field("The number", "-", "2", ".", "4")).toBe("-2.4");
    expect(await field("The color", "#", "8", "e", "c", "a")).toBe("#8eca");
    expect(await field("The plain", "n", "p", "u", "b", "1")).toBe("npub1");
    expect(got).toEqual(["-2.4", "#8eca", "npub1"]);
    // A pad has no letters, and ABC brings them: on a sheet of the same size, still with no capital, and the way back.
    w.frames(1);
    w.press("The number");
    w.frames(1);
    expect(w.keyboard.pointOf("kb:q")).toBeNull();
    const tall = w.keyboard.boards()[0]!.height;
    w.strike("layer");
    w.frames(1);
    w.strike("q");
    expect(w.keyboard.info()).toMatchObject({ value: "q", layer: "letters" });
    expect(w.keyboard.boards()[0]!.height).toBe(tall);
    w.strike("layer");
    w.frames(1);
    w.strike("%", "layer");
    w.frames(1);
    w.strike("7");
    expect(w.keyboard.info()).toMatchObject({ value: "q%7", layer: "number" });
  });

  it("stands in front of the eyes, facing them, and comes along when they walk and turn", () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    const eye = new THREE.Vector3();
    const facing = new THREE.Vector3();
    const there = () => {
      w.camera.getWorldPosition(eye);
      const at = w.xr.group.position.clone().sub(eye);
      w.xr.group.getWorldDirection(facing);
      return { far: at.length(), squarely: -facing.dot(at.normalize()), ahead: at.dot(w.camera.getWorldDirection(new THREE.Vector3())) };
    };
    const seen = () => {
      const { far, squarely, ahead } = there();
      expect(far).toBeCloseTo(IN_FRONT.away, 1);
      expect(squarely).toBeGreaterThan(0.99);
      expect(ahead).toBeGreaterThan(0.9);
    };
    seen();
    w.rig.position.set(4, 0, -7);
    w.rig.rotation.y = Math.PI / 2;
    w.frames();
    seen();
  });

  it("draws nothing anew as the hand goes from key to key, and only the field as a letter is typed", () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    w.strike("o", "w");
    w.frames(0.1);
    cleared = [];
    for (const k of ["a", "s", "d", "f", "g"]) w.frames(0.4, w.key(k));
    expect(cleared).toEqual([]);
    w.strike("l");
    w.frames(0.4, w.key("l"));
    expect(cleared).toHaveLength(1);
    expect(cleared[0]).toBeLessThan(480 * 2 * 160 * 2);
  });

  it("lets nothing through its ground, over whatever stands behind it", () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    const glass = (a: string) => fills.filter((f) => f === `rgba(10, 16, 24, ${a})`).length;
    expect(glass("1")).toBeGreaterThan(0);
    // A letter draws the field alone: on the same ground, not on the menu's glass, which is a twentieth clear.
    fills = [];
    w.strike("o");
    w.frames(0.1);
    expect(fills).toContain("rgba(10, 16, 24, 1)");
    expect(fills).not.toContain("rgba(10, 16, 24, 0.95)");
  });

  it("has Speak in its place where nothing can listen: dim, and it says why; lit as soon as something can", () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    const ink = () => written.filter(([s]) => s === "Speak").at(-1)![1];
    const at = w.keyboard.pointOf("kb:mic")!.clone();
    expect(ink()).toMatch(/, 0\.4\)$/);
    w.voice.source = { name: "your computer", private: true };
    w.voice.go("idle");
    w.frames(0.1);
    expect(ink()).toMatch(/, 1\)$/);
    expect(w.keyboard.pointOf("kb:mic")!.distanceTo(at)).toBeLessThan(1e-6);
  });

  it("with no arm up to go home to, stays as large as it was read, till it is put away", async () => {
    const w = world();
    w.xr.setOpen(true);
    w.frames(0.5);
    const arms = w.xr.group.scale.x;
    expect(arms).toBeLessThan(1);
    w.press("Search the songs");
    w.frames(1);
    w.strike("o", "done");
    await new Promise((r) => setTimeout(r));
    w.frames(1);
    expect(w.keyboard.open).toBe(false);
    expect(w.xr.open).toBe(true);
    expect(w.xr.group.scale.x).toBe(1);
    w.xr.setOpen(false);
    w.xr.setOpen(true);
    w.frames(0.5);
    expect(w.xr.group.scale.x).toBe(arms);
  });

  it("is over when another row is pressed, which is done, and what was typed waits in its field", async () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    w.strike("o", "w");
    w.press("Something else");
    await new Promise((r) => setTimeout(r));
    expect(w.ran).toEqual(["other"]);
    expect(w.keyboard.open).toBe(false);
    w.frames(0.1);
    w.press("Search the songs");
    expect(w.keyboard.info().value).toBe("Ow");
  });

  it("opens with what it holds, and cleared, says so to its row; one that held nothing is not sent empty", async () => {
    const w = world();
    const got: (string | undefined)[] = [];
    w.controls.add({ id: "sign", section: "play", kind: "field", label: "Words of the sign", holds: () => "Hi", act: (typed) => void got.push(typed) });
    w.press("Words of the sign");
    w.frames(1);
    expect(w.keyboard.info().value).toBe("Hi");
    w.strike("clear", "done");
    await new Promise((r) => setTimeout(r));
    expect(got).toEqual([""]);
    w.press("Search the songs");
    w.frames(1);
    w.strike("done");
    await new Promise((r) => setTimeout(r));
    expect(w.ran).toEqual([]);
  });

  it("goes on on a sheet of its own where a page puts the menu away for a keyboard, as pages did", () => {
    const w = world({ olderPage: true });
    w.press("Search the songs");
    w.frames(0.5);
    expect(w.keyboard.open).toBe(true);
    expect(w.keyboard.inMenu).toBe(false);
    expect(w.keyboard.group.visible).toBe(true);
    w.strike("o");
    expect(w.keyboard.info().value).toBe("O");
  });

  it("is closed with the menu", () => {
    const w = world();
    w.press("Search the songs");
    w.frames(1);
    vi.spyOn(performance, "now").mockReturnValue(performance.now() + 5000);
    w.xr.setOpen(false);
    expect(w.keyboard.open).toBe(false);
    vi.restoreAllMocks();
  });
});

describe("words typed and not sent", () => {
  const done = () => new Promise((r) => setTimeout(r));
  /** A headset's menu with letters, a public feed and somebody signed in, or not. */
  const people = () => {
    const w = world();
    const went: string[] = [];
    const letter = (name: string, key?: string) => w.controls.letters.attach({ with: name, ...(key ? { key } : {}), lines: () => [], send: async (t) => (went.push(`${name} ${key ?? ""}: ${t}`), { ok: true, said: "" }) });
    const feed = (who = "Me") => w.controls.feed.attach({ who, send: async (t) => (went.push(`post by ${who}: ${t}`), { ok: true, said: "" }) });
    const signer = { state: "unlocked", pubkey: "me", fns: new Set<() => void>(), onChange: (fn: () => void) => (signer.fns.add(fn), () => signer.fns.delete(fn)), dispose() {} };
    const as = (key: string | null) => {
      Object.assign(signer, { state: key ? "unlocked" : "locked", pubkey: key });
      signer.fns.forEach((fn) => fn());
    };
    useWorldSigner(signer as unknown as WorldSigner);
    as("me");
    const side = (name: string) => (w.xr.press(`chat:chat-tab:${name}`), w.frames(0.1));
    const write = () => (w.xr.press("chat:chat-write"), w.frames(0.1), w.keyboard.info().value);
    const close = async () => (w.keyboard.cancel(), await done(), w.frames(0.1));
    letter("Ada", "a1");
    feed();
    w.controls.signal("open:letters");
    w.frames(1);
    return { ...w, went, letter, feed, as, side, write, close };
  };

  it("to one person are there again for that person, and nowhere else: not in a post, nor for someone of the same name", async () => {
    const w = people();
    expect(w.write()).toBe("");
    w.strike("s", "e", "c");
    await w.close();
    w.letter("Ada", "a2");
    w.frames(0.1);
    expect(w.write()).toBe("");
    await w.close();
    w.side("feed");
    expect([w.write(), w.keyboard.info().title]).toEqual(["", "Write a post, for anyone to read."]);
    w.strike("done");
    await done();
    expect(w.went).toEqual([]);
    w.side("letters");
    w.letter("Ada", "a1");
    w.frames(0.1);
    expect(w.write()).toBe("Sec");
    await w.close();
    // Where nothing says which conversation it is, each time one is put up is another.
    w.letter("Bob");
    w.frames(0.1);
    w.write();
    w.strike("h", "i");
    await w.close();
    expect(w.write()).toBe("Hi");
    await w.close();
    w.letter("Bob");
    w.frames(0.1);
    expect(w.write()).toBe("");
  });

  it("are forgotten as they sign out, or somebody else signs in", async () => {
    for (const next of [null, "somebody else"]) {
      const w = people();
      w.write();
      w.strike("s", "e", "c");
      await w.close();
      w.press("Search the songs");
      w.frames(0.1);
      w.strike("o", "w");
      await w.close();
      w.as(next);
      w.as("me");
      expect(w.write()).toBe("");
      await w.close();
      w.press("Search the songs");
      w.frames(0.1);
      expect(w.keyboard.info().value).toBe("");
      // Being written as it happens: it isn't kept either.
      w.strike("o", "w");
      w.as(next);
      await w.close();
      w.press("Search the songs");
      w.frames(0.1);
      expect(w.keyboard.info().value).toBe("");
      w.keyboard.cancel();
    }
  });

  it("never go to a conversation that came up meanwhile: the writing is over, and they wait for whom they were for", async () => {
    const w = people();
    w.write();
    w.strike("s", "e", "c");
    w.letter("Bob", "b1");
    w.strike("done");
    await done();
    w.write();
    w.strike("s", "e", "c");
    w.letter("Ada", "a1");
    w.frames(0.1);
    await done();
    expect([w.keyboard.open, w.went]).toEqual([false, []]);
    w.side("feed");
    w.write();
    w.strike("h", "i");
    w.as("somebody else");
    w.feed("Else");
    w.strike("done");
    await done();
    expect(w.went).toEqual([]);
  });

  it("wait in a row only for what it is about, and while that is as it was; a row that doesn't say opens with what it holds", async () => {
    const w = world();
    let [block, angle] = ["one", "12"];
    const got: string[] = [];
    const row = { section: "play", kind: "field" as const, fits: "number" as const, holds: () => angle, act: (v?: string) => void got.push(v ?? "") };
    w.controls.add({ ...row, id: "angle", label: "Angle" }, { ...row, id: "turn", label: "Turn", about: () => block });
    w.frames(0.1);
    const open = (label: string) => (w.press(label), w.frames(0.1), w.keyboard.info().value);
    const close = async () => (w.keyboard.cancel(), await done());
    for (const label of ["Angle", "Turn"]) {
      [block, angle] = ["one", "12"];
      expect(open(label)).toBe("12");
      await close(); // looked at, nothing typed
      angle = "0"; // another block is chosen
      expect(open(label)).toBe("0");
      w.strike("5");
      await close();
      block = "two"; // and another, with the same angle
      expect(open(label)).toBe("0");
      await close();
      block = "one";
      expect(open(label)).toBe(label === "Turn" ? "05" : "0");
      await close();
      angle = "90"; // changed meanwhile, by hand or by someone else
      expect(open(label)).toBe("90");
      await close();
    }
    expect(got).toEqual([]);
  });
});

describe("the headset's session over with the keyboard up", () => {
  const done = () => new Promise((r) => setTimeout(r));
  const keys = () => {
    const heard = new Set<string>();
    g.addEventListener = (name: string) => heard.add(name);
    g.removeEventListener = (name: string) => heard.delete(name);
    return heard;
  };
  it("is put away at once, takes no key at the desk, and what was typed waits in its field", async () => {
    const heard = keys();
    const session = new EventTarget();
    const w = world({ session });
    w.press("Search the songs");
    w.frames(0.1);
    w.strike("o", "w");
    expect(heard).toContain("keydown");
    session.dispatchEvent(new Event("end"));
    expect([w.keyboard.open, w.keyboard.group.visible, heard.has("keydown"), heard.has("paste")]).toEqual([false, false, false, false]);
    await done();
    w.press("Search the songs");
    w.frames(0.1);
    expect([w.keyboard.info().value, w.ran]).toEqual(["Ow", []]);
    w.keyboard.cancel();
    const asked = w.keyboard.ask({ title: "A name" });
    session.dispatchEvent(new Event("end"));
    expect(await asked).toBe(null);
  });

  it("while they speak: the words still come, wait in the field, and are sent by nobody", async () => {
    const heard = keys();
    const session = new EventTarget();
    const w = world({ session });
    w.press("Search the songs");
    w.frames(0.1);
    w.strike("mic");
    expect(w.voice.state).toBe("listening");
    session.dispatchEvent(new Event("end"));
    // This voice knows nothing of the session: the keyboard tells it that they have finished.
    await done();
    expect(w.voice.state).toBe("working");
    expect(heard.has("keydown")).toBe(false);
    w.keyboard.update(100);
    w.xr.update(1 / 72, w.camera, false);
    expect([w.keyboard.group.visible, w.voice.cancelled]).toEqual([false, 0]);
    w.voice.to.onText("night owl");
    w.voice.go("idle");
    await done();
    expect([w.keyboard.open, w.ran]).toEqual([false, []]);
    w.xr.setOpen(true);
    w.frames(1);
    w.press("Search the songs");
    w.frames(0.1);
    expect(w.keyboard.info().value.toLowerCase()).toBe("night owl");
  });
});

describe("the words", () => {
  it("are changed where the caret is, which goes where they are pressed", () => {
    const w = world();
    void w.keyboard.ask({ title: "A name", value: "Bell twer" });
    w.frames(0.1);
    w.strike("left", "left", "left", "o");
    expect(w.keyboard.info().value).toBe("Bell tower");
    const words = w.keyboard.pointOf("kb:words")!;
    w.menus.down(w.ray().at(words.clone().add(new THREE.Vector3(-0.27, 0, 0))), 0);
    w.menus.up(w.ray().at(words), 0);
    w.strike("a");
    expect(w.keyboard.info().value.toLowerCase()).toBe("abell tower");
  });

  it("spoken go in at the caret, and Done waits for those still being worked out", async () => {
    const w = world();
    const got = w.keyboard.ask({ title: "A name", value: "Hello there" });
    w.frames(0.1);
    for (let i = 0; i < 5; i++) w.strike("left");
    w.strike("mic");
    expect(w.voice.state).toBe("listening");
    w.voice.to.onWords!("big");
    w.strike("done");
    expect(w.voice.state).toBe("working");
    expect(w.keyboard.open).toBe(true);
    w.voice.to.onText("big blue");
    w.voice.go("idle");
    await expect(got).resolves.toBe("Hello big blue there");
  });

  it("that didn't come keep the keyboard up; Done pressed twice goes on without them", async () => {
    const w = world();
    const got = w.keyboard.ask({ title: "A name", value: "Ada" });
    w.frames(0.1);
    w.strike("mic", "done");
    w.voice.go("kept");
    await Promise.resolve();
    expect(w.keyboard.open).toBe(true);
    w.voice.go("working");
    w.strike("done", "done");
    await expect(got).resolves.toBe("Ada");
    expect(w.voice.cancelled).toBeGreaterThan(0);
  });
});

it("in front: the head's small ways leave it, turning well away brings it", () => {
  const camera = new THREE.PerspectiveCamera();
  const body = new THREE.Group();
  body.add(camera);
  camera.position.set(0, 1.6, 0);
  const thing = new THREE.Object3D();
  const front = createInFront();
  const go = (s: number) => {
    for (let i = 0; i < s * 72; i++) body.updateMatrixWorld(true), front.update(1 / 72, camera, thing);
  };
  front.begin(true);
  go(1);
  const was = thing.position.clone();
  camera.rotation.y = 0.3;
  camera.position.x = 0.05;
  go(1);
  expect(thing.position.distanceTo(was)).toBeLessThan(0.001);
  camera.rotation.y = 1.2;
  go(1);
  expect(thing.position.x).toBeLessThan(-0.5);
});
