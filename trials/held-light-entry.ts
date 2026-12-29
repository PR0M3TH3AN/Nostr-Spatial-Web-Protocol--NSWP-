// The page of trials/held-light.mjs: a small room at night with a chair, a figure and many materials, and the kit's light on a held thing.
import * as THREE from "three";
import { createHeldLamps, createHeldLight } from "nswp-sdk/three";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
document.body.style.margin = "0";
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.05, 100);
scene.background = new THREE.Color(0x05070c);
rig.add(camera);
scene.add(rig, new THREE.HemisphereLight(0x8fa4c8, 0x2a2620, 0.25));
const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, into: THREE.Object3D = scene) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  into.add(m);
  return m;
};
const stone = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const wall = stone(0x8d8778), floor = stone(0x6a5844, 0.6), wood = stone(0x7a5230, 0.7);
floor.name = "floor";
for (const m of [box(12, 0.1, 12, 0, -0.05, 0, floor), box(12, 4, 0.1, 0, 2, -5, wall), box(0.1, 4, 12, -4, 2, 0, wall), box(0.1, 4, 12, 4, 2, 0, new THREE.MeshLambertMaterial({ color: 0x86907f }))]) m.receiveShadow = true;
// A chair: four legs, a seat, a back of three rails.
const chair = new THREE.Group();
for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) box(0.04, 0.45, 0.04, x, 0.225, z, wood, chair);
box(0.46, 0.04, 0.46, 0, 0.47, 0, wood, chair);
for (const x of [-0.2, 0.2]) box(0.04, 0.55, 0.04, x, 0.76, -0.2, wood, chair);
for (const y of [0.65, 0.8, 0.98]) box(0.4, 0.06, 0.02, 0, y, -0.2, wood, chair);
chair.position.set(0.75, 0, -2.4);
chair.rotation.y = 0.5;
scene.add(chair);
// Somebody standing there, as the kit's figures are: none of it throws a shadow in the world's own light.
const figure = new THREE.Group();
const cloth = new THREE.MeshStandardMaterial({ color: 0x4d6d8a, roughness: 0.8 });
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 6, 16), cloth), head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshStandardMaterial({ color: 0xc89b7b }));
body.position.y = 0.85;
head.position.y = 1.62;
figure.add(body, head);
figure.position.set(-0.75, 0, -3.1);
scene.add(figure);
// A thin post, for the measuring.
const post = box(0.03, 1, 0.03, 0, 1.35, -1.5, stone(0x8a8f96));
// Many materials, as a world has: each would have to be made anew in the picture that turns the light on.
for (let i = 0; i < 60; i++) {
  const m = i % 2 ? new THREE.MeshStandardMaterial({ color: 0x333333 + i * 0x010203 }) : new THREE.MeshLambertMaterial({ color: 0x333333 + i * 0x020101 });
  // Programs of their own, as materials with code of their own have.
  m.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.rgb += vec3( ${(i * 1e-6).toFixed(7)} );`));
  m.customProgramCacheKey = () => "own" + i;
  box(0.09, 0.09, 0.09, -2.9 + (i % 20) * 0.3, 0.05 + 0.12 * Math.floor(i / 20), -4.6, m);
}

const lamps = createHeldLamps({ lights: true }), light = createHeldLight({ scene, lamps, fine: !navigator.userAgent.includes("Quest") });
const lampOn = (who: string) => {
  const model = new THREE.Group(), part = new THREE.Group();
  part.name = "flashlight";
  part.position.z = -0.35;
  model.add(part, box(0.05, 0.06, 0.5, 0.045, 0.02, -0.15, stone(0x24272b), model));
  scene.add(model);
  lamps.hold(who, model);
  return model;
};
let model: THREE.Object3D;
const gaps: number[] = [], work: number[] = [];
let last = 0;
renderer.setAnimationLoop((t) => {
  if (last) gaps.push(t - last);
  last = t;
  const from = performance.now();
  renderer.render(scene, camera);
  work.push(performance.now() - from);
});
camera.position.set(0, 1.5, 0);
const view = () => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera);
Object.assign(window, {
  __held: {
    gaps, work, scene, THREE, renderer,
    ready: () => light.ready,
    hold: () => void (model = lampOn("")),
    on: (lamp: boolean) => lamps.set("", { lamp }),
    others() {
      [-1.1, 1.1].forEach((x, i) => { const m = lampOn("p" + i); m.position.set(x, 1.3, -0.6); m.rotation.y = -x * 0.3; m.updateMatrixWorld(true); lamps.set("p" + i, { lamp: true }); });
    },
    lights: () => { let n = 0; scene.traverseVisible((o) => void (o.name === "held-light" && n++)); return n; },
    clear: () => void (post.visible = false),
    aim(turn: number, tilt = 0) {
      const e = view().matrixWorld.elements;
      model.position.set(e[12]! + 0.22, e[13]! - 0.12, e[14]! - 0.1);
      model.rotation.set((tilt * Math.PI) / 180, (turn * Math.PI) / 180, 0, "YXZ");
      model.updateMatrixWorld(true);
    },
    /** The shadow's middle on the far wall and a place on each side of it, in each eye's picture. */
    places() {
      const lens = model.children[0]!.getWorldPosition(new THREE.Vector3());
      const eyes = renderer.xr.isPresenting ? (view() as THREE.ArrayCamera).cameras : [camera];
      return [0, -0.055, 0.055].map((s) => {
        const way = post.position.clone().setX(post.position.x + s).sub(lens), at = lens.addScaledVector(way, (-4.95 - lens.z) / way.z);
        const seen = eyes.map((c) => { const q = at.clone().applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix); return [q.x * 0.5 + 0.5, 0.5 - q.y * 0.5]; });
        lens.copy(model.children[0]!.getWorldPosition(new THREE.Vector3()));
        return { seen };
      });
    },
    async vr() {
      const session = await (navigator as unknown as { xr: { requestSession(m: string, o: object): Promise<XRSession> } }).xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
      await renderer.xr.setSession(session);
    },
  },
});
document.title = "ready";
