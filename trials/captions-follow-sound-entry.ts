// The page of trials/captions-follow-sound.mjs: a choir of the kit's (`Choir`, its stand-in voices: no engine needed),
// heard from a listener walked back from its stage. At each place the same two seconds of the work are rendered with the
// listener there (an OfflineAudioContext, so only the distance differs between places), and the sound's level read; the
// words are then updated there for a second of real time, on the screen and in a headset (the in-scene panel, drawn by
// a renderer), and their opacity read.
import * as THREE from "three";
import { parsePerformance } from "@nswp/core";
import { Choir, type StageLayout } from "../packages/sdk/src/music.js";

const rms = (b: AudioBuffer) => {
  let sum = 0;
  let n = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) sum += d[i]! * d[i]!;
    n += d.length;
  }
  return Math.sqrt(sum / Math.max(1, n));
};
const frames = (n: number) => new Promise<void>((ok) => {
  let left = n;
  const step = () => (--left <= 0 ? ok() : requestAnimationFrame(step));
  requestAnimationFrame(step);
});

declare global {
  interface Window {
    walk(o: { performance: unknown; acoustics: StageLayout["acoustics"]; echo: boolean; from: number; places: number[] }): Promise<{ d: number; db: number; page: number; headset: number }[]>;
  }
}

window.walk = async ({ performance, acoustics, echo, from, places }) => {
  const read = parsePerformance(performance);
  if (!read.ok) throw new Error("the performance doesn't read");
  const stage: StageLayout = {
    parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
    rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
    conductor: { x: 0, z: 6.95 },
    audience: { x: 0, z: 30, depth: 22 },
    ...(acoustics ? { acoustics } : {}),
  };
  const scene = new THREE.Scene();
  const choir = new Choir(read.value, stage, { captions: true });
  scene.add(choir.group);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const renderer = new THREE.WebGLRenderer({ canvas });
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 2000);
  // This choir's own words on the screen: the last box put in the page (an earlier walk's choir took its own away).
  const box = () => [...document.body.querySelectorAll("div")].filter((d) => d.getAttribute("aria-hidden") === "true").pop() as HTMLDivElement | undefined;
  const out: { d: number; db: number; page: number; headset: number }[] = [];
  const forward = new THREE.Vector3(0, 0, -1);
  for (const d of places) {
    const at = new THREE.Vector3(0, 1.6, d);
    // The sound there: the same two seconds, the listener at this place.
    const off = new OfflineAudioContext(2, 48000 * 2, 48000);
    choir.start(off, off.destination, from, { echo });
    choir.update(0, { at, forward });
    const level = rms(await off.startRendering());
    // The words there, for a second of real time: on the screen, then in a headset (the panel in the scene).
    for (let i = 0; i < 60; i++) {
      choir.update(1 / 60, { at, forward });
      await frames(1);
    }
    const page = Number(box()?.style.opacity ?? 0);
    camera.position.copy(at);
    camera.lookAt(0, 1.6, 0);
    for (let i = 0; i < 60; i++) {
      choir.update(1 / 60, { at, forward, immersive: true });
      renderer.render(scene, camera);
      await frames(1);
    }
    const mesh = scene.getObjectByName("captions-in-scene") as THREE.Mesh | undefined;
    const headset = mesh ? (mesh.material as THREE.MeshBasicMaterial).opacity : 0;
    choir.update(0, { at, forward, immersive: false });
    choir.stop();
    out.push({ d, db: 20 * Math.log10(Math.max(level, 1e-9)), page, headset });
  }
  choir.dispose();
  renderer.dispose();
  return out;
};
document.title = "ready";
