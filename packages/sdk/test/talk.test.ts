// addTalk (packages/sdk/src/talk.ts; docs/backlog/dialogue-into-the-kit.md, PR 2): a character used opens their
// conversation in a panel beside them; each line is a thing `interact` means, so a click, a tap or the trigger says it;
// walking away ends it; no number key is ever its. Real presses at a desk, on a phone and in a headset are
// trials/talk.mjs's; this is the logic, with the kit's own controls.
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStore, type Conversation } from "../src/dialogue.js";
import { addTalk, CLICK_AFTER_MS, ENDED_STAYS_S, lineSeconds, OPENING_MS, TALK_HINT, TALK_PANEL, talkLines, WALK_AWAY } from "../src/talk.js";
import { boardPoint, createMenuAim } from "../src/menu-aim.js";
import { createControls } from "../src/ui/model.js";
import { repliesUp } from "../src/replies-up.js";

const GUIDE: Conversation = {
  id: "guide",
  speaker: "Guide",
  start: "hello",
  nodes: {
    hello: {
      says: "Welcome! Ask me anything.",
      options: [
        { say: "Where am I?", to: "where" },
        { say: "Who are you?", do: [{ set: "met-guide" }], to: "who" },
      ],
    },
    where: { says: "In the kit's own world.", options: [{ say: "Thanks.", to: "hello" }] },
    who: { says: "Your guide. That's all." },
  },
};

/** Every talk made here, put away after each test: whether replies are up is the whole page's. */
const made: { dispose(): void }[] = [];
afterEach(() => made.splice(0).forEach((talk) => talk.dispose()));

