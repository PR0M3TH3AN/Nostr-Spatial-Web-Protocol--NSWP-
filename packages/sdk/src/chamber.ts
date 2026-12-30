/**
 * The chamber: the small round room a visitor leaves from and arrives in.
 *
 * Going from one world to another means leaving one website for another, and
 * a browser shows flat pages in between: the Airlock, then the new world's
 * own page. Nothing a world draws can change that. What it can do is make the
 * two ends of the trip the same place. Walls rise round the visitor as they
 * leave; they arrive standing in the same room, and its doors open onto the
 * new world once that world is ready. Whatever was loading is behind the doors.
 *
 * **It is scenery, and proves nothing.** The world a visitor is in draws it,
 * so a dishonest world could draw it any way it liked. The check on where a
 * door really leads is the Airlock, which is the visitor's own page and which
 * no world can draw. So a world's chamber never asks for anything, never says
 * "verified", and has nothing in it to press (protocol/02-doors.md).
 *
 * **The client's own chamber can hold the Airlock's card.** Where the page is
 * the visitor's own client (BitPortal's room, its `/go/`), the Airlock itself
 * asks in the chamber, in a headset, with no flat moment: `crossing.ask(card)`
 * (crossing-card.ts), `crossing.stop()` while a known world goes straight
 * through. A world's page never calls them: there they would be a world
 * pretending to be an Airlock.
 *
 *   const crossing = createCrossing({ scene, camera, accent });
 *   crossing.arrive({ title, ready: worldLoaded, hold: () => waitingToEnterVr });
 *   await crossing.leave({ title: "The Grove", address: "grove.example" }); portal.go(...);
 *   // each frame: crossing.update(t, dt)
 *   // a client's Airlock in a headset (docs/backlog/crossing-chamber-card.md):
 *   const answer = await crossing.ask({ title, address, lines, switches, choices, pages, buttons, lead, countdown });
 *   // and route its presses as the console's: const hit = crossing.pick(raycaster); crossing.aim(hit); crossing.press(hit)
 */
import { heardPad } from "./hands-off.js";
import * as THREE from "three";
import { createAlloy, type Alloy } from "./alloy.js";
import { MeshBuilder } from "./mesh.js";
import { CARD, cardAt, cardPresses, createCardModel, drawCard, layCard, wrapWhole, type CardLayout, type CardRead, type CrossingAnswer, type CrossingCard } from "./crossing-card.js";
import { noteWorld } from "./noted.js";
import { prefersReducedMotion } from "./reduced-motion.js";
import type { DoorSurface } from "./portal-threshold.js";
import { eyesAt, wormhole } from "./wormhole.js";
import { CROSSING_SIGN, crossingGround, drawCrossingSign, unableToOpen } from "./crossing-sign.js";
import { hypot } from "@nswp/core";
import { noteHit } from "./press-pointer.js";
import type { PressBoard } from "./press-boxes.js";
import { kitBoard, kitFront } from "./kit-boards.js";

const R = 1.8; // from the middle to the wall
/**
 * While a card or Stop is up (docs/backlog/crossing-keeps-them-in.md; the owner's Quest, 2026-12-09): the head is
 * kept this far inside the wall whatever moves the visitor, and the card swings round to where they look once they
 * have turned further than `followPast` from it, easing at `ease` per second.
 */
export const CROSSING_HOLD = { inside: R - 0.35, followPast: (25 * Math.PI) / 180, ease: 4, away: 1.05 } as const;
const H = 2.8;
const BAYS = 10; // the wall, in flat panels; the first is the doorway
const DOOR_W = 1.04;
const DOOR_H = 2.2;
/**
 * Where the room is drawn in a frame: after everything else. It stands round
 * the visitor wherever they happen to be, which may be half inside a bench,
 * a wall or another person. Drawn in its turn it would have those poking
 * through its walls and standing in its floor. So it is drawn last, on a
 * cleared depth: whatever is inside its walls, or behind them, is painted
 * over, and its own parts still hide each other as they should.
 *
 * That alone covers what a world draws solid. What it draws see-through (a
 * doorway's field of light, a glow, a lamp's beam, a pane) is drawn later in
 * a frame than anything solid, whatever its turn, so a doorway the room came
 * up round showed through the walls from inside. So the room also shuts those
 * out, wherever it is in the view (`shutOut`, below).
 */
export const CHAMBER_ORDER = 10000;
/** After everything solid, the visitor's own things included: the last solid thing in a frame. */
const SHUT_ORDER = CHAMBER_ORDER + 1_000_000;

/**
 * What the crossing's card draws, and what the room's sign over the doors says with it: during Stop alone the card
 * has no address, and the sign has it.
 */
export interface CrossingRead extends CardRead {
  sign: { title: string; address: string; note: string };
}

export interface Chamber {
  group: THREE.Group;
  /** How far the doors are open: 0 shut, 1 open. */
  door: number;
  /** How much of the room is there: 0 nothing, 1 all of it. The walls rise from the floor. */
  presence: number;
  /**
   * What the sign over the doors says: where the door leads (the larger), its address, and a note. The address is
   * drawn whole, wrapped onto further lines where it is long.
   */
  say(lines: string[]): void;
  /** What the sign says now, as last given to `say`. */
  readonly saying: readonly string[];
  tick(t: number): void;
  dispose(): void;
}

/** The sign's sizes: its canvas, the room for words across it, and the sizes words are drawn at, the smallest still read across the room. */
export const SIGN = { w: 1024, h: 384, across: 944, pad: 22, title: [84, 72, 60], address: [52, 46, 40, 34, 30], note: 40 } as const;

/** One line on the sign: its words, size, weight and how strongly drawn, and the middle of its line from the top. */
export interface SignRow {
  text: string;
  px: number;
  bold: boolean;
  alpha: number;
  y: number;
}

/**
 * Lay the sign over the doors: where the door leads (`lines[0]`), its address (`lines[1]`) and a note (`lines[2]`).
 * Each is wrapped whole onto as many lines as it needs, never cut and never squeezed sideways; the largest sizes that
 * fit are taken, the address no smaller than SIGN.address's last. The note goes first where there is no room for it;
 * past that (a very long address), its lines come closer together, every one of them still there.
 */
