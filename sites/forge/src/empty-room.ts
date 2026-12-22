// The "Empty room" page: one small cube, drawn the way Forge is drawn, with a load that grows in steps (room-steps.ts).
// None of the kit's scene or Forge's runs here, which is the point: what two browsers do differently with this page is
// their own. It sends nothing, and its own content rules let it ask no address for anything.
import * as T from "three";
import { arrivalParam, buildArrivalUrl, stripArrivalParam } from "@nswp/core";
import { sessionInit } from "../../../packages/sdk/src/arrive.js";
import { HeadsetLoad } from "./headset-load.js";
import { ranLine, whatRan } from "./ran.js";
import { countMs, large, nextStep, rateOf, read, rest, settleMs, stepWords, type Done, type Part, type Step } from "./room-steps.js";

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
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { over: { value: 2 }, loops: { value: 8 } },
  vertexShader: "in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: `precision highp float; precision highp int;
uniform int loops; uniform float over; out vec4 color;
void main() {
  vec4 v = fract(gl_FragCoord.xyxy * vec4(.13, .17, .19, .23));
  for (int i = 0; i < loops; i++) v = fract(v * 1.37 + v.yzwx * .61 + .11);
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
  say(big: readonly string[], small: readonly string[] = [], buttons: Button[] = []) {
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

const readyWords = [["Look straight ahead and touch nothing."], ["It starts by itself and takes about two minutes. Opening a menu stops it. Nothing is sent."]] as const;
function begin() {
  run++;
  done = [];
  begun = performance.now();
  inView = 0;
  waiting = broken = false;
  timed.clear();
  loadBegins();
  phase = "ready";
  since = performance.now();
  for (const line of hands) line.visible = false;
  panel.say(...readyWords);
  status.textContent = "In VR.";
  cube.visible = false;
  place = 5;
  // Its shader is made now, not in a step.
  layersOn(1);
  if (renderer.getContext().isContextLost()) {
    lostRun = true;
    fail(stopped);
  } else if (noLayers) fail(noLayers);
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
  const what = whatRan({ emulated: "__xr" in window, person: null });
  return [ranLine(what), [eye + " an eye", samples === null ? "samples not known" : samples ? samples + " samples" : "no smoothing", route, "page " + build].join(" · ")];
};
function flat(big: string[], small: string[], steps: string[] = []) {
  shown.replaceChildren(...big.map((t) => Object.assign(document.createElement("h2"), { textContent: t })), ...small.map((t) => Object.assign(document.createElement("p"), { textContent: t })));
  all.replaceChildren(...steps.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
}
const buttons: Button[] = [{ label: "Again", act: begin }, {
  label: "Back to Forge", quiet: true,
  act: () => location.assign(buildArrivalUrl(new URL("/", location.origin).href, { immersive: true })),
}];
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

// ---- When it can't go on. Somebody stands in a headset waiting, so it never just stays as it is.
/** When this run began, since when the room has been in plain view, and when a frame was last really drawn. */
let begun = 0, inView = 0, drew = 0;
/** It has said that something stands in front of the room; a frame of this run has thrown. */
let waiting = false, broken = false;
const running = () => phase === "ready" || phase === "warm" || phase === "steps";
/** On the panel if anything can still be drawn, on the flat page in any case. */
function fail(why: string) {
  if (!running()) return;
  stop(why);
  leaveTheDark();
}
/** If nothing is drawn within five seconds from now, VR ends, so they see the flat page and not a black room. */
function leaveTheDark() {
  const from = performance.now(), session = renderer.xr.getSession();
  if (session) setTimeout(() => { if (drew <= from && renderer.xr.getSession() === session) leave(session); }, 5000);
}
const leave = (session: XRSession) => void session.end().catch(() => {});
const stopped = "This browser stopped drawing. Leave VR and try again.";
/** A run was stopped because the graphics were lost: once they are back, it says so. */
let lostRun = false;
renderer.domElement.addEventListener("webglcontextlost", () => {
  lostRun ||= running();
  fail(stopped);
  leaveTheDark();
});
/**
 * The graphics are back, all of three.js's own with them, but what the headset draws from was made with the lost ones:
 * given the session again, three.js makes that anew. If that fails, nothing would ever show, so VR ends.
 */
renderer.domElement.addEventListener("webglcontextrestored", async () => {
  const session = renderer.xr.getSession(), say = lostRun;
  lostRun = false;
  // It may have come in the middle of beginning.
  if (say || running()) end(["Stopped: no result."], ["This browser stopped drawing for a moment."]);
  if (!session) return;
  leaveTheDark();
  try {
    await (renderer.getContext() as WebGL2RenderingContext).makeXRCompatible();
    if (renderer.xr.getSession() === session) await renderer.xr.setSession(session);
    place = 5;
  } catch (error) {
    console.error("Empty room: the headset's picture could not be made again", error);
    leave(session);
  }
});
/**
 * Why no run on this page can count. A layer that isn't drawn costs nothing, and the numbers would look like an answer.
 * three.js looks at a shader once, so a second run would not hear of it.
 */
let noLayers = "";
renderer.debug.onShaderError = (gl, program) => {
  const lost = gl.isContextLost();
  console.error("Empty room: a shader failed", lost ? "(graphics context lost)" : gl.getProgramInfoLog(program));
  if (!lost) noLayers = "This browser couldn't draw what the test needs. Leave VR and open this page again.";
  fail(noLayers || stopped);
};
/** Once a second, by the clock: frames may be what is missing. */
function watch() {
  const session = renderer.xr.getSession(), now = performance.now();
  if (!session || !running()) return;
  if (session.visibilityState !== "visible") {
    inView = 0;
    if (waiting || now - begun < 15_000) return;
    waiting = true;
    status.textContent = "Something is in front of the room. Close it, and the test starts by itself.";
    panel.say(["Waiting for you."], [status.textContent]);
    return;
  }
  inView ||= now;
  if (waiting) {
    waiting = false;
    status.textContent = "In VR.";
    panel.say(...readyWords);
  }
  if (now - Math.max(drew, inView) > 5000) fail(stopped);
  // It takes about nine seconds.
  else if (phase !== "steps" && now - inView > 15_000) {
    fail("It couldn't begin. Leave VR and try again.");
    // Whatever kept it, it may show nothing either.
    leave(session);
  }
}
setInterval(watch, 1000);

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
  try {
    frame();
    if (!renderer.getContext().isContextLost()) drew = performance.now();
  } catch (error) {
    if (!broken) console.error("Empty room:", error);
    broken = true;
    fail(stopped);
  }
});
function frame() {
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
}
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
    begin();
  }).catch(() => { status.textContent = "Press Enter VR."; }).finally(() => { asking = null; });
}
enter.addEventListener("click", ask);
async function open() {
  try {
    const last = JSON.parse(localStorage.getItem(before) ?? "null") as { big: string[]; small: string[] } | null;
    if (last) flat(last.big, ["The last run in this browser.", ...last.small]);
  } catch { /* Nothing kept. */ }
  if (!(await navigator.xr?.isSessionSupported("immersive-vr").catch(() => false))) return void (status.textContent = "Open this page in a headset.");
  enter.hidden = false;
  // A browser that carries VR from page to page says so with this event, or lets a page that was reached in VR ask.
  navigator.xr!.addEventListener("sessiongranted" as "devicechange", ask);
  if (arrivalParam(location.hash)) {
    history.replaceState(null, "", location.pathname + stripArrivalParam(location.hash));
    ask();
  }
}
void open();
// For the trial alone: what the layers draw, looked at from outside.
if ("__xr" in window) Object.assign(window, { __room: { get now() { return { phase, run, step, done, rate, layers: veil.visible ? over.instanceCount : 0 }; }, renderer, scene, camera, layersOn, over: veil.material.uniforms.over } });
