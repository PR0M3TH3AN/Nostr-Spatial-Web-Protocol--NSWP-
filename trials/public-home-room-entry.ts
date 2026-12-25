// The page public-home-room.mjs opens: a Home's room as a visitor arrives in it, with as many doors as asked for. The
// name, the worlds and their pictures are made up here or are this checkout's own previews; nothing is fetched elsewhere.
import * as THREE from "three";
import { FOYER, buildLayoutEvent, homeDoors, parseLayoutEvent } from "../packages/core/src/index.js";
import { createHome, type PortalGate } from "../packages/sdk/src/home.js";

const NAMES = ["Night Orchard", "The Glass Library", "Lantern Tarn", "Paper Harbour", "Low Tide", "Moth Station", "The Quiet Mill", "Cloud Allotment", "Copper Garden", "Snowline", "Tin Cathedral"];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.style.margin = "0";
renderer.domElement.style.display = "block";
document.body.append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 700);
const loader = new THREE.TextureLoader();
const pictures = ((window as unknown as { previews: string[] }).previews ?? []).map(async (p) => {
  const t = await loader.loadAsync(p);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
});
let gates: PortalGate[] = [];

async function stand(o: { worlds: number; say?: string; fov?: number; yaw?: number; from?: readonly [number, number] }) {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = o.fov ?? 70;
  camera.updateProjectionMatrix();
  const scene = new THREE.Scene();
  const read = parseLayoutEvent(buildLayoutEvent({ d: "public-home", worlds: "on", room: { template: "foyer", color: "#101622", accent: "#62c8d8" } }));
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const home = createHome(read.value, { nameplate: { name: "Ada", key: "ad".repeat(32), about: "I build small places to walk through at night. Most of them have water." } });
  scene.add(home.group);
  if (o.say) home.say(o.say);
  // Which world stands where is the core's to say; the way back has its place, and the list its own.
  const worlds = Array.from({ length: o.worlds }, (_, i) => ({ url: `https://world${i + 1}.example/`, name: NAMES[i % NAMES.length]! }));
  const got = homeDoors({ worlds });
  for (const d of got.doors) home.stand(d.place, { url: d.world.url }, { label: d.world.name });
  if (got.list) home.stand(got.list, { url: "https://portal.example/" }, { label: "All of Ada's worlds" });
  gates = [...home.portals];
  const back = home.stand(FOYER.main, { url: "https://bitblocks.network/" }, { label: "Cyberspace", main: true });
  const places = [...got.doors.map((d) => d.place), ...(got.list ? [got.list] : [])].sort((a, b) => a - b).map((n) => [FOYER.doors[n - 1]!, n] as const);
  const place = FOYER.doors[FOYER.main - 1]!;
  const far = (window as unknown as { farNames?: () => { update(dt: number, g: Iterable<PortalGate>, eyes: THREE.Vector3): void } }).farNames?.();
  const all = await Promise.all(pictures);
  gates.forEach((g, i) => all.length && g.showThrough(all[i % all.length]!, { keepPicture: true }));
  camera.position.set(o.from?.[0] ?? FOYER.arrive[0], 1.6, o.from?.[1] ?? FOYER.arrive[2]);
  camera.rotation.set(0, THREE.MathUtils.degToRad(o.yaw ?? 0), 0);
  scene.add(camera);
  camera.updateMatrixWorld(true);
  // A door's light and frame are drawn once they are made ready, a few pictures later.
  const eyes = new THREE.Vector3();
  for (let t = 0; t < 3; t += 0.1) {
    home.update(t, 0.1);
    far?.update(0.1, [...gates, back], camera.getWorldPosition(eyes));
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
  }
  // Which openings are whole in the view, by their number.
  const whole = places.filter(([p]) => {
    const r = THREE.MathUtils.degToRad(p[3]);
    return [-0.75, 0.75].every((s) => {
      const v = new THREE.Vector3(p[0] + Math.cos(r) * s, 1, p[2] - Math.sin(r) * s).project(camera);
      return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    });
  }).map(([, n]) => n);
  const m = new THREE.Vector3(place[0], 1.4, place[2]).project(camera);
  return { mainSeen: m.z < 1 && Math.abs(m.x) < 1, whole, list: got.list, words: !!home.group.getObjectByName("hall-words") };
}
(window as unknown as { trial: unknown }).trial = { stand };
