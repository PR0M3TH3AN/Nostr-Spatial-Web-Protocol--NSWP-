/**
 * Somebody who builds in the open world, as the person there sees them: a soft light with a name, and light shapes where
 * the next pieces will stand. At most three draw calls while something goes up, two between, none when nobody builds.
 */
import * as T from "three";
import { readingPlace } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { handsOff } from "./around.js";
import type { Forge } from "./forge.js";
import { Landing, type Show } from "./landing.js";
import { GONE, ROW } from "./landing-job.js";
import { AgentWorkshop, type Answer, type Memory } from "./workshop.js";

/** One shape after the other, this far apart; and how many at most. */
const EACH_MS = 40, MOST = 256;
/** It keeps this far from them, stands this far beside its work, and moves this fast (m, m/s). */
const AWAY = 1.5, BESIDE = 0.7, SPEED = 4;
/** So high it stays above the ground at its own place, never lower than so, and looks again after so many metres. */
const OVER = 1.4, LEAST = 0.5, LOOK = 0.25;
/** On the map it is a pin: its light, its name and its words are as wide as this much of the way to the eye. */
const PIN = 0.024, NAMED = 0.11, SPOKEN = 0.28, WIDE = 1.1;
/** Down in the world its words are never narrower than so much of the way to the eye: some 38 letters in 18 degrees. */
const READ = 0.32;
/** None of them a colour of the ground's or of ink. */
export const colors = [0xff8ad8, 0x8fd0ff, 0xc9a2ff, 0xffb27a];

