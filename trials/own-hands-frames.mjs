/**
 * The visitor's own hands through a shot or a reload, as numbers: the kit's own code with the item's own clips, frame by
 * frame, with no page and nothing drawn. For a film made elsewhere, and for looking whether any skin is in the metal.
 *
 *   node --import tsx trials/own-hands-frames.mjs <the item's glb> <where it lies on its base: x,y,z> <out.json> <look> <shot|five|reload|taken|away|run|taps|aim> [fps] [wide x tall, in pixels]
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands } from "../packages/sdk/src/own-hands.ts";
import { HOLDS } from "../packages/sdk/src/own-hands-fits.ts";
import { createHeldCarry } from "../packages/sdk/src/held-carry.ts";
import { HELD_HOLD_SHOULDER, HELD_HOLD_TOUCH, heldSize, placeInView } from "../packages/sdk/src/held-view.ts";

const [file, offset, out, look, what, rate = "60", shape = "1280x800"] = process.argv.slice(2);
/** A file without its pictures: Node has nothing to open them with. */
const read = async (path) => {
  const b = readFileSync(path);
  const long = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + long).toString("utf8"));
  for (const k of ["images", "textures", "samplers", "materials"]) delete json[k];
  for (const m of json.meshes) for (const p of m.primitives) delete p.material;
  let text = JSON.stringify(json);
  text += " ".repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
  const all = Buffer.concat([b.subarray(0, 20), Buffer.from(text), b.subarray(20 + long)]);
  all.writeUInt32LE(all.length, 8);
  all.writeUInt32LE(Buffer.byteLength(text), 12);
  return new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), "");
};
const [width, height] = shape.split("x").map(Number);
const view = { fov: 70, aspect: width / height, width, height };
const camera = new THREE.PerspectiveCamera(70, view.aspect, 0.05, 500);
const item = await read(file);
const model = new THREE.Group();
item.scene.position.set(...offset.split(",").map(Number));
model.add(item.scene);
// As the kit places it (`heldPlaceInView`), with nothing over the view to keep clear of; one held upright is a phone's.
const kit = height > width ? HELD_HOLD_TOUCH : HELD_HOLD_SHOULDER, long = heldSize(HOLDS[0].size), middle = placeInView(view, kit, long);
const hip = { base: [middle.x, middle.y - long.tall / 2, middle.z], turn: kit.turn };
model.position.set(...hip.base);
model.rotation.set(...hip.turn);
camera.add(model);
const hold = HOLDS[0];
const hands = createOwnHands(camera, { at: "", look, load: async (n) => (await read(new URL(`../packages/sdk/assets/own-hands/${n}.glb`, import.meta.url))).scene });
const item0 = { size: hold.size, grips: hold.grips.map((at) => ({ at })) };
const carry = createHeldCarry(camera, hands);
/** Up to the eye, as the kit raises it: the sight's mark an arm's length off (scripts/rifle-model.mjs, `aim.at`). */
const EYE = [-0.005, -0.256, -0.297];
let far = 0, sight = 0, away = false;
const mixer = new THREE.AnimationMixer(model);
/** As the kit plays them (`animate` in play.ts). */
const play = (name) => {
  const a = mixer.clipAction(item.animations.find((c) => c.name === name));
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = false;
  a.play();
  if (name === "reload") model.userData.nswpReload = a;
};
const held = () => ({ model, size: hold.size, grips: hold.grips.map((at) => ({ at })), side: "right" });
hands.place(held(), 0);
for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 0));
// When something is pressed, in seconds; and how long it is looked at.
// `run`: they run from the first number to the second, and fire once as they do. `aim`: they aim between them.
const plan = { taken: { long: 0.8 }, away: { away: 0.1, long: 0.5 }, run: { run: [0.1, 2.2], fire: [1.6], long: 2.7 }, taps: { lamp: 0.1, laser: 0.6, long: 1.1 }, aim: { aim: [0.1, 0.9], fire: [0.55], long: 1.5 }, shot: { fire: [0.25], long: 1.5 }, five: { fire: [0.25, 0.47, 0.69, 0.91, 1.13], long: 2.4 }, reload: { reload: [0.25], long: 2.9 } }[what];
const dt = 1 / Number(rate);
const nodes = ["gun", "bolt", "handle", "trigger", "magazine", "follower", "flashlight", "laser", "flash", "casing"];
const inModel = (o) => new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(o.matrixWorld);
const frames = [];
const waiting = [...(plan.fire ?? []).map((t) => [t, "fire"]), ...(plan.reload ?? []).map((t) => [t, "reload"])].sort((a, b) => a[0] - b[0]);
camera.updateMatrixWorld(true);
const rest = Object.fromEntries(nodes.map((n) => [n, inModel(model.getObjectByName(n)).invert()]));
const n = Math.round(plan.long / dt);
let cost = 0;
for (let i = -60; i < n; i++) {
  const t = i * dt;
  while (waiting.length && waiting[0][0] <= t + 1e-6) play(waiting.shift()[1]);
  mixer.update(dt);
  if (i === 0 && what === "taken") carry.take();
  if (plan.away && Math.round(plan.away / dt) === i) { away = true; carry.putAway(model, item0, "right"); }
  for (const which of ["lamp", "laser"]) if (plan[which] && Math.round(plan[which] / dt) === i) hands.tap(which);
  if (plan.run && t >= plan.run[0] && t < plan.run[1]) far += 4.2 * dt;
  const aims = !!plan.aim && t >= plan.aim[0] && t < plan.aim[1];
  sight += ((aims ? 1 : 0) - sight) * Math.min(1, dt * 14);
  if (!away) {
    // As the kit does (`placeMine` in presence.ts), but for the bob of a walk. The clips have played for this frame already.
    const now = carry.place(view, { ...hip, depth: 1, hold: kit }, { item: item0, model, dt: 0.0000001 + dt, side: "right", far, stride: 0.75, aims, still: false });
    model.position.set(...now.base).lerp(new THREE.Vector3(...EYE), sight);
    model.rotation.set(...now.hold.turn.map((v) => v * (1 - sight)));
  }
  const from = performance.now();
  carry.hands(away ? null : model, away ? null : item0, { dt, side: "right", sight, headset: false, still: false });
  cost += performance.now() - from;
  if (i < 0) continue;
  camera.updateMatrixWorld(true);
  const f = { t, model: model.matrixWorld.elements.map((v) => +v.toFixed(6)), moved: {}, hands: {} };
  for (const name of nodes) f.moved[name] = inModel(model.getObjectByName(name)).multiply(rest[name]).elements.map((v) => +v.toFixed(6));
  hands.object.traverse((m) => {
    if (m.isSkinnedMesh) f.hands[m.name] = Object.fromEntries(m.skeleton.bones.map((b) => [b.name, inModel(b).elements.map((v) => +v.toFixed(6))]));
  });
  frames.push(f);
}
writeFileSync(out, JSON.stringify({ look, what, dt, view, frames }));
console.log(what, look, frames.length, "frames,", (cost / (n + 60)).toFixed(3), "ms a frame, drawn:", hands.shown, Object.keys(frames[0].hands).join(" "));
