// The crowd half of trials/docent.mjs: a page of its own with N Docents walking in circles at different distances,
// made and moved by the kit's own code (packages/sdk/src/docent.ts), chosen each frame as a room chooses them
// (`docentPlan`). It measures what posing them costs in JavaScript each frame, and what drawing them takes (draw
// calls, triangles), for 0, 1, 10 and 50, and for 30 all near.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { generatedLook } from "@nswp/core";
import { createDocent, docentFile, docentPlan, docentStance, type DocentFigure } from "../packages/sdk/src/docent.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(960, 640);
renderer.setPixelRatio(1);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a2230);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(3, 6, 4);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(60, 960 / 640, 0.05, 200);
camera.position.set(0, 1.6, 6);
camera.lookAt(0, 1.2, 0);

interface Walking {
  d: DocentFigure;
  /** The middle of its circle, its radius, how fast it goes round and where it starts; and its eyes' height. */
  eye: number;
  x: number;
  z: number;
  r: number;
  w: number;
  a: number;
}
let crowd: Walking[] = [];
let time = 0;
/** The artist's hats, read once each (trials/hats.mjs serves them): the scene and its clips. */
const hatFiles = new Map<string, Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] } | null>>();
const hatFile = (url: string) => {
  let got = hatFiles.get(url);
  if (!got) {
    got = new GLTFLoader().loadAsync(url).then((g) => ({ scene: g.scene, clips: g.animations }), () => null);
    hatFiles.set(url, got);
  }
  return got;
};

/**
 * A tracked hand's turn, as WebXR's grip space has it: its fingers run along -Y (+Y back along the arm), and its palm
 * faces +X for the left hand (`side` 1) and -X for the right; palm down here.
 */
const heldTurn = (fingers: THREE.Vector3, side: number): THREE.Quaternion => {
  const y = fingers.clone().normalize().negate();
  const palm = new THREE.Vector3(0, -1, 0);
  const x = palm.sub(y.clone().multiplyScalar(palm.dot(y))).normalize().multiplyScalar(side);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
};
/** Where each one's head is at a moment: going round its circle, facing the way it goes (a head faces -Z). */
const place = (p: Walking, t: number) => {
  // Standing (no circle): where it is, its head turned `a` from facing -Z.
  if (p.r === 0) {
    p.d.head.position.set(p.x, p.eye, p.z);
    p.d.head.rotation.set(0, p.a, 0, "YXZ");
    return;
  }
  const a = p.a + p.w * t;
  p.d.head.position.set(p.x + Math.cos(a) * p.r, p.eye, p.z + Math.sin(a) * p.r);
  // Going round anticlockwise seen from above, its way is (-sin a, cos a): a head facing -Z turned to it.
  const way = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.sign(p.w));
  p.d.head.rotation.set(0, Math.atan2(-way.x, -way.z), 0, "YXZ");
};

/** One frame: the room's choice of how each is drawn, each one stepped, and the frame drawn. */
const frame = (dt: number) => {
  time += dt;
  const t0 = performance.now();
  for (const p of crowd) place(p, time);
  const plan = docentPlan(crowd.map((p) => p.d.head.position.distanceTo(camera.position)));
  crowd.forEach((p, i) => p.d.step(dt, plan[i]!.level, plan[i]!.moves));
  const t1 = performance.now();
  renderer.render(scene, camera);
  renderer.getContext().finish();
  const t2 = performance.now();
  return { step: t1 - t0, draw: t2 - t1, plan };
};

