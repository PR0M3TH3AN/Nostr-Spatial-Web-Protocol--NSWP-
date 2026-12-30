// The "Empty room" page: one small cube, drawn the way Forge is drawn, with a load that grows in steps (room-steps.ts).
// None of the kit's scene or Forge's runs here, which is the point: what two browsers do differently with this page is
// their own. It sends nothing, and its own content rules let it ask no address for anything.
import * as T from "three";
import { arrivalParam } from "@nswp/core";
import { arrival, configure } from "nswp-sdk";
import sites from "../../sites.json";
import { sessionInit } from "../../../packages/sdk/src/arrive.js";
import { hasDevWorld } from "./dev-list.js";
import { DEV_WORLD, openOwnPage } from "./dev-way.js";
import { HeadsetLoad } from "./headset-load.js";
import { ranLine, whatRan } from "./ran.js";
import { countMs, large, nextStep, rateOf, read, rest, settleMs, stepWords, type Done, type Part, type Step } from "./room-steps.js";

const onTour = location.search === "?tour=empty-room";
const back = onTour ? "/?tour=return" : "/";
if (onTour) document.querySelector<HTMLAnchorElement>('a[href="/"]')!.href = back;
const el = (id: string) => document.getElementById(id)!;
const enter = el("enter") as HTMLButtonElement, status = el("status"), shown = el("result"), all = el("steps");

// As Forge's own (sites/shared/world.ts): this renderer, this session, and no word about eye size, softer edges or layers.
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
const scene = new T.Scene(), camera = new T.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 700);
scene.background = new T.Color(0x14202a);
const cube = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 0.3), new T.MeshNormalMaterial());
cube.position.set(0, 1.3, -1.6);
scene.add(cube);

