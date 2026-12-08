// The page of trials/front-row.mjs: a band seated before a choir on a stage laid out as the Cathedral's, the organ's
// console in its place, and how much of each front-row singer's head is seen from a place in the pews. Seen is
// measured by drawing: from the visitor's eye, a narrow view framed on the singer's head, drawn once with only that
// singer (white) and once with the band too (black, before or behind it as it stands); the white left over is the share
// seen. Everything else (the other singers, the risers, the floor) is left out of both, so only the band can hide.
// Nothing is heard and nothing is fetched but the Docent's file.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { docentFile } from "../packages/sdk/src/docent.js";
import { Choir, ORCHESTRA, type Performance, type PlayerPlace, type StageLayout } from "../packages/sdk/src/music.js";
import { CATHEDRAL_STAGE } from "../sites/cathedral/src/choir.js";

const W = 960;
const H = 640;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const BACKGROUND = new THREE.Color(0x10141d);
scene.background = BACKGROUND;
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(4, 9, 12);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.05), new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0.005, 3.025);
scene.add(ground);
const mark = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24), new THREE.MeshStandardMaterial({ color: 0xffd27f, roughness: 0.6 }));
mark.rotation.x = -Math.PI / 2;
mark.position.set(0, 0.01, 6.95);
scene.add(mark);
const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 300);

