/** The buying card (buy-card.ts): its words, where it stands, and what a press on it does and doesn't. */
import { SELLING_OPEN, shortNpub, type VrConfirm } from "@nswp/core";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BUY_CARD, BUY_PRETEND, buyCardBox, buyCardPlace, buyCardSpec, buyQuestion, createBuyCard, layBuyCard, type BuyAtWrist, type BuyCardOptions, type BuyPress, type BuyShow, type BuyThing } from "../src/buy-card.js";
import { createPanels } from "../src/panels.js";
import { viewCovers } from "../src/view-covers.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "canvas" ? { width: 1, height: 1 } : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  delete g.document;
  delete g.addEventListener;
  delete g.removeEventListener;
});

const measure = (t: string, f: string) => t.length * Number.parseFloat(f.split(" ")[1]!) * 0.55;
const thing: BuyThing = { name: "Little trefoil", maker: "Ada", price: "900 sats", term: "Yours to keep", words: "Its colours move as you turn it." };
const asks = { who: "BitLogin", title: "Little trefoil", about: "Sold by Ada", total: "You pay 900 sats", lines: ["and at most 10 to send it"], yes: "Pay 900 sats", no: "Don't buy" };
const shows: BuyShow[] = [
  { is: "sale", tries: true }, { is: "sale" }, { is: "trying", left: 42, of: 60 }, { is: "tried", more: 2 }, { is: "tried", more: 0 }, { is: "pay", asks }, { is: "asking", who: "BitLogin" }, { is: "asking", who: "BitLogin", out: true }, { is: "ran-out" }, { is: "paying" }, { is: "paying", late: true }, { is: "paid", then: "In your hand" },
  { is: "yours", where: "In your hand", does: "Wear it" }, { is: "owned", keeps: "Yours to keep", does: "Hold it" }, { is: "no-answer" }, { is: "looking" }, { is: "no-payment" }, { is: "paused" }, { is: "over", most: "1,000 sats" },
  { is: "tip", to: "Ada", sums: [21, 100, 500] }, { is: "tipped", to: "Ada", sats: 100 },
];
const words = (t: BuyThing, s: BuyShow, pretend = false) => buyCardSpec(t, s, pretend).parts.flatMap((p) => ("words" in p ? [p.words] : p.is === "steps" ? p.steps.map((x) => x.words) : []));
const buttons = (s: BuyShow, t = thing) => layBuyCard(buyCardSpec(t, s, true), measure).buttons;

