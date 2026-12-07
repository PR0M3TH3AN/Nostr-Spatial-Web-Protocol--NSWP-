// The page of trials/orchestra.mjs: a work's band, as `nswp music add` reads it, on a stage laid out as the Cathedral's,
// the organ's console where the Cathedral puts it and every other player where the kit lays an orchestra out. Nothing is
// played: this is where they sit, seen from where the audience is. Nothing is fetched but the Docent's file.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { docentFile } from "../packages/sdk/src/docent.js";
import { Choir, choirFront, ORCHESTRA, type Performance, type PlayerPlace, type StageLayout } from "../packages/sdk/src/music.js";
import { instrumentFor, seatTop } from "../packages/sdk/src/music-instruments.js";

const W = 960;
const H = 640;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10141d);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(4, 9, 12);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
// The Cathedral's stage in its own frame (sites/cathedral/src/main.ts, STAGE): four risers 1.1 m deep and 0.3 m up
// each behind the front edge at z 0, the orchestra's ground before them to z 6.05, 14 m across.
for (let k = 0; k < 4; k++) {
  const top = 0.3 * (k + 1);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(14 + k * 0.66, top, 1.1), new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.85 }));
  riser.position.set(0, top / 2, -0.55 - k * 1.1);
  scene.add(riser);
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.05), new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0.005, 3.025);
scene.add(ground);
// The conductor's mark, a disc on the floor.
const mark = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24), new THREE.MeshStandardMaterial({ color: 0xffd27f, roughness: 0.6 }));
mark.rotation.x = -Math.PI / 2;
mark.position.set(0, 0.01, 6.95);
scene.add(mark);
const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 300);

const layout = (players: Record<string, PlayerPlace>): StageLayout => ({
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
  acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
  players,
});

let choir: Choir | null = null;
const labels = new Map<string, string>();
const eyes = { at: new THREE.Vector3(), forward: new THREE.Vector3() };
let last = performance.now();
const frame = () => {
  const ms = performance.now();
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  camera.getWorldPosition(eyes.at);
  camera.getWorldDirection(eyes.forward);
  choir?.update(dt, eyes);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;

declare global {
  interface Window {
    orchestra: {
      setUp(o: { performance: Performance; players: Record<string, PlayerPlace> }): Promise<{ clear: number; parts: { id: string; label: string; sound: string }[] }>;
      places(): { id: string; label: string; instrument: string; x: number; z: number; facing: number; seat: number | null; sitting: boolean; hips: number; seatDrawn: boolean; deskY: number | null }[];
      view(x: number, y: number, z: number, lx: number, ly: number, lz: number, fov?: number): void;
    };
  }
}

window.orchestra = {
  async setUp({ performance: perf, players }) {
    const stage = layout(players);
    for (const p of perf.parts) labels.set(p.id, p.label);
    if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
    choir = new Choir(perf, stage, { captions: false });
    scene.add(choir.group);
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    requestAnimationFrame(frame);
    return { clear: r3(choirFront(stage) + ORCHESTRA.clearOfChoir), parts: perf.parts.filter((p) => p.kind === "instrument").map((p) => ({ id: p.id, label: p.label, sound: p.sound ?? "" })) };
  },
  places() {
    const g = choir!.group;
    return choir!.performers
      .filter((s) => s.kind === "player")
      .map((s) => {
        const body = s.figure.model.getObjectByName("docent") ?? s.figure.model;
        // Its hips: the highest of its thighs' roots, where the artist's file names them.
        const ys: number[] = [];
        body.traverse((o) => {
          if ((o as THREE.Bone).isBone && /^(left|right)UpperLeg$/.test(o.name)) ys.push(o.getWorldPosition(new THREE.Vector3()).y);
        });
        const at = s.place;
        const decl = instrumentFor(s.instrument?.id ?? "");
        const seats = g.children.filter((c) => c.name === `seat-${decl.id}` && Math.hypot(c.position.x - at.x, c.position.z - at.z) < 0.05);
        const top = seatTop(decl);
        return {
          id: s.part,
          label: labels.get(s.part) ?? s.part,
          instrument: decl.id,
          x: r3(at.x),
          z: r3(at.z),
          facing: r3(s.facing),
          seat: s.seat ?? null,
          sitting: s.figure.size?.sitting === true,
          hips: r3(ys.length ? Math.max(...ys) : NaN),
          seatDrawn: seats.length === 1,
          deskY: decl.kind === "keys" ? null : top === null ? 1.1 : r3(top + 0.5),
        };
      });
  },
  view(x, y, z, lx, ly, lz, fov = 70) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  },
};
document.title = "ready";