export function laySign(measure: (text: string, font: string) => number, lines: readonly string[]): SignRow[] {
  const font = (px: number, bold = false) => `${bold ? "bold " : ""}${px}px system-ui, sans-serif`;
  const [title = "", address = "", note = ""] = lines;
  type Row = Omit<SignRow, "y">;
  const rowsOf = (text: string, px: number, bold: boolean, alpha: number): Row[] =>
    text ? wrapWhole(measure, text, font(px, bold), SIGN.across).map((t) => ({ text: t, px, bold, alpha })) : [];
  const room = SIGN.h - 2 * SIGN.pad;
  const tall = (rs: Row[]) => rs.reduce((h, r) => h + r.px * 1.18, 0);
  let rows: Row[] = [];
  search: for (const tp of SIGN.title) {
    const titleRows = rowsOf(title, tp, true, 1);
    for (const ap of SIGN.address) {
      const addressRows = rowsOf(address, ap, false, 0.82);
      const all = [...titleRows, ...addressRows, ...rowsOf(note, Math.max(SIGN.note, ap), false, 0.7)];
      if (tall(all) <= room) {
        rows = all;
        break search;
      }
      rows = [...titleRows, ...addressRows];
      if (tall(rows) <= room) break search;
    }
  }
  const step = Math.min(1.18, room / Math.max(1, rows.reduce((h, r) => h + r.px, 0)));
  let y = (SIGN.h - rows.reduce((h, r) => h + r.px * step, 0)) / 2;
  return rows.map((r) => {
    const at = y + (r.px * step) / 2;
    y += r.px * step;
    return { ...r, y: at };
  });
}

/** The sign over the doors, drawn as `laySign` lays it. */
function signTexture(lines: string[], color: string, amongStars = false): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN.w;
  canvas.height = SIGN.h;
  const g = canvas.getContext("2d")!;
  if (amongStars) crossingGround(g, canvas.width, canvas.height);
  else {
    g.fillStyle = "rgba(6,9,14,0.92)";
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const measure = (t: string, f: string) => {
    g.font = f;
    return g.measureText(t).width;
  };
  for (const r of laySign(measure, lines)) {
    g.font = `${r.bold ? "bold " : ""}${r.px}px system-ui, sans-serif`;
    g.globalAlpha = r.alpha;
    g.fillText(r.text, SIGN.w / 2, r.y);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The room itself, standing at its group's origin with its doors towards -Z. */
export function createChamber(accent: THREE.ColorRepresentation, opts: { textColor?: string } = {}): Chamber {
  const light = new THREE.Color(accent);
  const metal: Alloy = createAlloy(light, { gloss: 0.5, speed: 0.9 });
  const builder = () => {
    const b = new MeshBuilder().at();
    b.tone = new THREE.Color(0x141b24);
    b.light = light.clone();
    return b;
  };
  const reach = R + 0.06;
  const bay = 2 * reach * Math.tan(Math.PI / BAYS) + 0.02;

  // The floor: a disc with a ring let into it. It stays when the walls go, a moment longer.
  const floorShape = builder();
  floorShape.lathe([[R + 0.2, 0.012], [R * 0.78, 0.03], [R * 0.74, 0.03], [R * 0.7, 0.03], [0.34, 0.03], [0.3, 0.03], [0.0005, 0.03]], [0, 0, 0], 30, (row) => (row === 1 || row === 4 ? { glow: 0.85 } : { shade: 0.8 }));
  const floor = floorShape.build(metal);

  // The wall: flat panels in a ring, each with two lines of light that run its height.
  const wallShape = builder();
  for (let i = 1; i < BAYS; i++) {
    const a = (i * 2 * Math.PI) / BAYS; // 0 is the doorway, at -Z
    wallShape.at([Math.sin(a) * reach, 0, -Math.cos(a) * reach], -THREE.MathUtils.radToDeg(a));
    wallShape.box([bay, H, 0.12], [0, H / 2, 0], { bevel: 0.02, shade: i % 2 ? 1 : 0.86, panel: { margin: 0.12, depth: 0.02, faces: "z+ z-" } });
    for (const x of [-bay * 0.26, bay * 0.26]) for (const z of [0.062, -0.062]) wallShape.line([x, 0.3, z], [x, H - 0.3, z], 0.03, [0, 0, Math.sign(z)], { flow: i });
  }
  // The doorway's surround: two jambs, and a head with the sign on it.
  wallShape.at([0, 0, -reach]);
  for (const side of [-1, 1]) wallShape.box([(bay - DOOR_W) / 2, H, 0.16], [(side * (bay + DOOR_W)) / 4, H / 2, 0], { bevel: 0.02 });
  wallShape.box([DOOR_W, H - DOOR_H, 0.16], [0, DOOR_H + (H - DOOR_H) / 2, 0], { bevel: 0.02 });
  wallShape.line([-DOOR_W / 2, DOOR_H - 0.012, 0.082], [DOOR_W / 2, DOOR_H - 0.012, 0.082], 0.024, [0, 0, 1]);
  const walls = wallShape.build(metal);

  // The lid, seen from below: a ring of light in a dark cap.
  const lidShape = builder();
  lidShape.lathe([[0.0005, 0], [R * 0.5, 0], [R * 0.56, -0.05], [R * 0.62, 0], [R + 0.2, 0]], [0, 0, 0], 30, (row) => (row === 1 || row === 2 ? { glow: 0.9 } : { shade: 0.7 }));
  const lid = lidShape.build(metal);

  // Two leaves that draw back into the jambs. Each is made with its outer edge at its own origin.
  const leaves = [-1, 1].map((side) => {
    const b = builder();
    b.box([DOOR_W / 2, DOOR_H, 0.05], [(-side * DOOR_W) / 4, DOOR_H / 2, 0], { bevel: 0.012, panel: { margin: 0.07, depth: 0.012, glow: 0.35, faces: "z+ z-" } });
    b.line([(-side * DOOR_W) / 2 + side * 0.012, 0.1, 0.027], [(-side * DOOR_W) / 2 + side * 0.012, DOOR_H - 0.1, 0.027], 0.02, [0, 0, 1]);
    const leaf = b.build(metal);
    leaf.position.set((side * DOOR_W) / 2, 0, -reach);
    return leaf;
  });

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W * 0.94, DOOR_W * 0.94 * (384 / 1024)), new THREE.MeshBasicMaterial({ transparent: true }));
  sign.position.set(0, DOOR_H + (H - DOOR_H) / 2, -reach + 0.085);

  const rising = new THREE.Group(); // everything that comes up out of the floor
  rising.add(walls, ...leaves, sign);
  // Drawn after everything else, on a cleared depth (see CHAMBER_ORDER). This draws nothing itself: it is the
  // moment in the frame, just before the room's own parts, at which what was drawn before stops being in the way.
  const clear = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  clear.frustumCulled = false;
  clear.renderOrder = CHAMBER_ORDER;
  clear.onBeforeRender = (renderer) => renderer.clearDepth();
  for (const part of [floor, walls, lid, ...leaves]) part.renderOrder = CHAMBER_ORDER + 1;
  sign.renderOrder = CHAMBER_ORDER + 1.3;
  /**
   * Shutting out what a world draws see-through. Three more passes over the room's own shape, none of which
   * colours anything:
   *
   * 1. Last among the solid things, the room's whole outline in the view is marked as nearer than anything can
   *    be. Everything see-through a world then draws fails there: it is inside the walls or behind them, and
   *    either way isn't seen. Through the open doorway, which is no part of the outline, the world is as it was.
   * 2. and 3. Before the visitor's own see-through things (a panel they hold, their hands), the mark is taken off
   *    and the room's real depth put back, so those are in front of the walls and behind nothing.
   */
  const depthOnly = (depth: string, o: THREE.ShaderMaterialParameters) =>
    new THREE.ShaderMaterial({ vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: `void main() { gl_FragDepth = ${depth}; gl_FragColor = vec4(0.0); }`, colorWrite: false, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, side: THREE.DoubleSide, ...o });
  const nearest = depthOnly("0.0", {});
  const farthest = depthOnly("1.0", { transparent: true });
  const real = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
  const shutOut: THREE.Mesh[] = [];
  for (const part of [floor, walls, lid, ...leaves]) {
    for (const [material, order] of [[nearest, SHUT_ORDER], [farthest, CHAMBER_ORDER + 1.1], [real, CHAMBER_ORDER + 1.2]] as const) {
      // A child of the part it shadows: it rises, slides and hides with it.
      const pass = new THREE.Mesh(part.geometry, material);
      pass.renderOrder = order;
      pass.frustumCulled = false;
      part.add(pass);
      shutOut.push(pass);
    }
  }
  const group = new THREE.Group();
  group.add(clear, floor, rising, lid);

  let door = 0;
  let presence = 1;
  const apply = () => {
    const up = presence * presence * (3 - 2 * presence);
    rising.scale.y = Math.max(0.001, up);
    rising.visible = presence > 0.002;
    floor.scale.setScalar(Math.max(0.001, Math.min(1, presence * 1.6)));
    floor.visible = presence > 0.002;
    clear.visible = presence > 0.002;
    // The lid waits overhead and comes down as the walls reach it. It never passes through anyone.
    lid.position.y = H + (1 - up) * 3.5;
    lid.visible = presence > 0.5;
    const open = door * door * (3 - 2 * door);
    for (const leaf of leaves) leaf.scale.x = Math.max(0.02, 1 - open);
  };
  apply();

  let saying: readonly string[] = [];
  return {
    group,
    get door() {
      return door;
    },
    set door(v) {
      door = Math.min(1, Math.max(0, v));
      apply();
    },
    get presence() {
      return presence;
    },
    set presence(v) {
      presence = Math.min(1, Math.max(0, v));
      apply();
    },
    get saying() {
      return saying;
    },
    say(lines) {
      saying = [...lines];
      const material = sign.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.map = signTexture(lines, opts.textColor ?? "#eef5fb");
      material.needsUpdate = true;
    },
    tick(t) {
      metal.tick(t);
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of [floor, walls, lid, ...leaves, clear]) mesh.geometry.dispose();
      (clear.material as THREE.Material).dispose();
      for (const material of [nearest, farthest, real]) material.dispose();
      shutOut.length = 0;
      metal.dispose();
      sign.geometry.dispose();
      (sign.material as THREE.MeshBasicMaterial).map?.dispose();
      (sign.material as THREE.Material).dispose();
    },
  };
}

