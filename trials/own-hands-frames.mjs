/**
 * The visitor's own hands through a shot or a reload, as numbers: the kit's own code with the item's own clips, frame by
 * frame, with no page and nothing drawn. For a film made elsewhere, and for looking whether any skin is in the metal.
 *
 *   node --import tsx trials/own-hands-frames.mjs <the item's glb> <where it lies on its base: x,y,z> <out.json> <look> <shot|five|reload> [fps] [wide x tall, in pixels]
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands } from "../packages/sdk/src/own-hands.ts";
import { HOLDS } from "../packages/sdk/src/own-hands-fits.ts";
import { heldToReload } from "../packages/sdk/src/held-reload.ts";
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
const plan = { shot: { fire: [0.25], long: 1.5 }, five: { fire: [0.25, 0.47, 0.69, 0.91, 1.13], long: 2.4 }, reload: { reload: [0.25], long: 2.9 } }[what];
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
  const clip = model.userData.nswpReload, up = clip?.isRunning() ? heldToReload(view, hip, clip.time) : hip;
  model.position.set(...up.base);
  model.rotation.set(...up.turn);
  const from = performance.now();
  hands.place(held(), dt);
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
