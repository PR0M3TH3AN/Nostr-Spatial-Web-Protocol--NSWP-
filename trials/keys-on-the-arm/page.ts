// The page trials/keys-on-the-arm.mjs looks at: the kit's console on an arm, its keyboard, and a panel a page draws itself, as
// large as BitPortal's BitAgents tab (1120 by 738), in an empty room. Bundled by the trial; never built into a site.
import * as THREE from "three";
import { createConsole } from "../../packages/sdk/src/console.js";
import { createKeyboard } from "../../packages/sdk/src/keyboard-late.js";
import { createMenuAim } from "../../packages/sdk/src/menu-aim.js";
import { createControls, type ConsolePanel, type PanelAnswer, type PanelKit } from "../../packages/sdk/src/ui/model.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(1000, 1000);
renderer.xr.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x39424e);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.4));
const floor = new THREE.GridHelper(12, 24, 0x7d8895, 0x56606c);
scene.add(floor);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(80, 1, 0.02, 60);
camera.position.set(0, 1.6, 0);
rig.add(camera);
scene.add(rig);

const session = () => renderer.xr.getSession();
const voice = { source: null, state: "idle", toggle() {}, cancel() {}, subscribe: () => () => {} };
const controls = createControls({ title: "A world" });
const state = { ran: [] as string[], heard: [] as string[], answers: [] as (PanelAnswer | null)[], order: [] as string[], said: [] as string[], back: [] as string[], room: null as number | null };
const sayIt = controls.say.bind(controls);
controls.say = (line, ...how) => (state.said.push(line), sayIt(line, ...how));
const takeBack = controls.unsay;
controls.unsay = (line) => (state.back.push(line), takeBack(line));
controls.add({ id: "look-for", section: "play", kind: "field", about: "search", fits: "plain", does: "Search", label: "Search the songs", act: (typed?: string) => void state.ran.push(typed ?? "") });
controls.add({ id: "write", section: "play", icon: "chat", label: "Write answer", act: () => {
  const asked = con.ask({ title: "Shall the new door stand beside the fountain, or at the end of the path?", multiline: true, does: "Send it" });
  state.order.push(asked ? "asked" : "not asked");
  void asked?.then((a) => state.answers.push(a));
} });
controls.add({ id: "other", section: "play", icon: "door", label: "Another row", act: () => void state.order.push("another row") });
controls.addSection({ id: "agents", label: "BitAgents", icon: "chat" });
controls.add({ id: "chat", section: "agents", label: "A chat", act() {} });

// The panel: a list of messages, its message box, and a field for a search at the top.
const W = 1120;
const H = 738;
const fields = { message: "", find: "" };
let at = 0;
const lines = ["Ada: The bridge stands now.", "Claude: The lamps along it are lit from dusk on.", "Ada: Can the far side get a bench?", "Claude: Yes. Under the old spruce, facing the water."];
const button = (id: string, label: string, x: number, y: number, w: number, h: number) => ({ id: `local:${id}`, label, x, y, w, h });
const panel: ConsolePanel = {
  get key() {
    return JSON.stringify([fields, state.room, at]);
  },
  width: W,
  height: H,
  draw(g) {
    const free = state.room ?? H;
    g.fillStyle = "#0d1420";
    g.fillRect(0, 0, W, H);
    g.font = "600 26px system-ui";
    g.fillStyle = "#fff";
    g.fillText("The bridge in Bellwater", 36, 50);
    const fixed = [button("find", "Find", 780, 20, 300, 48)];
    if (state.room === null) fixed.push(button("message", "Message", 36, H - 90, 860, 64), button("send", "Send", 916, H - 90, 168, 64));
    for (const b of fixed) {
      g.strokeStyle = "#6d7f99";
      g.strokeRect(b.x, b.y, b.w, b.h);
      g.font = "22px system-ui";
      g.fillStyle = "#c9d4e4";
      g.fillText(b.id === "local:message" && fields.message ? fields.message.slice(-60) : b.label, b.x + 16, b.y + b.h / 2 + 8);
    }
    // The last messages, down to where the field begins.
    const foot = state.room === null ? H - 120 : free - 14;
    g.font = "24px system-ui";
    g.fillStyle = "#e8eef7";
    const fit = Math.max(0, Math.floor((foot - 84) / 40));
    lines.slice(-fit).forEach((l, i, a) => g.fillText(l, 36, foot - (a.length - i - 1) * 40 - 8));
    return { fixed, rows: [], viewport: { x: 0, y: 80, w: W, h: H - 80 }, content: H - 80 };
  },
  press(id, kit?: PanelKit) {
    const which = id.slice(6) as "message" | "find";
    state.order.push(`press ${which}`);
    if (which !== "message" && which !== "find") return;
    const was = fields[which];
    void kit?.ask({ title: which === "message" ? "Your message to Claude" : "Find a chat", value: was, multiline: which === "message", maxLength: 8000, does: which === "message" ? "Put it in" : "Find", onText: (t) => {
      state.heard.push(t);
      fields[which] = t;
    } }).then((a) => {
      state.answers.push(a);
      state.order.push(`answer ${which}`);
      if (!a) fields[which] = was;
    });
  },
  room: (h) => void (state.room = h),
  scroll: (_x, _y, d) => void (at += d),
};

