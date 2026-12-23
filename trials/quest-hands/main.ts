// The 3D artist's hands and controllers, in the owner's headset (docs/backlog/hands-in-a-headset.md, part 2). One
// page, answered only by the local service at /trial-pages/quest-hands/ on the https network address; never part of
// any site's build, and nothing of it goes into the kit until the owner says yes to the look.
//
// It draws the kit's own held hands (packages/sdk/src/held-hands.ts, from bitportal-art's four models) on each
// controller's grip, posed by the kit's own code each frame, as a world does. And it writes down, a line each, what the
// headset reports: each input's profile ids (meta-quest-touch-plus or a v2?) and whether hands and controllers are
// tracked at once.
//
// Fetches nothing but its own files and the kit's four models, which every world serves at /hands/kit/. Sends
// nothing and keeps nothing. With ?emulate, a made-up Quest (iwer) stands in for a real one, for trials/quest-hands.mjs.
// With ?thumbs, the hands are given made-up clips of the thumb pressing and riding the stick (made-up-thumbs.ts).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildHeldHand, thumbOn, type HeldModel } from "../../packages/sdk/src/held-hands.js";
import { rideThumb, THUMB_POSE, THUMB_RIDE_SIDE } from "../../packages/sdk/src/held-thumb.js";
import { madeUpThumbs, padOff, padOn, type Pad } from "./made-up-thumbs.js";

type Side = "left" | "right";

const said: string[] = [];
const logList = document.getElementById("log")!;
const statusLine = document.getElementById("status")!;
/** One line written down: on the page, in the headset's panel, and in the console. */
const say = (line: string) => {
  said.push(line);
  const li = document.createElement("li");
  li.textContent = line;
  logList.append(li);
  console.log(`[quest-hands] ${line}`);
  drawPanel();
};

