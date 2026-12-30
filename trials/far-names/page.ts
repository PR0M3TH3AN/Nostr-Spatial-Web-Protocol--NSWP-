// The page trials/far-names.mjs looks at: three of the kit's halls of doors meeting at a crossing, as in Cyberspace, and
// a visitor who arrives in front of them and is walked by the trial. Bundled by the trial when it runs; never built into
// a site, never deployed.
import * as THREE from "three";
import { createDoorHall, type DoorHall, type HallDevice } from "../../packages/sdk/src/door-hall.js";
import { createEnvironment } from "../../packages/sdk/src/environment.js";

const params = new URLSearchParams(location.search);
const device = (params.get("device") ?? "desk") as HallDevice;
const NAMES: Record<string, string[]> = {
  right: ["The Observatory", "Bellwater", "Grove", "The Clockmaker's Workshop", "Cathedral of Light", "Woodland", "Mika's Little Island", "COMBATRIG", "Starter Home", "Night Orchard"],
  ahead: ["Palm Bay", "Donaudampfschiffahrtsgesellschaft", "A Very Long Name for a Quiet Place by the Sea", "Crowded Market", "Glass House", "Bob's Bar"],
  left: ["The Long Pier North", "The Long Pier South", "Ada's Garden", "Moon Base"],
};
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
document.body.style.margin = "0";
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x1b2a24, 1.2));
scene.add(createEnvironment(0x00ffd5).group);
const rig = new THREE.Group();
// A phone held upright takes in 90° from top to bottom, as BitPortal and the kit draw it.
const camera = new THREE.PerspectiveCamera(device === "phone" ? 90 : 70, innerWidth / innerHeight, 0.05, 300);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);

const from = 4.5;
const hall = (arm: string, at: [number, number], turn: number, color: number): DoorHall => {
  const h = createDoorHall({
    device: () => device,
    look: "neon",
    color,
    ...(params.has("off") ? { farNames: false } : {}),
    feed: async () => ({ doors: NAMES[arm]!.map((label, i) => ({ destination: { url: `https://${arm}-${i}.example/` }, label, why: "Here because of #quiet", pictureNow: false })), next: null }),
  });
  h.group.position.set(at[0], 0, at[1]);
  h.group.rotation.y = turn;
  scene.add(h.group);
  return h;
};
const halls = [hall("right", [from, 0], -Math.PI / 2, 0xff3df2), hall("ahead", [0, -from], 0, 0x00ffd5), hall("left", [-from, 0], Math.PI / 2, 0xa6ff4d)];

const eyes = new THREE.Vector3();
rig.position.z = 10;
let path: [number, number][] = [];
let last = performance.now();
/** One frame, by the trial's own clock or the page's. */
const frame = (dt: number) => {
  const to = path[0];
  if (to) {
    const [dx, dz] = [to[0] - rig.position.x, to[1] - rig.position.z];
    const left = Math.hypot(dx, dz);
    const step = Math.min(left, 2.4 * dt);
    if (left < 0.01) path.shift();
    else {
      rig.position.x += (dx / left) * step;
      rig.position.z += (dz / left) * step;
    }
  }
  camera.getWorldPosition(eyes);
  for (const h of halls) h.update(dt, eyes);
};
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!w.__held) frame(dt);
  renderer.render(scene, camera);
});

/** Each door: what shows over it, how large its letters are in the view (degrees), and where, as seen from here. */
const read = () => {
  scene.updateMatrixWorld(true);
  camera.getWorldPosition(eyes);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return halls.flatMap((h, arm) =>
    h.gates().flatMap((gate) => {
      const signs = gate.group.children.filter((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite[];
      const door = gate.group.getWorldPosition(new THREE.Vector3());
      return signs.map((s) => {
        s.getWorldPosition(at);
        s.getWorldScale(size);
        const far = Math.hypot(at.x - eyes.x, at.z - eyes.z);
        const bearing = (Math.atan2(at.x - eyes.x, -(at.z - eyes.z)) * 180) / Math.PI;
        const alone = s.name === "far-name";
        const canvas = s.material.map!.image as HTMLCanvasElement;
        const letter = (56 / canvas.width) * size.x;
        return {
          arm,
          gate: gate.name,
          alone,
          shows: s.visible ? s.material.opacity : 0,
          metres: Math.hypot(door.x - eyes.x, door.z - eyes.z),
          eye: Math.hypot(at.x - eyes.x, gate.group.position.y + 2.82 - eyes.y, at.z - eyes.z),
          letter: (Math.atan(letter / Math.hypot(far, at.y - eyes.y)) * 180) / Math.PI,
          bearing,
          half: (Math.atan(size.x / 2 / far) * 180) / Math.PI,
          low: (Math.atan2(at.y - size.y / 2 - eyes.y, far) * 180) / Math.PI,
          high: (Math.atan2(at.y + size.y / 2 - eyes.y, far) * 180) / Math.PI,
          pixels: (letter / far / 2 / Math.tan((camera.fov * Math.PI) / 360)) * innerHeight,
        };
      });
    }),
  );
};
const w = window as unknown as Record<string, unknown>;
w.__held = false;
w.__read = read;
w.__names = () => halls.flatMap((h) => h.info().names);
w.__settled = () => halls.every((h) => h.info().settled);
w.__look = (yaw: number) => void (camera.rotation.y = (-yaw * Math.PI) / 180);
w.__stand = (x: number, z: number) => void ((path = []), rig.position.set(x, 0, z));
w.__calls = () => renderer.info.render.calls;
/** Walked by the page's own small steps, sixty a second, reading every one: nothing depends on how fast it draws. */
w.__walk = (to: [number, number][]) => {
  w.__held = true;
  path = to;
  const steps: ReturnType<typeof read>[] = [];
  while (path.length && steps.length < 6000) {
    frame(1 / 60);
    steps.push(read());
  }
  w.__held = false;
  return steps;
};
const enter = document.createElement("button");
enter.textContent = "Enter VR";
enter.style.cssText = "position:fixed;top:8px;left:8px;z-index:9";
enter.onclick = async () => {
  const session = await (navigator as Navigator & { xr: XRSystem }).xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
  await renderer.xr.setSession(session);
};
if (device === "headset") document.body.append(enter);
w.__ready = true;