// ------------------------------------------------------------------ crossing

export interface CrossingOptions {
  /** Wormhole callers must draw through renderFrame, including while the world is not ready. */
  style?: "chamber" | "wormhole";
  /** False holds the streaks still. Left out, they move for as long as the crossing lasts, in a headset too, unless the
   *  visitor or their device asks for less motion: that always wins. */
  animated?: boolean;
  /** Restore a safe scene and dismiss, or offer recovery while the cover stays opaque. */
  onFailure?: (error: unknown) => void;
  scene: THREE.Scene;
  camera: THREE.Camera;
  accent: THREE.ColorRepresentation;
  textColor?: string;
  /** Whether things may move. Someone who asked for less motion gets the room without its rising and sinking. */
  motion?: () => boolean;
  /**
   * What is the visitor's own and stays in sight inside the room: their hands and controllers (the camera's
   * parent), a console. The room is drawn over everything else; these are drawn after it.
   */
  keep?: THREE.Object3D[];
  /** Show the visitor's controls for an explicit prompt during a hold, never just to warm a scene. */
  showControls?: () => boolean;
  /** What the button that leads home is called on the visitor's menu now (`HOME_ROW`), if there is one. The sign of a place that can't be opened names it. */
  homeRow?: () => string | undefined;
  /** The card's colours, as the visitor's menu is drawn (`controls.theme`). Left out, the kit's own. */
  look?: () => { accent: string; ink: string; glass: string; warn: string };
  /** The headset's session, for the thumbsticks that scroll the card while a ray rests on it. */
  session?: () => XRSession | null | undefined;
}

export interface ArriveOptions {
  /** Wormhole only. Every view of the destination has drawn once, still concealed. */
  onPrepared?: () => void;
  /** For scenes whose own readiness depends on drawing. Never releases the hold. */
  probeWhileHeld?: boolean;
  /** This world's name, for the sign. */
  title: string;
  /** This world's own address, for the line under it. */
  address?: string;
  /** Settles when the world is ready to be seen. The doors stay shut until then. */
  ready?: Promise<unknown>;
  /** Keep the doors shut while this is true: until the visitor has put the headset view back on, say. */
  hold?: () => boolean;
}

export type CrossingState = "none" | "arriving" | "opening" | "leaving" | "shut";

