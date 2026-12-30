/**
 * Arriving in a headset at once (docs/backlog/arrive-immersive-at-once.md). A browser that carries a visitor's headset
 * session from one site to the next (BitBrowser) says so with `sessiongranted`, and holds them in the headset only a
 * moment for the new page to ask. The kit's way in (`addViewControls`) is set up after a world's scene is built,
 * seconds later in a heavy world: by then the moment had gone, and the visitor was dropped to a flat, white window,
 * then pulled back in (the owner, 2026-12-15: "This is very jaring").
 *
 * So a world calls `arriveImmersive()` first thing, before it builds anything:
 *
 *   import { arriveImmersive } from "nswp-sdk/arrive";
 *   arriveImmersive();
 *   // ...then the scene, the renderer, and addViewControls, which takes the session over.
 *
 * It asks at once, too, where the visitor's arrival says they left a headset session to come (`#nswp=`, `immersive`,
 * or the world's own arrival, which it says with `arriveImmersive({ immersive: true })`):
 * a browser that carries one may grant the page's first ask with no press and no word before (BitBrowser does). A
 * browser that doesn't refuses that ask, and nothing more comes of it: they arrive as before, and a grant after it is
 * asked for again. And a world that wants a grant heard however early, before its modules have loaded, puts the early
 * listener first in its page (docs/controls-kit.md).
 *
 * Granted, it asks for the session at once and holds it, drawing the kit's own quiet room in it: dark, with "Arriving
 * at <world>" and a line that moves, until the world's renderer takes the session over (`addViewControls` does, with
 * `renderer.xr.setSession`: it never asks twice). Nothing happens where nothing is granted: a visitor who comes from
 * a page with no headset session, or with a browser that doesn't carry one, arrives as before.
 *
 * It is light: it brings no three.js and none of the world's kit, so it runs before the rest of a world's code is
 * even read. A world with its own way into VR takes the session with `takeArrival()`.
 */
import { DEFAULT_THEME, loadVisitorTheme } from "./ui/theme.js";
import { whenSessionGranted } from "./ui/headset.js";
import { createStars, HYPERSPACE, starsClock } from "./stars.js";
import { CROSSING_SIGN, drawCrossingSign } from "./crossing-sign.js";
import { prefersReducedMotion } from "./reduced-motion.js";

/**
 * What the kit asks a headset session for, here and in `addViewControls`: the same, so the one may stand for the other.
 * These are the kit's own; a world adds its own to every ask with `sessionFeatures`, and `sessionInit()` is what is
 * asked with.
 */
export const ARRIVE_SESSION_INIT: XRSessionInit = { optionalFeatures: ["local-floor", "hand-tracking"] };

/** The features a world has added to every headset session the kit asks for (`sessionFeatures`). */
const added = new Set<string>();

/**
 * Ask every headset session the kit asks for, from now on, for these WebXR features too: `"layers"` (projection layers,
 * which multiview needs), `"depth-sensing"`, `"hit-test"`, `"anchors"`, any the browser knows. In place of wrapping
 * `navigator.xr.requestSession`. Always optional: a browser without one still gives the session, and the session's
 * `enabledFeatures` says what it was given. Call it first thing, before `arriveImmersive` (or give them to it as
 * `features`), so the session asked for on arriving has them too: a session already asked for keeps what it was
 * asked with. A name given twice is asked for once.
 */
export function sessionFeatures(...names: string[]): void {
  for (const name of names) if (typeof name === "string" && name) added.add(name);
}

/** What the kit asks a headset session for now: `ARRIVE_SESSION_INIT`, with any feature a world added. */
export function sessionInit(): XRSessionInit {
  const own = ARRIVE_SESSION_INIT.optionalFeatures ?? [];
  return { ...ARRIVE_SESSION_INIT, optionalFeatures: [...new Set([...own, ...added])] };
}

/** The quiet room's card: its size in metres, how far ahead it hangs, and its picture's pixels. */
export const ARRIVE_CARD = { wide: 1.2, tall: 0.3, ahead: 2, px: [1024, 256] as const } as const;