export class Figure implements Show {
  readonly group = new T.Group();
  private readonly body = new T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>(new T.IcosahedronGeometry(0.12, 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.92 }));
  private readonly shapes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), MOST);
  /** One card for each thing it says, made once. */
  private readonly cards = new Map<string, T.Sprite>();
  private card?: T.Sprite;
  /** Holds the cards, and gives them their size. */
  private readonly board = new T.Group();
  private said = "";
  /** Where the card is drawn, which is over its own middle: in a headset the kit's short lines keep clear of it. */
  private readonly read = readingPlace(1, 1);
  private readonly unread?: () => void;
  private readonly turn = new T.Matrix4();
  private readonly rise = new T.Vector3();
  /** Half of how far its last piece goes back (m): on the map the card stands clear of it. */
  private reach = 0;
  private readonly to = new T.Vector3();
  private all = 0;
  private since = 0;
  /** The ground's height at a place (m), and where it was last asked. */
  ground?: (x: number, z: number) => number;
  private low = -Infinity;
  private askedX = NaN;
  private askedZ = NaN;
  constructor(private kit: Pick<WorldKit, "sign" | "readable">, private name: string, color: number) {
    this.body.material.color.setHex(color);
    this.shapes.material.color.setHex(color);
    this.shapes.count = 0;
    this.shapes.visible = false;
    this.shapes.frustumCulled = false;
    this.shapes.raycast = this.body.raycast = () => {};
    this.group.name = "forge-builder";
    this.group.add(this.body, this.shapes, this.board, this.read);
    this.unread = this.kit.readable?.(this.read);
    this.say("");
  }
  private frameCard?: (space:T.Object3D,p:T.Vector3,width:number,height:number)=>void;
  lantern(geometry:T.BufferGeometry, frame:NonNullable<Figure["frameCard"]>) {
    this.body.geometry.dispose();
    this.body.geometry=geometry;
    this.body.material.color.setHex(0xffffff);
    this.body.material.side=T.DoubleSide;
    this.body.material.vertexColors=true;
    this.body.material.transparent=false;
    this.body.material.opacity=1;
    this.body.material.needsUpdate=true;
    this.frameCard=frame;
    this.shapes.material.color.setHex(0xffcf7e);
    this.say(this.said);
  }
  /** At once at this place, in the recipe's frame. */
  place(x: number, y: number, z: number) { this.body.position.set(x, y, z); this.to.copy(this.body.position); }
  go(x: number, y: number, z: number) { this.to.set(x, y, z); }
  /** A few words on its card. None: only its name. */
  say(words: string) {
    if (this.frameCard) {
      const speaking = !!words.trim();
      this.board.visible = this.read.visible = speaking;
      if (!speaking) {
        if (this.card) this.card.visible = false;
        this.card = undefined;
        this.said = "";
        return;
      }
    }
    let card = this.cards.get(words);
    if (!card) {
      card = this.kit.sign(this.name, words, [0, 0, 0], WIDE);
      this.board.add(card);
      this.cards.set(words, card);
    }
    if (this.card) this.card.visible = false;
    card.visible = true;
    this.card = card;
    this.said = words;
  }
  /** What it says in the world, on its card and, where it names a place, there. The card of what it said before goes. */
  speak(words: string, at?: { x: number; y?: number; z: number }) {
    const old = this.spoken && this.cards.get(this.spoken);
    if (old && this.spoken !== words) {
      this.cards.delete(this.spoken);
      if (this.card === old) this.card = undefined;
      old.removeFromParent();
      old.material.map?.dispose();
      old.material.dispose();
    }
    this.spoken = words;
    this.say(words);
    if (at) this.go(at.x + BESIDE, this.body.position.y, at.z);
  }
  private spoken = "";
  /** The pieces that come next. */
  rows(rows: Float32Array) {
    const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3(), box = new T.Box3();
    let n = 0, deep = 0;
    for (let i = 0; i < rows.length && n < MOST; i += ROW) {
      if (rows[i + 7] === GONE) continue;
      at.set(rows[i]!, rows[i + 1]!, rows[i + 2]!);
      size.set(rows[i + 3]!, rows[i + 4]!, rows[i + 5]!).addScalar(0.02);
      this.shapes.setMatrixAt(n++, m.compose(at, q.setFromAxisAngle(up, rows[i + 6]!), size));
      box.expandByPoint(at);
      deep = Math.max(deep, size.x, size.z);
    }
    this.reach = n ? (box.max.z - box.min.z + deep) / 2 : 0;
    this.shapes.instanceMatrix.needsUpdate = true;
    this.shapes.count = 0;
    this.all = n;
    this.since = 0;
    // The ground may have changed under it.
    this.askedX = NaN;
    if (n) { box.getCenter(at); this.go(box.max.x + BESIDE, this.body.position.y, at.z); }
  }
  built() { return this.shapes.count >= this.all; }
  clear() { this.all = this.shapes.count = 0; this.shapes.visible = false; }
  /** Each frame; makes nothing. `eye`: the person's, in the recipe's frame. `map`: they look down on the world. */
  update(dt: number, eye: T.Vector3, map = false) {
    const p = this.body.position, away = p.distanceTo(eye), size = map ? Math.max(1, (away * PIN) / 0.24) : 1;
    const step = Math.min(1, (SPEED * size * dt) / Math.max(1e-3, p.distanceTo(this.to)));
    this.to.y = map ? (Number.isFinite(this.low) ? this.low : 0) + OVER + 0.12 * size : Math.max(eye.y, this.low + OVER);
    this.body.scale.setScalar(size);
    p.lerp(this.to, step);
    // Round them, never through their face.
    const dx = p.x - eye.x, dz = p.z - eye.z, far = Math.hypot(dx, dz);
    if (!map && far < AWAY) { p.x = eye.x + (far > 1e-3 ? dx / far : 1) * AWAY; p.z = eye.z + (far > 1e-3 ? dz / far : 0) * AWAY; }
    // A hill between its last place and this one doesn't swallow it.
    if (this.ground && !(Math.hypot(p.x - this.askedX, p.z - this.askedZ) < LOOK)) {
      const y = this.ground(this.askedX = p.x, this.askedZ = p.z);
      this.low = Number.isFinite(y) ? y : -Infinity;
    }
    if (p.y < this.low + LEAST) p.y = this.low + LEAST;
    const wide = Math.max(1, (away * (this.said ? (map ? SPOKEN : READ) : map ? NAMED : 0)) / WIDE);
    if (this.frameCard && !map) {
      this.frameCard(this.group,p,this.card ? this.card.scale.x*wide : .24,this.card ? this.card.scale.y*wide+.22 : .21);
      this.body.rotation.y=Math.atan2(eye.x-p.x,eye.z-p.z);
    }
    this.board.scale.setScalar(wide);
    this.board.position.set(p.x, p.y + 0.2 * size, p.z);
    // Its lower edge is over the light, however many lines it has. Seen from straight above, over the light is on the work: there
    // it moves up the picture, past the piece, but never far from the light.
    if (this.card) this.card.center.set(0.5, map ? -Math.min(1.5, (this.reach + 0.2 * size) / Math.max(1e-3, this.card.scale.y * wide)) : 0);
    if (this.card) {
      const { scale, center } = this.card, at = this.read.position.copy(this.board.position), up = this.read.up;
      // Up the picture, as it is drawn: straight up for eyes on its level, and away from them for eyes above it.
      this.read.quaternion.setFromRotationMatrix(this.turn.lookAt(eye, at, up));
      this.read.scale.set(scale.x * wide, scale.y * wide, 1);
      at.addScaledVector(this.rise.setFromMatrixColumn(this.turn, 1), (0.5 - center.y) * scale.y * wide);
    }
    if (this.shapes.count < this.all) {
      this.since += dt * 1000;
      this.shapes.count = Math.min(this.all, 1 + Math.floor(this.since / (this.frameCard ? Math.min(EACH_MS,2000/this.all) : EACH_MS)));
      this.shapes.visible = true;
    }
  }
  dispose() {
    this.unread?.();
    this.group.removeFromParent();
    this.body.geometry.dispose();
    this.body.material.dispose();
    this.shapes.geometry.dispose();
    this.shapes.material.dispose();
    this.shapes.dispose();
    for (const card of this.cards.values()) { card.material.map?.dispose(); card.material.dispose(); }
  }
}

