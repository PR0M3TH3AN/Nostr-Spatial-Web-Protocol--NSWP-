// The page of trials/docent-far.mjs: the kit's Docents at the far level of detail beside the middle one, at the
// distance it switches (12 m), and a crowd of them far off, counting draws and timing frames.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { generatedLook } from "@nswp/core";
import { createDocent, docentFile, type DocentFigure } from "../packages/sdk/src/docent.js";

declare global {
  interface Window {
    go(o: { crowd: number; seconds: number }): Promise<{
      levels: { level: number; calls: number; perFigure: number; png: string }[];
      crowd: { figures: number; calls: number; frameMs: number[] };
    }>;
    lens(o: { width: number; height: number; ratio: number; fov: number; distances: number[] }): Promise<{ distance: number; figurePx: number; png: Record<number, string> }[]>;
  }
}

window.go = async ({ crowd, seconds }) => {
  if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(900, 600);
  document.body.style.margin = "0";
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2230);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  // Three looks: a person, a person showing a face of the set, an agent whose chest says what it is.
  const three: DocentFigure[] = [createDocent(generatedLook("Ada")), createDocent(generatedLook("Ben")), createDocent(generatedLook("Cal"), { designation: { emoji: "🎻", title: "Violin" } })];
  await Promise.all(three.map((d) => d.ready));
  three[1]!.showFace("happy");
  three.forEach((d, i) => {
    d.model.position.set((i - 1) * 0.9, 0, 0);
    // The file's figure faces -z: turned round, to face the camera.
    d.model.rotation.y = Math.PI;
    scene.add(d.model);
  });
  for (const d of three) d.step(0, 2, "full");
  // Facing the camera (its eye and chest toward it), at the switch (12 m), looked at closely (a narrow lens, framing
  // the three from head to foot), so each part shows.
  scene.updateMatrixWorld(true);
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(three[0]!.model.getWorldQuaternion(new THREE.Quaternion()));
  const box = new THREE.Box3();
  for (const d of three) box.expandByObject(d.model);
  const mid = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(13, 900 / 600, 0.1, 400);
  camera.position.copy(mid).addScaledVector(ahead, 12);
  camera.lookAt(mid);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.max(size.y, size.x / 1.5) * 0.6) / 12));
  camera.updateProjectionMatrix();
  const levels = [];
  for (const level of [1, 2] as const) {
    for (let i = 0; i < 3; i++) {
      for (const d of three) d.step(0, level, "full");
      renderer.render(scene, camera);
    }
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.render(scene, camera);
    const calls = renderer.info.render.calls;
    renderer.info.autoReset = true;
    levels.push({ level, calls, perFigure: calls / three.length, png: renderer.domElement.toDataURL("image/png") });
  }
  for (const d of three) d.model.removeFromParent();
  // A crowd far off: `crowd` Docents in rows from 15 m on, all at the far level, gliding (as a room draws them there).
  const many: DocentFigure[] = Array.from({ length: crowd }, (_, i) => createDocent(generatedLook(`crowd ${i}`)));
  await Promise.all(many.map((d) => d.ready));
  const cols = 20;
  many.forEach((d, i) => {
    d.model.position.set(((i % cols) - cols / 2) * 1.1, 0, -15 - Math.floor(i / cols) * 1.5);
    d.model.rotation.y = Math.PI;
    scene.add(d.model);
  });
  const wide = new THREE.PerspectiveCamera(70, 900 / 600, 0.1, 400);
  wide.position.set(0, 1.6, 0);
  wide.lookAt(0, 1.2, -25);
  for (const d of many) d.step(0, 2, "glide");
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, wide);
  const calls = renderer.info.render.calls;
  renderer.info.autoReset = true;
  const frameMs: number[] = [];
  const gl = renderer.getContext();
  await new Promise<void>((done) => {
    const until = performance.now() + seconds * 1000;
    const frame = () => {
      const t = performance.now();
      for (const d of many) d.step(1 / 60, 2, "glide");
      renderer.render(scene, wide);
      // Wait for the card to finish this frame, so the time is the frame's whole work, not only the page's part.
      const px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      frameMs.push(performance.now() - t);
      if (performance.now() < until) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  return { levels, crowd: { figures: crowd, calls, frameMs } };
};
// Three Docents as a visitor's own lens sees them (the kit's camera: `fov` degrees up and down, on a screen `width` by
// `height` at `ratio` pixels to each), standing `distance` metres off facing them, drawn at each level: so how much the
// levels differ can be weighed at the sizes a visitor sees them, against how much they differ at today's switch.
window.lens = async ({ width, height, ratio, fov, distances }) => {
  if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height);
  document.body.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2230);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const three: DocentFigure[] = [createDocent(generatedLook("Ada")), createDocent(generatedLook("Ben")), createDocent(generatedLook("Cal"), { designation: { emoji: "🎻", title: "Violin" } })];
  await Promise.all(three.map((d) => d.ready));
  three[1]!.showFace("happy");
  three.forEach((d, i) => {
    d.model.position.set((i - 1) * 0.9, 0, 0);
    d.model.rotation.y = Math.PI;
    scene.add(d.model);
  });
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.05, 700);
  const out = [];
  for (const distance of distances) {
    // At a standing visitor's eye height, looking level at them.
    camera.position.set(0, 1.6, distance);
    camera.lookAt(0, 1.6, 0);
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().expandByObject(three[0]!.model);
    const tall = box.max.y - box.min.y;
    // How tall one stands on the screen, in the screen's own pixels.
    const figurePx = (tall / (2 * distance * Math.tan(THREE.MathUtils.degToRad(fov / 2)))) * height * ratio;
    const png: Record<number, string> = {};
    for (const level of [1, 2] as const) {
      for (let i = 0; i < 3; i++) {
        for (const d of three) d.step(0, level, "full");
        renderer.render(scene, camera);
      }
      png[level] = renderer.domElement.toDataURL("image/png");
    }
    out.push({ distance, figurePx: Math.round(figurePx), png });
  }
  for (const d of three) d.model.removeFromParent();
  renderer.dispose();
  return out;
};
document.title = "ready";