describe("what the card says", () => {
  it("draws the sign-in address's question in that address's own words and sums", () => {
    expect(words(thing, { is: "pay", asks })).toEqual(["BitLogin asks", "Little trefoil", "Sold by Ada", "You pay 900 sats", "and at most 10 to send it"]);
    expect(buttons({ is: "pay", asks }).map((b) => b.label)).toEqual(["Don't buy", "Pay 900 sats"]);
  });

  const confirm: VrConfirm = { confirm: "0".repeat(24), what: "buy", title: "Little trefoil", sats: 900, total: 900, fee: 10, seller: "Ada", sellerKey: "ab".repeat(32) };

  it("says whom they pay from the sign-in address's question alone, also when the sign says somebody else", () => {
    const q = buyQuestion({ ...confirm, title: "A knot", seller: "Grace", sats: 950, total: 950 })!;
    const said = words(thing, { is: "pay", asks: q });
    expect(said).toEqual(["BitLogin asks", "A knot", "Sold by Grace", "You pay 950 sats", "and at most 10 to send it"]);
    expect(said.join(" ")).not.toMatch(/Ada|Little trefoil|900/);
    expect(words(thing, { is: "sale" })).toContain("Made by Ada");
  });

  it("names a seller without a name by the key it is sold by, and nobody where there is neither", () => {
    const { seller: _, ...nameless } = confirm;
    expect(buyQuestion(nameless)!.about).toBe(`Sold by ${shortNpub(confirm.sellerKey!)}`);
    expect(buyQuestion({ ...confirm, seller: "  " })!.about).toBe(`Sold by ${shortNpub(confirm.sellerKey!)}`);
    const { sellerKey: __, ...nobody } = nameless;
    expect(buyQuestion(nobody)!.about).toBeUndefined();
  });

  it("says both sums where part is paid already, and every warning whole", () => {
    const warning = "This seller's page couldn't be read just now, so its name may be an old one. ".repeat(2).trim();
    const q = buyQuestion({ ...confirm, sats: 300, warning, lasts: 30 * 86400, service: "BitUnlock" })!;
    expect([q.total, q.yes, ...q.lines!]).toEqual(["You pay 300 sats", "Pay 300 sats", "900 sats in all, 600 paid already", "and at most 10 to send it", "for 30 days", "through BitUnlock"]);
    const L = layBuyCard(buyCardSpec(thing, { is: "pay", asks: q }, true), measure);
    expect(L.parts.some((p) => p.lines.join(" ") === warning)).toBe(true);
    expect(L.buttons.every((b) => b.y + b.h < L.height)).toBe(true);
  });

  it("leaves to the menu what it can't say whole, and what isn't a purchase", () => {
    const { sats: _, ...sumless } = confirm;
    for (const c of [sumless, { ...confirm, what: "pay" as const }, { ...confirm, words: ["More to read"] }, { ...confirm, warning: "x".repeat(161) }]) expect(buyQuestion(c)).toBeNull();
  });

  it("offers no way to pay while a payment may be under way, and says not to pay again", () => {
    for (const s of [{ is: "paying" }, { is: "paid", then: "In your hand" }, { is: "no-answer" }, { is: "looking" }] as BuyShow[]) expect(buttons(s).filter((b) => b.spends), s.is).toEqual([]);
    for (const s of [{ is: "paying" }, { is: "paid", then: "In your hand" }, { is: "no-answer" }, { is: "no-payment" }] as BuyShow[]) expect(words(thing, s).join(" "), s.is).toMatch(/don't pay again/i);
  });

  it("leads somebody whose payment wasn't seen to look again, and pays only in the sign-in address's question", () => {
    expect(buttons({ is: "no-payment" }).map((b) => [b.id, b.label, !!b.main])).toEqual([["buy-again", "Buy", false], ["look", "Look again", true]]);
    for (const s of shows) if (s.is !== "pay") expect(buttons(s).some((b) => b.id === "pay"), s.is).toBe(false);
  });

  it("says on every card of a trial that its sats are pretend, and on no other", () => {
    for (const s of shows) {
      expect(words(thing, s, true), s.is).toContain(BUY_PRETEND);
      expect(words(thing, s), s.is).not.toContain(BUY_PRETEND);
    }
  });

  it("marks everything that buys or pays as spending", () => {
    for (const s of shows) for (const b of buttons(s)) expect(!!b.spends, `${s.is}: ${b.label}`).toBe(["buy", "buy-again", "pay"].includes(b.id));
    // "buy" only where nothing has been paid: after a payment that isn't seen yet, "Buy" is a press of its own.
    expect([...new Set(shows.filter((s) => buttons(s).some((b) => b.id === "buy")).map((s) => s.is))].sort()).toEqual(["ran-out", "sale", "tried", "trying"]);
  });
});

describe("how large its words are", () => {
  it("has its smallest in a headset larger than the smallest of the kit's own card on a crossing", () => {
    // A small line's letters, in degrees, from where the card stands.
    const letter = (BUY_CARD.size.small * BUY_CARD.metres) / BUY_CARD.width;
    const far = Math.hypot(BUY_CARD.ahead, BUY_CARD.aside, BUY_CARD.under);
    const crossing = Math.atan((44 / 1024) * (0.82 / 2.5)) * (180 / Math.PI);
    expect(Math.atan(letter / far) * (180 / Math.PI)).toBeGreaterThan(crossing * 1.4);
  });
});

describe("how it is laid out", () => {
  it("keeps every button on the card and apart, however long the words are", () => {
    const long: BuyThing = { name: "A lantern with a name that goes on and on ".repeat(3), maker: "Somebody with a long name ".repeat(4), price: "2,100,000 sats", term: "for 30 days", words: "A long line about it. ".repeat(30) };
    for (const t of [thing, long]) {
      for (const s of shows) {
        const L = layBuyCard(buyCardSpec(t, s, true), measure);
        for (const b of L.buttons) expect(b.x >= 0 && b.x + b.w <= L.width && b.y >= 0 && b.y + b.h <= L.height, `${s.is}: ${b.label}`).toBe(true);
        L.buttons.forEach((a, i) => L.buttons.slice(i + 1).forEach((b) => expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${s.is}: ${a.label}, ${b.label}`).toBe(true)));
        expect(Math.max(...L.parts.map((p) => p.y + p.h)), s.is).toBeLessThanOrEqual(L.height);
      }
    }
  });

  it("gives a long word a row of its own, the lead button lowest", () => {
    const [no, flat] = buttons({ is: "over", most: "1,000 sats" });
    expect([no!.id, flat!.id]).toEqual(["no", "flat"]);
    expect(flat!.y).toBeGreaterThan(no!.y + no!.h);
    for (const s of shows) for (const b of buttons(s)) if (b.label !== "×") expect(b.w - measure(b.label, "600 19px x"), `${s.is}: ${b.label}`).toBeGreaterThan(14);
  });

  it("never cuts what somebody pays", () => {
    const total = `You pay ${"2,100,000 sats and ".repeat(8)}no more`;
    const L = layBuyCard(buyCardSpec(thing, { is: "pay", asks: { ...asks, total } }), measure);
    expect(L.parts.find((p) => p.part.is === "text" && p.part.size === "total")!.lines.join(" ")).toBe(total);
  });
});

describe("where it stands", () => {
  const camera = (aspect: number, fov = 70) => {
    const c = new THREE.PerspectiveCamera(fov, aspect, 0.05, 100);
    c.position.set(0, 1.6, 2);
    c.lookAt(0, 1.3, 0);
    c.updateMatrixWorld(true);
    return c;
  };
  const at = new THREE.Vector3(0, 1.2, 0);

  it("in a headset is an arm's length ahead, to the free hand's side, and turned to the eyes", () => {
    for (const free of ["left", "right"] as const) {
      const p = buyCardPlace(camera(1), { thing: at, free, flat: false, shape: 0.8 });
      expect(Math.sign(p.position[0])).toBe(free === "left" ? -1 : 1);
      expect(2 - p.position[2]).toBeCloseTo(BUY_CARD.ahead);
      expect(p.position[1]).toBeCloseTo(1.6 - BUY_CARD.under);
      expect(Math.sign(p.yaw)).toBe(free === "left" ? 1 : -1);
      expect((BUY_CARD.button / BUY_CARD.width) * p.width).toBeGreaterThanOrEqual(0.06);
    }
  });

  it("is within easy reading and beside the thing, from wherever the thing was pointed at", () => {
    for (const far of [0.8, 1.45, 4, 9]) {
      const eye = camera(1);
      const p = buyCardPlace(eye, { thing: new THREE.Vector3(0, 1.1, 2 - far), flat: false, shape: 0.9 });
      const to = new THREE.Vector3(...p.position).sub(eye.position);
      expect(to.length()).toBeLessThan(1.5);
      // Never straight before the face: its near edge is to the side of the way to the thing.
      expect(p.position[0] - p.width / 2).toBeGreaterThan(0.1);
      expect(p.beside).toBe(true);
    }
  });

  it("goes to the other side of a wall, nearer where that is enough, and over the thing between two", () => {
    const wall = (...xs: number[]) => (at: THREE.Vector3) => !xs.some((x) => Math.abs(at.x - x) < 0.06 && at.z < 1.7);
    const put = (clear: (at: THREE.Vector3) => boolean) => buyCardPlace(camera(1), { thing: at, free: "right", flat: false, shape: 0.8, clear });
    expect(put(() => true).position[0]).toBeGreaterThan(0);
    const other = put(wall(0.5));
    expect(other.position[0]).toBeLessThan(0);
    expect(other.beside).toBe(true);
    // A wall right behind the thing: the usual place is in it.
    const near = put((p) => p.z > 1);
    expect(2 - near.position[2]).toBeCloseTo(BUY_CARD.nearer);
    expect(near.beside).toBe(true);
    const between = put(wall(0.5, -0.5));
    expect(between.beside).toBe(false);
    expect(between.position[0]).toBeCloseTo(0);
    // The thing stays in sight, under the card's foot.
    const foot = between.position[1] - (0.8 * between.width) / 2;
    const line = 1.6 + ((1.2 - 1.6) * (2 - between.position[2])) / 2;
    expect(foot).toBeGreaterThan(line);
  });

  it("stands clear of the menu's bars on a flat screen, however low the thing is", () => {
    const low = new THREE.Vector3(0, 0.3, -1.5);
    for (const [aspect, fov, screen] of [[16 / 9, 60, 720], [390 / 844, 80, 844]] as const) {
      const eye = camera(aspect, fov);
      const cover = { top: 64, bottom: 110 };
      const p = buyCardPlace(eye, { thing: low, flat: true, screen, shape: 0.9, cover });
      const onPage = (y: number) => ((1 - new THREE.Vector3(p.position[0], y, p.position[2]).project(eye).y) / 2) * screen;
      expect(onPage(p.position[1] - (p.width * 0.9) / 2)).toBeLessThanOrEqual(screen - cover.bottom);
      expect(onPage(p.position[1] + (p.width * 0.9) / 2)).toBeGreaterThanOrEqual(cover.top);
    }
  });

  it("on a flat screen is beside the thing, and over it on a narrow one", () => {
    expect(buyCardPlace(camera(16 / 9, 60), { thing: at, flat: true, screen: 720, shape: 0.8 }).position[0]).toBeGreaterThan(0.2);
    const phone = buyCardPlace(camera(390 / 844, 80), { thing: at, flat: true, screen: 844, shape: 0.8 });
    expect(phone.position[0]).toBeCloseTo(0);
    expect(phone.position[1]).toBeGreaterThan(1.4);
  });
});

describe("what it covers of a flat page", () => {
  const eye = () => Object.assign(new THREE.PerspectiveCamera(60, 16 / 9), {});
  const view = { w: 1280, h: 720 };
  const at = (x: number, y: number, z = -1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(0.4);
    return g;
  };
  it("is its own box on the page, for the menu's lines to stand above", () => {
    const [box] = buyCardBox(eye(), at(0, -0.2), 0.5, view);
    // One metre ahead the page is 2 tan 30° high.
    const px = 720 / (2 * Math.tan(Math.PI / 6));
    expect(box!.x).toBeCloseTo(640 - 0.2 * px, 3);
    expect(box!.y).toBeCloseTo(360 + 0.1 * px, 3);
    expect(box!.width).toBeCloseTo(0.4 * px, 3);
    expect(box!.height).toBeCloseTo(0.2 * px, 3);
  });
  it("is nothing behind the eyes, off the page, or high in the view", () => {
    for (const g of [at(0, 0, 1), at(3, -0.2), at(0, 0.3)]) expect(buyCardBox(eye(), g, 0.5, view)).toEqual([]);
  });
  it("is said only while the card is up on a flat page, and never moves what is held", () => {
    const w = globalThis as Record<string, unknown>;
    w.innerWidth = 1280;
    w.innerHeight = 720;
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, 16 / 9);
      let flat = true;
      const card = createBuyCard({ panels: createPanels({ scene, camera }), camera, flat: () => flat, pretend: true, measure });
      expect(viewCovers(["card"])).toEqual([]);
      card.open(thing, new THREE.Vector3(0, -0.8, -2), { is: "sale" }, () => {});
      expect(viewCovers(["card"])).toHaveLength(1);
      expect(viewCovers()).toEqual([]);
      flat = false;
      expect(viewCovers(["card"])).toEqual([]);
      flat = true;
      card.close();
      expect(viewCovers(["card"])).toEqual([]);
      card.dispose();
    } finally {
      delete w.innerWidth;
      delete w.innerHeight;
    }
  });
});

describe("pressing it", () => {
  const stand = (pretend = true, more: Partial<BuyCardOptions> = {}) => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 100);
    camera.position.set(0, 1.6, 2);
    scene.add(camera);
    const panels = createPanels({ scene, camera });
    let time = 10_000;
    const went: BuyPress[] = [];
    const heard: string[] = [];
    const card = createBuyCard({ panels, camera, flat: () => false, pretend, now: () => time, measure, ...more, sounds: { play: (cue) => void heard.push(cue) }, buzz: () => void heard.push("buzz") });
    const at = new THREE.Vector3(0, 1.2, 0);
    const sign = { object: new THREE.Object3D() };
    const open = (s: BuyShow) => card.open(thing, at, s, (p) => void went.push(p), { sign });
    const rayAt = (id: BuyPress) => {
      scene.updateMatrixWorld(true);
      const L = card.layout!;
      const b = L.buttons.find((x) => x.id === id)!;
      const to = card.panel!.group.localToWorld(new THREE.Vector3((b.x + b.w / 2) / L.width - 0.5, (0.5 - (b.y + b.h / 2) / L.height) * (L.height / L.width), 0));
      return new THREE.Raycaster(camera.position.clone(), to.sub(camera.position).normalize());
    };
    const press = (ray: THREE.Raycaster) => {
      const hit = panels.pick(ray);
      if (hit) panels.press(hit);
      return hit;
    };
    return { scene, camera, panels, card, went, heard, sign, open, rayAt, press, wait: (ms: number) => void ((time += ms), card.update()) };
  };

  it("stays shut while selling is, but for a trial", () => {
    expect(SELLING_OPEN).toBe(false);
    const s = stand(false);
    expect(s.open({ is: "sale" })).toBe(false);
    expect(s.card.showing).toBeNull();
    expect(s.panels.list()).toEqual([]);
  });

  it("buys and pays with two presses of one ray, and never with one in haste", () => {
    const s = stand();
    s.open({ is: "sale", tries: true });
    const ray = s.rayAt("buy");
    s.press(ray);
    expect(s.went).toEqual([]);
    s.wait(BUY_CARD.waits);
    s.press(ray);
    expect(s.went).toEqual(["buy"]);
    s.card.show({ is: "pay", asks });
    s.scene.updateMatrixWorld(true);
    s.wait(BUY_CARD.waits - 1);
    s.press(ray);
    expect(s.went).toEqual(["buy"]);
    s.wait(1);
    s.press(ray);
    expect(s.went).toEqual(["buy", "pay"]);
  });

  it("never draws the question on a flat screen, but says who is asking on a page of their own", () => {
    const s = stand(true, { flat: () => true, wrist: () => expect.fail("there is no wrist") });
    s.open({ is: "sale" });
    s.card.show({ is: "pay", asks });
    expect(s.card.showing).toBe("asking");
    expect(s.card.layout!.buttons.map((b) => b.id)).toEqual(["close"]);
    s.card.close();
    s.open({ is: "pay", asks });
    expect(s.card.showing).toBe("asking");
  });

  it("out of VR before they answered is a no, and nothing is left to press", () => {
    let flat = false;
    const s = stand(true, { flat: () => flat });
    s.open({ is: "pay", asks });
    s.wait(5000);
    flat = true;
    s.wait(16);
    expect(s.went).toEqual(["no"]);
    expect(s.card.showing).toBeNull();
  });

  it("puts the question at the wrist between two walls, and other cards over the thing", () => {
    const put: BuyAtWrist[] = [];
    const s = stand(true, { clear: (at) => Math.abs(Math.abs(at.x) - 0.5) > 0.06 || at.z > 1.7, wrist: (q) => (expect(q.asks).toEqual(asks), put.push(q)) });
    s.open({ is: "sale" });
    expect(s.card.showing).toBe("sale");
    s.card.show({ is: "pay", asks });
    expect(s.card.showing).toBeNull();
    expect(s.sign.object.visible).toBe(true);
    s.open({ is: "pay", asks });
    expect(put).toHaveLength(2);
    s.wait(BUY_CARD.waits);
    // It is asked once: the first is no longer the one.
    expect([put[0]!.answer("pay"), put[1]!.answer("pay"), put[1]!.answer("pay")]).toEqual([false, true, false]);
    expect(s.went).toEqual(["pay"]);
  });

  it("takes the question along to the wrist for somebody who walks away, answered by nobody", () => {
    let at = 0;
    const s = stand(true, { wrist: () => void at++ });
    s.open({ is: "pay", asks });
    s.camera.position.z = 2 + BUY_CARD.leaves - 1.2;
    s.wait(16);
    expect([s.card.showing, at]).toEqual(["pay", 0]);
    s.camera.position.z = 2 + BUY_CARD.leaves;
    s.wait(16);
    expect([s.card.showing, at, s.went]).toEqual([null, 1, []]);
    // Nothing else of the card's goes there.
    s.open({ is: "no-answer" });
    s.camera.position.z = 20;
    s.wait(16);
    expect([s.card.showing, at]).toEqual(["no-answer", 1]);
  });

  it("begins the wait anew as the question comes into view at the wrist, and tells the page when Pay may be drawn", () => {
    const put: BuyAtWrist[] = [];
    let menu: THREE.Vector3 | null = null;
    const s = stand(true, { wrist: (q) => void put.push(q), wristAt: () => menu });
    s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "pay", asks }, (p) => void s.went.push(p), { wrist: true });
    expect(s.card.showing).toBeNull();
    const q = put[0]!;
    s.wait(5000);
    // Behind them it can't be read.
    menu = new THREE.Vector3(0, 1.3, 3);
    s.wait(5000);
    expect([q.ready(), q.answer("pay")]).toEqual([false, false]);
    // On the arm, as somebody looks down at it: its middle is 42 degrees from where the head points.
    menu = new THREE.Vector3(-0.198, 1.317, 1.882);
    s.camera.rotation.x = -(40 * Math.PI) / 180;
    s.wait(16);
    s.wait(BUY_CARD.waits - 1);
    expect([q.ready(), q.answer("pay")]).toEqual([false, false]);
    s.wait(1);
    expect(q.ready()).toBe(true);
    expect([q.answer("pay"), s.went]).toEqual([true, ["pay"]]);
  });

  it("lets the question run out after its minute, wherever it is, and nothing pays any more", () => {
    const put: BuyAtWrist[] = [];
    const s = stand(true, { wrist: (q) => void put.push(q) });
    s.open({ is: "pay", asks });
    s.wait(BUY_CARD.lasts - 1);
    expect(s.card.showing).toBe("pay");
    s.wait(1);
    expect([s.card.showing, s.went]).toEqual(["ran-out", ["ran-out"]]);
    expect(words(thing, { is: "ran-out" })).toContain("Nothing was paid.");
    s.card.close();
    // Forty seconds at the stand leave twenty at the wrist.
    s.open({ is: "pay", asks });
    s.wait(40_000);
    s.camera.position.z = 20;
    s.wait(16);
    s.wait(BUY_CARD.lasts - 40_000 - 17);
    expect(put[0]!.ready()).toBe(true);
    s.wait(1);
    expect([put[0]!.answer("pay"), s.went]).toEqual([false, ["ran-out", "ran-out"]]);
  });

  it("is a no out of VR while the question is at the wrist, and nothing once the page has closed it", () => {
    let flat = false;
    const put: BuyAtWrist[] = [];
    const s = stand(true, { flat: () => flat, wrist: (q) => void put.push(q) });
    const ask = () => s.card.open(thing, new THREE.Vector3(), { is: "pay", asks }, (p) => void s.went.push(p), { wrist: true });
    ask();
    s.wait(5000);
    flat = true;
    s.wait(16);
    expect([s.went, put[0]!.answer("pay")]).toEqual([["no"], false]);
    flat = false;
    ask();
    s.card.close();
    s.wait(5000);
    expect([s.went, put[1]!.answer("no")]).toEqual([["no"], false]);
  });

  it("puts away that it is theirs after six seconds, or a step away, and never that there was no answer", () => {
    const yours: BuyShow = { is: "yours", where: "In your hand" };
    const s = stand();
    s.open(yours);
    s.wait(BUY_CARD.stays - 1);
    expect(s.card.showing).toBe("yours");
    s.wait(1);
    expect([s.card.showing, s.went]).toEqual([null, ["close"]]);
    s.open(yours);
    s.camera.position.x = BUY_CARD.steps + 0.1;
    s.wait(16);
    expect([s.card.showing, s.went]).toEqual([null, ["close", "close"]]);
    s.open({ is: "no-answer" });
    s.wait(600_000);
    expect(s.card.showing).toBe("no-answer");
  });

  it("keeps that it is theirs until they have seen it, and while a ray is on its button", () => {
    const s = stand();
    s.open({ is: "paid", then: "In your hand" });
    s.camera.rotation.y = Math.PI;
    s.card.show({ is: "yours", where: "In your hand" });
    s.wait(60_000);
    expect(s.card.showing).toBe("yours");
    s.camera.rotation.y = 0;
    s.wait(16);
    s.panels.aim(s.panels.pick(s.rayAt("close")));
    s.wait(BUY_CARD.stays);
    expect(s.card.showing).toBe("yours");
    s.panels.aim(null);
    s.wait(16);
    expect(s.card.showing).toBeNull();
  });

  it("keeps the question where it is on a page with no menu for the wrist", () => {
    const s = stand();
    s.open({ is: "pay", asks });
    s.camera.position.z = 20;
    s.wait(16);
    expect(s.card.showing).toBe("pay");
  });

  it("begins the wait before Pay only once the card is in view", () => {
    const s = stand();
    s.open({ is: "sale" });
    s.camera.rotation.y = Math.PI;
    s.card.show({ is: "pay", asks });
    const pay = s.rayAt("pay");
    s.wait(5000);
    s.press(pay);
    expect(s.went).toEqual([]);
    s.camera.rotation.y = 0;
    s.wait(16);
    s.wait(BUY_CARD.waits - 1);
    s.press(pay);
    expect(s.went).toEqual([]);
    s.wait(1);
    s.press(pay);
    expect(s.went).toEqual(["pay"]);
  });

  it("doesn't wait again as its clock goes on", () => {
    const s = stand();
    s.open({ is: "trying", left: 60, of: 60 });
    s.wait(BUY_CARD.waits);
    s.card.show({ is: "trying", left: 59, of: 60 });
    s.press(s.rayAt("buy"));
    expect(s.went).toEqual(["buy"]);
  });

  it("has a way to walk on once paying takes long, and keeps it", () => {
    const s = stand();
    s.open({ is: "paying" });
    s.wait(BUY_CARD.late - 1);
    expect(s.card.layout!.buttons).toEqual([]);
    s.wait(1);
    s.card.show({ is: "paying" });
    s.press(s.rayAt("walk-on"));
    expect(s.went).toEqual(["walk-on"]);
  });

  it("is heard and felt once as the thing becomes theirs", () => {
    const s = stand();
    s.open({ is: "paid", then: "In your hand" });
    expect(s.heard).toEqual([]);
    s.card.show({ is: "yours", where: "In your hand" });
    s.card.show({ is: "yours", where: "In your hand, and in your Bag" });
    expect(s.heard).toEqual(["notice", "buzz"]);
  });

  it("sends the thing's sign away while it is up, and closes with its own button", () => {
    const s = stand();
    s.open({ is: "sale" });
    expect(s.sign.object.visible).toBe(false);
    s.wait(BUY_CARD.settles);
    s.press(s.rayAt("close"));
    expect(s.went).toEqual(["close"]);
    expect(s.card.showing).toBeNull();
    expect(s.sign.object.visible).toBe(true);
  });

  it("is a bare panel: found by the pointer, with no bar, and up while the others are hidden", () => {
    const s = stand();
    const note = s.panels.open({ kind: "note", title: "Read me", text: "Hello" }, { keep: false });
    s.open({ is: "sale" });
    s.panels.visible = false;
    s.scene.updateMatrixWorld(true);
    const ids = s.panels.boards().flatMap((b) => b.boxes.map((x) => x.id));
    expect(ids.filter((id) => id.startsWith(note.id))).toEqual([]);
    expect(ids.map((id) => id.split("#")[1])).toEqual(["close", "buy"]);
    expect(s.panels.pick(s.rayAt("close"))).toMatch(/#close$/);
    s.card.close();
    expect(s.panels.boards()).toEqual([]);
  });

  it("keeps its foot and its width in another shape", () => {
    const s = stand();
    s.open({ is: "sale", tries: true });
    const foot = () => (s.scene.updateMatrixWorld(true), s.card.panel!.group.localToWorld(new THREE.Vector3(0, -s.card.layout!.height / s.card.layout!.width / 2, 0)));
    const [before, high] = [foot(), s.card.layout!.height];
    s.card.show({ is: "paying" });
    expect(s.card.layout!.height).not.toBe(high);
    expect(foot().distanceTo(before)).toBeLessThan(1e-6);
    expect(s.card.panel!.group.scale.x).toBeCloseTo(BUY_CARD.metres);
  });

  it("is told by its panel what is pointed at, once each, and that nothing is any more", () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const panels = createPanels({ scene, camera });
    const told: (string | null)[] = [];
    const p = panels.open({ kind: "custom", title: "x", texture: new THREE.Texture(), aspect: 1, onPress() {}, buttons: () => [{ id: "a", x: 0, y: 0, w: 1, h: 0.5 }, { id: "b", x: 0, y: 0.5, w: 1, h: 0.5, off: true }], onAim: (id) => void told.push(id) }, { keep: false });
    for (const hit of [`${p.id}:body#a`, `${p.id}:body#a`, `${p.id}:body#b`, null]) panels.aim(hit);
    expect(told).toEqual(["a", null]);
  });

  it("puts the thing's sign back when a question goes straight to the wrist", () => {
    const s = stand(true, { clear: (at) => Math.abs(Math.abs(at.x) - 0.5) > 0.06 || at.z > 1.7, wrist: () => {} });
    s.open({ is: "pay", asks });
    expect(s.card.showing).toBeNull();
    expect(s.sign.object.visible).toBe(true);
  });

  it("waits anew before Pay when the question itself changes", () => {
    const s = stand();
    s.open({ is: "pay", asks });
    s.wait(BUY_CARD.waits + 10);
    s.card.show({ is: "pay", asks: { ...asks, total: "You pay 90,000 sats", yes: "Pay 90,000 sats" } });
    s.press(s.rayAt("pay"));
    expect(s.went).toEqual([]);
  });

  it("answers no for a question given up for another thing's card", () => {
    const s = stand();
    s.open({ is: "pay", asks });
    s.card.open({ ...thing, name: "Lantern" }, new THREE.Vector3(1, 1, 0), { is: "sale" }, () => {});
    expect(s.went).toEqual(["no"]);
  });

  it("answers no for a question at the wrist when another thing's question comes", () => {
    const put: BuyAtWrist[] = [];
    const s = stand(true, { wrist: (q) => void put.push(q) });
    s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "pay", asks }, (p) => void s.went.push(p), { wrist: true });
    s.wait(BUY_CARD.waits + 10);
    s.card.open({ ...thing, name: "Lantern" }, new THREE.Vector3(1, 1, 0), { is: "pay", asks: { ...asks, title: "Lantern" } }, () => {});
    expect([s.card.showing, put[0]!.ready(), s.went.join()]).toEqual(["pay", false, "no"]);
  });

  it("waits anew before Buy as the price changes, and not as anything else does", () => {
    const s = stand();
    s.open({ is: "sale" });
    s.wait(BUY_CARD.waits);
    const again = (t: BuyThing) => s.card.open(t, new THREE.Vector3(0, 1.2, 0), { is: "sale" }, (p) => void s.went.push(p));
    again({ ...thing, words: "It turns." });
    s.press(s.rayAt("buy"));
    expect(s.went).toEqual(["buy"]);
    again({ ...thing, price: "90,000 sats" });
    s.press(s.rayAt("buy"));
    expect(s.went).toEqual(["buy"]);
    s.wait(BUY_CARD.waits);
    s.press(s.rayAt("buy"));
    expect(s.went).toEqual(["buy", "buy"]);
  });

  it("gives a changed question its whole minute", () => {
    const s = stand();
    s.open({ is: "pay", asks });
    s.wait(50_000);
    s.card.show({ is: "pay", asks: { ...asks, total: "You pay 950 sats", yes: "Pay 950 sats" } });
    s.wait(50_000);
    expect(s.card.showing).toBe("pay");
    s.wait(10_000);
    expect([s.card.showing, s.went]).toEqual(["ran-out", ["ran-out"]]);
  });

  it("never turns an answer into a no: neither what is under way, nor a yes nobody took up yet", () => {
    const lantern = (s: ReturnType<typeof stand>) => s.card.open({ ...thing, name: "Lantern" }, new THREE.Vector3(1, 1, 0), { is: "sale" }, () => {});
    for (const now of [{ is: "paying" }, { is: "paid", then: "In your hand" }, { is: "no-answer" }, { is: "looking" }, { is: "yours", where: "In your hand" }] as BuyShow[]) {
      const s = stand();
      s.open({ is: "pay", asks });
      s.wait(BUY_CARD.waits);
      s.press(s.rayAt("pay"));
      s.card.show(now);
      lantern(s);
      expect([now.is, ...s.went]).toEqual([now.is, "pay"]);
    }
    let flat = false;
    const s = stand(true, { flat: () => flat, wrist: () => expect.fail("it was answered") });
    s.open({ is: "pay", asks });
    s.wait(BUY_CARD.waits);
    const pay = s.rayAt("pay");
    s.press(pay);
    s.press(pay);
    s.camera.position.z = 20;
    s.wait(BUY_CARD.lasts);
    flat = true;
    s.wait(16);
    lantern(s);
    expect(s.went).toEqual(["pay"]);
  });

  it("keeps a question at the wrist by another thing's card, until they buy that one", () => {
    const put: BuyAtWrist[] = [];
    const s = stand(true, { wrist: (q) => void put.push(q) });
    const at = new THREE.Vector3(0.4, 1.2, 0);
    s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "pay", asks }, (p) => void s.went.push(p), { wrist: true });
    s.card.open({ ...thing, name: "Lantern" }, at, { is: "sale" }, (p) => void s.went.push(`${p}` as BuyPress, "look"));
    s.wait(BUY_CARD.waits);
    expect([s.card.showing, put[0]!.ready(), s.went]).toEqual(["sale", true, []]);
    s.press(s.rayAt("buy"));
    // The first is refused before the second is asked for.
    expect([put[0]!.ready(), put[0]!.answer("pay"), s.went]).toEqual([false, false, ["no", "buy", "look"]]);
  });

  it("keeps the next card, whatever the page of the one before does as it hears no", () => {
    const s = stand();
    s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "pay", asks }, (p) => {
      s.went.push(p);
      s.card.close();
      s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "sale" }, () => {});
    });
    s.card.open({ ...thing, name: "Lantern" }, new THREE.Vector3(1, 1, 0), { is: "pay", asks: { ...asks, title: "Lantern" } }, () => {});
    expect([s.went, s.card.showing, s.panels.list().length]).toEqual([["no"], "pay", 1]);
  });

  it("goes on with one question for the same thing, at the wrist and back on the card", () => {
    const put: BuyAtWrist[] = [];
    const s = stand(true, { wrist: (q) => void put.push(q) });
    s.card.open(thing, new THREE.Vector3(0, 1.2, 0), { is: "pay", asks }, (p) => void s.went.push(p), { wrist: true });
    s.wait(BUY_CARD.waits);
    s.open({ is: "pay", asks });
    expect([s.card.showing, put[0]!.ready(), s.went]).toEqual(["pay", false, []]);
  });
});