const keyboard = createKeyboard({ scene, camera, voice: voice as never, session });
const con = createConsole(controls, { renderer, rig, ask: (a) => keyboard.ask(a), localPanel: (s) => (s === "agents" ? panel : undefined) });
scene.add(con.group);
const menus = createMenuAim(scene, { console: con, panels: { keyboard, pick: (r: THREE.Raycaster) => keyboard.pick(r), aim: (h: string | null) => keyboard.aim(h), press: (h: string) => keyboard.press(h), boards: () => keyboard.boards() } as never });

// The hands, and a forearm behind the left one, so that a picture shows what the menu lies on.
const sides = ["", ""];
const pads = [0, 1].map((i) => {
  const pad = renderer.xr.getController(i);
  pad.addEventListener("connected", (e) => void (sides[i] = (e as unknown as { data: XRInputSource }).data.handedness));
  pad.addEventListener("selectstart", () => void menus.down(ray(i), i));
  pad.addEventListener("select", () => {
    if (menus.up(ray(i), i)) return;
    const on = menus.pick(ray(i));
    if (on) menus.press(on);
  });
  pad.addEventListener("selectend", () => menus.drop(i));
  rig.add(pad);
  const grip = renderer.xr.getControllerGrip(i);
  const skin = new THREE.MeshStandardMaterial({ color: 0x8fb4e8, roughness: 0.7 });
  const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 6, 14), skin);
  // The forearm goes back along the controller's ray, as the kit takes it (arm-up.ts FOREARM.elbow), in the grip's own space.
  const back = new THREE.Vector3(0, Math.SQRT1_2, Math.SQRT1_2);
  hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), back);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.24, 6, 14), skin);
  arm.quaternion.copy(hand.quaternion);
  arm.position.copy(back).multiplyScalar(0.2);
  grip.add(hand, arm);
  rig.add(grip);
  return pad;
});
const ray = (i: number) => {
  const pad = pads[i]!;
  const from = pad.getWorldPosition(new THREE.Vector3());
  return new THREE.Raycaster(from, new THREE.Vector3(0, 0, -1).applyQuaternion(pad.getWorldQuaternion(new THREE.Quaternion())));
};

const clock = new THREE.Clock();
let t = 0;
let shake = 0;
let shaken = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  t += dt;
  // The arm that wears the menu trembles about where it is held, nine times a second.
  const left = (window as any).__xr?.controllers?.left;
  const off = Math.sin(t * 56) * shake;
  if (left) left.position.x += off - shaken;
  shaken = off;
  keyboard.update(t);
  con.update(dt, camera, renderer.xr.isPresenting);
  const hands = [0, 1].filter((i) => sides[i] && pads[i]!.visible).map((i) => ({ hand: i, side: sides[i] as "left" | "right", down: false }));
  menus.update(dt, camera, hands, { ray });
  renderer.render(scene, camera);
});

const w = window as any;
w.__nswpTest = { console: con };
w.__t = {
  state, fields, controls,
  enter: async () => renderer.xr.setSession((await navigator.xr!.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] })) as never),
  presenting: () => renderer.xr.isPresenting,
  shake: (by: number) => void (shake = by),
  key: (id: string) => keyboard.pointOf(`kb:${id}`)?.toArray() ?? null,
  value: () => keyboard.info().value,
  /** The keys on the menu's sheet that aren't in its picture, by reading it: a key that takes a press and isn't drawn. */
  undrawn: () => {
    const on = keyboard.boards()[0];
    const from = ((on?.surface as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined)?.map?.image as HTMLCanvasElement | undefined;
    if (!on || !from?.width) return null;
    const paper = Object.assign(document.createElement("canvas"), { width: from.width, height: from.height });
    const g = paper.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(from, 0, 0);
    const k = from.width / on.width;
    return on.boxes.filter((b) => b.id.startsWith("kb:")).flatMap((b) => {
      const { data } = g.getImageData(Math.round(b.x * k), Math.round(b.y * k), Math.max(1, Math.round(b.w * k)), Math.max(1, Math.round(b.h * k)));
      let [low, high] = [255, 0];
      for (let i = 0; i < data.length; i += 4) (low = Math.min(low, data[i + 1]!)), (high = Math.max(high, data[i + 1]!));
      return high - low > 60 ? [] : [b.id];
    });
  },
  now: () => {
    const eyes = camera.getWorldPosition(new THREE.Vector3());
    const wrist = [0, 1].find((i) => sides[i] === "left");
    const on = keyboard.boards()[0];
    let key = null as null | { w: number; h: number; far: number };
    if (on) {
      const box = on.boxes.find((b) => b.id === "kb:g") ?? on.boxes[0]!;
      const size = on.surface.getWorldScale(new THREE.Vector3());
      const far = keyboard.pointOf(box.id)!.distanceTo(eyes);
      const deg = (m: number) => (Math.atan(m / far) * 180) / Math.PI;
      key = { w: deg((box.w / on.width) * size.x), h: deg((box.h / on.height) * size.y), far };
    }
    let sheets = 0;
    scene.traverse((o) => {
      if (o.name !== "keyboard-sheet") return;
      let seen = true;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) seen &&= p.visible;
      sheets += seen ? 1 : 0;
    });
    return { mount: con.describe().mount, open: con.open, section: con.section, lowered: con.lowered, keys: keyboard.open, inMenu: keyboard.inMenu, alone: keyboard.group.visible || sheets > 0, room: state.room, key, far: wrist === undefined ? null : con.group.getWorldPosition(new THREE.Vector3()).distanceTo(renderer.xr.getControllerGrip(wrist).getWorldPosition(new THREE.Vector3())) };
  },
};
w.__ready = true;
