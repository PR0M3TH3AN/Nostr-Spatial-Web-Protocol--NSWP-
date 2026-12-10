// The page of trials/choir-draws.mjs: a choir of the kit's on the Cathedral's stage, a work with its band (the Messiah's
// No. 4 by default), drawn from the nave on a desk's screen and a phone's, counting the draw calls the stage alone takes.
import { parsePerformance } from "@nswp/core";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { docentFile } from "../packages/sdk/src/docent.js";
import { Choir, type StageLayout } from "../packages/sdk/src/music.js";

declare global {
  interface Window {
    go(o: { performance: unknown; views: { name: string; width: number; height: number; at: [number, number, number] }[] }): Promise<{ name: string; calls: number; triangles: number; meshes: Record<string, number>; png: string }[]>;
  }
}

// The Cathedral's stage (sites/cathedral/src/choir.ts, CATHEDRAL_STAGE), as it is there.
const STAGE: StageLayout = {
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 1.42, up: 0.6 }, { back: 2.52, up: 0.9 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
  acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
};

window.go = async ({ performance: perf, views }) => {
  const read = parsePerformance(perf);
  if (!read.ok) throw new Error("the performance doesn't read");
  if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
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
  const choir = new Choir(read.value, STAGE, { captions: false });
  scene.add(choir.group);
  await Promise.all(choir.performers.map((s) => s.figure.ready));
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  const out = [];
  for (const v of views) {
    renderer.setSize(v.width, v.height);
    camera.aspect = v.width / v.height;
    camera.updateProjectionMatrix();
    camera.position.set(...v.at);
    camera.lookAt(0, 1.3, 0);
    const head = { at: camera.position.clone(), forward: camera.getWorldDirection(new THREE.Vector3()) };
    // A second of frames, waiting as before a work: the held instruments are taken up, everyone posed.
    for (let i = 0; i < 30; i++) {
      choir.update(1 / 30, head);
      renderer.render(scene, camera);
    }
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    renderer.info.autoReset = true;
    // What draws, by what it is: the stage's still pieces, each held instrument and bow, the figures.
    const meshes: Record<string, number> = { stage: 0, held: 0, bow: 0, figures: 0, other: 0 };
    choir.group.traverseVisible((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      let kind = "other";
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        if (p.name === "stage" || /^seat-|^pipes$/.test(p.name)) kind = "stage";
        else if (p.name.startsWith("held-")) kind = "held";
        else if (p.name.startsWith("bow-")) kind = "bow";
        else if (p.name === "docent") kind = kind === "other" ? "figures" : kind;
        if (kind !== "other") break;
      }
      if (kind === "other" && o.parent === choir.group) kind = "stage";
      meshes[kind]!++;
    });
    out.push({ name: v.name, calls, triangles, meshes, png: renderer.domElement.toDataURL("image/png") });
  }
  return out;
};
document.title = "ready";
