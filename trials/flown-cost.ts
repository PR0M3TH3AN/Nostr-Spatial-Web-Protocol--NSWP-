// What things in flight cost a page each frame (docs/plans/games-with-items.md, step 5): the kit's own play, in this
// machine's Node, with a world of 300 shapes, 100 people and 50 of the world's bodies, at the default ceiling (48) and
// at the top a world may raise it to (192). Each thing in flight is a ray against the world's shapes and a test against
// each person and body, every frame; this times `play.update` with the ceiling full of things flying.
//
// Not drawn (no renderer in Node): what drawing them costs is a headset's own, and isn't here. A laptop-class machine;
// a Quest is slower, so read these as the shape of the cost, not a headset's numbers.
//
//   sh scripts/heavy.sh npx tsx trials/flown-cost.ts
import * as THREE from "three";
import { buildItem, finalizeEvent, parseItem, type Item } from "@nswp/core";
import { createPlay } from "../packages/sdk/src/play.js";

const H = (c: string) => c.repeat(64);
const item = parseItem(
  finalizeEvent(
    buildItem({
      d: "dart-blaster",
      title: "Dart blaster",
      model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
      size: [0.075, 0.24, 0.306],
      behaviors: ["holdable"],
      sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09], speed: 12, stick: 3, spread: 0 }],
      now: 1_800_000_000,
    })!,
    new Uint8Array(32).fill(7),
  ),
)! as Item;

const measure = async (ceiling: number) => {
  const scene = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(200, 0.2, 200), new THREE.MeshBasicMaterial());
  floor.position.y = -0.1;
  scene.add(floor);
  // The world's shapes: 300 boxes about a 60 m square, as a busy place has.
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5 + rand() * 3, 0.5 + rand() * 4, 0.5 + rand() * 3), new THREE.MeshBasicMaterial());
    box.position.set(rand() * 60 - 30, 1, rand() * 60 - 30);
    scene.add(box);
  }
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  // 100 people standing about, and 50 of the world's bodies, each holding the blaster.
  const people = Array.from({ length: 100 }, (_, i) => ({ pubkey: (i + 16).toString(16).padStart(64, "0"), head: new THREE.Vector3(rand() * 60 - 30, 1.6, rand() * 60 - 30), body: new THREE.Group(), over: new THREE.Group(), holding: item.id, held: null }));
  const items = { known: () => item, sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => null } as unknown as Parameters<typeof createPlay>[0]["items"];
  const play = createPlay({ scene, camera, rig, items, rule: () => "allowed", me: () => H("9"), people: () => people, itemsMuted: () => false, tell: () => {}, flownMost: ceiling });
  const heads: THREE.Object3D[] = [];
  for (let i = 0; i < 50; i++) {
    const head = new THREE.Group();
    head.position.set(rand() * 60 - 30, 1.6, rand() * 60 - 30);
    scene.add(head);
    heads.push(head);
    play.bodyHolds({ id: `body-${i}`, head, held: null }, item);
  }
  scene.updateMatrixWorld(true);
  // Things kept flying: each body sends upward and far, so they fly their full life rather than land at once.
  const keepFlying = () => {
    for (let i = 0; i < 50; i++) {
      const h = heads[i]!.position;
      play.sendFor(`body-${i}`, { at: new THREE.Vector3(h.x + (rand() - 0.5) * 40, 30, h.z + (rand() - 0.5) * 40) });
    }
  };
  const frame = 1 / 60;
  // Fill the ceiling, then time 300 frames, keeping it full.
  // A thing is launched once its model is in hand (a promise here), so each frame lets those settle first.
  const settle = () => new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < 120; i++) {
    keepFlying();
    await settle();
    play.update(frame);
  }
  const flying = play.info().flying;
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    if (i % 10 === 0) {
      keepFlying();
      await settle();
    }
    const t0 = performance.now();
    play.update(frame);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  return { ceiling, flyingAtStart: flying, things: play.info().things.length, msPerFrame: { mean: Math.round(mean * 100) / 100, median: Math.round(times[150]! * 100) / 100, p95: Math.round(times[285]! * 100) / 100 } };
};

const results = [await measure(48), await measure(192)];
console.log(JSON.stringify(results, null, 1));
