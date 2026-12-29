// An early try, in the headset: act a wave, or hand something over, and see two characters of another size do it.
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { ActArms, actAt, actAxes, actFilled, actHz, actMirrored, actSeconds, type ActFrame, type ActTake } from "./act-take.js";
import { actFrame, actHands, actStart, type ActStart } from "./act-read.js";
import { ChrActor } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { chrExample } from "./character-examples.js";
import { chrRequest } from "./character-quest.js";
import type { Forge } from "./forge.js";
import type { QuestScene } from "./quest-stops.js";
import { normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

const KEY = "forge:acting", COUNT = 3, LASTS = 4, REST = 1.2;
const scenes = { wave: ["Wave", "Wave to them"], give: ["Hand it over", "Take the case, and hold it out to them"] } as const;
type Scene = keyof typeof scenes;
const people = [["tobin", -0.75], ["robot", 0.85]] as const;
type Body = { actor: ChrActor; arms: ActArms; thing: T.Mesh; stand: T.Mesh };

class Board {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private readonly canvas = document.createElement("canvas");
  private said = "";
  constructor() {
    this.canvas.width = 1024; this.canvas.height = 256;
    const map = new T.CanvasTexture(this.canvas);
    map.colorSpace = T.SRGBColorSpace;
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 0.5), new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
  }
  say(text: string) {
    if (text === this.said) return;
    this.said = text;
    const g = this.canvas.getContext("2d")!;
    g.clearRect(0, 0, 1024, 256);
    g.fillStyle = "#101518e6"; g.beginPath(); g.roundRect(4, 4, 1016, 248, 36); g.fill();
    g.fillStyle = "#f5f5f5"; g.textAlign = "center"; g.textBaseline = "middle";
    let size = text.length < 3 ? 190 : 88;
    do g.font = "600 " + size + "px system-ui, sans-serif"; while (g.measureText(text).width > 940 && (size -= 4) > 30);
    g.fillText(text, 512, 134);
    (this.mesh.material.map as T.Texture).needsUpdate = true;
  }
}