function world(store = memoryStore(), face?: { speaking(seconds: number): void }) {
  const controls = createControls({ title: "A world" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1.5, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  scene.add(camera);
  // The character, 1.5 m ahead, with a body a ray can meet.
  const who = new THREE.Group();
  who.position.set(0, 0, -1.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.4), new THREE.MeshBasicMaterial());
  body.position.y = 0.9;
  who.add(body);
  scene.add(who);
  scene.updateMatrixWorld(true);
  let presenting = false;
  const said: string[] = [];
  const talk = addTalk(controls, {
    who,
    name: "Guide",
    conversation: GUIDE,
    host: { world: "kit", visitor: "me", store, say: (t) => said.push(t) },
    camera,
    parent: scene,
    presenting: () => presenting,
    ...(face ? { face } : {}),
  });
  made.push(talk);
  const line = (i: number) => talk.panel.getObjectByName(`nswp-talk-line-${i}`)!;
  return { controls, scene, camera, who, talk, said, line, inHeadset: (on: boolean) => void (presenting = on) };
}

describe("addTalk", () => {
  afterEach(() => void vi.useRealTimers());

  it("the visitor's lines: the conversation's, with Goodbye last unless it has a farewell; over, only Goodbye", () => {
    expect(talkLines(null)).toEqual({ lines: ["Goodbye."], own: 0 });
    expect(talkLines({ point: "a", says: "x", options: [{ index: 0, say: "Hi." }] })).toEqual({ lines: ["Hi.", "Goodbye."], own: 1 });
    expect(talkLines({ point: "a", says: "x", options: [{ index: 0, say: "Bye for now." }] }).lines).toEqual(["Bye for now."]);
    expect(talkLines({ point: "a", says: "x", options: [], ended: true })).toEqual({ lines: ["Goodbye."], own: 0 });
  });

  it("no way of playing is told to press a number", () => {
    for (const hint of Object.values(TALK_HINT)) expect(hint).not.toMatch(/\d/);
  });

  it("using them opens it beside them, turned to the visitor, within reach; a line pressed says it, after the press that opened it", async () => {
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    const w = world();
    await Promise.resolve();
    w.controls.meanOn("use", w.who);
    expect(w.talk.isOpen).toBe(true);
    expect(w.talk.panel.visible).toBe(true);
    const v = w.talk.describe();
    expect(v).toMatchObject({ open: true, name: "Guide", says: "Welcome! Ask me anything.", lines: ["Where am I?", "Who are you?", "Goodbye."], marked: 0 });
    expect(w.said).toEqual(["Welcome! Ask me anything."]);
    // Between the visitor and them, and near enough that a press on a line means it at once.
    const at = w.talk.whereIs("Where am I?")!;
    expect(at[2]).toBeLessThan(0);
    expect(at[2]).toBeGreaterThan(-1.5);
    expect(Math.hypot(at[0], at[2])).toBeLessThan(2);
    // The press that opened it, landing on a line, chooses nothing.
    w.controls.meanOn("interact", w.line(0));
    expect(w.talk.describe().says).toBe("Welcome! Ask me anything.");
    vi.advanceTimersByTime(OPENING_MS + 10);
    w.controls.meanOn("interact", w.line(0));
    expect(w.talk.describe()).toMatchObject({ says: "In the kit's own world.", lines: ["Thanks.", "Goodbye."] });
    // Goodbye ends it where it is.
    w.controls.meanOn("interact", w.line(1));
    expect(w.talk.isOpen).toBe(false);
    expect(w.talk.panel.visible).toBe(false);
    expect(w.talk.whereIs(0)).toBeNull();
    // Its lines are no longer things a press means.
    expect(w.controls.meantThings().map((m) => m.meaning)).toEqual(["use"]);
  });

  it("a conversation that ends with nothing to answer keeps its last line up a moment, then goes; what was chosen is kept", async () => {
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    const store = memoryStore();
    const w = world(store);
    await Promise.resolve();
    w.talk.open();
    vi.advanceTimersByTime(OPENING_MS + 10);
    w.controls.meanOn("interact", w.line(1));
    expect(w.talk.describe()).toMatchObject({ says: "Your guide. That's all.", lines: ["Goodbye."] });
    w.talk.update(ENDED_STAYS_S - 0.5);
    expect(w.talk.isOpen).toBe(true);
    w.talk.update(1);
    expect(w.talk.isOpen).toBe(false);
    expect(store.load("kit", "me")!.flags).toEqual({ "met-guide": true });
  });

  it("on a phone held upright, all of the panel is in view, under their face; at a desk it hangs beside them, clear of it", async () => {
    const sides = (w: ReturnType<typeof world>) => {
      w.scene.updateMatrixWorld(true);
      return [-TALK_PANEL.wide / 2, TALK_PANEL.wide / 2].map((x) => w.talk.panel.localToWorld(new THREE.Vector3(x, 0, 0)).project(w.camera).x);
    };
    const phone = world();
    phone.camera.aspect = 390 / 844;
    phone.camera.updateProjectionMatrix();
    await Promise.resolve();
    phone.controls.meanOn("use", phone.who);
    for (const x of sides(phone)) expect(Math.abs(x)).toBeLessThan(1);
    // Its top under the line from the eyes to their face (at the eyes' height here), so the face that speaks is seen.
    const top = phone.talk.panel.localToWorld(new THREE.Vector3(0, (phone.talk.panel.children[0] as THREE.Mesh).scale.y / 2, 0)).y;
    expect(top).toBeLessThan(phone.camera.position.y - TALK_PANEL.underFace + 0.005);
    const desk = world();
    await Promise.resolve();
    desk.controls.meanOn("use", desk.who);
    const [left, right] = sides(desk);
    expect(left).toBeGreaterThan(-1);
    expect(right).toBeLessThan(1);
    expect((left! + right!) / 2).toBeGreaterThan(0.1);
    // Its near edge clears the line to them.
    const them = desk.who.getWorldPosition(new THREE.Vector3()).setY(desk.camera.position.y).project(desk.camera).x;
    expect(left!).toBeGreaterThan(them + 0.05);
  });

  it("their face speaks each line for as long as it takes to say, and stops when it closes", async () => {
    expect(lineSeconds("Hi.")).toBe(0.8);
    expect(lineSeconds("x".repeat(30))).toBe(2);
    expect(lineSeconds("x".repeat(500))).toBe(6);
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    const spoke: number[] = [];
    const w = world(memoryStore(), { speaking: (s) => void spoke.push(s) });
    await Promise.resolve();
    w.controls.meanOn("use", w.who);
    expect(spoke).toEqual([lineSeconds("Welcome! Ask me anything.")]);
    vi.advanceTimersByTime(OPENING_MS + 50);
    w.controls.meanOn("interact", w.line(0));
    expect(spoke.length).toBe(2);
    w.talk.close();
    expect(spoke.at(-1)).toBe(0);
  });

  it("walking away ends it", async () => {
    const w = world();
    await Promise.resolve();
    w.talk.open();
    w.camera.position.set(0, 1.6, WALK_AWAY - 1.6); // 4.4 m from them
    w.scene.updateMatrixWorld(true);
    w.talk.update(0.016);
    expect(w.talk.isOpen).toBe(true);
    w.camera.position.set(0, 1.6, WALK_AWAY);
    w.scene.updateMatrixWorld(true);
    w.talk.update(0.016);
    expect(w.talk.isOpen).toBe(false);
  });

  it("at an intense desk, F (use, with no thing) opens it only with them ahead and in reach", async () => {
    const w = world();
    await Promise.resolve();
    w.controls.setMoving("intense");
    const f = w.controls.means([{ meaning: "use" }]);
    // Turned away: nothing.
    w.camera.rotation.y = Math.PI / 2;
    w.scene.updateMatrixWorld(true);
    f.mean("use");
    expect(w.talk.isOpen).toBe(false);
    w.camera.rotation.y = 0;
    w.scene.updateMatrixWorld(true);
    f.mean("use");
    expect(w.talk.isOpen).toBe(true);
    w.talk.close();
    // On a casual desk a click on them is the way: `use` with no thing opens nothing.
    w.controls.setMoving("casual");
    f.mean("use");
    expect(w.talk.isOpen).toBe(false);
    f.done();
  });

  it("says the hint of the way they play, and in a headset the trigger's", async () => {
    const w = world();
    await Promise.resolve();
    w.controls.setMoving("touch");
    w.talk.open();
    expect(w.talk.describe().hint).toBe(TALK_HINT.touch);
    w.inHeadset(true);
    w.talk.update(0.016);
    expect(w.talk.describe()).toMatchObject({ way: "headset", hint: TALK_HINT.headset });
  });

  it("waits for a store on its way; put away, nothing of it is left", async () => {
    let give: (s: ReturnType<typeof memoryStore>) => void = () => {};
    const w = world(new Promise((r) => (give = r)) as unknown as ReturnType<typeof memoryStore>);
    expect(w.talk.open()).toBe(false);
    give(memoryStore());
    await Promise.resolve();
    await Promise.resolve();
    expect(w.talk.open()).toBe(true);
    w.talk.dispose();
    expect(w.talk.isOpen).toBe(false);
    expect(w.talk.panel.parent).toBeNull();
    expect(w.controls.meantThings()).toEqual([]);
  });
});

describe("a conversation's lines, pointed at", () => {
  const opened = async (inHeadset: boolean) => {
    const w = world();
    w.inHeadset(inHeadset);
    let t = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => t);
    await Promise.resolve();
    await Promise.resolve();
    w.talk.open();
    t += OPENING_MS;
    w.scene.updateMatrixWorld(true);
    const ray = (i: number, aside = 0) => {
      const at = w.line(i).getWorldPosition(new THREE.Vector3());
      const from = new THREE.Vector3(0.2, 1.3, -0.2);
      at.y += aside;
      return new THREE.Raycaster(from, at.sub(from).normalize());
    };
    return { ...w, ray };
  };
  afterEach(() => void vi.restoreAllMocks());

  it("a mouse over a line marks it, and the mark stays when it moves off", async () => {
    const { talk, ray } = await opened(false);
    expect(talk.pick(ray(1))).toBe("line:1");
    talk.aim("line:1");
    expect(talk.describe().marked).toBe(1);
    talk.aim(null);
    expect([talk.describe().marked, talk.describe().lit]).toEqual([1, 1]);
  });

  it("a hand finds them as it finds a menu's rows: one tick, and a press says the line", async () => {
    const { talk, scene, camera, ray, said } = await opened(true);
    const ticks: number[] = [];
    const aim = createMenuAim(scene, { own: () => [talk], tick: (h) => void ticks.push(h) });
    const [b] = talk.boards();
    expect(b!.boxes.map((x) => x.id)).toEqual(["line:0", "line:1", "line:2"]);
    // Where it says they are is where they are.
    const third = b!.boxes[2]!;
    const [x, y, z] = talk.whereIs(2)!;
    expect(boardPoint(b!, third.x + third.w / 2, third.y + third.h / 2, new THREE.Vector3()).distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(0.004);
    const seen = aim.update(0.05, camera, [{ hand: 1, down: false }], { ray: () => ray(1) });
    expect(seen).toMatchObject({ hand: 1, says: "button", on: { of: "own", id: "line:1", button: true } });
    aim.update(0.05, camera, [{ hand: 1, down: false }], { ray: () => ray(1) });
    expect(ticks).toEqual([1]);
    expect(talk.describe().lit).toBe(1);
    // Pointing well away from it, none is lit: there would be nothing to press.
    aim.update(0.05, camera, [{ hand: 1, down: false }], { ray: () => ray(1, 5) });
    expect(talk.describe().lit).toBeNull();
    aim.press(aim.pick(ray(1))!);
    expect(said.at(-1)).toBe("Your guide. That's all.");
  });

  it("says nothing of itself while it is closed, and the press that opened it says no line", async () => {
    const w = world();
    expect([w.talk.boards(), w.talk.pick(new THREE.Raycaster(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, -1)))]).toEqual([[], null]);
    await Promise.resolve();
    await Promise.resolve();
    w.talk.open();
    const before = w.said.length;
    w.talk.press("line:0");
    expect(w.said.length).toBe(before);
  });
});

