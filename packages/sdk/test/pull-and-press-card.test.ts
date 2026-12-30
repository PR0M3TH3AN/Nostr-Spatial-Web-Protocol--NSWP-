/**
 * A pull of the trigger presses what stood there when it began, on a door's card (chamber.ts) and in a conversation
 * (talk.ts) too: another door's card, another page of it, other buttons, or the next step of the talk that came while
 * it was held takes nothing from its release (menu-aim.ts, `Aimable.onPage`). The real card and the real talk.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCrossing } from "../src/chamber.js";
import { CARD, type CrossingCard } from "../src/crossing-card.js";
import { memoryStore, type Conversation } from "../src/dialogue.js";
import { boardPoint, createMenuAim, type AimedMenus } from "../src/menu-aim.js";
import { addTalk, OPENING_MS } from "../src/talk.js";
import { createControls } from "../src/ui/model.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "Date"] });
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  vi.useRealTimers();
  delete g.document;
  delete g.Path2D;
  delete g.addEventListener;
  delete g.removeEventListener;
});

/** The kit's pointing, with a pull and its release as a page hands them over (`selectstart`, `select`, `selectend`). */
function hands(scene: THREE.Scene, menus: AimedMenus) {
  const aim = createMenuAim(scene, menus);
  /** Straight at the middle of a thing to press, from a hand's breadth in front of it. */
  const at = (id: string) => {
    scene.updateMatrixWorld(true);
    const b = aim.boards().find((k) => k.boxes.some((x) => x.id === id))!;
    const box = b.boxes.find((x) => x.id === id)!;
    const to = boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3());
    const face = new THREE.Vector3(0, 0, 1).transformDirection(b.surface.matrixWorld);
    return new THREE.Raycaster(to.addScaledVector(face, 0.004), face.negate());
  };
  const pull = (id: string, hand = 1) => void aim.down(at(id), hand);
  const release = (id: string, hand = 1) => {
    const ray = at(id);
    if (!aim.up(ray, hand)) {
      const on = aim.pick(ray);
      if (on) aim.press(on);
    }
    aim.drop(hand);
  };
  return { pull, release };
}

describe("a pull held on a door's card", () => {
  const GALLERY: CrossingCard = {
    title: "The Gallery",
    address: "https://gallery.example/",
    lines: [{ text: "Pictures." }],
    switches: [{ id: "mic", label: "Microphone", on: false }],
    pages: [{ id: "more", label: "More about this place", lines: [{ text: "A long story." }] }, { id: "rules", label: "Its rules", lines: [{ text: "Be kind." }] }],
    buttons: [{ id: "go", label: "Go" }, { id: "back", label: "Back" }],
    lead: "go",
  };
  const door = () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
    camera.position.set(0, 1.6, 0);
    scene.add(camera);
    const crossing = createCrossing({ scene, camera, accent: "#ffb65c", motion: () => false });
    const answers: string[] = [];
    const ask = (card: CrossingCard) => void crossing.ask(card).then((a) => answers.push(a.button));
    let t = 0;
    /** Past the guard on its buttons. */
    const wait = () => {
      for (let i = 0; i < 20; i++) crossing.update((t += 0.05), 0.05);
      vi.advanceTimersByTime(CARD.guardMs + 100);
    };
    ask(GALLERY);
    wait();
    return { crossing, answers, ask, wait, ...hands(scene, { crossing }), told: () => Promise.resolve().then(() => answers) };
  };

  it("presses its button where nothing came in between, whatever its name, lines, switches and countdown say meanwhile", async () => {
    const d = door();
    d.pull("card:button:go");
    d.crossing.update({ title: "The Gallery, by Ada", lines: [{ text: "Pictures, and two people here." }], switches: [{ id: "mic", label: "Microphone", on: true }], countdown: 9 });
    d.wait();
    d.release("card:button:go");
    expect(await d.told()).toEqual(["go"]);
  });

  it("presses nothing on another door's card, with the same buttons, and the next pull counts", async () => {
    const d = door();
    d.pull("card:button:go");
    d.ask({ ...GALLERY, title: "Somewhere else", address: "https://elsewhere.example/" });
    d.wait();
    d.release("card:button:go");
    expect(await d.told()).toEqual([]);
    d.pull("card:button:go");
    d.release("card:button:go");
    expect(await d.told()).toEqual(["go"]);
  });

  it("presses nothing on a card taken down and put up again", async () => {
    const d = door();
    d.pull("card:button:go");
    d.crossing.dismiss();
    d.ask(GALLERY);
    d.wait();
    d.release("card:button:go");
    expect(await d.told()).toEqual([]);
  });

  it("presses no button that now says something else, however long it was held", async () => {
    const d = door();
    d.pull("card:button:go");
    d.crossing.update({ buttons: [{ id: "go", label: "Go as a guest" }, { id: "back", label: "Back" }] });
    d.wait();
    d.release("card:button:go");
    expect(await d.told()).toEqual([]);
  });

  it("presses nothing on another page of it, not even the Back both have", () => {
    const d = door();
    d.crossing.page("more");
    d.wait();
    d.pull("card:back");
    d.crossing.page("rules");
    d.wait();
    d.release("card:back");
    expect(d.crossing.read()!.page).toBe("rules");
    d.pull("card:back");
    d.release("card:back");
    expect(d.crossing.read()!.page).toBe(null);
  });
});