// ---------- the stage, in the reference look: a dark room, a cool sky light, a grid floor of glowing lines ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
document.getElementById("stage")!.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040b10);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 50);
camera.position.set(0, 1.6, 0.6);
camera.lookAt(0, 1.2, -0.3);
scene.add(new THREE.HemisphereLight(0x7fc8ff, 0x061018, 1.1));
const key = new THREE.DirectionalLight(0xdff4ff, 1.4);
key.position.set(0.6, 2.4, 1.0);
scene.add(key);
scene.add(new THREE.GridHelper(8, 80, 0x2bffc6, 0x0e5a4c));
addEventListener("resize", () => {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- the models, as the kit makes them ----------
type Model = { held: HeldModel; clips: string[]; pad: Pad | null; ride: Float64Array | null; bones: THREE.Object3D[] };
const loader = new GLTFLoader();
const load = (u: string) => new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((ok, no) => loader.load(u, ok as never, undefined, no));
const models: Partial<Record<Side, Model>> = {};
const withThumbs = new URLSearchParams(location.search).has("thumbs");

async function makeSide(side: Side): Promise<void> {
  const [ctl, hand] = await Promise.all([load(`/hands/kit/controller-${side}.glb`), load(`/hands/kit/hand-${side}.glb`)]);
  // Made up from the file as it is, in place of any of its own by the same names.
  if (withThumbs) {
    const made = madeUpThumbs(ctl, hand);
    hand.animations = [...hand.animations.filter((c) => !made.some((m) => m.name === c.name)), ...made];
  }
  const held = buildHeldHand(ctl, hand, side, () => {});
  held.group.visible = false;
  // The ride as the file has it, read here again, to hold each frame's thumb to.
  const tracks = hand.animations.find((c) => c.name === "thumb-stick-ride")?.tracks ?? [];
  const bones = tracks.filter((t) => t.name.endsWith(".position")).map((t) => held.group.getObjectByName(t.name.slice(0, -".position".length))!);
  const ride = bones.length ? new Float64Array(THUMB_RIDE_SIDE ** 2 * THUMB_POSE) : null;
  bones.forEach((b, i) => {
    const [at, turned] = ["position", "quaternion"].map((p) => tracks.find((t) => t.name === `${b.name}.${p}`)!.values);
    for (let k = 0; k < THUMB_RIDE_SIDE ** 2; k++) {
      ride!.set(at!.slice(k * 3, k * 3 + 3), k * THUMB_POSE + i * 7);
      ride!.set(turned!.slice(k * 4, k * 4 + 4), k * THUMB_POSE + i * 7 + 3);
    }
  });
  models[side] = { held, clips: hand.animations.map((c) => c.name).sort(), pad: null, ride, bones };
}

// ---------- for the trial: every frame of one hand, as it was posed ----------
type Frame = { at: number; axes: [number, number]; weights: Record<string, number>; lag: number; depth: { stick: number; lower: number; upper: number }; off: number | null };
let watched: { side: Side; frames: Frame[] } | null = null;
let mixed = 0;
const update = THREE.AnimationMixer.prototype.update;
THREE.AnimationMixer.prototype.update = function (this: THREE.AnimationMixer, dt: number) {
  mixed++;
  return update.call(this, dt);
};
const depthOf = (m: Model, names: string[]) => {
  for (const n of names) {
    const [value, min, max] = ["value", "min", "max"].map((e) => m.held.group.getObjectByName(`${n}_pressed_${e}`));
    if (value && min && max) return value.position.distanceTo(min.position) / max.position.distanceTo(min.position);
  }
  return NaN;
};
const straight = new Float64Array(THUMB_POSE);
function note(side: Side, m: Model, at: number, x: number, y: number) {
  if (watched?.side !== side) return;
  const weights = m.held.weights();
  // How far the thumb's bones are from where this very frame's tilt has them, in mm.
  let lag = NaN;
  if (m.ride) {
    rideThumb(m.ride, x, y, straight);
    lag = Math.max(...m.bones.map((b, i) => Math.hypot(b.position.x - straight[i * 7]!, b.position.y - straight[i * 7 + 1]!, b.position.z - straight[i * 7 + 2]!))) * 1000;
  }
  m.held.group.updateMatrixWorld(true);
  watched.frames.push({ at, axes: [x, y], weights, lag, depth: { stick: depthOf(m, ["xr_standard_thumbstick"]), lower: depthOf(m, ["a_button", "x_button"]), upper: depthOf(m, ["b_button", "y_button"]) }, off: m.pad ? padOff(m.pad) : null });
}

// ---------- the panel in the headset: what has been written down, and what each hand is doing now ----------
const panelCanvas = document.createElement("canvas");
panelCanvas.width = 1024;
panelCanvas.height = 640;
const panelTexture = new THREE.CanvasTexture(panelCanvas);
panelTexture.colorSpace = THREE.SRGBColorSpace;
const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ map: panelTexture, transparent: true }));
panel.position.set(0, 1.45, -1.1);
scene.add(panel);
let live = "";
function drawPanel() {
  const c = panelCanvas.getContext("2d")!;
  c.fillStyle = "rgba(6, 14, 22, 0.92)";
  c.fillRect(0, 0, panelCanvas.width, panelCanvas.height);
  c.strokeStyle = "#58c8f0";
  c.lineWidth = 3;
  c.strokeRect(2, 2, panelCanvas.width - 4, panelCanvas.height - 4);
  c.fillStyle = "#eef5fb";
  c.font = "600 30px system-ui, sans-serif";
  c.fillText("The artist's hands: what the headset says", 28, 50);
  c.font = "24px system-ui, sans-serif";
  c.fillStyle = "#9fe8ff";
  c.fillText(live, 28, 92);
  c.fillStyle = "#eef5fb";
  // Each line wrapped to the panel's width, never cut: the profile ids are at the end of theirs. The newest at the foot.
  const width = panelCanvas.width - 56;
  const rows: string[] = [];
  for (const l of said) {
    let row = "";
    for (const word of l.split(" ")) {
      const next = row ? `${row} ${word}` : word;
      if (c.measureText(next).width > width && row) {
        rows.push(row);
        row = `   ${word}`;
      } else row = next;
    }
    rows.push(row);
  }
  rows.slice(-14).forEach((r, i) => c.fillText(r, 28, 140 + i * 34));
  panelTexture.needsUpdate = true;
}
drawPanel();

// ---------- the headset ----------
const grips = [0, 1].map((i) => {
  const grip = renderer.xr.getControllerGrip(i);
  scene.add(grip);
  let source: XRInputSource | null = null;
  grip.addEventListener("connected", (e) => {
    source = (e as unknown as { data: XRInputSource }).data;
    const side = source.handedness as Side;
    const held = !!source.gamepad && !source.hand && (side === "left" || side === "right") ? models[side] : undefined;
    if (held) {
      grip.add(held.held.group);
      held.held.group.visible = true;
    }
  });
  grip.addEventListener("disconnected", () => {
    for (const side of ["left", "right"] as const) if (models[side]?.held.group.parent === grip) grip.remove(models[side]!.held.group);
    source = null;
  });
  return { grip, source: () => source };
});
void grips;

let together = false;
let seenHands = 0;
let seenPads = 0;
const described = new Set<string>();
const describe = (s: XRInputSource) => {
  const line = `input: ${s.handedness} hand=${s.hand ? "yes" : "no"} gamepad=${s.gamepad ? `yes (${s.gamepad.mapping || "no mapping"}, ${s.gamepad.buttons.length} buttons)` : "no"} profiles=[${s.profiles.join(", ")}]`;
  if (described.has(line)) return;
  described.add(line);
  say(line);
};