describe("a click on a reply, moving the intense way", () => {
  type Press = { type: string; button: number; pointerType: string; clientX: number; clientY: number; target: unknown; stopPropagation: ReturnType<typeof vi.fn> };
  const canvas = { tagName: "CANVAS", getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 600 }) };
  const page = async () => {
    const listeners = new Map<string, Set<(e: unknown) => void>>();
    const doc = { pointerLockElement: null as unknown };
    vi.stubGlobal("document", doc);
    // No canvas to draw on here: the lines and their places are what is tried.
    Object.assign(doc, { createElement: () => ({ getContext: () => null }) });
    vi.stubGlobal("addEventListener", (by: string, fn: (e: unknown) => void) => void (listeners.get(by) ?? listeners.set(by, new Set()).get(by)!).add(fn));
    vi.stubGlobal("removeEventListener", (by: string, fn: (e: unknown) => void) => void listeners.get(by)?.delete(fn));
    let t = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => t);
    const w = world();
    w.controls.setMoving("intense");
    await Promise.resolve();
    await Promise.resolve();
    w.camera.updateMatrixWorld(true);
    const send = (type: string, at: [number, number] = [450, 300], more: Partial<Press> = {}): Press => {
      const e: Press = { type, button: 0, pointerType: "mouse", clientX: at[0], clientY: at[1], target: canvas, stopPropagation: vi.fn(), ...more };
      for (const fn of [...(listeners.get(type) ?? [])]) fn(e);
      return e;
    };
    /** A whole click: which parts of it were kept from everything behind the replies. */
    const click = (at?: [number, number], more?: Partial<Press>) =>
      ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].filter((type) => send(type, at, more).stopPropagation.mock.calls.length > 0);
    /** Where a line is on the screen. */
    const at = (i: number): [number, number] => {
      w.scene.updateMatrixWorld(true);
      const p = w.line(i).getWorldPosition(new THREE.Vector3()).project(w.camera);
      return [((p.x + 1) / 2) * 900, ((1 - p.y) / 2) * 600];
    };
    return { ...w, send, click, at, listeners, later: (ms: number) => void (t += ms), lock: (on: boolean) => void (doc.pointerLockElement = on ? canvas : null) };
  };
  const ALL = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];
  afterEach(() => {
    // Put away while the page they listened to is still there.
    made.splice(0).forEach((talk) => talk.dispose());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("with the mouse the view's: says the lit one, once they have stood a moment, one click one reply, and nothing behind it hears", async () => {
    const w = await page();
    w.lock(true);
    expect(w.click()).toEqual([]);
    w.talk.open();
    w.talk.aim("line:1");
    w.later(CLICK_AFTER_MS - 1);
    expect(w.click()).toEqual(ALL);
    expect(w.talk.describe().says).toBe("Welcome! Ask me anything.");
    w.later(1);
    w.talk.aim(null);
    w.talk.aim("line:0");
    expect(w.click()).toEqual(ALL);
    expect(w.talk.describe().says).toBe("In the kit's own world.");
    // The second click of a double one: the new replies have only just come.
    w.later(200);
    expect(w.click()).toEqual(ALL);
    expect(w.talk.describe().says).toBe("In the kit's own world.");
    // The other button is not a click, and stays whoever's it is.
    expect(w.click(undefined, { button: 2 })).toEqual([]);
    // Goodbye: the click that closes it is wholly its own, and the next is the world's again.
    w.later(CLICK_AFTER_MS);
    w.talk.aim("line:1");
    // While that press lasts, a listener that hears it after the talk still finds the replies up.
    expect(ALL.map((type) => [w.send(type).stopPropagation.mock.calls.length, w.talk.isOpen, repliesUp()])).toEqual([
      ...ALL.slice(0, 4).map(() => [1, false, true]),
      [1, false, false],
    ]);
    expect(w.click()).toEqual([]);
  });

  it("the press that opened it says nothing, however long it is held, and its rest uses nothing", async () => {
    const w = await page();
    w.lock(true);
    expect(w.send("pointerdown").stopPropagation).not.toHaveBeenCalled();
    w.talk.open();
    expect(repliesUp()).toBe(true);
    expect(w.send("mousedown").stopPropagation).toHaveBeenCalled();
    w.later(CLICK_AFTER_MS * 3);
    for (const by of ["pointerup", "mouseup", "click"]) w.send(by);
    expect(w.said).toEqual(["Welcome! Ask me anything."]);
  });

  it("with the mouse still free: a press on a reply says that one and goes no further; beside the panel it goes on", async () => {
    const w = await page();
    w.talk.open();
    w.later(OPENING_MS);
    w.send("pointermove", w.at(1));
    expect(w.talk.describe().lit).toBe(1);
    // Off the panel: the world's, which takes the mouse with it.
    expect(w.click([5, 5])).toEqual([]);
    expect(w.said).toHaveLength(1);
    // On the panel and beside its lines: nothing is said, and the mouse isn't taken.
    const [x, y] = w.at(0);
    expect(w.click([x, y - 30])).toEqual(ALL);
    expect(w.said).toHaveLength(1);
    expect(w.click(w.at(0))).toEqual(ALL);
    expect(w.talk.describe().says).toBe("In the kit's own world.");
  });

  it("says nothing they can't see: with the panel behind them a click is still only the replies'", async () => {
    const w = await page();
    w.lock(true);
    w.talk.open();
    w.later(CLICK_AFTER_MS);
    w.camera.rotation.y = Math.PI;
    expect(w.click()).toEqual(ALL);
    expect(w.said).toHaveLength(1);
    w.camera.rotation.y = 0;
    w.click();
    expect(w.talk.describe().says).toBe("In the kit's own world.");
  });

  it("the reply under the dot is the lit one, where the panel stands still in the room", async () => {
    const w = await page();
    w.lock(true);
    w.talk.open();
    w.camera.lookAt(...w.talk.whereIs(1)!);
    w.scene.updateMatrixWorld(true);
    w.talk.update(0.016);
    expect(w.talk.describe().lit).toBe(1);
    // New replies come under the resting dot: the one there is lit again, never another than they look at.
    w.later(CLICK_AFTER_MS);
    w.talk.aim("line:0");
    w.talk.update(0);
    w.talk.aim("line:0");
    w.click();
    expect(w.talk.describe().says).toBe("In the kit's own world.");
    w.camera.lookAt(...w.talk.whereIs(1)!);
    w.scene.updateMatrixWorld(true);
    w.talk.update(0.016);
    expect(w.talk.describe().lit).toBe(1);
  });

  it("counts as up only where a click says a reply: never on a phone, the casual way or in a headset", async () => {
    const w = await page();
    expect(repliesUp()).toBe(false);
    w.talk.open();
    const up = (["intense", "casual", "touch", "headset", "intense"] as const).map((way) => (w.controls.setMoving(way), repliesUp()));
    expect(up).toEqual([true, false, false, false, true]);
    w.inHeadset(true);
    expect(repliesUp()).toBe(false);
  });

  it("leaves a press to others: the casual way, in a headset, with the menu open, by touch, on the page's own buttons, and once put away", async () => {
    const w = await page();
    w.lock(true);
    w.talk.open();
    w.later(CLICK_AFTER_MS);
    w.controls.setMoving("casual");
    expect(w.click()).toEqual([]);
    w.controls.setMoving("intense");
    w.inHeadset(true);
    expect(w.click()).toEqual([]);
    w.inHeadset(false);
    w.controls.signal("menuOpen");
    expect(w.click()).toEqual([]);
    w.controls.signal("menuClose");
    expect(w.send("pointerdown", undefined, { pointerType: "touch" }).stopPropagation).not.toHaveBeenCalled();
    expect(w.click(undefined, { target: { tagName: "BUTTON" } })).toEqual([]);
    expect(w.said).toHaveLength(1);
    w.talk.dispose();
    expect(repliesUp()).toBe(false);
    expect([...w.listeners.values()].reduce((n, l) => n + l.size, 0)).toBe(0);
  });
});
