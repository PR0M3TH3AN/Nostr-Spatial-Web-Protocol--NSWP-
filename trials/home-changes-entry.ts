// The page of trials/home-changes.mjs: a home layout drawn by the kit's own `createHome`, and nothing else.
import * as THREE from "three";
import type { Placement } from "@nswp/core";
import { createHome, type Home } from "../packages/sdk/src/home.js";

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(960, 600);
document.body.append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, 960 / 600, 0.05, 200);
camera.position.set(0, 4.2, 11);
camera.lookAt(0, 0.5, -2);
let scene = new THREE.Scene();
let home: Home;
const draw = () => {
  home.update(0, 0);
  renderer.render(scene, camera);
  // Waits for the card, so that a time holds the drawing too.
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
};
const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;
const trial = {
  /** A new home with this list, in a scene of its own. */
  open(items: Placement[]) {
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#07090d");
    home = createHome({ d: "home", createdAt: 0, room: { template: "open", color: "#101217", accent: "#3fc584" }, items }, { environment: false });
    scene.add(home.group);
    draw();
    draw();
  },
  change(items: Placement[]) {
    home.setItems(items);
    draw();
    draw();
  },
  /** The picture as numbers, for the trial to compare. */
  pixels() {
    draw();
    const gl = renderer.getContext();
    const all = new Uint8Array(960 * 600 * 4);
    gl.readPixels(0, 0, 960, 600, gl.RGBA, gl.UNSIGNED_BYTE, all);
    (trial.kept as Uint8Array[]).push(all);
    return trial.kept.length - 1;
  },
  kept: [] as Uint8Array[],
  /** How many of the picture's points differ by more than a shade, and how many aren't the plain ground of it. */
  apart(a: number, b: number) {
    const [x, y] = [trial.kept[a]!, trial.kept[b]!];
    let apart = 0;
    let drawn = 0;
    for (let i = 0; i < x.length; i += 4) {
      if (Math.max(Math.abs(x[i]! - y[i]!), Math.abs(x[i + 1]! - y[i + 1]!), Math.abs(x[i + 2]! - y[i + 2]!)) > 6) apart++;
      if (x[i]! + x[i + 1]! + x[i + 2]! > 60) drawn++;
    }
    return { apart, drawn };
  },
  holds() {
    draw();
    return { calls: renderer.info.render.calls, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 };
  },
  /** One thing moved, many times: the milliseconds of the change, and of the frame that first draws it. */
  times(items: Placement[], n: number) {
    const [change, frame, still]: number[][] = [[], [], []];
    for (let i = 0; i < n; i++) {
      const list = items.map((p) => ({ ...p }));
      const p = list[i % list.length]!;
      p.position = [p.position[0] + 0.3, 0, p.position[2]];
      const t0 = performance.now();
      home.setItems(list);
      const t1 = performance.now();
      draw();
      const t2 = performance.now();
      draw();
      change!.push(t1 - t0);
      frame!.push(t2 - t1);
      still!.push(performance.now() - t2);
    }
    const said = (xs: number[]) => ({ middle: +mid(xs).toFixed(2), longest: +Math.max(...xs).toFixed(2) });
    return { change: said(change!), firstFrame: said(frame!), otherFrame: said(still!) };
  },
  /** The pictures now hung in frames. */
  hung() {
    let n = 0;
    home.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if ((o as THREE.Mesh).isMesh && m?.map?.image instanceof HTMLImageElement) n++;
    });
    return n;
  },
};
(globalThis as unknown as { trial: typeof trial }).trial = trial;
