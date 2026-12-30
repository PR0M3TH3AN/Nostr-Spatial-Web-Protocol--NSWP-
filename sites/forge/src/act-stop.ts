// An early try, in the headset: hand something over, or wave, and see two characters of another size do it.
import * as T from "three";
import { CAPTION_BOX } from "nswp-sdk/music";
import type { WorldKit } from "../../shared/world.js";
import { ActBody, actInPalm, actTurn } from "./act-body.js";
import { actAt, actFilled, actHz, actMirrored, actSeconds, type ActFrame, type ActTake, type P3 } from "./act-take.js";
import { actFrame, actFrom, actHands, type ActStart } from "./act-read.js";
import { ChrActor } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { chrExample } from "./character-examples.js";
import { chrRequest } from "./character-quest.js";
import type { Forge } from "./forge.js";
import type { QuestScene } from "./quest-stops.js";
import { normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

/** Seconds: a take keeps this much from before it began, goes on this long after the case is let go, and is never longer than this. */
const BEFORE = 1, AFTER = 1, LONGEST = 9, REST = 1.2;
type Scene = "wave" | "give";
const people = [["tobin", -0.75], ["robot", 0.85]] as const;
/** Where they stand, and where the case lies: an arm's length ahead of whoever arrives (at z 1.3), low in their view, sitting or standing. */
const AWAY = -1.2, CASE = [0.3, 0.65] as const, LOW = 0.44;
const LEAVE = "To leave: turn a hand palm up, press Act, then Back to Dev Worlds";
type P = { x: number; y: number; z: number };
type Body = { body: ActBody; thing: T.Mesh; stand: T.Mesh; left: number };
/** The case, in metres. */
const THICK = 0.05;
const world: ActStart = { x: 0, y: 0, z: 0, yaw: 0 };

class Board {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private readonly canvas = document.createElement("canvas");
  said = "";
  constructor() {
    this.canvas.width = 1024; this.canvas.height = 384;
    const map = new T.CanvasTexture(this.canvas);
    map.colorSpace = T.SRGBColorSpace;
    this.mesh = new T.Mesh(new T.PlaneGeometry(2.56, 0.96), new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
  }
  /** What to do, and under it, smaller, what else one can do, and how to leave. */
  say(text: string, more = "", leave = "") {
    const said = [text, more, leave].join("\n");
    if (said === this.said) return;
    this.said = said;
    const g = this.canvas.getContext("2d")!, row = (words: string, size: number, y: number, color: string) => {
      do g.font = "600 " + size + "px system-ui, sans-serif"; while (g.measureText(words).width > 950 && (size -= 2) > 30);
      g.fillStyle = color; g.fillText(words, 512, y);
    };
    g.clearRect(0, 0, 1024, 384);
    g.fillStyle = "#101518e6"; g.beginPath(); g.roundRect(4, 4, 1016, 376, 36); g.fill();
    g.textAlign = "center"; g.textBaseline = "middle";
    row(text, 78, more ? 104 : 192, "#f5f5f5");
    if (more) row(more, 46, 208, "#ffd779");
    if (leave) row(leave, 36, 306, "#c3cbd1");
    (this.mesh.material.map as T.Texture).needsUpdate = true;
  }
}

export async function actStop(): Promise<QuestScene> {
  const worker = new Worker("/figure-worker.js", { type: "module" }), actors: ChrActor[] = [], group = new T.Group(), board = new Board();
  const box = new T.BoxGeometry(0.2, THICK, 0.14), post = new T.CylinderGeometry(0.09, 0.12, 1, 20), steel = new T.MeshStandardMaterial({ color: 0x8d99a3, roughness: 0.6 }), orange = new T.MeshStandardMaterial({ color: 0xe08a2c, roughness: 0.5 });
  try {
    for (const [who, x] of people) {
      const actor = new ChrActor(chrExample(who === "tobin" ? "villager" : who, await chrRequest(worker, who)));
      actor.ground = chrFlat;
      Object.assign(actor.root, { x, y: 0, z: AWAY, yaw: 0 });
      actors.push(actor);
    }
  } finally { worker.terminate(); }
  const batch = new ChrBatch(actors), bodies: Body[] = actors.map((a, i) => ({ body: new ActBody(a, batch.bindings[i]!), thing: new T.Mesh(box, orange), stand: new T.Mesh(post, steel), left: 0 })), mine = new T.Mesh(box, orange), table = new T.Mesh(post, steel);
  group.add(batch.group, board.mesh, mine, table, ...bodies.flatMap((b) => [b.thing, b.stand]));
  board.mesh.position.set(0, 2.45, AWAY - 0.4);
  /** The height of the case, for the eyes of whoever is here. */
  let high = 1.2, here = 0;
  const lay = () => { mine.position.set(CASE[0], high, CASE[1]); mine.quaternion.identity(); table.scale.y = high - THICK / 2; table.position.set(CASE[0], table.scale.y / 2, CASE[1]); };
  lay();

  let kit: WorldKit, forge: Forge, take: ActTake | undefined, clock = 0, elapsed = 0;
  /** The last second, so that a take has the way to the case and the hand going up. `counted`: seconds since the first of its frames. */
  let past: ActFrame[] = [], counted = 0;
  let going: { scene: Scene; at: number; frames: ActFrame[]; held?: NonNullable<ActTake["held"]>; left?: number; down: number } | undefined;
  /** How long a hand has been up, and whether each was closed. A new take needs a new wave or a new grab. */
  let up = 0, waved = false;
  const closed = [true, true];
  const head = new T.Matrix4(), base = new T.Matrix4(), inverse = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3();
  const xr = () => { const x = kit.editorXR?.(); return x?.isPresenting ? x : undefined; };
  /** On a page over the world: one line. The room is of no use without a headset. */
  const page = document.createElement("div");
  Object.assign(page.style, CAPTION_BOX, { bottom: "", top: "24%", opacity: "1", width: "max-content", maxWidth: "min(92vw, 760px)", boxSizing: "border-box" });
  page.className = "forge-act-page";
  page.textContent = "This room needs a headset. Open it in yours to act.";

  /** Head and hands now, in the group's own space. */
  function read(): ActFrame {
    const x = xr()!, rig = x.getController(0).parent;
    base.copy(inverse);
    if (rig) base.multiply(rig.matrixWorld);
    return actFrame(head, actHands(x, base, world), world);
  }
  function begin(scene: Scene, held?: 0 | 1) {
    const from = past.length / actHz;
    going = { scene, at: clock - from, frames: past, down: 0, ...(held === undefined ? {} : { held: { hand: held, from, to: Infinity } }) };
    past = [];
  }
  /** Whoever closes a hand on the case hands it over. Whoever raises an open hand beside their head waves. */
  function watch(now: ActFrame, dt: number) {
    let raised = false;
    for (const h of [0, 1] as const) {
      const hand = now.hands[h], shut = !!hand && hand.grip > (closed[h] ? 0.35 : 0.5);
      if (hand && shut && !closed[h] && v.fromArray(hand.at).distanceTo(mine.position) < 0.2) { closed[h] = true; return begin("give", h); }
      closed[h] = shut;
      raised ||= !!hand && !shut && hand.at[1] > now.head[1] - 0.12 && hand.fingers[1] > 0.4;
    }
    up = raised ? up + dt : 0;
    if (!raised) waved = false;
    if (up > 0.35 && !waved) { waved = true; begin("wave"); }
  }
  /** One frame for each thirtieth of a second, however fast the headset draws. */
  function record(now: ActFrame, dt: number) {
    const g = going!, seconds = clock - g.at;
    while (g.frames.length <= seconds * actHz) g.frames.push(now);
    if (g.held) {
      const hand = now.hands[g.held.hand];
      if (g.held.to < Infinity) fall(mine, g.left!, seconds - g.held.to);
      else if (hand && hand.grip < 0.35) { g.held.to = seconds; g.left = mine.position.y; }
      else if (hand) actInPalm(mine, v.fromArray(hand.at), actTurn(hand, 0, q), g.held.hand, 0.02, THICK);
      if (seconds > g.held.to + AFTER || seconds > LONGEST) finish();
    } else {
      g.down = now.hands.some((h) => h && h.at[1] > now.head[1] - 0.3) ? 0 : g.down + dt;
      if (g.down > 0.6 || seconds > LONGEST) finish();
    }
  }
  function finish() {
    const g = going!, [x, , z] = g.frames[0]!.head;
    going = undefined;
    lay();
    // It was meant for them, wherever they looked as it began.
    const start: ActStart = { x, y: 0, z, yaw: Math.atan2(-x, AWAY - z) }, frames = actFilled(g.frames.map((f) => actFrom(f, start)));
    if (g.held) g.held.to = Math.min(g.held.to, (frames.length - 1) / actHz);
    const heights = frames.slice(0, actHz / 2).map((f) => f.head[1]).sort((a, b) => a - b);
    take = { name: g.scene, hz: actHz, eye: heights[heights.length >> 1]!, frames, ...(g.held ? { held: g.held } : {}) };
    clock = 0;
  }
  function act(own: Body, i: number, f: ActFrame | undefined, eye: number, dt: number, seconds: number) {
    const { body: b, thing, stand } = own, { actor } = b, r = actor.root, { pose } = actor;
    if (f) {
      const h = pose.joints[2]!.at, c = Math.cos(r.yaw), n = Math.sin(r.yaw);
      actor.input.look = { x: h.x + 2 * (c * f.look[0] + n * f.look[2]), y: h.y + 2 * f.look[1], z: h.z + 2 * (c * f.look[2] - n * f.look[0]) };
    } else actor.input.look = v.setFromMatrixPosition(head).clone();
    pose.step(r, dt, actor.ground, actor.input);
    b.pose(f, eye, dt);
    batch.draw(i, 0);
    const held = take?.held, give = !going && !!held;
    thing.visible = stand.visible = give;
    if (!give) return;
    if (f && seconds >= held.from && seconds <= held.to) { b.hold(thing, held.hand, THICK); own.left = thing.position.y; }
    else if (f && seconds > held.to) fall(thing, own.left, seconds - held.to);
    else if (seconds < held.from) {
      // It waits where this body's hand will take it.
      b.await(thing, actAt(take!, held.from), held.hand, eye, THICK);
      const top = thing.position.y - THICK / 2;
      stand.position.set(thing.position.x, top / 2, thing.position.z);
      stand.scale.y = Math.max(0.1, top);
    }
  }
  /** Let go, and nobody takes it: it falls to the ground. */
  const fall = (o: T.Object3D, from: number, seconds: number) => { o.position.y = Math.max(THICK / 2, from - 4.9 * seconds * seconds); };

  function frame(dt: number) {
    if (!forge || !(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    clock += dt; elapsed += dt;
    forge.group.updateWorldMatrix(true, false);
    inverse.copy(group.matrixWorld).invert();
    head.multiplyMatrices(inverse, kit.drawnWith!.camera.matrixWorld);
    const inXR = !!xr();
    let seconds = 0, eye = take?.eye ?? 1.6, f: ActFrame | undefined;
    if (inXR) {
      const now = read();
      // Once they have the headset on and stand or sit.
      if (here < 0.5 && (here += dt) >= 0.5) { high = Math.min(1.3, Math.max(0.6, now.head[1] - LOW)); lay(); }
      if (going) record(now, dt);
      else {
        for (counted += dt; counted >= 1 / actHz; counted -= 1 / actHz) past.push(now);
        past.splice(0, past.length - BEFORE * actHz);
        watch(now, dt);
      }
      if (going) board.say(going.held ? "Hold it out to them, then let go" : "Wave, then lower your hand");
      else if (take) {
        seconds = clock % (actSeconds(take) + REST);
        eye = take.eye;
        if (seconds <= actSeconds(take)) f = actAt(take, seconds);
        board.say("They do what you did", "Grab the case or wave to try again", LEAVE);
      } else {
        // They stand across from the actor: what one does is seen as in a mirror.
        f = actMirrored(actFrom(now, { x: now.head[0], y: 0, z: now.head[2], yaw: Math.PI })); eye = Math.max(1, now.head[1]);
        board.say("Grab the case and hand it over", "Or wave. Then they do what you did.", LEAVE);
      }
    } else { if (going) lay(); going = undefined; past = []; here = 0; }
    page.style.display = inXR ? "none" : "";
    board.mesh.visible = table.visible = mine.visible = inXR;
    batch.begin();
    bodies.forEach((b, i) => act(b, i, f, eye, dt, seconds));
    batch.finish();
  }
  return {
    recipe: normalize({ seed: 1227, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), surface: "natural", sky: 0xb7d8e7, azimuth: 132, elevation: 38, objects: [], entities: [{ id: "main-entrance", kind: "spawn", x: 0, z: 1300, yaw: 0 }] } }),
    enter(k, f) {
      kit = k; forge = f;
      const spaces = kit.editorXR?.();
      if (spaces) for (const i of [0, 1]) spaces.getController(i).addEventListener("connected", (e) => { spaces.getController(i).userData.actSide = e.data.handedness; });
      f.group.add(group);
      group.traverse((o) => { if (o instanceof T.Mesh && o.parent === group && o !== board.mesh) o.castShadow = o.receiveShadow = true; });
      document.body.append(page);
      if (navigator.webdriver) Object.assign(window, { __acting: {
        take: () => take, going: () => going?.scene, elapsed: () => elapsed, board: () => board.said,
        /** The palms as they are drawn, from their own shoulders, how high above the eyes of this body, and how far each arm falls short. */
        palms: () => bodies.map(({ body: { actor: { pose, root }, arms, form } }, i) => pose.rig.arms.map((l, h) => {
          const [u, e, w] = [0, 1, 2].map((n) => pose.joints[l.first + n]!.at) as [P, P, P], p = form.hands[h as 0 | 1], m = batch.bindings[i]!.matrices[l.first + 2]!, at = v.set(0, p.y, p.z).applyMatrix4(m);
          return { at: [at.x - u.x, at.y - u.y, at.z - u.z], eyes: at.y - u.y - form.above, forearm: (w.y - e.y) / l.lower, drawn: m.elements.every(Number.isFinite), length: l.upper + l.lower, yaw: root.yaw, weight: arms.weight[h], short: arms.short[h] };
        })),
        things: () => [mine, ...bodies.map((b) => b.thing)].map((t) => ({ on: t.visible, at: t.position.toArray() })),
        at: () => (take ? clock % (actSeconds(take) + REST) : 0),
      } });
    },
    frame,
  };
}