/** See-through layers over the whole of each eye. They add exactly nothing to the picture, in a way no compiler can foresee. */
const over = new T.InstancedBufferGeometry();
over.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const veil = new T.Mesh(over, new T.RawShaderMaterial({
  name: "room-layers", glslVersion: T.GLSL3, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { over: { value: 2 } },
  vertexShader: "in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: `precision highp float; precision highp int;
uniform float over; out vec4 color;
void main() {
  vec4 v = fract(gl_FragCoord.xyxy * vec4(.13, .17, .19, .23));
  for (int i = 0; i < 8; i++) v = fract(v * 1.37 + v.yzwx * .61 + .11);
  color = vec4(max(vec3(0.), v.xyz - over), 0.);
}`,
}));
veil.frustumCulled = false;
veil.renderOrder = 1e9;
scene.add(veil);
function layersOn(n: number) {
  over.instanceCount = n;
  veil.visible = n > 0;
}
layersOn(0);

let kept = 1;
/** The same small sum in every frame, about 0.3 ms on a headset: it takes longer when the processor runs slower. */
function smallSum() {
  const from = performance.now();
  let x = kept | 1;
  for (let i = 0; i < 100_000; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; }
  kept = x;
  return performance.now() - from;
}
/** Page work, by the clock: as long at any speed of the processor. */
function spend(ms: number) {
  if (!ms) return;
  for (const end = performance.now() + ms; performance.now() < end; );
}

// ---- Words in the room.
type Button = { label: string; quiet?: boolean; act(): void };
const wide = 1024, high = 860;
class Sign {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private readonly g: CanvasRenderingContext2D;
  buttons: Button[] = [];
  constructor(width: number, private readonly h = high) {
    const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: h });
    this.g = canvas.getContext("2d")!;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    this.mesh = new T.Mesh(new T.PlaneGeometry(width, (width * h) / wide), new T.MeshBasicMaterial({ map, toneMapped: false }));
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  private place(i: number) {
    const w = (wide - 96 - 24 * (this.buttons.length - 1)) / this.buttons.length;
    return { x: 48 + i * (w + 24), y: this.h - 128, w, h: 88 };
  }
  say(big: string[], small: string[] = [], buttons: Button[] = []) {
    const { g } = this;
    this.buttons = buttons;
    g.fillStyle = "#101719";
    g.fillRect(0, 0, wide, this.h);
    g.textBaseline = "top";
    g.textAlign = "left";
    let y = 36;
    for (const [lines, colour, px] of [[big, "#f3f7f6", 48], [small, "#d5e0de", 32]] as const) {
      g.fillStyle = colour;
      g.font = (px > 40 ? "600 " : "") + px + "px system-ui, sans-serif";
      for (const line of lines) for (const part of wrapped(g, line)) { g.fillText(part, 48, y); y += px * 1.24; }
      y += 14;
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "600 38px system-ui, sans-serif";
    buttons.forEach((b, i) => {
      const at = this.place(i);
      g.fillStyle = b.quiet ? "#26363a" : "#9cf5e3";
      g.fillRect(at.x, at.y, at.w, at.h);
      g.fillStyle = b.quiet ? "#f3f7f6" : "#101719";
      g.fillText(b.label, at.x + at.w / 2, at.y + at.h / 2, at.w - 20);
    });
    this.mesh.material.map!.needsUpdate = true;
    this.mesh.visible = true;
  }
  press(uv: T.Vector2 | undefined) {
    const x = (uv?.x ?? -1) * wide, y = (1 - (uv?.y ?? 2)) * this.h;
    this.buttons.find((_, i) => { const p = this.place(i); return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h; })?.act();
  }
}
/** In front of them, where they look now. */
function bring(thing: T.Object3D, ahead: number, down: number) {
  const seen = renderer.xr.getCamera(), head = new T.Vector3().setFromMatrixPosition(seen.matrixWorld), to = new T.Vector3(0, 0, -1).transformDirection(seen.matrixWorld).setY(0);
  if (to.lengthSq() < 0.01) to.set(0, 0, -1);
  thing.position.copy(head).addScaledVector(to.normalize(), ahead).setY(head.y - down);
  thing.lookAt(head.x, head.y - down, head.z);
}
function wrapped(g: CanvasRenderingContext2D, text: string) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (line && g.measureText(next).width > wide - 96) { out.push(line); line = word; } else line = next;
  }
  return [...out, line];
}
const panel = new Sign(1.25), count = new Sign(0.6, 128);
/** Each hand's line, there only while the panel has buttons. */
const hands = [0, 1].map((i) => {
  const hand = renderer.xr.getController(i);
  const line = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1.6)]), new T.LineBasicMaterial({ color: 0x9cf5e3 }));
  line.visible = false;
  hand.add(line);
  const ray = new T.Raycaster();
  hand.addEventListener("select", () => {
    if (!panel.mesh.visible || !panel.buttons.length) return;
    ray.setFromXRController(hand);
    panel.press(ray.intersectObject(panel.mesh)[0]?.uv);
  });
  scene.add(hand);
  return line;
});

// ---- The browser's own graphics timer, where there is one. Extra: the test is the same without it.
/** `gpuMs` in hundredths of a millisecond. */
type Timed = { gpuMs?: number | null; gpuMHz?: number | null } | null;
const nswp = (globalThis as { nswp?: { can?(what: string): unknown; gpuTime?(seconds: number): Promise<Timed> } }).nswp;
let timing = false;
const timed = new Map<Part, Timed>();
/** A and C, which last 42 seconds each. One call at a time. */
async function timePart(part: Part, now: number) {
  if (part === "B" || timing || nswp?.can?.("gpuTime") !== true || !nswp.gpuTime) return;
  timing = true;
  const answer = await nswp.gpuTime(30).catch(() => null);
  timing = false;
  if (run === now) timed.set(part, answer);
}
const chipWords = () => {
  const parts = [...timed].flatMap(([part, t]) => (t && typeof t.gpuMs === "number" ? [(part === "A" ? "" : "with layers ") + (t.gpuMs / 100).toFixed(1) + " ms" + (typeof t.gpuMHz === "number" ? " at " + t.gpuMHz + " MHz" : "")] : []));
  return parts.length ? ["Graphics chip: " + parts.join(", ")] : [];
};

/** BitBrowser's switch for overlapped frames changes what part C measures. It says how it stood once its readings end. */
let load: HeadsetLoad | null = null, ended: Promise<unknown> = Promise.resolve();
function loadBegins() {
  const mine = (load = new HeadsetLoad());
  // The last run's readings end first.
  void ended.then(() => { if (load === mine) mine.start(); });
}
/** The line for the panel, or null from a browser that has no such readings. A stopped run ends them too. */
async function loadEnds() {
  const mine = load;
  load = null;
  if (!mine) return null;
  const tells = nswp?.can?.("load") === true, over = mine.end();
  ended = over;
  await over;
  const on = (mine.vr as { overlapFrames?: unknown } | null)?.overlapFrames;
  return tells ? "Overlap frames: " + (on === true ? "on" : on === false ? "off" : "not known") : null;
}

// ---- The test.
let phase: "flat" | "ready" | "warm" | "steps" | "over" = "flat";
/** Which run this is, so that an answer from an earlier one is let go. */
let run = 0;
let since = 0, counted = 0, first = 0, last = 0, sums = 0, bestSum = 0;
let step: Step = { part: "A", way: "up", work: 0, layers: 0 }, done: Done[] = [], rate = 72, rateSaid = false;
let eye = "", samples: number | null = null, route = "";
const before = "forge:empty-room";

function begin() {
  run++;
  done = [];
  timed.clear();
  loadBegins();
  phase = "ready";
  since = performance.now();
  for (const line of hands) line.visible = false;
  panel.say(["Look straight ahead and touch nothing."], ["It starts by itself and takes about two minutes. Opening a menu stops it. Nothing is sent."]);
  cube.visible = false;
  place = 5;
  // Its shader is made now, not in a step.
  layersOn(1);
}
/** Frames until the panel is put in front of them: a new session's first ones don't know yet where the head is. */
let place = 0;
function set(next: Step, now: number) {
  step = next;
  since = now;
  counted = 0;
  layersOn(next.layers);
}
/** One frame of a step. True when its time is counted. */
function counts(now: number, sum: number) {
  if (now - since < settleMs) return false;
  if (!counted++) {
    first = now;
    sums = 0;
  } else sums += sum;
  last = now;
  return now - first >= countMs;
}
const outcome = (): Done => ({ ...step, ms: (last - first) / (counted - 1), fps: (1000 * (counted - 1)) / (last - first), sum: sums / (counted - 1) });

const build = document.querySelector<HTMLMetaElement>('meta[name="nswp-build"]')?.content.slice(0, 8) ?? "?";
const ran = () => {
  const what = whatRan({ emulated: "__xr" in window, person: null, headset: true });
  return [ranLine(what), [eye + " an eye", samples === null ? "samples not known" : samples ? samples + " samples" : "no smoothing", route, "page " + build].join(" · ")];
};
function flat(big: string[], small: string[], steps: string[] = []) {
  shown.replaceChildren(...big.map((t) => Object.assign(document.createElement("h2"), { textContent: t })), ...small.map((t) => Object.assign(document.createElement("p"), { textContent: t })));
  all.replaceChildren(...steps.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
}
// What this visit has goes along: their client's main place and where they sign in.
const leave = (label: string, to: string): Button => ({ label, quiet: true, act: () => openOwnPage(to, true) });
const buttons: Button[] = [{ label: "Again", act: begin }, ...(hasDevWorld() ? [leave("Dev Worlds", DEV_WORLD)] : []), leave("Back to Forge", back)];
function end(big: string[], small: string[], steps: string[] = []) {
  phase = "over";
  run++;
  layersOn(0);
  count.mesh.visible = false;
  cube.visible = false;
  panel.say(big, small, buttons);
  place = 1;
  for (const line of hands) line.visible = true;
  flat(big, small, steps);
  status.textContent = "";
}
function stop(why: string) {
  end(["Stopped: no result."], [why]);
  void loadEnds();
}
function finish() {
  const r = read(done, rate, rateSaid), big = large(r), first = [...rest(r), ...chipWords()], last = ran(), steps = done.map((d) => stepWords(d, rate));
  const keep = (small: string[]) => {
    try {
      localStorage.setItem(before, JSON.stringify({ big, small }));
    } catch { /* It stands here all the same. */ }
  };
  end(big, [...first, ...last], steps);
  keep([...first, ...last]);
  // The result stands at once. This line joins it when the browser answers, about 0.4 seconds later.
  const now = run;
  void loadEnds().then((line) => {
    if (!line || run !== now) return;
    const small = [...first, line, ...last];
    panel.say(big, small, buttons);
    flat(big, small, steps);
    keep(small);
  });
}

// ---- When the browser loses the graphics for a moment. A run's figures are wrong from then on; before a run, nothing is.
renderer.domElement.addEventListener("webglcontextlost", () => {
  if (phase === "warm" || phase === "steps") stop("This browser stopped drawing for a moment.");
});
/**
 * All of three.js's own is made again by now, but not what the headset draws from: given the session again, three.js
 * makes that too. If it can't, nothing would ever show, so VR ends.
 */
renderer.domElement.addEventListener("webglcontextrestored", async () => {
  const session = renderer.xr.getSession();
  if (!session) return;
  try {
    await (renderer.getContext() as WebGL2RenderingContext).makeXRCompatible();
    if (renderer.xr.getSession() === session) await renderer.xr.setSession(session);
    if (phase === "ready") since = performance.now();
    place = 5;
  } catch (error) {
    console.error("Empty room: the headset's picture could not be made again", error);
    void session.end().catch(() => {});
  }
});

cube.onBeforeRender = () => {
  // Asked once a run: the answer has to come back from the graphics side.
  if (phase !== "warm" || eye) return;
  const view = (renderer.xr.getCamera().cameras[0] as T.PerspectiveCamera & { viewport?: T.Vector4 } | undefined)?.viewport, gl = renderer.getContext();
  eye = view ? view.z + " × " + view.w : "size not known";
  const said: unknown = gl.getParameter(gl.SAMPLES);
  samples = typeof said === "number" ? said : null;
  route = "XRProjectionLayer" in window && renderer.xr.getBaseLayer() instanceof XRProjectionLayer ? "projection layer" : "base layer";
};

renderer.setAnimationLoop(() => {
  if (!renderer.xr.isPresenting) return;
  const now = performance.now();
  // Everything a step adds to the page comes first, before anything is drawn.
  const sum = smallSum();
  if (phase === "steps") spend(step.work);
  // Whatever still stands in front as VR begins, it waits for.
  if (phase === "ready" && renderer.xr.getSession()?.visibilityState !== "visible") since = now;
  if (phase === "ready" && now - since > 4000) {
    phase = "warm";
    panel.mesh.visible = false;
    cube.visible = true;
    bring(cube, 1.6, 0.25);
    bring(count.mesh, 1.6, 0.55);
    eye = "";
    // Counted as a step, to see how fast pictures come, and then let go.
    set({ part: "A", way: "up", work: 0, layers: 0 }, now + 2000);
  } else if (phase === "warm" && counts(now, sum)) {
    ({ rate, said: rateSaid } = rateOf(renderer.xr.getSession()?.frameRate, outcome().fps));
    phase = "steps";
    onward(now);
  } else if (phase === "steps" && counts(now, sum)) {
    done.push(outcome());
    onward(now);
  }
  cube.rotation.y = now / 3000;
  if (place && !--place) bring(panel.mesh, 1.5, 0.05);
  renderer.render(scene, camera);
});
function onward(now: number) {
  const next = nextStep(done, rate);
  if (!next) return finish();
  if (next.part !== step.part || !done.length) void timePart(next.part, run);
  // Changed while a step settles, never while it is counted.
  count.say(["Step " + (done.length + 1)]);
  set(next, now);
}

// ---- In and out of VR.
let asking: Promise<void> | null = null;
function ask() {
  if (renderer.xr.isPresenting) return;
  asking ??= navigator.xr!.requestSession("immersive-vr", sessionInit()).then(async (session) => {
    session.addEventListener("end", () => {
      if (phase === "ready" || phase === "warm" || phase === "steps") stop("VR ended before the test was over.");
      phase = "flat";
      enter.hidden = false;
    });
    session.addEventListener("visibilitychange", () => {
      if (session.visibilityState !== "visible" && (phase === "warm" || phase === "steps")) stop("Something came in front of the room, so its frames don't count.");
    });
    // The one thing Forge doesn't ask for: both browsers at 72, where a page may choose.
    if (session.supportedFrameRates?.includes(72)) await session.updateTargetFrameRate(72).catch(() => {});
    // Graphics lost in the last visit leave the page's own picture without a size.
    renderer.setSize(innerWidth, innerHeight);
    await renderer.xr.setSession(session);
    enter.hidden = true;
    status.textContent = "In VR.";
    if (onTour) {
      phase = "over";
      panel.say(["Empty room"], ["A two-minute graphics test. Stand still and look straight ahead. Nothing is sent."],
        [{ label: "Start test", act: begin }, ...buttons.slice(1)]);
      place = 5;
      for (const line of hands) line.visible = true;
    } else begin();
  }).catch(() => { status.textContent = "Press Enter VR."; }).finally(() => { asking = null; });
}
enter.addEventListener("click", ask);
// Whose word an arrival is believed for, as on every page of ours (sites/shared/world.ts).
configure({ defaultAirlock: sites.airlock, defaultSigner: sites.signer, trustedClients: sites.trustedClients });
/** Read first, and gone from the address. */
const inVr = !!arrivalParam(location.hash);
arrival.read();
async function open() {
  try {
    const last = JSON.parse(localStorage.getItem(before) ?? "null") as { big: string[]; small: string[] } | null;
    if (last) flat(last.big, ["The last run in this browser.", ...last.small]);
  } catch { /* Nothing kept. */ }
  if (!(await navigator.xr?.isSessionSupported("immersive-vr").catch(() => false))) return void (status.textContent = "Open this page in a headset.");
  enter.hidden = false;
  // A browser that carries VR from page to page says so with this event, or lets a page that was reached in VR ask.
  navigator.xr!.addEventListener("sessiongranted" as "devicechange", ask);
  if (inVr) ask();
}
void open();
// For the trial alone: what the layers draw, looked at from outside.
if ("__xr" in window) Object.assign(window, { __room: { get now() { return { phase, run, step, done, rate, layers: veil.visible ? over.instanceCount : 0 }; }, renderer, scene, camera, layersOn, over: veil.material.uniforms.over } });
