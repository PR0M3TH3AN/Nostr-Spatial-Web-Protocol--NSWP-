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

/** Somebody at dusk in front of a town's lights, taller than wide as a phone takes it. Nobody: drawn here. */
function madeUpPhoto(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  [c.width, c.height] = [600, 800];
  const g = c.getContext("2d")!;
  const shade = (x: number, y: number, r: number, ...stops: string[]) => {
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach((v, i) => s.addColorStop(i / (stops.length - 1), v));
    return s;
  };
  const sky = g.createLinearGradient(0, 0, 0, 800);
  ["#2b3557", "#7a5a78", "#e2976b", "#5b3b3f"].forEach((v, i) => sky.addColorStop(i / 3, v));
  g.fillStyle = sky;
  g.fillRect(0, 0, 600, 800);
  for (let i = 0; i < 40; i++) {
    const [x, y, r] = [(i * 197) % 600, 300 + ((i * 131) % 380), 14 + ((i * 37) % 34)];
    g.fillStyle = shade(x, y, r, `hsla(${20 + ((i * 53) % 40)},90%,72%,.55)`, `hsla(35,90%,70%,.35)`, "hsla(35,90%,70%,0)");
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.filter = "blur(3px)";
  const oval = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => ((g.fillStyle = fill), g.beginPath(), g.ellipse(x, y, w, h, 0, 0, Math.PI * 2), g.fill());
  oval(300, 360, 150, 185, "#2a1a17"); // hair
  oval(300, 830, 270, 230, shade(230, 700, 330, "#3d6b72", "#1d3a43")); // coat
  oval(300, 560, 58, 90, "#a86f55"); // neck
  oval(300, 400, 108, 140, shade(250, 370, 210, "#efb891", "#c98a69", "#8d5a48")); // face
  oval(300, 285, 128, 62, "#2a1a17"); // fringe
  for (const x of [258, 342]) oval(x, 395, 11, 7, "#2b1c1a"), oval(x, 372, 22, 4, "#3a2420");
  oval(302, 440, 13, 9, "#b87459");
  oval(300, 480, 32, 9, "#a34f48");
  g.filter = "none";
  return c;
}

async function stand(o: { worlds: number; say?: string; fov?: number; yaw?: number; called?: string; photo?: boolean; from?: readonly [number, number] }) {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = o.fov ?? 70;
  camera.updateProjectionMatrix();
  const scene = new THREE.Scene();
  const read = parseLayoutEvent(buildLayoutEvent({ d: "public-home", worlds: "on", room: { template: "foyer", color: "#101622", accent: "#62c8d8" } }));
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const home = createHome(read.value, { nameplate: { name: o.called ?? "Ada", key: "ad".repeat(32), ...(o.photo ? { picture: madeUpPhoto() } : {}), about: "I build small places to walk through at night. Most of them have water." } });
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
  // The name over the doors, whole in the view and clear of their openings.
  const plate = home.group.getObjectByName("nameplate") as THREE.Mesh<THREE.PlaneGeometry>;
  const { width: w, height: h } = plate.geometry.parameters;
  const corners = [-w / 2, w / 2].flatMap((x) => [-h / 2, h / 2].map((y) => plate.localToWorld(new THREE.Vector3(x, y, 0)).project(camera)));
  const plateWhole = corners.every((v) => Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1);
  return { plateWhole, mainSeen: m.z < 1 && Math.abs(m.x) < 1, whole, list: got.list, words: !!home.group.getObjectByName("hall-words") };
}
(window as unknown as { trial: unknown }).trial = { stand };
