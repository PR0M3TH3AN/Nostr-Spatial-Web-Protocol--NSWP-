// The page buy-card.mjs opens: a stand with a thing on it, its price sign, and the kit's buying card through the kit's
// own panels. The shopkeeper is made up here: nobody is asked, nothing is paid, and every card says so.
import * as THREE from "three";
import { createPanels } from "../packages/sdk/src/panels.js";
import { BUY_CARD, buyCardSpec, createBuyCard, drawBuyCard, layBuyCard, type BuyPress, type BuyShow, type BuyThing } from "../packages/sdk/src/buy-card.js";
import { createPriceSign, type PriceSignSays } from "../packages/sdk/src/price-sign.js";

const thing: BuyThing = { name: "Little trefoil", maker: "Ada", price: "900 sats", term: "Yours to keep", words: "Its colours move as you turn it." };
const asks = { who: "BitLogin", title: "Little trefoil", about: "Sold by Ada", total: "You pay 900 sats", lines: ["and at most 10 to send it"], yes: "Pay 900 sats", no: "Don't buy" };
const tipAsks = { who: "BitLogin", title: "A tip for Ada", about: "All of it goes to Ada", total: "You send 100 sats", lines: ["and at most 2 to send it"], yes: "Send 100 sats", no: "Don't send" };
const shows: BuyShow[] = [
  { is: "sale", tries: true }, { is: "sale" }, { is: "trying", left: 42, of: 60 }, { is: "tried", more: 2 }, { is: "tried", more: 0 }, { is: "pay", asks },
  { is: "paying" }, { is: "paying", late: true }, { is: "paid" }, { is: "yours", where: "In your hand. You'll find it again under Yours." }, { is: "yours", where: "In your Bag. You'll find it again under Yours.", does: "Wear it" }, { is: "owned", keeps: "Yours to keep", does: "Hold it" }, { is: "no-answer" },
  { is: "looking" }, { is: "not-paid" }, { is: "paused" }, { is: "over", most: "1,000 sats" }, { is: "tip", to: "Ada", sums: [21, 100, 500] }, { is: "pay", asks: tipAsks }, { is: "tipped", to: "Ada", sats: 100 }, { is: "asking", who: "BitLogin" }, { is: "asking", who: "BitLogin", out: true }, { is: "ran-out" },
  { is: "pay", asks: { ...asks, about: "Sold by npub1qqqqq…zyxw", total: "You pay 300 sats", lines: ["900 sats in all, 600 paid already", "and at most 10 to send it"], yes: "Pay 300 sats" } },
  { is: "sale", tries: true, unpaid: true }, { is: "trying", left: 42, of: 60, safe: "Paper lantern" }, { is: "yours", where: "In your Bag.", does: "Hold it", shows: true }, { is: "no-answer", sent: "300 sats", looks: true },
  { is: "no-answer", looks: true, said: { who: "BitLogin", words: "Your wallet took the payment and hasn't said how it ended. Your sats may have gone, and the receipt comes by itself if they did. Look in your wallet before you pay for it again." } },
];
const jar: BuyThing = { name: "Tip jar", price: "", tip: { to: "Ada", sats: 100 } };
const tips: BuyShow[] = [{ is: "asking", who: "BitLogin" }, { is: "asking", who: "BitLogin", out: true }, { is: "paying" }, { is: "ran-out" }, { is: "no-answer" }, { is: "looking" }, { is: "not-paid" }];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.style.margin = "0";
renderer.domElement.style.display = "block";
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#101b2b");
const sun = new THREE.DirectionalLight("#ffffff", 2);
sun.position.set(2, 4, 3);
scene.add(new THREE.HemisphereLight("#bcd8ff", "#1a2230", 2.2), sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: "#26364a", roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor, new THREE.GridHelper(30, 30, "#3f5f7a", "#2c4257"));
const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.95, 32), new THREE.MeshStandardMaterial({ color: "#3b5068", roughness: 0.6 }));
stand.position.set(0, 0.475, 0);
const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.1, 0.03, 128, 20, 2, 3), new THREE.MeshPhysicalMaterial({ color: "#4fd6c8", iridescence: 1, roughness: 0.25, metalness: 0.3 }));
knot.position.set(0, 1.18, 0);
scene.add(stand, knot);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 100);
scene.add(camera);
const panels = createPanels({ scene, camera });
let time = 0;
let flat = true;
let free: "left" | "right" | undefined;
/** A left forearm turned up, as the console finds it (arm-up.ts), 45 cm from the eyes and below them; or hanging down. */
let armUp = false;
const lent: (number | null)[] = [];
const arm = {
  get at() {
    if (!armUp) return null;
    const foot = camera.localToWorld(new THREE.Vector3(-0.02, -0.2, -0.4));
    const face = camera.position.clone().sub(foot).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(face).normalize();
    return { foot: foot.toArray(), right: right.toArray(), up: face.clone().cross(right).toArray(), face: face.toArray() };
  },
  side: "left" as const,
  has: true,
  lend: (wide: number | null) => void lent.push(wide),
};
const went: BuyPress[] = [];
const heard: string[] = [];
const card = createBuyCard({ panels, camera, flat: () => flat, free: () => free, arm: () => arm, pretend: true, now: () => time, sounds: { play: (cue) => void heard.push(cue) }, buzz: (s, ms, hand) => void heard.push(`buzz ${s} ${ms}${hand ? ` ${hand}` : ""}`) });
const signs = [createPriceSign({ name: thing.name, mark: { is: "costs", price: thing.price }, lines: ["Made by Ada"] })];
signs[0]!.object.position.set(0, 1.42, 0);
scene.add(signs[0]!.object);
const size = () => {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
size();
const draw = () => {
  card.update();
  panels.update(time / 1000, 0.016);
  renderer.render(scene, camera);
};
const ray = new THREE.Raycaster();
addEventListener("click", (e) => {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const hit = panels.pick(ray);
  if (hit) panels.press(hit);
  draw();
});

addEventListener("pointermove", (e) => {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  panels.aim(panels.pick(ray));
  draw();
});

const page = {
  shows, went, heard, lent, card, camera, panels, BUY_CARD,
  /** Stand `far` from the thing, `side` metres to its right, and look at it, or level where `level`. */
  stand(far: number, o: { side?: number; fov?: number; level?: boolean; eye?: number } = {}) {
    camera.fov = o.fov ?? 70;
    camera.position.set(o.side ?? 0, o.eye ?? 1.6, far);
    camera.lookAt(0, o.level ? camera.position.y : 1.3, 0);
    size();
    draw();
  },
  open(show: BuyShow, o: { flat: boolean; free?: "left" | "right" } = { flat: true }) {
    flat = o.flat;
    free = o.free;
    const opened = card.open(thing, knot.position, show, (p) => void went.push(p), { sign: signs[0]! });
    draw();
    return opened;
  },
  show: (s: BuyShow) => (card.show(s), draw()),
  after: (ms: number) => ((time += ms), draw()),
  signUp: () => signs[0]!.object.visible,
  sign: (s: PriceSignSays) => (signs[0]!.says(s), draw()),
  signs() {
    const all: PriceSignSays[] = [
      { name: "Paper Forest", lines: ["A world at paper.example"] },
      { name: "Night Orchard", mark: { is: "costs", price: "from 800 sats" }, lines: ["Look around free, pay inside"] },
      { name: "Harbour", mark: { is: "costs-unknown" }, lines: ["Look around free, pay inside"] },
      { name: "Night Orchard", mark: { is: "yours" }, lines: ["Until 23 January"] },
      { name: "Rain on a tin roof", mark: { is: "free" }, lines: ["Made by Ada"] },
      { name: "A lantern with a name so long that nobody would ever read all of it", mark: { is: "costs", price: "2,000 sats" }, lines: ["Made by Ada"] },
    ];
    all.forEach((s, i) => {
      const sign = createPriceSign(s);
      sign.object.position.set(((i % 3) - 1) * 2.1, i < 3 ? 1.75 : 1.0, 0);
      scene.add(sign.object);
      signs.push(sign);
    });
    signs[0]!.object.visible = stand.visible = knot.visible = false;
    draw();
  },
  hold(at: [number, number, number]) {
    knot.position.set(...at);
    draw();
  },
  /** The question straight to the arm, which is up or not. */
  onArm(up: boolean) {
    flat = false;
    armUp = up;
    const opened = card.open(thing, knot.position, { is: "pay", asks }, (p) => void went.push(p), { sign: signs[0]!, wrist: true });
    draw();
    return opened;
  },
  arm: (up: boolean) => ((armUp = up), draw()),
  /** Where a button is on the page now. */
  at(id: BuyPress) {
    const L = card.onArm?.layout ?? card.layout;
    const panel = card.onArm?.panel ?? card.panel;
    const b = L?.buttons.find((x) => x.id === id);
    if (!L || !b || !panel) return null;
    const p = panel.group.localToWorld(new THREE.Vector3((b.x + b.w / 2) / L.width - 0.5, (0.5 - (b.y + b.h / 2) / L.height) * (L.height / L.width), 0)).project(camera);
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight] as const;
  },
  /** The card's corners on the page, and its foot in the world. */
  box() {
    const L = card.layout!;
    const h = L.height / L.width / 2;
    const c = [[-0.5, -h], [0.5, -h], [0.5, h], [-0.5, h]].map(([x, y]) => card.panel!.group.localToWorld(new THREE.Vector3(x, y, 0)));
    const foot = c[0]!.clone().add(c[1]!).multiplyScalar(0.5);
    return { page: c.map((v) => v.clone().project(camera)).map((p) => [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]), foot: foot.toArray(), wide: c[0]!.distanceTo(c[1]!), button: (BUY_CARD.button / L.width) * c[0]!.distanceTo(c[1]!) };
  },
  /** Every card, flat, on one sheet. */
  sheet() {
    renderer.domElement.remove();
    document.body.style.cssText = "margin:0;background:#33475c;display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-items:flex-start";
    for (const [t, s] of [...shows.map((s) => [thing, s] as const), ...tips.map((s) => [jar, s] as const)]) {
      const c = document.createElement("canvas");
      const g = c.getContext("2d")!;
      const L = layBuyCard(buyCardSpec(t, s, true), (t, f) => ((g.font = f), g.measureText(t).width));
      Object.assign(c, { width: L.width * BUY_CARD.scale, height: L.height * BUY_CARD.scale });
      c.style.cssText = `width:${L.width}px;height:${L.height}px`;
      drawBuyCard(g, L, () => false);
      document.body.append(c);
    }
  },
};
draw();
declare global {
  interface Window {
    trial: typeof page;
  }
}
window.trial = page;