export async function actStop(): Promise<QuestScene> {
  const worker = new Worker("/figure-worker.js", { type: "module" }), bodies: Body[] = [], group = new T.Group(), board = new Board();
  const box = new T.BoxGeometry(0.2, 0.05, 0.14), post = new T.CylinderGeometry(0.09, 0.12, 1, 20), steel = new T.MeshStandardMaterial({ color: 0x8d99a3, roughness: 0.6 }), orange = new T.MeshStandardMaterial({ color: 0xe08a2c, roughness: 0.5 });
  try {
    for (const [who, x] of people) {
      const actor = new ChrActor(chrExample(who === "tobin" ? "villager" : who, await chrRequest(worker, who)));
      actor.ground = chrFlat;
      Object.assign(actor.root, { x, y: 0, z: -1.2, yaw: 0 });
      bodies.push({ actor, arms: new ActArms(), thing: new T.Mesh(box, orange), stand: new T.Mesh(post, steel) });
    }
  } finally { worker.terminate(); }
  const batch = new ChrBatch(bodies.map((b) => b.actor)), mine = new T.Mesh(box, orange), table = new T.Mesh(post, steel);
  group.add(batch.group, board.mesh, mine, table, ...bodies.flatMap((b) => [b.thing, b.stand]));
  board.mesh.position.set(0, 2.45, -1.6);
  mine.position.set(0.42, 1.025, 0.9); table.position.set(0.42, 0.5, 0.9);

  let kit: WorldKit, forge: Forge, take: ActTake | undefined, clock = 0, elapsed = 0, headOnly = true;
  let going: { scene: Scene; at: number; start?: ActStart; frames: ActFrame[]; held?: ActTake["held"]; carried?: T.Matrix4 } | undefined;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as ActTake | null;
    if (kept && Array.isArray(kept.frames) && kept.frames.length > actHz && kept.hz === actHz) take = kept;
  } catch { /* Nothing kept. */ }
  const head = new T.Matrix4(), base = new T.Matrix4(), inverse = new T.Matrix4(), m = new T.Matrix4(), old = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const xr = () => { const x = kit.editorXR?.(); return x?.isPresenting ? x : undefined; };
  const palm = (f: ActFrame, s: ActStart, h: 0 | 1) => {
    const hand = f.hands[h], c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    return hand && v.set(s.x + c * hand.at[0] + n * hand.at[2], s.y + hand.at[1], s.z + c * hand.at[2] - n * hand.at[0]);
  };
  function begin(scene: Scene) {
    if (!xr()) { kit.controls.say("Put on your headset first. Your hands are the ones that act."); return; }
    going = { scene, at: clock, frames: [] };
    kit.closeEditor?.();
  }
  function finish() {
    const g = going!, frames = actFilled(g.frames);
    going = undefined;
    mine.position.set(0.42, 1.025, 0.9); mine.quaternion.identity();
    if (!frames.some((f) => f.hands[0] || f.hands[1])) { take = undefined; board.say("I couldn’t see your hands. Try again."); clock = -2; return; }
    const heights = frames.slice(0, actHz / 2).map((f) => f.head[1]).sort((a, b) => a - b);
    take = { name: g.scene, hz: actHz, eye: heights[heights.length >> 1]!, frames, ...(g.held ? { held: g.held } : {}) };
    clock = 0;
    try { localStorage.setItem(KEY, JSON.stringify(take)); } catch { /* This visit only. */ }
  }
  function read(start: ActStart): ActFrame {
    const x = xr()!, rig = x.getController(0).parent;
    base.copy(inverse);
    if (rig) base.multiply(rig.matrixWorld);
    return actFrame(head, actHands(x, base, start), start);
  }
  /** The case goes with the first hand that closes on it, and stays where it is let go. */
  function carry(f: ActFrame, s: ActStart, seconds: number) {
    const g = going!;
    if (!g.held) for (const h of [0, 1] as const) {
      const at = palm(f, s, h);
      if (at && f.hands[h]!.grip > 0.5 && at.distanceTo(mine.position) < 0.2) g.held = { hand: h, from: seconds, to: LASTS };
    }
    if (!g.held || g.held.to < LASTS) return;
    const at = palm(f, s, g.held.hand);
    if (!at) return;
    if (f.hands[g.held.hand]!.grip < 0.35) g.held.to = seconds; else mine.position.copy(at);
  }
  function act(b: Body, i: number, f: ActFrame | undefined, eye: number, dt: number, seconds: number) {
    const { actor, arms } = b, r = actor.root, binding = batch.bindings[i]!, { pose } = actor;
    if (f && headOnly) {
      const h = pose.joints[2]!.at, c = Math.cos(r.yaw), n = Math.sin(r.yaw);
      actor.input.look = { x: h.x + 2 * (c * f.look[0] + n * f.look[2]), y: h.y + 2 * f.look[1], z: h.z + 2 * (c * f.look[2] - n * f.look[0]) };
    } else actor.input.look = v.setFromMatrixPosition(head).clone();
    pose.step(r, dt, actor.ground, actor.input);
    arms.pose(pose, r.yaw, f, eye, dt);
    for (const h of [0, 1] as const) {
      const l = pose.rig.arms[h];
      if (l) pose.rig.bones.forEach((bone, k) => { if (bone.name.startsWith("finger") && under(pose.rig.bones, k, l.first + 2)) pose.joints[k]!.turn.x = (f?.hands[h]?.grip ?? 0) * 1.2; });
    }
    binding.solve(0);
    for (const h of [0, 1] as const) {
      const l = pose.rig.arms[h], hand = f?.hands[h];
      if (!l || !hand) continue;
      const wrist = l.first + 2, now = binding.matrices[wrist]!;
      old.copy(now).invert();
      const [x, y, z] = actAxes(hand, r.yaw);
      m.makeBasis(axes[0]!.copy(x as T.Vector3), axes[1]!.copy(y as T.Vector3), axes[2]!.copy(z as T.Vector3));
      now.extractRotation(now);
      q.setFromRotationMatrix(now).slerp(new T.Quaternion().setFromRotationMatrix(m), arms.weight[h]!);
      now.makeRotationFromQuaternion(q).setPosition(pose.joints[wrist]!.at as T.Vector3);
      m.multiplyMatrices(now, old);
      binding.matrices.forEach((g, k) => { if (k !== wrist && under(pose.rig.bones, k, wrist)) g.premultiply(m); });
    }
    batch.draw(i, 0);
    const held = take?.held, give = !going && !!held;
    b.thing.visible = b.stand.visible = give;
    if (!give) return;
    // It waits where this body's hand will take it.
    const l = pose.rig.arms[held.hand]!, at = pose.joints[l.first + 2]!.at;
    if (seconds >= held.from && seconds <= held.to && f) b.thing.position.set(at.x, at.y, at.z);
    else if (seconds < held.from) {
      const g = actAt(take!, held.from).hands[held.hand], u = pose.joints[l.first]!.at;
      if (g) {
        const probe = new ActArms();
        probe.pose(pose, r.yaw, actAt(take!, held.from), eye, 0);
        b.thing.position.set(u.x + probe.target[held.hand]!.x, u.y + probe.target[held.hand]!.y, u.z + probe.target[held.hand]!.z);
        b.stand.position.set(b.thing.position.x, (b.thing.position.y - 0.03) / 2, b.thing.position.z);
        b.stand.scale.y = Math.max(0.1, b.thing.position.y - 0.03);
      }
    }
  }
  const under = (bones: ChrActor["pose"]["rig"]["bones"], k: number, top: number) => { while (k >= 0) { if (k === top) return true; k = bones[k]!.parent; } return false; };

  function frame(dt: number) {
    if (!forge || !(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    clock += dt;
    forge.group.updateWorldMatrix(true, false);
    inverse.copy(group.matrixWorld).invert();
    head.multiplyMatrices(inverse, kit.drawnWith!.camera.matrixWorld);
    const inXR = !!xr();
    if (going && !inXR) going = undefined;
    let seconds = 0, eye = take?.eye ?? 1.6, f: ActFrame | undefined;
    if (going) {
      const t = clock - going.at - COUNT;
      if (t < 0) { board.say(t < -COUNT + 0.8 ? scenes[going.scene][1] : String(Math.ceil(-t))); f = undefined; }
      else {
        going.start ??= actStart(head, 0);
        board.say("Now");
        const now = read(going.start);
        // One frame for each thirtieth of a second, however fast the headset draws.
        while (going.frames.length <= t * actHz && going.frames.length <= LASTS * actHz) going.frames.push(now);
        if (going.scene === "give") carry(now, going.start, t);
        if (t >= LASTS) finish();
      }
    } else if (take && clock >= 0) {
      seconds = clock % (actSeconds(take) + REST);
      if (seconds <= actSeconds(take)) f = actAt(take, seconds);
      board.say(scenes[take.name as Scene]?.[0] ?? "Your take");
    } else if (inXR && clock >= 0) {
      const s = actStart(head, 0);
      // It stands across from the actor: what they do is seen as in a mirror.
      f = actMirrored(read({ ...s, yaw: 0 + Math.PI })); eye = Math.max(1, s.y + v.setFromMatrixPosition(head).y);
      board.say("They copy you. Open Worlds to act.");
    } else if (clock >= 0) board.say("Put on your headset to act");
    table.visible = mine.visible = inXR;
    batch.begin();
    bodies.forEach((b, i) => act(b, i, f, eye, dt, seconds));
    batch.finish();
    elapsed += dt;
  }
  return {
    recipe: normalize({ seed: 1227, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), surface: "natural", sky: 0xb7d8e7, azimuth: 132, elevation: 38, objects: [] } }),
    enter(k, f) {
      kit = k; forge = f;
      const spaces = kit.editorXR?.();
      if (spaces) for (const i of [0, 1]) spaces.getController(i).addEventListener("connected", (e) => { spaces.getController(i).userData.actSide = e.data.handedness; });
      f.group.add(group);
      group.traverse((o) => { if (o instanceof T.Mesh && o.parent === group && o !== board.mesh) o.castShadow = o.receiveShadow = true; });
      const section = "my-worlds";
      kit.controls.add(
        ...(Object.keys(scenes) as Scene[]).map((s) => ({ id: "fg-act-" + s, section, label: "Act: " + scenes[s][0], tone: "primary" as const, act: () => begin(s) })),
        { id: "fg-act-mirror", section, label: "Let them copy me", hidden: () => !take, act: () => { take = undefined; clock = 0; try { localStorage.removeItem(KEY); } catch { /* This visit only. */ } kit.controls.add(); } },
        { id: "fg-act-head", section, label: "My head too", on: () => headOnly, act: () => { headOnly = !headOnly; kit.controls.add(); } },
      );
      if (navigator.webdriver) Object.assign(window, { __acting: {
        begin, take: () => take, going: () => !!going, elapsed: () => elapsed, play: (t: ActTake) => { take = t; clock = 0; },
        /** The palms as they are drawn, from their own shoulders, and how far each arm falls short. */
        palms: () => bodies.map(({ actor: { pose, root }, arms }) => pose.rig.arms.map((l, h) => { const u = pose.joints[l.first]!.at, p = pose.joints[l.first + 2]!.at; return { at: [p.x - u.x, p.y - u.y, p.z - u.z], length: l.upper + l.lower, yaw: root.yaw, weight: arms.weight[h], short: arms.short[h] }; })),
        things: () => [mine, ...bodies.map((b) => b.thing)].map((t) => ({ on: t.visible, at: t.position.toArray() })),
        at: () => (take ? clock % (actSeconds(take) + REST) : 0),
      } });
    },
    frame,
  };
}