export interface Crossing {
  /** Reversible near-plane guard only. Cannot initiate a trip. */
  preview(decision: { cover: boolean; mix?: number; contact?: { side: number } }, surface?: DoorSurface): void;
  /** Immediate protection before starting work on a local swap or departure. */
  coverNow(): void;
  frameMode(): "world" | "cover" | "reveal";
  /** Draw once, last, for the whole frame. drawWorld must draw the scene synchronously. */
  renderFrame(renderer: THREE.WebGLRenderer, drawWorld: () => void): void;
  warm(renderer: THREE.WebGLRenderer): void;
  readonly state: CrossingState;
  /** Begin the visit inside the room. It opens when the world is ready, and then goes. */
  arrive(opts: ArriveOptions): void;
  /** Other words on the sign of an arrival that still waits: where they are, its address, a note. The doors stay as they are. */
  say(lines: string[]): void;
  /**
   * Bring the room up round the visitor, with where they are going over the
   * doors. Resolves when it is shut: leave then. The address shown is this
   * world's word for it; the visitor's Airlock shows the real one next.
   */
  leave(opts: { title: string; address?: string }): Promise<void>;
  /** May the visitor's head be here? While the room is shut round them, only inside it. */
  allows(x: number, z: number): boolean;
  /** Each frame. */
  update(t: number, dt: number): void;
  /**
   * The client's Airlock only (never a world's page): put the card up in the chamber, bringing the room up round the
   * visitor if it isn't, or redraw the card that is up, and wait for a press. A press answers it and leaves the card
   * up; a press with nothing waiting does nothing. At the countdown's end it answers "timeout" and does nothing more.
   */
  ask(card: CrossingCard): Promise<CrossingAnswer>;
  /** Redraw the card that is up in place: its lines, switches, choices, buttons or countdown. */
  update(part: Partial<CrossingCard>): void;
  /** Only a Stop button, while a known world goes straight through: resolves when it is pressed. */
  stop(label?: string): Promise<void>;
  /** Open one of the card's pages, or (null) go back to the card. */
  page(id: string | null): void;
  /**
   * Take the card down, and open the room round the visitor again, as on arriving: for Back, where they stay in this
   * world. Going on, don't: the card goes with the page.
   */
  dismiss(): void;
  /** Everything on the card as drawn, or null: for trials. */
  read(): CrossingRead | null;
  /** What this ray points at on the card ("card:<what>"), or null. Ask it before anything else: the card is in front. */
  pick(raycaster: THREE.Raycaster): string | null;
  /** What of the card can be pressed now, and where, while it is up (menu-aim.ts). */
  boards(): PressBoard[];
  /** Which card is up, and on which page (menu-aim.ts, `Aimable.onPage`): a pull begun on another presses nothing here. */
  readonly onPage: string;
  aim(hit: string | null): void;
  /** Press what `pick` said: true where it did something. */
  press(hit: string): boolean;
  /** Whether a ray rests on the card: its sticks scroll it, and don't walk or turn the visitor. */
  readonly holding: boolean;
  /**
   * Scroll the card by this many of its pixels (down is positive), where it is longer than it can show: a wheel turned
   * over it on a flat screen. False where there was nothing to scroll.
   */
  scrollBy(px: number): boolean;
  /**
   * A ray's trigger pressed on the card: from here until `dragEnd`, moving that ray up or down along the card drags
   * what scrolls with it (`dragMove` each frame). `hand` tells two rays apart. True where it began on the card.
   */
  dragStart(hand: number, raycaster: THREE.Raycaster): boolean;
  dragMove(hand: number, raycaster: THREE.Raycaster): void;
  /** The trigger let go: true where the ray dragged, so the release is no press. */
  dragEnd(hand: number): boolean;
  /** For tests: where the middle of something on the card is in the world ("button:go", "switch:mic"), or null. */
  whereIs(target: string): [number, number, number] | null;
  /**
   * For tests: the card's middle and size in metres, how far it stands from the visitor's eyes, and how far it is
   * scrolled of how far it can be (its pixels); null while down.
   */
  cardPlace(): { at: [number, number, number]; size: [number, number]; away: number; scroll: number; scrollsTo: number } | null;
  dispose(): void;
}

const RISE = 0.45; // seconds for the walls to come up
const OPEN = 0.9; // and for the doors to draw back
const SINK = 1.1;
const DWELL = 0.7; // the least a visitor stands in the shut room on arriving, so it is seen to open