declare global {
  interface Window {
    docentTrial: unknown;
  }
}
window.docentTrial = {
  /** Put `n` Docents in the scene: the first few near and in front, the rest further and further off. */
  async setup(n: number, layout: "crowd" | "close" | "near" | "facing" | "sizes", hats: string[] = [], sizes: { eye: number; reach: number }[] = []) {
    for (const p of crowd) {
      scene.remove(p.d.group);
      p.d.dispose();
    }
    crowd = [];
    time = 0;
    const file = await docentFile("/docent/kit/");
    if (!file) return false;
    for (let i = 0; i < n; i++) {
      // Standing four abreast, the first is an agent a world draws, with its designation on its chest (the tell).
      const d = createDocent(generatedLook(`docent trial ${i}`), layout === "facing" && i === 0 ? { designation: { emoji: "🍸", title: "Bartender" } } : {});
      scene.add(d.group);
      // A hat each, the artist's in turn, worn as the kit wears one (`DocentFigure.wear`).
      const hat = hats.length ? await hatFile(hats[i % hats.length]!) : null;
      if (hat) d.wear(hat.scene.clone(true), { clips: hat.clips });
      // Drawn to a player's size (phase 2, slice 1): its head at their eyes.
      const size = sizes[i];
      if (size) d.setSize({ ...size, sitting: false });
      const eye = size?.eye ?? 1.6;
      // Close: four abreast, 3 m off, walking small circles. Crowd: spread from 2 m to 40 m away.
      const near = layout === "close" || layout === "facing";
      const far = near ? 3 : 2 + ((layout === "near" ? 9 : 38) * i) / Math.max(1, n - 1);
      const across = near ? (i - 1.5) * 1.6 : Math.sin(i * 2.4) * Math.min(12, far * 0.45);
      // Facing: standing, each turned toward the camera and a little to one side.
      if (layout === "sizes") {
        // Side by side, facing the camera, a metre and a half apart; a line at each one's own eye height beside it.
        const x = (i - (n - 1) / 2) * 1.5;
        crowd.push({ d, eye, x, z: 1.4, r: 0, w: 0, a: Math.PI });
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.008, 0.008), new THREE.MeshBasicMaterial({ color: 0xff3355 }));
        mark.position.set(x + 0.3, eye, 1.4);
        mark.name = "eye-mark";
        d.group.add(mark);
      } else if (layout === "facing") crowd.push({ d, eye, x: across, z: 6 - far - 0.8, r: 0, w: 0, a: Math.PI + (1.5 - i) * 0.3 });
      else crowd.push({ d, eye, x: across, z: 6 - far - 0.8, r: layout === "close" ? 0.6 : 0.8 + (i % 3) * 0.5, w: (i % 2 ? 1 : -1) * (layout === "close" ? 1.4 : 0.9), a: i });
    }
    for (let k = 0; k < 30; k++) frame(1 / 60);
    return true;
  },
  /** Run `count` frames of 1/60 s and say what they cost, on average, and what is drawn. */
  measure(count: number) {
    let step = 0;
    let draw = 0;
    let plan: ReturnType<typeof frame>["plan"] = [];
    renderer.info.reset();
    renderer.info.autoReset = false;
    for (let k = 0; k < count; k++) {
      renderer.info.reset();
      const f = frame(1 / 60);
      step += f.step;
      draw += f.draw;
      plan = f.plan;
    }
    renderer.info.autoReset = true;
    return {
      people: crowd.length,
      stepMs: Math.round((step / count) * 100) / 100,
      drawMs: Math.round((draw / count) * 10) / 10,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      full: plan.filter((p) => p.moves === "full").length,
      far: plan.filter((p) => p.moves === "far").length,
      glide: plan.filter((p) => p.moves === "glide").length,
      levels: [0, 1, 2].map((l) => plan.filter((p) => p.level === l).length),
      steps: crowd.reduce((s, p) => s + p.d.steps, 0),
      // How many hats are drawn, and how many look's accessories.
      hats: crowd.filter((p) => p.d.showing.head === "hat").length,
      accessories: crowd.filter((p) => p.d.showing.head === "accessory").length,
    };
  },
  /** How each one stands now (`docentStance`), with the level and moves the room chose for it. */
  stances() {
    const plan = docentPlan(crowd.map((p) => p.d.head.position.distanceTo(camera.position)));
    return crowd.map((p, i) => ({ ...docentStance(p.d), ...plan[i], fit: p.d.fit }));
  },
  /**
   * Their arms held out to the sides, as a headset's hands would hold them, each at its own fitted reach (a hand
   * the arm reaches for, phase 1's way): what their arms' lengths look like. Off, the arms hang again.
   */
  armsOut(on: boolean) {
    for (const p of crowd) {
      const s = p.d.fit?.body ?? 1;
      const reach = p.d.fit?.reach ?? 0.5;
      p.d.hands.forEach((h, i) => {
        h.visible = on;
        // Facing the camera, a Docent's left is +x.
        h.position.set(p.x + (i === 0 ? 1 : -1) * (0.28 * s + reach * 0.97), p.eye - 0.36 * s, p.z);
        // Held out to that side, a little down, the palm down: turned as a controller held that way is (a tracked
        // hand's palm follows its turn, since 3724ed3, so an unturned stand-in would turn the palm away).
        h.quaternion.copy(on ? heldTurn(new THREE.Vector3(i === 0 ? 1 : -1, -0.3, 0), i === 0 ? 1 : -1) : new THREE.Quaternion());
      });
    }
    for (let k = 0; k < 20; k++) frame(1 / 60);
    if (!on) return;
    // And a straight wrist: each controller turned along its forearm as drawn, a few times over, as a person holding
    // their arms out does without thinking. The arm then reaches its hand, and the hand lies along the arm.
    for (let round = 0; round < 4; round++) {
      for (const p of crowd)
        p.d.hands.forEach((h, i) => {
          const at = (n: string) => p.d.model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
          const side = i === 0 ? "left" : "right";
          h.quaternion.copy(heldTurn(at(`${side}Hand`).sub(at(`${side}LowerArm`)), i === 0 ? 1 : -1));
        });
      for (let k = 0; k < 10; k++) frame(1 / 60);
    }
  },
  /** Point the camera: from where, at what. */
  look(from: number[], at: number[]) {
    camera.position.set(from[0]!, from[1]!, from[2]!);
    camera.lookAt(at[0]!, at[1]!, at[2]!);
    frame(1 / 60);
  },
};
document.title = "ready";