export interface ArriveImmersiveOptions {
  /** "wormhole": the crossing's own stars, moving on where the page before left them (hyperspace.ts), until the target renderer takes this same XR session. */
  style?: "chamber" | "wormhole";
  /**
   * Whether things may move here, asked each frame: a page's own answer, where it knows the visitor's setting (their
   * client's menu, say). Left out, it is what they brought with them, or chose on this site. A device that asks for
   * less motion always wins. For "wormhole".
   */
  motion?: () => boolean;
  /** The world's name on the card ("Arriving at …"). The page's title, or its host, if not given. */
  title?: string;
  /** The card's colour, as `#rrggbb`: the world's own accent. The kit's own, if not given. */
  accent?: string;
  /**
   * The page's own arrival says the visitor left a headset session to come (BitPortal's `#…&xr=1`, an Airlock's own
   * fragment): asked for at once, with no grant, exactly as on a `#nswp=` arrival that says `immersive`. The same held
   * session, and a refusal the same: asked again at a grant. Leave it out (or false) and only `#nswp=` is read; false
   * never stops that.
   */
  immersive?: boolean;
  /** WebXR features to ask every headset session for, this one first (`sessionFeatures`): `["layers"]`, say. */
  features?: string[];
}

export interface ArrivalTimes {
  /** When `arriveImmersive` was called, and when the session was asked for and given (ms from the page's start), or null. */
  called: number | null;
  asked: number | null;
  given: number | null;
  /** When the world took it over, or null. */
  taken: number | null;
  /** What it was asked for on: the browser's grant, or the arrival saying they were in a headset; null if not asked. */
  why: "grant" | "arrival" | null;
}

const ended = new WeakSet<XRSession>();
let wanted = false;
let asked: Promise<XRSession | null> | null = null;
let taken = false;
let holding: { stop(): void } | null = null;
/** Asked for, and not yet answered. */
let asking = false;
const times: ArrivalTimes = { called: null, asked: null, given: null, taken: null, why: null };
/** The browser's first grant on this page has been heard (asked on or not). */
let granted = false;

/** The longest `#nswp=` value read (LIMITS.arrivalChars in @nswp/core, which this light entry doesn't bring). */
const ARRIVAL_CHARS = 16 * 1024;
/**
 * Does this page's arrival (`#nswp=`, protocol/03-arrival.md) say the visitor left a headset session to come? Read as
 * the kit loads, before a world's own reading (`arrival.read()`) takes it from the address. Only that one word is
 * read: what anyone writing a link could say, and all it does is ask, which the browser decides. And whether they chose
 * to have things move, for the stars drawn before their settings are read: someone's own device asking for less always wins.
 */
const came = ((): { immersive: boolean; motion?: boolean } => {
  const no = { immersive: false };
  try {
    if (typeof location === "undefined" || typeof location.hash !== "string") return no;
    const value = new URLSearchParams(location.hash.slice(1)).get("nswp");
    if (!value || value.length > ARRIVAL_CHARS) return no;
    const bytes = Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const json = JSON.parse(new TextDecoder().decode(bytes)) as { v?: unknown; immersive?: unknown; settings?: { motion?: unknown } | null } | null;
    if (typeof json?.v !== "string" || !json.v.startsWith("nswp/arrival/")) return no;
    const motion = json.settings?.motion;
    return { immersive: json.immersive === true, ...(typeof motion === "boolean" ? { motion } : {}) };
  } catch {
    return no;
  }
})();

/**
 * Ask for a carried headset session the moment the browser grants one, and hold it until the world takes it over.
 * Call it first thing, before the scene is built. Calling it again does nothing.
 */