export function createCrossing(o: CrossingOptions): Crossing {
  const tunnel = o.style === "wormhole" ? wormhole(o.scene, o.camera) : null;
  let guarded = false;
  let fieldStep = 0;
  let generation = 0;
  let prepared: (() => void) | undefined;
  let probeWhileHeld = false;
  let failure = false;
  /** What the sign of a failure calls the way home. */
  let homeNow: string | undefined;
  let sign: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  let words: string[] = [];
  /** How the sign was made: over a card that asks or stops, under the far end on a screen, or the headset's own. */
  let signFor: "card" | "screen" | "headset" | null = null;
  /** Where it stands and where their eyes were as it first came up, both in the rig's space, so it goes where the rig goes. */
  const signAt = new THREE.Matrix4();
  let signEye: THREE.Vector3 | null = null;
  /** The room held on arriving had its card up until now: this one takes its place at once. */
  let signNow = false;
  let chamber: Chamber | null = null;
  let state: CrossingState = "none";
  let since = 0; // seconds in this state
  let ready = true;
  let hold: (() => boolean) | undefined;
  let shut: (() => void) | null = null;
  const moves = () => (o.motion?.() ?? true) && (!tunnel || !prefersReducedMotion());
  /** The stars move from the door gone into to the one come out of, waiting or not (docs/backlog/hyperspace-never-stops.md). */
  const streaming = () => o.animated !== false && moves();
  const at = new THREE.Vector3();
  const facing = new THREE.Vector3();

  /** Stand the room round the visitor, with its doors the way they are looking. */
  const place = (): Chamber => {
    chamber?.dispose();
    const made = createChamber(o.accent, o.textColor ? { textColor: o.textColor } : {});
    o.camera.getWorldPosition(at);
    o.camera.getWorldDirection(facing);
    made.group.position.set(at.x, 0, at.z);
    made.group.rotation.y = Math.atan2(-facing.x, -facing.z);
    o.scene.add(made.group);
    chamber = made;
    return made;
  };
  // The visitor's own things are drawn after the room while it stands, and in their usual turn again when it goes.
  const usual = new Map<THREE.Object3D, number>();
  const keepInSight = (on: boolean) => {
    if (on) {
      for (const root of o.keep ?? []) {
        root.traverse((part) => {
          if (usual.has(part)) return;
          usual.set(part, part.renderOrder);
          part.renderOrder = CHAMBER_ORDER + 2 + part.renderOrder;
        });
      }
    } else {
      for (const [part, order] of usual) part.renderOrder = order;
      usual.clear();
    }
  };
  /** The arrival whose doors haven't opened yet, and what its sign says. Whoever leaves it and then stays is back at them. */
  let unopened: { to: ArriveOptions; words?: string[]; left?: boolean } | null = null;
  const enter = (next: CrossingState) => {
    // The doors of the arrival room open on the world: how long after the page began.
    if (state === "arriving" && (next === "opening" || next === "none")) {
      noteWorld("open", { step: "entrance", result: "ok", ms: performance.now() });
      unopened = null;
    }
    state = next;
    since = 0;
    if (!tunnel) keepInSight(next !== "none");
  };

  const dropSign = () => {
    sign?.material.map?.dispose();
    sign?.material.dispose();
    sign?.geometry.dispose();
    sign = null;
    words = [];
  };
  const protect = (next: "arriving" | "shut", lines: string[] = []) => {
    if (state === "none") signEye = null;
    signNow = false;
    if (!guarded && state === "none") tunnel?.orient();
    tunnel?.approach();
    generation++;
    guarded = false;
    prepared = undefined;
    probeWhileHeld = false;
    hold = undefined;
    ready = true;
    failure = false;
    dropSign();
    words = lines;
    enter(next);
  };
  const fail = (error: unknown) => {
    homeNow = o.homeRow?.();
    protect("shut", unableToOpen(homeNow));
    failure = true;
    noteWorld("open", { step: "entrance", result: "failed", ms: performance.now() });
    // Offer recovery only after installing the fallback. An error in the caller must not skip the clear.
    try { o.onFailure?.(error); } catch { /* remain covered, with the way back on the sign */ }
  };
  const frameMode = () => {
    if (!tunnel) return "world";
    if (guarded) return "cover";
    if (state === "opening") return "reveal";
    return state === "none" ? "world" : "cover";
  };

  // ---- The client's Airlock card (crossing-card.ts): a plane in front of the visitor, drawn on a canvas.
  const model = createCardModel();
  const now = () => performance.now();
  /** Canvas pixels to each of the card's CSS pixels, and metres to each. */
  const K = 2;
  const METRES = 0.8 / CARD.width;
  let cardMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  let cardUnread = () => {};
  let canvas: HTMLCanvasElement | null = null;
  let laid: CardLayout | null = null;
  let drawn = "";
  let hot: string | null = null;
  let aimed = false;
  let scroll = 0;
  const measurer = (): ((text: string, font: string) => number) => {
    const g = (canvas ??= document.createElement("canvas")).getContext("2d")!;
    return (text, font) => {
      g.font = font;
      return g.measureText(text).width;
    };
  };
  const countdownNow = () => model.read(now())?.countdown ?? null;
  /** The room up round the visitor for the card, as leaving brings it up, if it isn't already. */
  const roomForCard = (title: string, address: string) => {
    if (tunnel) {
      if (title || address) protect("shut", [title ? `To ${title}` : "", address, ""]);
      else if (state !== "shut") protect("shut");
      return;
    }
    // Already up round them: its sign says where this card's door leads (Stop alone leaves it as it was).
    if (chamber && state !== "none" && state !== "opening") {
      if (title || address) chamber.say([title ? `To ${title}` : "", address, ""]);
      return;
    }
    const c = place();
    c.door = 0;
    c.presence = moves() ? 0 : 1;
    c.say([title ? `To ${title}` : "", address, ""]);
    enter("leaving");
  };
  /** Stand the card in front of the visitor: in the room's own frame, at their eyes, an arm and a half off. */
  const standCard = () => {
    if (!cardMesh) {
      const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
      cardMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      cardMesh.name = "nswp-crossing-card";
      cardMesh.renderOrder = CHAMBER_ORDER + 1;
      o.scene.add(cardMesh);
      cardUnread = kitBoard(cardMesh);
    }
    o.camera.getWorldPosition(at);
    o.camera.getWorldDirection(facing);
    const turn = chamber ? chamber.group.rotation.y : Math.atan2(-facing.x, -facing.z);
    const ahead = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    const middle = chamber ? chamber.group.position : at;
    cardMesh.position.set(middle.x + ahead.x * CROSSING_HOLD.away, Math.max(0.9, at.y - 0.12), middle.z + ahead.z * CROSSING_HOLD.away);
    cardMesh.rotation.set(0, turn, 0);
    cardTurn = turn;
    following = false;
    cardMesh.visible = true;
    drawn = "";
  };
  let cardTurn = 0;
  let following = false;
  const onFloor = new THREE.Vector3();
  /** Where what carries their eyes was last frame, in the world: what moved it since is a control's, not their body's. */
  const rigWas = new THREE.Vector3();
  let rigKnown = false;
  let outside = false;
  /**
   * Movement made with a control (a stick, a walk to a pointed spot, a teleport, a page's movement that doesn't ask
   * `allows`) never takes the head out of the room while it stands round them with a card or Stop up: what carries
   * their eyes (the camera's parent) is moved back by as much as that move took the head past the line, and no more.
   * Their own body is never moved against: a step or a lean in a headset leaves the rig where it is, and the card
   * follows them, saying to step back in (the orchestrator's comfort point, 2026-12-09). Turning is theirs.
   */
  const keepInside = () => {
    const rig = o.camera.parent;
    if (!rig || rig === o.scene) return;
    const rigNow = rig.getWorldPosition(onFloor.clone());
    const moved = rigKnown ? rigNow.clone().sub(rigWas) : new THREE.Vector3();
    rigWas.copy(rigNow);
    rigKnown = true;
    outside = false;
    if (!chamber || !model.up) return;
    o.camera.getWorldPosition(at);
    const middle = chamber.group.position;
    const dx = at.x - middle.x;
    const dz = at.z - middle.z;
    const far = hypot(dx, dz);
    if (far <= CROSSING_HOLD.inside) return;
    // Where the head would be had the rig not moved this frame: its body's own place.
    const own = hypot(dx - moved.x, dz - moved.z);
    const most = Math.max(CROSSING_HOLD.inside, own);
    if (far > most + 1e-6 && (moved.x || moved.z)) {
      const back = (far - most) / far;
      onFloor.set(at.x - dx * back, at.y, at.z - dz * back);
      // The same step in the rig's own parent's frame (a world's scene, or anything under it).
      const parent = rig.parent;
      if (parent) {
        parent.updateWorldMatrix(true, false);
        const from = parent.worldToLocal(at.clone());
        const to = parent.worldToLocal(onFloor.clone());
        rig.position.add(to.sub(from));
      } else rig.position.add(onFloor.clone().sub(at));
      rig.updateMatrixWorld(true);
      rig.getWorldPosition(rigWas);
    }
    outside = Math.min(far, most) > CROSSING_HOLD.inside + 0.05;
  };
  // "Step back into the chamber", over the card, while their body is past the line.
  let backLine: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  const showBackLine = () => {
    if (!outside || !cardMesh?.visible) {
      if (backLine) backLine.visible = false;
      return;
    }
    if (!backLine) {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 80;
      const g = c.getContext("2d")!;
      const look = o.look?.() ?? { accent: String(o.accent), ink: o.textColor ?? "#eef5fb", glass: "#0a1018", warn: "#ff7566" };
      g.fillStyle = look.glass;
      g.beginPath();
      g.roundRect?.(0, 0, 640, 80, 22);
      g.fill();
      g.fillStyle = look.warn;
      g.font = "bold 40px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("Step back into the chamber", 320, 42, 600);
      const map = new THREE.CanvasTexture(c as HTMLCanvasElement);
      map.colorSpace = THREE.SRGBColorSpace;
      backLine = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.07), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
      backLine.name = "nswp-crossing-step-back";
      backLine.renderOrder = CHAMBER_ORDER + 3;
      o.scene.add(backLine);
    }
    const lift = (cardMesh.scale.y / 2) + 0.07;
    backLine.position.set(cardMesh.position.x, cardMesh.position.y + lift, cardMesh.position.z);
    backLine.rotation.copy(cardMesh.rotation);
    backLine.visible = true;
  };
  /** The card in front of them as they turn, gently: never left on a wall behind them. Still while a ray is on it. */
  const followHead = (dt: number) => {
    if (!cardMesh?.visible || !model.up) return;
    o.camera.getWorldPosition(at);
    o.camera.getWorldDirection(facing);
    if (hypot(facing.x, facing.z) < 1e-3) return; // looking straight up or down: no way round to follow
    const want = Math.atan2(-facing.x, -facing.z);
    let off = want - cardTurn;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (aimed || drags.size) following = false;
    else if (Math.abs(off) > CROSSING_HOLD.followPast) following = true;
    if (following) {
      const k = dt > 0 ? 1 - Math.exp(-CROSSING_HOLD.ease * dt) : 1;
      cardTurn += off * k;
      if (Math.abs(off) < 0.02) following = false;
    }
    const ahead = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), cardTurn);
    const k = dt > 0 ? 1 - Math.exp(-CROSSING_HOLD.ease * dt) : 1;
    const x = at.x + ahead.x * CROSSING_HOLD.away;
    const z = at.z + ahead.z * CROSSING_HOLD.away;
    cardMesh.position.x += (x - cardMesh.position.x) * (aimed || drags.size ? 0 : k);
    cardMesh.position.z += (z - cardMesh.position.z) * (aimed || drags.size ? 0 : k);
    cardMesh.rotation.set(0, cardTurn, 0);
  };
  /** Draw the card again where anything on it changed. */
  const paintCard = () => {
    if (!cardMesh) return;
    if (!model.up) {
      cardMesh.visible = false;
      return;
    }
    const countdown = countdownNow();
    laid = layCard(model, countdown, measurer());
    scroll = Math.max(0, Math.min(scroll, laid.content - laid.view.h));
    const key = `${model.version}|${hot}|${Math.round(scroll)}|${countdown}`;
    if (key === drawn) return;
    drawn = key;
    const c = (canvas ??= document.createElement("canvas"));
    c.width = Math.ceil(laid.width * K);
    c.height = Math.max(1, Math.ceil(laid.height * K));
    const look = o.look?.() ?? { accent: String(o.accent), ink: o.textColor ?? "#eef5fb", glass: "#0a1018", warn: "#ff7566" };
    drawCard(c.getContext("2d")!, laid, { scale: K, ...look, accent: typeof look.accent === "string" && look.accent.startsWith("#") ? look.accent : "#ffb65c", hot, scroll });
    const material = cardMesh.material;
    material.map?.dispose();
    material.map = new THREE.CanvasTexture(c);
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.needsUpdate = true;
    cardMesh.scale.set(laid.width * METRES, laid.height * METRES, 1);
  };
  const stickScroll = (dt: number) => {
    if (!aimed || !laid || laid.content <= laid.view.h) return;
    let y = 0;
    const session = o.session?.();
    for (const source of session?.inputSources ?? []) {
      const axes = heardPad(session, source)?.axes ?? [];
      const v = axes[3] ?? axes[1] ?? 0;
      if (Math.abs(v) > Math.abs(y)) y = v;
    }
    if (Math.abs(y) < 0.2) return;
    scroll += y * dt * 700;
  };
  const ray = new THREE.Raycaster();
  /** Where a ray meets the card, in its pixels from its top, or null off it. */
  const cardY = (raycaster: THREE.Raycaster): number | null => {
    if (!cardMesh?.visible || !laid) return null;
    ray.ray.copy(raycaster.ray);
    const hit = ray.intersectObject(cardMesh, false)[0];
    return hit?.uv ? (1 - hit.uv.y) * laid.height : null;
  };
  const scrolls = () => !!laid && laid.content > laid.view.h;
  /** A drag moves what scrolls only once it has gone this far: less is a press held a little unsteadily. */
  const DRAG_PX = 8;
  const drags = new Map<number, { from: number; scroll: number; moved: boolean }>();

  /** The sign's own place: under the stars' far end, from where their eyes were as it first came up. */
  const standSign = (renderer: THREE.WebGLRenderer, away: number, below: number) => {
    const rig = o.camera.parent;
    const inRig = signAt.identity();
    if (rig) inRig.copy(rig.matrixWorld).invert();
    if (!signEye) signEye = eyesAt(renderer, o.camera, new THREE.Vector3()).applyMatrix4(inRig);
    // Gone through a door sideways or backwards, the far end is out of sight: then it stands where they look.
    o.camera.getWorldDirection(facing).transformDirection(inRig).setY(0);
    if (facing.lengthSq() < 1e-6 || facing.normalize().dot(tunnel!.far) > 0.5) facing.copy(tunnel!.far);
    signAt.makeRotationY(Math.atan2(-facing.x, -facing.z)).setPosition(signEye.x + facing.x * away, signEye.y - below, signEye.z + facing.z * away);
  };
  // Stop carries no address of its own. Keep the full sign above it even as the visitor turns.
  const shownSign = (renderer: THREE.WebGLRenderer) => {
    const headset = renderer.xr.isPresenting;
    if (typeof document === "undefined" || !words.length || (model.up ? model.stopLabel === null : !failure && !signNow && since < 0.35)) return null;
    const kind = model.up ? "card" : headset ? "headset" : "screen";
    if (sign && signFor !== kind) {
      if ((signFor === "headset") !== headset) signEye = null;
      const kept = words;
      dropSign();
      words = kept;
    }
    if (!sign) {
      signFor = kind;
      const ink = o.textColor ?? "#eef5fb";
      const own = kind === "headset" ? drawCrossingSign(words, ink) : null;
      const map = own ? new THREE.CanvasTexture(own.canvas) : signTexture(words, ink, true);
      map.colorSpace = THREE.SRGBColorSpace;
      const [wide, tall] = own ? [CROSSING_SIGN.wide, own.tall] : [1.04, 0.39];
      sign = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
      sign.name = "nswp-crossing-address";
      sign.renderOrder = CHAMBER_ORDER;
      if (own) standSign(renderer, CROSSING_SIGN.away, CROSSING_SIGN.below + tall / 2);
      else if (kind === "screen") standSign(renderer, 1.6, (1.6 * CROSSING_SIGN.below) / CROSSING_SIGN.away + tall / 2);
    }
    if (kind === "card" && cardMesh) {
      sign.position.copy(cardMesh.position);
      sign.rotation.copy(cardMesh.rotation);
      sign.position.y += cardMesh.scale.y * 0.5 + 0.235;
    } else {
      sign.matrix.copy(signAt);
      if (o.camera.parent) sign.matrix.premultiply(o.camera.parent.matrixWorld);
      sign.matrix.decompose(sign.position, sign.quaternion, sign.scale);
    }
    return sign;
  };

  const made: Crossing = {
    frameMode,
    warm(renderer) { tunnel?.warm(renderer); },
    preview(decision, surface) {
      if (!tunnel) return;
      const approach = state === "none" && !decision.cover && (decision.mix ?? 0) > .56;
      const side = decision.contact?.side ?? 1;
      tunnel.approach(approach ? surface : undefined, side, decision.mix);
      if (state === "none" && (approach || (decision.cover && (!guarded || surface)))) tunnel.orient(surface, side);
      guarded = decision.cover;
    },
    coverNow() {
      if (tunnel) protect("shut");
    },
    renderFrame(renderer, drawWorld) {
      const mode = frameMode();
      if (failure && homeNow !== o.homeRow?.()) {
        homeNow = o.homeRow?.();
        dropSign();
        words = unableToOpen(homeNow);
      }
      if (!tunnel) return drawWorld();
      if (mode === "world") return tunnel.world(renderer, drawWorld, streaming(), fieldStep);
      const id = generation;
      let tested = false;
      try {
        if (mode === "reveal") drawWorld();
        else if (state === "arriving" && ready && !guarded) {
          const held = hold?.() ?? false;
          if (!held || probeWhileHeld) tested = tunnel.probe(renderer, drawWorld) && !held;
        }
      } catch (error) {
        if (id === generation) fail(error);
      }
      // Even the first successful probe is fully covered. Reveal starts with the next view set.
      const opening = mode === "reveal" && id === generation ? Math.min(1, since / OPEN) : 0;
      if (state === "arriving" && tunnel.goOn(renderer)) [signNow, signEye] = [true, null];
      tunnel.draw(renderer, opening, streaming(), fieldStep, mode === "cover" ? shownSign(renderer) : null, model.up ? cardMesh : null,
        mode === "cover" && (model.up || failure || o.showControls?.()) ? o.keep : undefined);
      if (tested && id === generation) {
        try {
          prepared?.();
          if (id === generation) {
            prepared = undefined;
            dropSign();
            enter(moves() ? "opening" : "none");
          }
        } catch (error) {
          fail(error);
        }
      }
    },
    get state() {
      return state;
    },
    arrive(a) {
      unopened = { to: a };
      if (tunnel) {
        protect("arriving", [a.title, a.address ?? "", "Arriving…"]);
        const id = generation;
        prepared = a.onPrepared;
        probeWhileHeld = !!a.probeWhileHeld;
        hold = a.hold;
        ready = !a.ready;
        void a.ready?.then(
          () => { if (id === generation) ready = true; },
          (error) => { if (id === generation) fail(error); },
        );
        return;
      }
      const c = place();
      c.presence = 1;
      c.door = 0;
      c.say([a.title, a.address ?? "", "The doors open when it's ready"]);
      ready = !a.ready;
      void a.ready?.then(
        () => (ready = true),
        () => (ready = true),
      );
      hold = a.hold;
      enter("arriving");
    },
    say(lines) {
      if (state !== "arriving") return;
      if (unopened) unopened.words = lines;
      if (!tunnel) return chamber?.say(lines);
      dropSign();
      words = lines;
    },
    leave(l) {
      if (unopened) unopened.left = true;
      if (tunnel) {
        protect("shut", [`To ${l.title}`, l.address ?? "", "Your Airlock checks the address next"]);
        return Promise.resolve();
      }
      const c = place();
      c.door = 0;
      c.presence = moves() ? 0 : 1;
      c.say([`To ${l.title}`, l.address ?? "", "Your Airlock checks the address next"]);
      enter("leaving");
      return new Promise<void>((resolve) => {
        shut = resolve;
        // Never keep anyone waiting on a drawing: if frames stop coming, they still leave.
        setTimeout(resolve, 1500);
      });
    },
    allows(x, z) {
      if (tunnel) return state === "none" || state === "opening";
      // Up round them, or a card or Stop up in it: only inside.
      if (!chamber || (state === "none" || (state === "opening" && !model.up))) return true;
      return hypot(x - chamber.group.position.x, z - chamber.group.position.z) <= CROSSING_HOLD.inside;
    },
    update(tOrPart: number | Partial<CrossingCard>, dtIn?: number) {
      if (typeof tOrPart !== "number") {
        model.update(tOrPart, now());
        return void paintCard();
      }
      const t = tOrPart;
      const dt = dtIn ?? 0;
      model.tick(now());
      stickScroll(dt);
      paintCard();
      if (!tunnel) keepInside();
      followHead(dt);
      showBackLine();
      if (tunnel) {
        fieldStep = dt;
        if (state !== "none") since += Math.max(0, dt);
        if (state === "opening" && (!moves() || since >= OPEN)) enter("none");
        return;
      }
      if (!chamber || state === "none") return;
      since += dt;
      chamber.tick(t);
      if (state === "leaving") {
        chamber.presence = moves() ? Math.min(1, since / RISE) : 1;
        if (since >= (moves() ? RISE + 0.2 : 0.2)) {
          enter("shut");
          shut?.();
          shut = null;
        }
      } else if (state === "arriving") {
        if (ready && since >= DWELL && !hold?.()) enter("opening");
      } else if (state === "opening") {
        if (!moves()) {
          chamber.dispose();
          chamber = null;
          return void enter("none");
        }
        chamber.door = Math.min(1, since / OPEN);
        // Once the doors are back, the room sinks away and leaves the visitor standing in the world.
        const sinking = (since - OPEN - 0.25) / SINK;
        if (sinking > 0) chamber.presence = 1 - Math.min(1, sinking);
        if (sinking >= 1) {
          chamber.dispose();
          chamber = null;
          enter("none");
        }
      }
    },
    ask(card) {
      roomForCard(card.title, card.address);
      const asked = model.ask(card, now());
      if (!cardMesh?.visible) {
        scroll = 0;
        standCard();
      }
      paintCard();
      return asked;
    },
    stop(label) {
      roomForCard("", "");
      const stopped = model.stop(label, now());
      scroll = 0;
      standCard();
      paintCard();
      return stopped;
    },
    page(id) {
      model.openPage(id);
      scroll = 0;
      paintCard();
    },
    dismiss() {
      model.dismiss();
      hot = null;
      aimed = false;
      paintCard();
      const back = unopened;
      unopened = null;
      if (back?.left) {
        made.arrive(back.to);
        if (back.words) made.say(back.words);
        return;
      }
      if (tunnel && state !== "none") {
        protect("arriving");
        return;
      }
      if (chamber && (state === "leaving" || state === "shut")) {
        ready = true;
        hold = undefined;
        enter("opening");
      }
    },
    read() {
      const r = model.read(now());
      if (!r) return null;
      const [title = "", address = "", note = ""] = tunnel ? words : chamber && state !== "none" ? chamber.saying : [];
      return { ...r, sign: { title, address, note } };
    },
    pick(raycaster) {
      if (!cardMesh?.visible || !laid || !model.up) return null;
      ray.ray.copy(raycaster.ray);
      const hit = ray.intersectObject(cardMesh, false)[0];
      if (!hit?.uv) return null;
      const target = cardAt(laid, hit.uv.x * laid.width, (1 - hit.uv.y) * laid.height, scroll);
      if (target) noteHit(raycaster, hit);
      return target ? `card:${target}` : null;
    },
    boards: () => (cardMesh?.visible && laid && model.up ? [{ surface: cardMesh, width: laid.width, height: laid.height, boxes: cardPresses(laid, scroll).map((b) => ({ ...b, id: `card:${b.id}` })), menu: true }] : []),
    get onPage() {
      return model.onPage;
    },
    aim(hit) {
      aimed = !!hit;
      const next = hit && hit !== "card:pane" ? hit.slice(5) : null;
      if (next !== hot) {
        hot = next;
        paintCard();
      }
    },
    press(hit) {
      if (!hit.startsWith("card:") || hit === "card:pane") return false;
      const target = hit.slice(5);
      const did = model.press(target, now());
      if (did && (target === "back" || target.startsWith("page:"))) scroll = 0;
      paintCard();
      return did;
    },
    get holding() {
      return aimed;
    },
    scrollBy(px) {
      if (!model.up || !scrolls()) return false;
      scroll += px;
      paintCard();
      return true;
    },
    dragStart(hand, raycaster) {
      const y = cardY(raycaster);
      if (y === null) return false;
      drags.set(hand, { from: y, scroll, moved: false });
      return true;
    },
    dragMove(hand, raycaster) {
      const d = drags.get(hand);
      if (!d || !scrolls()) return;
      const y = cardY(raycaster);
      if (y === null) return;
      if (!d.moved && Math.abs(y - d.from) < DRAG_PX) return;
      d.moved = true;
      scroll = d.scroll + (d.from - y);
      paintCard();
    },
    dragEnd(hand) {
      const d = drags.get(hand);
      drags.delete(hand);
      return !!d?.moved;
    },
    cardPlace() {
      if (!cardMesh?.visible) return null;
      cardMesh.updateWorldMatrix(true, false);
      const middle = cardMesh.getWorldPosition(new THREE.Vector3());
      const size = new THREE.Vector3();
      cardMesh.getWorldScale(size);
      o.camera.getWorldPosition(at);
      const r = (n: number) => Math.round(n * 1000) / 1000;
      return { at: middle.toArray().map(r) as [number, number, number], size: [r(size.x), r(size.y)], away: r(middle.distanceTo(at)), scroll: Math.round(scroll), scrollsTo: laid ? Math.max(0, Math.round(laid.content - laid.view.h)) : 0 };
    },
    whereIs(target) {
      const b = laid?.boxes.find((x) => x.id === target);
      if (!b || !cardMesh?.visible || !laid) return null;
      const y = b.scrolls ? b.y - scroll : b.y;
      const local = new THREE.Vector3((b.x + b.w / 2) / laid.width - 0.5, 0.5 - (y + b.h / 2) / laid.height, 0);
      cardMesh.updateWorldMatrix(true, false);
      return cardMesh.localToWorld(local).toArray().map((n) => Math.round(n * 1000) / 1000) as [number, number, number];
    },
    dispose() {
      unfront();
      generation++;
      dropSign();
      tunnel?.dispose();
      chamber?.dispose();
      chamber = null;
      state = "none";
      keepInSight(false);
      model.dismiss();
      cardMesh?.material.map?.dispose();
      cardMesh?.material.dispose();
      cardMesh?.geometry.dispose();
      cardMesh?.removeFromParent();
      cardUnread();
      cardMesh = null;
      backLine?.material.map?.dispose();
      backLine?.material.dispose();
      backLine?.geometry.dispose();
      backLine?.removeFromParent();
      backLine = null;
    },
  };
  const unfront = kitFront(made);
  return made;
}
