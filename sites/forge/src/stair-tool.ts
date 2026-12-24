// Stairs by pointing at two landings (world format 24). The first press takes a place on a floor, then the stair stands there to be seen,
// see-through, until the second press builds it. The same with a mouse and with a controller: both only give a ray.
import * as THREE from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { floorTools } from "./new-kinds.js";
import { MAX_PARTS, validateClearance, type Part } from "./voxel/architecture.js";
import { radians, samePlane, toPlan } from "./voxel/frame.js";
import { addStair, dropStairs, ends, fit, inner, maxRise, metres, solve, stairPlans, stairWords, type Flight } from "./voxel/stairs.js";
import { roomAbove, roomBelow, type Storey } from "./voxel/storeys.js";
import type { Block, Studio } from "./voxel/studio.js";

const good = 0x91ffcf, other = 0xffbb58, bad = 0xff6a56;
export const stairWidths = [900, 1000, 1200, 1500] as const;
type Landing = { room: number; x: number; z: number };

export class StairTool {
  width: number = 1000;
  /** The landing that was pressed, and what is worked out for the one pointed at now. */
  first?: Landing;
  private at?: Landing;
  private plan?: { from: number; to: number; flight: Flight; offer: boolean };
  /** A stair that was pressed, by its place in the list. */
  chosen = -1;
  words = "Point at the first landing.";
  private state?: Studio;
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private lastRoom = -1;
  private lastUp = false;
  private answer = "";
  readonly ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: good, transparent: true, opacity: 0.45, depthWrite: false }), MAX_PARTS);
  constructor(private f: Forge, readonly say: (words: string) => void) {
    this.ghost.visible = this.ghost.frustumCulled = false;
    this.ghost.renderOrder = 4;
    f.group.add(this.ghost);
  }
  clear() {
    this.first = this.at = this.plan = undefined;
    this.answer = "";
    this.chosen = -1;
    this.last.x = Infinity;
    this.ghost.visible = false;
    this.words = "Point at the first landing.";
  }
  /** After the ray met something: works the stair out again where it moved 5 cm or met another room. */
  aim(d: THREE.Vector3, at: THREE.Vector3 | null) {
    const b = this.f.blockout, room = at ? b.aimedAt : -1, up = d.y > 0;
    if (this.state !== b.state) { this.clear(); this.state = b.state; }
    if (room === this.lastRoom && up === this.lastUp && (!at || at.distanceToSquared(this.last) < 0.0025)) return at;
    this.lastRoom = room;
    this.lastUp = up;
    if (at) this.last.copy(at);
    this.look(room, at, up);
    // A headset has no line of help under the view: it is said there, once each time the answer changes.
    const answer = this.first && at ? this.plan ? this.plan.offer ? "offer" : "fits" : "no" : "";
    if (answer !== this.answer && answer && this.f.inXR) this.say(this.words);
    this.answer = answer;
    return at;
  }
  private look(room: number, at: THREE.Vector3 | null, up: boolean) {
    const s = this.f.blockout.state, block = s.blocks[room];
    this.at = this.plan = undefined;
    this.ghost.visible = false;
    if (!at || block?.type !== "room") { this.words = this.first ? "Point at the other landing, above or below." : "Point at a floor in a room."; return; }
    const p = toPlan(block.frame, at.x * 1000, at.z * 1000, true), x = Math.round(p.x / 50) * 50, z = Math.round(p.z / 50) * 50;
    this.at = { room, x, z };
    if (!this.first) {
      this.words = "Press for the first landing.";
      const w = this.width;
      this.show(block, [{ x: x - w / 2, y: block.y, z: z - w / 2, w, h: 30, d: w }], good);
      return;
    }
    const a = this.first, there = room === a.room ? this.storey(a.room, x, z, up) : room;
    if (there < 0) { this.words = "There is no room over or under this place. Room above and Room below make one."; return; }
    const rises = s.blocks[there].y > s.blocks[a.room].y, from = rises ? a.room : there, to = rises ? there : a.room;
    const [foot, head] = rises ? [a, { x, z }] : [{ x, z }, a];
    const found = fit(s.blocks, from, to, foot, head, this.width, (v) => validateClearance(addStair(s, from, to, v), s));
    const flight = found.stair ?? found.offer;
    if (!flight) { this.words = found.why!; return; }
    this.plan = { from, to, flight, offer: !found.stair };
    const plan = solve(flight, s.blocks[from], s.blocks[to]);
    this.words = found.stair ? plan.risers + " steps of " + Math.round(plan.riser) + " mm, " + stairWords(flight) + " · Press to build"
      : found.why + " This one fits: " + stairWords(flight) + " · Press to build it";
    this.show(s.blocks[from], plan.parts, found.stair ? good : other);
  }
  /** The nearest room over a place, or under it: pointed at the ceiling over it first, else whichever is there. */
  private storey(index: number, x: number, z: number, up: boolean) {
    const { blocks } = this.f.blockout.state, here = blocks[index];
    let over = -1, under = -1;
    blocks.forEach((b, i) => {
      if (i === index || b.type !== "room" || b.sketch || !samePlane(b, here) || Math.abs(b.y - here.y) > maxRise) return;
      const r = inner(b);
      if (x < r.x || z < r.z || x > r.x + r.w || z > r.z + r.d) return;
      if (b.y > here.y && (over < 0 || b.y < blocks[over].y)) over = i;
      if (b.y < here.y && (under < 0 || b.y > blocks[under].y)) under = i;
    });
    return up || over >= 0 ? over : under;
  }
  private show(room: Block, parts: Part[], color: number) {
    const turn = new THREE.Matrix4().makeRotationY(-radians(room.frame)), m = new THREE.Matrix4();
    parts.slice(0, MAX_PARTS).forEach((p, i) => {
      const mid = toPlan(room.frame, p.x + p.w / 2, p.z + p.d / 2);
      this.ghost.setMatrixAt(i, m.makeScale(p.w / 1000, p.h / 1000, p.d / 1000).premultiply(turn).setPosition(mid.x / 1000, (p.y + p.h / 2) / 1000, mid.z / 1000));
    });
    this.ghost.count = Math.min(parts.length, MAX_PARTS);
    this.ghost.instanceMatrix.needsUpdate = true;
    this.ghost.material.color.setHex(color);
    this.ghost.visible = true;
  }
  /** The stair somebody points at, by its place in the list, or -1. */
  private pointed() {
    const { state } = this.f.blockout, at = this.last;
    const pairs = ends(state.blocks, state.stairs), plans = stairPlans(state.blocks, state.stairs);
    return plans.findIndex((p, i) => {
      const { x, z } = toPlan(state.blocks[pairs[i][0]].frame, at.x * 1000, at.z * 1000, true), y = at.y * 1000;
      return p.parts.some((q) => x > q.x - 5 && x < q.x + q.w + 5 && z > q.z - 5 && z < q.z + q.d + 5 && y > q.y + 5 && y < q.y + q.h + 5);
    });
  }
  press() {
    const { f, at, plan, first, say } = this, s = f.blockout.state;
    if (!at) return f.refuse(this.words);
    if (!first) {
      this.chosen = this.pointed();
      if (this.chosen >= 0) say("Stairs chosen · Remove these stairs takes them out");
      else { this.first = at; this.words = "Now point at the other landing, above or below."; say(this.words); }
      this.last.x = Infinity;
      return;
    }
    if (!plan) return f.refuse(this.words);
    const { words } = this;
    void f.change(addStair(s, plan.from, plan.to, plan.flight)).then(() => { if (f.blockout.state !== s) say("Stairs built · " + words.split(" · ")[0]); }).catch((e) => f.refuse((e as Error).message));
  }
}