export function arriveImmersive(o: ArriveImmersiveOptions = {}): void {
  if (o.features) sessionFeatures(...o.features);
  if (wanted) return;
  wanted = true;
  times.called = performance.now();
  const xr = typeof navigator !== "undefined" ? navigator.xr : undefined;
  if (!xr) return;
  const ask = (why: "grant" | "arrival") => {
    times.asked = performance.now();
    times.why = why;
    asking = true;
    asked = xr.requestSession("immersive-vr", sessionInit()).then(
      (session) => {
        times.given = performance.now();
        asking = false;
        session.addEventListener("end", () => {
          holding?.stop();
          holding = null;
          front = null;
        });
        if (!taken) holding = holdArrival(session, o.title || (typeof document !== "undefined" ? document.title : "") || location.hostname, o.accent, o.style === "wormhole", o.motion);
        return session;
      },
      () => {
        asking = false;
        // Asked on the arrival alone, and refused: this browser wants a grant or a press. A grant heard since, or
        // still to come, is asked on as if this had never been, unless the world's view has taken over already.
        if (why === "arrival" && !taken) {
          asked = null;
          times.asked = times.why = null;
          if (granted) ask("grant");
        }
        return null;
      },
    );
  };
  // The first grant on the page is the carried session. A grant after it (a sign-in window over the world closed) is
  // the world's own way in to answer, as it always was.
  whenSessionGranted((again) => {
    if (again) return;
    granted = true;
    if (!asked && !taken) ask("grant");
  });
  if (!asked && (came.immersive || o.immersive === true)) ask("arrival");
}

/** Whether a headset session has been asked for on arriving: whoever is here wears one, before a controller says so. */
export const headsetComing = (): boolean => !!asked;

/**
 * The session asked for on arriving, for the world's renderer to take over (`renderer.xr.setSession`, then
 * `sayInputSources(session)`, so its controllers reach the world): null if none
 * was asked for, or it was taken already. The kit's quiet room draws on until the world's own layer takes its place,
 * so it is still up, and still moving, while the world makes its shader programs (warm.ts); the promise is null if the
 * browser refused it, or it ended before it was taken.
 */
export function takeArrival(): Promise<XRSession | null> | null {
  if (!asked || taken) return null;
  taken = true;
  return asked.then((session) => {
    times.taken = performance.now();
    return session && !ended.has(session) ? session : null;
  });
}

/**
 * Tell three of the controllers a session has already. three connects a controller (`renderer.xr.getController(i)`,
 * and with it every select and squeeze) only when the session says a source was added, after `setSession`. A session
 * held before the world's view took it over (`arriveImmersive`) had said so already, to no one: the visitor
 * arrived in VR with nothing they pressed reaching the world (Worlds, COMBATRIG, 2026-12-15). So it is said again, once,
 * for the sources there are now. A session just started has none yet. `heard`: sources the session has said it added
 * since just before `setSession`, which three heard itself: they are left out, as three would tell its controllers of
 * them again ("connected" a second time).
 */
export function sayInputSources(session: XRSession, heard: Iterable<XRInputSource> = []): void {
  const known = new Set(heard);
  const added = [...(session.inputSources ?? [])].filter((s) => !known.has(s));
  if (!added.length) return;
  type ChangeInit = { session: XRSession; added: XRInputSource[]; removed: XRInputSource[] };
  const Change = (globalThis as { XRInputSourcesChangeEvent?: new (type: string, init: ChangeInit) => Event }).XRInputSourcesChangeEvent;
  const plain = () => Object.assign(new Event("inputsourceschange"), { session, added, removed: [] as XRInputSource[] });
  let event: Event;
  try {
    event = Change ? new Change("inputsourceschange", { session, added, removed: [] }) : plain();
  } catch {
    event = plain();
  }
  session.dispatchEvent(event);
}

// ---- A frame for the stars between two pieces of a world's start.

/**
 * How the start gives the held room its frames: after this much work a pause is taken, and one waits this long at most
 * for a frame (less once one didn't come: a headset taken off gives none, and the start must never hang).
 */
export const STARS_TURN = { afterMs: 90, waitMs: 100, againMs: 20 } as const;