renderer.xr.addEventListener("sessionstart", () => {
  const session = renderer.xr.getSession()!;
  const features = (session as XRSession & { enabledFeatures?: string[] }).enabledFeatures;
  say(`session: enabled features ${features ? `[${features.join(", ")}]` : "(not said by this browser)"}`);
  for (const s of session.inputSources) describe(s);
  session.addEventListener("inputsourceschange", (e) => {
    for (const s of (e as XRInputSourcesChangeEvent).added) describe(s);
    for (const s of (e as XRInputSourcesChangeEvent).removed) say(`input gone: ${s.handedness} ${s.hand ? "hand" : "controller"}`);
  });
  statusLine.textContent = "In the headset. Hold both controllers; then put one down and show a bare hand.";
});
renderer.xr.addEventListener("sessionend", () => {
  say(`session ended: hands and controllers tracked together ${together ? "yes" : "no, not seen"} (most at once: ${seenHands} hands, ${seenPads} controllers)`);
  statusLine.textContent = "Out of the headset. What it said is below.";
});

renderer.setAnimationLoop((time) => {
  const session = renderer.xr.getSession();
  if (session) {
    const sources = [...session.inputSources];
    const hands = sources.filter((s) => s.hand).length;
    const pads = sources.filter((s) => s.gamepad && !s.hand).length;
    seenHands = Math.max(seenHands, hands);
    seenPads = Math.max(seenPads, pads);
    if (!together && hands > 0 && pads > 0) {
      together = true;
      say(`hands and controllers tracked together: yes (${hands} hand${hands === 1 ? "" : "s"}, ${pads} controller${pads === 1 ? "" : "s"})`);
    }
    const now: string[] = [];
    for (const s of sources) {
      const side = s.handedness as Side;
      if (!s.gamepad || s.hand || (side !== "left" && side !== "right")) continue;
      const b = s.gamepad.buttons;
      const a = s.gamepad.axes;
      const m = models[side];
      if (!m) continue;
      m.held.pose(s.gamepad, false, time);
      note(side, m, time, a[2] ?? 0, a[3] ?? 0);
      now.push(`${side[0]!.toUpperCase()}: trigger ${(b[0]?.value ?? 0).toFixed(2)} grip ${(b[1]?.value ?? 0).toFixed(2)} thumb ${thumbOn(b)}`);
    }
    const next = now.join("   ") || "no controller held";
    if (next !== live) {
      live = next;
      drawPanel();
    }
  }
  renderer.render(scene, camera);
});

// ---------- going in ----------
const enter = document.getElementById("enter") as HTMLButtonElement;
async function start() {
  if (new URLSearchParams(location.search).has("emulate")) {
    const { XRDevice, metaQuest3 } = await import("iwer");
    const device = new XRDevice(metaQuest3, { stereoEnabled: false });
    device.installRuntime({ forceInstall: true });
    (window as unknown as { __xr: unknown }).__xr = device;
  }
  try {
    await Promise.all([makeSide("left"), makeSide("right")]);
    const clips = models.right?.clips.join(", ") ?? "";
    say(`models: both sides loaded; clips [${clips}]`);
  } catch (err) {
    say(`models: couldn't be loaded (${err instanceof Error ? err.message : String(err)}). Build the sites first: npm run build.`);
    return;
  }
  const xr = navigator.xr;
  const can = xr ? await xr.isSessionSupported("immersive-vr").catch(() => false) : false;
  say(`browser: ${navigator.userAgent}`);
  if (!can) {
    say("browser: can't enter VR here");
    statusLine.textContent = "This browser can't enter VR. Open this page in the Quest's own browser.";
    return;
  }
  enter.disabled = false;
  statusLine.textContent = "Ready. Press Enter VR, holding both controllers.";
}
enter.addEventListener("click", async () => {
  enter.disabled = true;
  try {
    const session = await navigator.xr!.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });
    await renderer.xr.setSession(session);
  } catch (err) {
    say(`couldn't enter VR: ${err instanceof Error ? err.message : String(err)}`);
    enter.disabled = false;
  }
});

/** For trials/quest-hands.mjs only: what is drawn and written down. */
(window as unknown as { __questHands: unknown }).__questHands = {
  said: () => [...said],
  held: () => Object.fromEntries((["left", "right"] as const).map((s) => [s, { attached: !!models[s]?.held.group.parent && models[s]!.held.group.parent !== scene, visible: !!models[s]?.held.group.visible }])),
  weights: (side: Side) => Object.fromEntries(Object.entries(models[side]?.held.weights() ?? {}).map(([n, w]) => [n, Math.round(w * 100) / 100])),
  /** Where the thumb's pad meets a control now: how far off that it is, is in every frame watched after. */
  meet: (side: Side, on: "stick" | "lower" | "upper") => {
    const m = models[side]!;
    m.pad = padOn(m.held.group.children[0]!, m.held.group.children[1]!, on);
  },
  watch: (side: Side) => void (watched = { side, frames: [] }),
  frames: () => watched?.frames ?? [],
  /** How many times any hand has been posed anew. */
  mixed: () => mixed,
};
void start();