/** The rows in Build. All of them are out of the menus while `floorTools` is closed. */
export function floorRows(f: Forge, add: (row: UiAction) => void) {
  const b = f.blockout, room = () => b.selectedBlock?.type === "room" && !b.selectedBlock.sketch;
  const storey = async (make: (s: Studio, i: number) => Storey) => {
    const s = b.state;
    try {
      const { next, index, words } = make(s, b.pick!.index);
      await f.change(next);
      if (b.state === s) return;
      b.pick = { light: false, index };
      b.wallTarget = undefined;
      b.highlight();
      f.stairs.say(words);
    } catch (e) { f.refuse((e as Error).message); }
  };
  add({ id: "fg-room-above", icon: "raise", label: "Room above", hidden: () => !floorTools.open || !room(), act: () => storey(roomAbove) });
  add({ id: "fg-room-below", icon: "room", label: "Room below", hidden: () => !floorTools.open || !room(), act: () => storey(roomBelow) });
  add({ id: "fg-stairs", icon: "step", label: "Stairs", hidden: () => !floorTools.open, on: () => b.tool === "stairs",
    act: () => { f.panel = "build"; f.setMode("off", b.tool === "stairs" ? null : "stairs"); } });
  add({ id: "fg-stairs-width", icon: "size", hidden: () => b.tool !== "stairs", label: () => "Stair width · " + metres(f.stairs.width),
    act() { f.stairs.width = stairWidths[(stairWidths.indexOf(f.stairs.width as 900) + 1) % stairWidths.length]; } });
  add({ id: "fg-stairs-remove", icon: "close", tone: "warn", label: "Remove these stairs", hidden: () => b.tool !== "stairs" || f.stairs.chosen < 0,
    async act() {
      const s = structuredClone(b.state), at = f.stairs.chosen;
      dropStairs(s, (_, i) => i === at);
      try { await f.change(s); } catch (e) { f.refuse((e as Error).message); }
    } });
}