let turnAt = -STARS_TURN.afterMs;
let turnMissed = false;
let turnWaiting: (() => void)[] = [];
let turnPort: MessagePort | null = null;
let turnNext: (() => void) | null = null;
let turnFrames = 0;
/**
 * The held room has drawn: what waited longest goes on, in a task of its own, so the frame is out first. One for each
 * frame: two parts of a start waiting side by side (a world's own loading, say) don't then run into one long piece.
 */
const turnDrawn = (): void => {
  turnMissed = false;
  turnFrames++;
  if (!turnWaiting.length) return;
  const next = () => {
    if (starsHeld()) turnWaiting.shift()?.();
    else for (const go of turnWaiting.splice(0)) go();
  };
  // Ahead of the page's other waiting tasks, where the browser can say so: they held the start up by 40 to 80 ms each.
  const tasks = (globalThis as { scheduler?: { postTask?: (fn: () => void, o: { priority: string }) => Promise<void> } }).scheduler;
  if (typeof tasks?.postTask === "function") return void tasks.postTask(next, { priority: "user-blocking" });
  if (!turnPort) {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => turnNext?.();
    turnPort = channel.port2;
  }
  turnNext = next;
  turnPort.postMessage(0);
};

/** Is a carried session asked for or held (`arriveImmersive`), with the world being built behind it? */
export const starsHeld = (): boolean => holding !== null || asking;

/**
 * Between two pieces of a world's start: lets the held room draw a frame, so the stars go on while the world is built.
 *
 *   buildTheHall();
 *   await pauseForStars();
 *   buildTheGarden();
 *
 * No session is carried (a flat page): it is settled already, and the start runs on in the same task as without it.
 * Asked for and not yet given, the page only gets a turn to hear the answer. Called often it costs little: nothing is
 * waited for until `STARS_TURN.afterMs` of work are done.
 * What is awaited can hear a message or an answer from the network in between: set up what those need first.
 */
export function pauseForStars(): Promise<void> {
  if (!starsHeld() || performance.now() - turnAt < STARS_TURN.afterMs) return Promise.resolve();
  if (!holding) {
    return new Promise((done) => {
      turnWaiting.push(() => {
        turnAt = performance.now();
        done();
      });
      turnDrawn();
    });
  }
  return new Promise((done) => {
    let gone = false;
    const before = turnFrames;
    const go = () => {
      if (gone) return;
      gone = true;
      clearTimeout(late);
      turnAt = performance.now();
      done();
    };
    const late = setTimeout(() => {
      turnMissed = turnFrames === before;
      const at = turnWaiting.indexOf(go);
      if (at >= 0) turnWaiting.splice(at, 1);
      go();
    }, turnMissed ? STARS_TURN.againMs : STARS_TURN.waitMs);
    turnWaiting.push(go);
  });
}

/** When each step of arriving came, for a trial or a meter. */
export function arrivalTimes(): ArrivalTimes {
  return { ...times };
}

/** The way the quiet room's stars ran, in the session's own space (x, z). */
let front: [number, number] | null = null;
/** That way, once, for the crossing's own stars to run on in it (wormhole.ts). */
export function heldFront(): [number, number] | null {
  const was = front;
  front = null;
  return was;
}

/**
 * The kit's quiet room, drawn in the held session with a context of its own: dark all round, or among the crossing's
 * stars (`tunnel`, hyperspace.ts), and a card, "Arriving at <world>", with a line moving under it: ahead at eye height, or among
 * the stars under their far end (crossing-sign.ts).
 * Raw WebGL, so it needs nothing of the world's.
 */