describe("a pull held on a reply", () => {
  const GUIDE: Conversation = {
    id: "guide",
    speaker: "Guide",
    start: "hello",
    nodes: {
      hello: { says: "Welcome!", options: [{ say: "Where am I?", to: "where" }, { say: "Who are you?", to: "who" }] },
      where: { says: "In a world.", options: [{ say: "Give you my lamp.", to: "gone" }, { say: "Keep it.", to: "hello" }] },
      who: { says: "Your guide.", options: [{ say: "Thanks.", to: "hello" }] },
      gone: { says: "Thank you for the lamp.", options: [{ say: "Welcome.", to: "hello" }] },
    },
  };
  const talking = async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
    camera.position.set(0, 1.6, 0);
    const who = new THREE.Group();
    who.position.set(0, 0, -1.5);
    scene.add(camera, who);
    const talk = addTalk(createControls({ title: "A world" }), { who, name: "Guide", conversation: GUIDE, host: { world: "kit", visitor: "me", store: memoryStore() }, camera, parent: scene, presenting: () => true });
    await Promise.resolve();
    talk.open();
    vi.advanceTimersByTime(OPENING_MS + 10);
    return { talk, says: () => talk.describe().says, ...hands(scene, { own: () => (talk.isOpen ? [talk] : []) }) };
  };

  it("says it, where the talk stands where it stood", async () => {
    const t = await talking();
    t.pull("line:0");
    t.release("line:0");
    expect(t.says()).toBe("In a world.");
    t.talk.dispose();
  });

  it("says no reply of the next step, which the other hand went on to; and the next pull counts", async () => {
    const t = await talking();
    t.pull("line:0", 0);
    t.pull("line:0", 1);
    t.release("line:0", 1);
    expect(t.says()).toBe("In a world.");
    t.release("line:0", 0);
    expect(t.says()).toBe("In a world.");
    t.pull("line:0", 0);
    t.release("line:0", 0);
    expect(t.says()).toBe("Thank you for the lamp.");
    t.talk.dispose();
  });

  it("says nothing in a talk ended and begun again meanwhile", async () => {
    const t = await talking();
    t.pull("line:0");
    t.talk.close();
    t.talk.open();
    vi.advanceTimersByTime(OPENING_MS + 10);
    t.release("line:0");
    expect(t.says()).toBe("Welcome!");
    t.talk.dispose();
  });
});