let choir: Choir | null = null;
let drawing = true;
let audio: AudioContext | null = null;
const eyes = { at: new THREE.Vector3(), forward: new THREE.Vector3() };
let last = performance.now();
const frame = () => {
  const ms = performance.now();
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  camera.getWorldPosition(eyes.at);
  camera.getWorldDirection(eyes.forward);
  choir?.update(dt, eyes);
  if (drawing) renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

// The mask: a small square drawn off screen, framed on one head.
const SIDE = 64;
const target = new THREE.WebGLRenderTarget(SIDE, SIDE);
const pixels = new Uint8Array(SIDE * SIDE * 4);
const look = new THREE.PerspectiveCamera(10, 1, 0.05, 300);
const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const BLACK = new THREE.MeshBasicMaterial({ color: 0x000000 });
/** The square framed on a head: its side, as a share of the head's height (its `head` bone to its `headTop`). */
const HEAD = 1.2;

function white(): number {
  renderer.setRenderTarget(target);
  renderer.render(scene, look);
  renderer.readRenderTargetPixels(target, 0, 0, SIDE, SIDE, pixels);
  renderer.setRenderTarget(null);
  let n = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 127) n++;
  return n;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

declare global {
  interface Window {
    frontRow: {
      setUp(o: { performance: Performance; players: Record<string, PlayerPlace>; cathedral?: boolean; rise?: number; up?: number; orchestra?: { firstRing?: number; clearOfChoir?: number } }): Promise<{ players: { id: string; x: number; z: number }[]; front: string[] }>;
      view(x: number, y: number, z: number, lx: number, ly: number, lz: number, fov?: number): void;
      start(from: number): void;
      draw(on: boolean): void;
      seen(eye: number[]): { id: string; part: string; seen: number; pixels: number; head: number[] }[];
    };
  }
}

window.frontRow = {
  async setUp({ performance: perf, players, cathedral = false, rise = 0.3, up = 0, orchestra }) {
    // The Cathedral's four risers (sites/cathedral/src/main.ts, STAGE), each `rise` higher than the one before.
    for (let k = 0; k < 4; k++) {
      const top = rise * (k + 1);
      const riser = new THREE.Mesh(new THREE.BoxGeometry(14 + k * 0.66, top, 1.1), new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.85 }));
      riser.position.set(0, top / 2, -0.55 - k * 1.1);
      scene.add(riser);
    }
    if (orchestra) Object.assign(ORCHESTRA, orchestra);
    // The Cathedral's own lines (sites/cathedral/src/choir.ts) where nothing is being tried; else the trial's own. Where
    // the Cathedral has no console (its organ waits), the band plays without one: nothing of it to measure.
    if (cathedral && !CATHEDRAL_STAGE.players?.organ) perf = { ...perf, parts: perf.parts.filter((p) => p.id !== "organ") };
    const stage: StageLayout = cathedral ? { ...CATHEDRAL_STAGE, players: { ...CATHEDRAL_STAGE.players, ...players } } : {
      parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
      // The choir's two rows on the first two risers, or `up` risers higher (each 1.1 m further back).
      rows: [
        { back: 0.32 + 1.1 * up, up: rise * (1 + up) },
        { back: 1.42 + 1.1 * up, up: rise * (2 + up) },
      ],
      conductor: { x: 0, z: 6.95 },
      audience: { x: 0, z: 30, depth: 22 },
      acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
      players,
    };
    if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
    choir = new Choir(perf, stage, { captions: false });
    scene.add(choir.group);
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    requestAnimationFrame(frame);
    const row0 = new Set(Object.entries(stage.parts).filter(([, p]) => p.row === 0).map(([id]) => id));
    return {
      players: choir.performers.filter((s) => s.kind === "player").map((s) => ({ id: s.part, x: r3(s.place.x), z: r3(s.place.z) })),
      front: choir.performers.filter((s) => s.kind !== "player" && row0.has(s.part)).map((s) => s.performer.id),
    };
  },
  view(x, y, z, lx, ly, lz, fov = 70) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  },
  start(from) {
    audio ??= new AudioContext();
    choir!.start(audio, audio.destination, from);
  },
  draw(on) {
    drawing = on;
  },
  seen(eye) {
    const c = choir!;
    scene.updateMatrixWorld(true);
    const singers = new Map(c.performers.filter((s) => s.kind !== "player").map((s) => [s.figure.model as THREE.Object3D, s]));
    // Every drawn thing, and whose it is: a singer's (by its figure), the band's (anything else of the choir's), or
    // the room's.
    const drawn: { o: THREE.Mesh; visible: boolean; material: THREE.Material | THREE.Material[]; singer: unknown; band: boolean }[] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite)) return;
      let singer: unknown = null;
      let band = false;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        if (singers.has(p)) singer = singers.get(p);
        if (p === c.group) band = singer === null;
      }
      drawn.push({ o: m, visible: m.visible, material: m.material, singer, band });
    });
    const out: { id: string; part: string; seen: number; pixels: number; head: number[] }[] = [];
    const at = new THREE.Vector3(...eye);
    scene.background = new THREE.Color(0x000000);
    try {
      for (const [model, s] of singers) {
        const row0 = s.part === "S" || s.part === "A";
        if (!row0) continue;
        const body = model.getObjectByName("docent") ?? model;
        const head = body.getObjectByName("head")!.getWorldPosition(new THREE.Vector3());
        const top = (body.getObjectByName("headTop") ?? body.getObjectByName("head")!).getWorldPosition(new THREE.Vector3());
        const centre = head.clone().add(top).multiplyScalar(0.5);
        const d = at.distanceTo(centre);
        look.fov = (2 * Math.atan((HEAD * head.distanceTo(top)) / 2 / d) * 180) / Math.PI;
        look.position.copy(at);
        look.lookAt(centre);
        look.updateProjectionMatrix();
        look.updateMatrixWorld();
        for (const x of drawn) {
          x.o.visible = x.visible && x.singer === s;
          if (x.o.visible) x.o.material = WHITE;
        }
        const alone = white();
        for (const x of drawn) {
          if (x.singer === s) continue;
          x.o.visible = x.visible && x.band;
          if (x.o.visible) x.o.material = BLACK;
        }
        const withBand = white();
        out.push({ id: s.performer.id, part: s.part, seen: alone ? r3(withBand / alone) : NaN, pixels: alone, head: centre.toArray().map(r3) });
      }
    } finally {
      for (const x of drawn) {
        x.o.visible = x.visible;
        x.o.material = x.material;
      }
      scene.background = BACKGROUND;
    }
    return out.sort((a, b) => a.head[0]! - b.head[0]!);
  },
};
document.title = "ready";