/** Lets a builder into the open world: its commands, its figure, and the way its changes go up. One at a time. */
export class Builder {
  readonly figure: Figure;
  readonly landing: Landing;
  readonly workshop: AgentWorkshop;
  /** Its work goes under this name of its own. */
  readonly tag: string;
  private readonly eye = new T.Vector3();
  /** Off: it goes on though nobody sees it, to put everything back. */
  waits = true;
  constructor(private f: Forge, kit: Pick<WorldKit, "sign" | "readable">, name: string, color = colors[0]!, from?: { tag: string; memory: Memory }) {
    if (f.builder) throw Error("Somebody is building here already.");
    this.workshop = new AgentWorkshop(f.workshopPage(), undefined, undefined, from?.memory);
    const theirs = handsOff(() => f.held(), this.workshop.names);
    this.workshop.mayTouch = (...of) => this.landing.firm || theirs(...of);
    // Somebody who was here on an earlier page goes on under the same name, so that their jobs are still theirs.
    this.tag = from && this.workshop.names.authors.has(from.tag) ? from.tag : this.workshop.author({ name, kind: "agent" });
    this.figure = new Figure(kit, name, color);
    const { blockout } = f;
    this.figure.ground = (x, z) => blockout.terrain!(Math.round(x * 1000), Math.round(z * 1000)) / 1000;
    this.landing = f.landing = new Landing(f.landingSite()) as Landing<never>;
    this.landing.show = this.figure;
    const at = f.standing;
    this.figure.place((at?.x ?? 0) + 2, (at?.y ?? 0) + (at?.head ?? 1.6), (at?.z ?? 0) - 2);
    f.showBuilder(this);
  }
  run(command: string, input: object = {}): Promise<Answer> { return this.workshop.run(this.tag, command, input); }
  /** What the person themself asks for: where they stand and what they hold doesn't keep it from being done. */
  async firmly<T>(work: () => Promise<T>): Promise<T> {
    this.landing.firm = true;
    try { return await work(); } finally { this.landing.firm = false; }
  }
  /** Stop, and go on. What is still being prepared doesn't go up. */
  hold(on: boolean) { this.landing.halt(on); }
  /** Each frame, from the Forge. */
  update(dt: number) {
    // The headset comes off: it stops at once, and goes on when it is put on again. At the desk they see it, so it goes on.
    this.landing.resting = this.waits && this.f.unseen;
    const at = this.f.standing, map = this.f.view.active;
    this.figure.group.visible = (!!at || map) && !this.landing.resting;
    if (map) this.figure.update(dt, this.f.localEye, true);
    else if (at) this.figure.update(dt, this.eye.set(at.x, at.y + at.head, at.z));
    else if (!this.figure.built()) this.figure.update(dt, this.eye);
  }
  gone() {
    this.landing.end();
    this.f.landing = undefined;
    this.f.showBuilder(undefined);
    this.figure.dispose();
  }
}