function holdArrival(session: XRSession, title: string, own?: string, tunnel = false, motion?: () => boolean): { stop(): void } | null {
  session.addEventListener("end", () => ended.add(session));
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { xrCompatible: true, alpha: false, antialias: false, depth: false }) as WebGL2RenderingContext | null;
  if (!gl || typeof XRWebGLLayer === "undefined") return null;
  let stopped = false;
  let mine: XRWebGLLayer;
  try {
    mine = new XRWebGLLayer(session, gl);
    void session.updateRenderState({ baseLayer: mine });
  } catch {
    return null;
  }
  const t = { ...DEFAULT_THEME, ...(own && /^#[0-9a-f]{6}$/i.test(own) ? { accent: own } : {}) };
  const shade = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const glass = shade(t.glass);
  const accent = shade(t.accent);

  // The card's words, painted once.
  const [pw, ph] = ARRIVE_CARD.px;
  const words = `Arriving at ${title}`;
  // Among the stars it is the crossing's one card: this page's own address under the name, as on the card that follows it,
  // and then the line that moves.
  const sign = tunnel ? drawCrossingSign([words, title === location.hostname ? "" : location.hostname], t.ink, 44) : null;
  const paper = sign?.canvas ?? document.createElement("canvas");
  const wide = sign ? CROSSING_SIGN.wide : ARRIVE_CARD.wide;
  const tall = sign?.tall ?? ARRIVE_CARD.tall;
  if (!sign) [paper.width, paper.height] = [pw, ph];
  const lineAt = sign ? [(sign.end + 22) / paper.height, (sign.end + 34) / paper.height] as const : [0.74, 0.78] as const;
  const c = sign ? null : paper.getContext("2d");
  if (c) {
    c.fillStyle = t.glass;
    c.beginPath();
    c.roundRect(4, 4, pw - 8, ph - 8, 28);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = t.accent;
    c.globalAlpha = 0.6;
    c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = t.ink;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const family = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
    let size = 64;
    do c.font = `600 ${size}px ${family}`;
    while (c.measureText(words).width > pw - 96 && (size -= 4) > 28);
    c.fillText(words, pw / 2, ph * 0.44);
  }

  const link = (vertex: string, fragment: string): WebGLProgram => {
    const made = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(made, s);
    }
    gl.bindAttribLocation(made, 0, "corner");
    gl.linkProgram(made);
    return made;
  };
  const stars = tunnel ? createStars(gl) : null;
  const program = link(`#version 300 es
in vec2 corner;
uniform mat4 proj, view;
uniform vec3 at;
uniform vec2 size, front;
out vec2 uv;
void main() {
  uv = vec2(corner.x + 0.5, 0.5 - corner.y);
  gl_Position = proj * view * vec4(at + vec3(-front.y * corner.x * size.x, corner.y * size.y, front.x * corner.x * size.x), 1.0);
}`, `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D words;
uniform vec3 accent;
uniform float time;
uniform vec2 line;
out vec4 colour;
void main() {
  vec4 w = texture(words, uv);
  // The line that moves: a short bar running along under the words, so a held moment never looks stuck.
  float along = fract(time * 0.45);
  float bar = step(line.x, uv.y) * step(uv.y, line.y) * step(0.12, uv.x) * step(uv.x, 0.88);
  float lit = bar * (1.0 - smoothstep(0.0, 0.12, abs(uv.x - (0.12 + along * 0.76))));
  vec3 rgb = mix(w.rgb, accent, max(lit, bar * 0.18));
  ${sign ? "colour = vec4(rgb * w.a, w.a);" : "if (w.a < 0.02) discard;\n  colour = vec4(rgb, 1.0);"}
}`);
  const ok = gl.getProgramParameter(program, gl.LINK_STATUS) as boolean;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
  if (sign) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sign ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const where = (n: string) => gl.getUniformLocation(program, n);
  const u = { proj: where("proj"), view: where("view"), at: where("at"), size: where("size"), front: where("front"), line: where("line"), words: where("words"), accent: where("accent"), time: where("time") };

  let space: XRReferenceSpace | null = null;
  // Where the head was when the session began is "local"'s start: the card hangs ahead of it, at eye height.
  session.requestReferenceSpace("local").then(
    (s) => (space = s),
    () => session.requestReferenceSpace("viewer").then((s) => (space = s), () => {}),
  );
  const start = performance.now();
  // Their own choice of moving things, as the menu will have it (ui/model.ts): brought with them, or kept here.
  const chose = (came.motion ?? loadVisitorTheme().motion) !== false;
  const clock = starsClock();
  let last = start;
  let middle: DOMPointReadOnly | null = null;
  let ahead: [number, number] = [0, -1];
  // Whether the room's own layer was in place yet: before that a session has none, and nothing has ended.
  let placed = false;
  const frame = (_now: number, f: XRFrame) => {
    if (stopped) return;
    const { baseLayer: layer, layers } = session.renderState;
    // The world's own layer has taken its place (`renderer.xr.setSession`): the quiet room is done. Until then it draws
    // on, taken or not, while the world makes its programs behind it (warm.ts), rather than standing still.
    // A projection layer leaves no base layer at all: three takes one wherever the browser offers it.
    if (layer !== mine && (layer || placed || layers?.length)) return void quiet.stop();
    session.requestAnimationFrame(frame);
    if (!layer) return;
    placed = true;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    if (tunnel) gl.clearColor(HYPERSPACE.ground[0] / 255, HYPERSPACE.ground[1] / 255, HYPERSPACE.ground[2] / 255, 1);
    else gl.clearColor(glass[0] * 0.35, glass[1] * 0.35, glass[2] * 0.35, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pose = space ? f.getViewerPose(space) : null;
    if (!pose) return;
    turnDrawn();
    const moving = !tunnel || (!prefersReducedMotion() && (motion ? motion() : chose));
    if (tunnel) {
      if (!middle) {
        middle = pose.transform.position;
        // The head's own way ahead (its -Z), level.
        const m = pose.transform.matrix;
        const across = Math.hypot(m[8]!, m[10]!);
        if (across > 1e-3) ahead = [-m[8]! / across, -m[10]! / across];
        front = ahead;
      }
      const at = performance.now();
      const from = middle;
      const views = pose.views.flatMap((view) => {
        const vp = layer.getViewport(view);
        const eye = view.transform.position;
        return vp ? [{ x: vp.x, y: vp.y, width: vp.width, height: vp.height, proj: view.projectionMatrix, view: view.transform.inverse.matrix, eye: [eye.x - from.x, eye.y - from.y, eye.z - from.z] as const }] : [];
      });
      stars?.draw(views, { time: clock((at - last) / 1000, moving), front: ahead });
      last = at;
    }
    if (!ok) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(u.words, 0);
    if (sign && middle) gl.uniform3f(u.at, middle.x + ahead[0] * CROSSING_SIGN.away, middle.y - CROSSING_SIGN.below - tall / 2, middle.z + ahead[1] * CROSSING_SIGN.away);
    else gl.uniform3f(u.at, 0, 0, -ARRIVE_CARD.ahead);
    gl.uniform2f(u.front, ahead[0], ahead[1]);
    gl.uniform2f(u.size, wide, tall);
    gl.uniform2f(u.line, lineAt[0], lineAt[1]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform3f(u.accent, accent[0], accent[1], accent[2]);
    gl.uniform1f(u.time, moving ? (performance.now() - start) / 1000 : 0);
    for (const view of pose.views) {
      const vp = layer.getViewport(view);
      if (!vp) continue;
      gl.viewport(vp.x, vp.y, vp.width, vp.height);
      gl.uniformMatrix4fv(u.proj, false, view.projectionMatrix);
      gl.uniformMatrix4fv(u.view, false, view.transform.inverse.matrix);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
  };
  session.requestAnimationFrame(frame);
  const quiet = {
    stop() {
      if (stopped) return;
      stopped = true;
      if (holding === quiet) holding = null;
      turnDrawn();
      // Let go of its context once the world's own layer has taken its place (or the session ended): never before,
      // so the headset is never shown a layer whose context is gone. A quarter of a second at a time, ten seconds at most.
      let tries = 40;
      const release = () => {
        if (session.renderState.baseLayer === mine && !ended.has(session) && --tries > 0) return void setTimeout(release, 250);
        canvas.remove();
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      };
      setTimeout(release, 0);
    },
  };
  return quiet;
}
