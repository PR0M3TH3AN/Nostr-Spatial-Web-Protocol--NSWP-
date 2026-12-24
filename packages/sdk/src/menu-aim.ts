/**
 * Pointing at the kit's menus in a headset, the whole of it, for any page (docs/backlog/what-you-can-touch.md): which
 * button a hand means, what is lit, and the short line and dot that say so. The owner, 2026-12-23: "I still can't see a
 * consistent context aware pointer. Some menus I still need to hunt around for buttons."
 *
 * - **On a button:** it is lit, the dot on it is large, and the hand feels one light tick as it arrives.
 * - **On an empty place of a menu:** the dot is small and quiet. A press just beside a button (`MENU_AIM.beside`) is that
 *   button's: the nearest one, and none where two are as near. Never one that leaves, deletes or pays (`carefulRow`):
 *   those are pressed on themselves.
 * - **Near an open menu** (`MENU_AIM.near` round its edge): a faint line, and the dot on the edge nearest to where the
 *   hand points, so it always shows which way to go. With no menu, keyboard or card open there is none of this.
 * - **With both hands up,** the one on something to press has it, whichever that is: a hand that hangs, and points at the
 *   floor, never keeps the other from being asked. With both on something, it stays with the hand that has it until the
 *   other presses, or is clearly moved there (`MENU_AIM.takes`): a hand's own sway is no such move.
 *
 * Every menu of the kit says where its pressable things are (`boards()`), and nothing else here knows any of them, so a
 * new one is a new `boards()` and no page changes. A page does this each frame in a headset, and the same `pick` where a
 * trigger is let go, so what was lit is what is pressed:
 *
 *   const menus = createMenuAim(scene, { console: xrConsole, panels, crossing, tick: (hand) => input.pulse(hand, ...MENU_AIM.tick) });
 *   const seen = menus.update(dt, camera, hands, { ray, world });   // hands: the lead first (`createLeadHand`)
 *   const on = menus.pick(raycaster); if (on) menus.press(on);      // on `select`, before anything of the world's
 */
import * as THREE from "three";
import type { PressBoard, PressBox } from "./press-boxes.js";
import { createPressPointer, lastHit, type PressPointer, type RayHit } from "./press-pointer.js";

export const MENU_AIM = {
  /** Degrees off a menu's edge within which the way to it shows, and over how many of them it fades in. */
  near: 15,
  fadesOver: 5,
  /** Degrees beside a button within which a press is still that button's; two whose distances differ by less than `tie` are as near. */
  beside: 1.5,
  tie: 0.2,
  /** The tick as a hand arrives on a button: how strong, and for how many milliseconds; and the least time between two. */
  tick: [0.18, 12],
  apartMs: 50,
  /**
   * How far a hand moves of itself, and within how many seconds, to take the line from one that is on a button: more than
   * a hanging hand sways (3 degrees to either side, a few centimetres). A move counts until it is this long ago, and only
   * if the hand that has the line didn't move after it.
   */
  takes: { degrees: 8, metres: 0.1, withinS: 0.5 },
  /** How long a hand keeps the line on an empty place between two buttons, with the other on one. */
  keepsS: 0.4,
} as const;

/** Scratch, so nothing is made anew each frame. */
const aimS = {
  origin: new THREE.Vector3(),
  toward: new THREE.Vector3(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  side: new THREE.Vector3(),
  at: new THREE.Vector3(),
  edge: new THREE.Vector3(),
  middle: new THREE.Vector3(),
  back: new THREE.Matrix4(),
  ray: new THREE.Ray(),
};
type AimRect = { x: number; y: number; w: number; h: number };
const aimAreas = (b: PressBoard): readonly AimRect[] => b.areas ?? [{ x: 0, y: 0, w: b.width, h: b.height }];

/** A point of the board, in its units, in the room. */
export function boardPoint(b: PressBoard, x: number, y: number, into: THREE.Vector3): THREE.Vector3 {
  const g = b.surface.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  return into.set(min.x + (x / b.width) * (max.x - min.x), max.y - (y / b.height) * (max.y - min.y), 0).applyMatrix4(b.surface.matrixWorld);
}

/** Whether a ray meets the board where it takes one. */
function boardMet(b: PressBoard, ray: THREE.Ray): boolean {
  const g = b.surface.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const { origin: o, direction: d } = aimS.ray.copy(ray).applyMatrix4(aimS.back.copy(b.surface.matrixWorld).invert());
  const t = Math.abs(d.z) < 1e-9 ? -1 : -o.z / d.z;
  if (!(t > 0)) return false;
  const x = ((o.x + d.x * t - min.x) / (max.x - min.x)) * b.width;
  const y = ((max.y - o.y - d.y * t) / (max.y - min.y)) * b.height;
  return aimAreas(b).some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

/**
 * How far outside a rectangle of the board a ray points, in degrees, and the point of its edge that is nearest as the
 * hand sees it (into `into`). Along each side the angle has one least place, found outright: nothing is searched for.
 */
export function offEdge(b: PressBoard, r: AimRect, ray: THREE.Ray, into: THREE.Vector3): number {
  const { origin, toward, a, b: next, side, at } = aimS;
  origin.copy(ray.origin);
  toward.copy(ray.direction).normalize();
  let most = -2;
  for (let i = 0; i < 4; i++) {
    // Round the corners: top left, top right, bottom right, bottom left.
    const corner = (n: number, v: THREE.Vector3) => boardPoint(b, r.x + (n === 1 || n === 2 ? r.w : 0), r.y + (n === 2 || n === 3 ? r.h : 0), v);
    corner(i, a);
    side.copy(corner((i + 1) % 4, next)).sub(a);
    a.sub(origin);
    const [A, B, C, D, E] = [a.dot(toward), side.dot(toward), a.lengthSq(), a.dot(side), side.lengthSq()];
    const under = B * D - A * E;
    const flat = Math.abs(under) < 1e-12 ? 0 : (A * D - B * C) / under;
    for (const t of [0, Math.min(1, Math.max(0, flat)), 1]) {
      at.copy(a).addScaledVector(side, t);
      const far = at.length();
      const cos = far > 1e-9 ? at.dot(toward) / far : 1;
      if (cos <= most) continue;
      most = cos;
      into.copy(at).add(origin);
    }
  }
  return THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, most))));
}

/**
 * The button meant by a ray that is on none, by pointing just beside it: the nearest within `MENU_AIM.beside`, on the
 * board the ray is on where it is on one. Null where two are as near, and where the nearest is a careful one. A point
 * just inside it goes into `into`.
 */
export function besideButton(boards: readonly PressBoard[], ray: THREE.Ray, into: THREE.Vector3): PressBox | null {
  const on = boards.find((b) => boardMet(b, ray));
  let least = Infinity;
  let next = Infinity;
  let of: PressBoard | null = null;
  let found: PressBox | null = null;
  for (const b of on ? [on] : boards) {
    // Far off the whole of it, nothing on it is near.
    if (b !== on && Math.min(...aimAreas(b).map((r) => offEdge(b, r, ray, aimS.edge))) > MENU_AIM.beside) continue;
    for (const box of b.boxes) {
      const off = offEdge(b, box, ray, aimS.edge);
      const same = found?.id === box.id; // one thing in two pieces is no rival of itself
      if (off < least) {
        if (!same) next = least;
        [least, of, found] = [off, b, box];
      } else if (off < next && !same) next = off;
    }
  }
  if (!of || !found || found.careful || found.off || least > MENU_AIM.beside || next - least < MENU_AIM.tie) return null;
  offEdge(of, found, ray, into);
  into.lerp(boardPoint(of, found.x + found.w / 2, found.y + found.h / 2, aimS.middle), 0.04);
  return found;
}

/** What a hand is on, of the kit's: which of them, what its own `pick` says, and whether a press there does something. */
export interface MenuOn {
  of: "card" | "menu" | "panel" | "own";
  id: string;
  /** For a panel of the page's own: which. */
  own?: Aimable;
  button: boolean;
}

/** Anything of the kit's that a ray points at: each says what it is on, lights it, takes its press, and lists its things. */
export interface Aimable {
  pick(raycaster: THREE.Raycaster): string | null;
  aim(hit: string | null): void;
  press(hit: string): unknown;
  boards(): PressBoard[];
  /** Told each frame a hand points beside a menu that is up, and is shown the way to it. */
  pointedBeside?(raycaster: THREE.Raycaster): void;
}

/** What a page hands over: whichever of these it has. The front one is asked first: the card, the keyboard, the menu, the panels. */
export interface AimedMenus {
  /** The crossing's card (chamber.ts). While it is up it is the only one. */
  crossing?: Aimable;
  /** The console, on the arm or in front (console.ts). */
  console?: Aimable;
  /** The panels, with their keyboard and library (panels.ts). */
  panels?: Aimable & { keyboard: { pick(raycaster: THREE.Raycaster): string | null } };
  /** Panels of the page's own that are up: a palette, a cockpit's dash. Before the kit's hanging panels, behind its menu. */
  own?: () => readonly Aimable[];
  /** True while only the keyboard may be pointed at (one docked over a menu being typed into). */
  typing?: () => boolean;
  /** The light tick as a hand arrives on a button: `(hand) => input.pulse(hand, ...MENU_AIM.tick)`. */
  tick?: (hand: number) => void;
}

export interface AimingHand {
  hand: number;
  side?: XRHandedness | "";
  /** Its trigger is down. */
  down: boolean;
}

export interface MenuAimFrame {
  /** Point a raycaster where this hand points, and hand it over. */
  ray(hand: number): THREE.Raycaster;
  /**
   * What this hand is on in the world, asked only where it is on nothing of the kit's; null for nothing. With `hit`, the
   * line and dot show there (`pointsTo` is the kit's rule for when); without, the hand is only taken as the one that
   * points. `what: "floor"` is the least of all: that is where a hand points that hangs, so anything else comes before it.
   * Both hands may be asked in one frame, so act on the answer of the one that has it (`MenuSeen.hand`) afterwards.
   */
  world?(hand: number): { hit?: RayHit | null; what: string } | null;
  /** Whether the line and dot may show from this hand now: false for one with a guide or a mark of its own. */
  shows?(hand: number, on: MenuOn | null): boolean;
}

export interface MenuSeen {
  /** The hand that has it: whose target is lit, or null. */
  hand: number | null;
  /** What of the kit's it is on. */
  on: MenuOn | null;
  /** What of the world's, as `world` said it. */
  what: string | null;
  /** What the line and dot say: on a button, on an empty place, or the way to a menu near by. Null: they aren't there. */
  says: "button" | "empty" | "near" | null;
}

export interface MenuAim {
  readonly pointer: PressPointer;
  /** What this ray is on of the kit's, or the button just beside it. The ray is left as it was. */
  pick(raycaster: THREE.Raycaster): MenuOn | null;
  press(on: MenuOn): void;
  /** Each frame in a headset: lights what is pointed at, ticks, and draws the line and dot. `hands`: the lead first, which has it where both are on the floor or on nothing. */
  update(dt: number, camera: THREE.Camera, hands: readonly AimingHand[], frame: MenuAimFrame): MenuSeen;
  /** Everything of the kit's that can be pressed now, the front one first. */
  boards(): PressBoard[];
  /** Out of the headset: nothing is drawn. */
  hide(): void;
  dispose(): void;
}

/** What one hand is on this frame, and how much that is worth: 3 a thing to press, 2 a menu's empty place or a thing without a mark, 1 the floor, 0 nothing. */
interface HandFound {
  hand: AimingHand;
  worth: 0 | 1 | 2 | 3;
  on: MenuOn | null;
  what: string | null;
  says: "button" | "empty" | null;
  from: THREE.Vector3;
  hit: RayHit;
}

/**
 * Which hands have clearly moved of themselves just now (`MENU_AIM.takes`), as the body holds them: walked or turned with
 * a stick, both hands move in the room and neither has moved.
 */
function handMoves() {
  const EVERY = 0.1;
  const kept = Math.ceil(MENU_AIM.takes.withinS / EVERY);
  type Pose = { at: THREE.Vector3; toward: THREE.Vector3; t: number };
  const hands = new Map<number, { poses: Pose[]; next: number; seen: number; moved: number }>();
  const back = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const turn = Math.cos(THREE.MathUtils.degToRad(MENU_AIM.takes.degrees));
  return {
    frame(camera: THREE.Camera) {
      if (camera.parent) back.copy(camera.parent.matrixWorld).invert();
      else back.identity();
    },
    note(hand: number, ray: THREE.Ray, now: number) {
      at.copy(ray.origin).applyMatrix4(back);
      toward.copy(ray.direction).transformDirection(back);
      let h = hands.get(hand);
      // New, or out of sight for a while: it comes in from somewhere else, so it was moved.
      if (!h || now - h.seen > MENU_AIM.takes.withinS) hands.set(hand, (h = { poses: Array.from({ length: kept }, () => ({ at: at.clone(), toward: toward.clone(), t: now })), next: 0, seen: now, moved: now }));
      h.seen = now;
      for (const p of h.poses) {
        // It has moved since then, so no earlier than that: the latest such moment is when it moved.
        if (p.t > h.moved && (p.at.distanceTo(at) > MENU_AIM.takes.metres || p.toward.dot(toward) < turn)) h.moved = p.t;
      }
      const last = h.poses[(h.next + kept - 1) % kept]!;
      if (now - last.t >= EVERY) {
        const p = h.poses[h.next]!;
        p.at.copy(at), p.toward.copy(toward), (p.t = now);
        h.next = (h.next + 1) % kept;
      }
    },
    /** Whether `hand` was moved just now, and after `than` was: of two that move, the later one is meant. */
    later(hand: number, than: number, now: number) {
      const moved = hands.get(hand)?.moved ?? -Infinity;
      return now - moved <= MENU_AIM.takes.withinS && moved - (hands.get(than)?.moved ?? -Infinity) > EVERY * 1.5;
    },
  };
}

export function createMenuAim(parent: THREE.Object3D, o: AimedMenus): MenuAim {
  const pointer = createPressPointer(parent);
  const meant = new THREE.Vector3();
  const was = new THREE.Vector3();
  const from = new THREE.Vector3();
  const along = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const met: RayHit = { point: new THREE.Vector3(), facing: new THREE.Vector3() };
  let felt = "";
  let sinceTick = Infinity;
  let clock = 0;
  const moves = handMoves();
  /** The hand that has the line, and when it was last on something to press. */
  let holder: number | null = null;
  let holderOnAt = -Infinity;
  const wasDown = new Set<number>();
  const places: HandFound[] = [];

  const boards = (): PressBoard[] => {
    const card = o.crossing?.boards() ?? [];
    if (card.length) return card;
    const panels = o.panels?.boards() ?? [];
    // The keyboard's come first of the panels', and is before the menu; what hangs is behind it.
    const keys = panels.filter((b) => b.boxes[0]?.id.startsWith("kb:"));
    return o.typing?.() ? keys : [...keys, ...(o.console?.boards() ?? []), ...(o.own?.() ?? []).flatMap((k) => k.boards()), ...panels.filter((b) => !keys.includes(b))];
  };
  const ask = (raycaster: THREE.Raycaster): Omit<MenuOn, "button"> | null => {
    const card = o.crossing?.pick(raycaster);
    if (card) return { of: "card", id: card };
    const key = o.panels?.keyboard.pick(raycaster);
    if (key) return { of: "panel", id: key };
    if (o.typing?.()) return null;
    const row = o.console?.pick(raycaster);
    if (row) return { of: "menu", id: row };
    for (const own of o.own?.() ?? []) {
      const id = own.pick(raycaster);
      if (id) return { of: "own", id, own };
    }
    const panel = o.panels?.pick(raycaster);
    return panel ? { of: "panel", id: panel } : null;
  };
  const pick = (raycaster: THREE.Raycaster): MenuOn | null => {
    const up = boards();
    if (!up.length) {
      // A panel that is only looked at still stops the ray.
      const on = ask(raycaster);
      return on && { ...on, button: false };
    }
    const boxOf = (on: Omit<MenuOn, "button"> | null) => (on ? up.flatMap((b) => b.boxes).find((b) => b.id === on.id) : undefined);
    const on = ask(raycaster);
    const box = boxOf(on);
    if (on && box) return { ...on, button: !box.off };
    // Off all of the kit's, only a menu that is up reaches past its edge: never what hangs in the room.
    if (besideButton(on ? up : up.filter((b) => b.menu), raycaster.ray, meant)) {
      was.copy(raycaster.ray.direction);
      raycaster.ray.direction.copy(meant).sub(raycaster.ray.origin).normalize();
      const beside = ask(raycaster);
      raycaster.ray.direction.copy(was);
      const there = boxOf(beside);
      if (beside && there && !there.off && !there.careful) return { ...beside, button: true };
      // Something else was in the way. Asked again, so that where the ray was met is this answer's.
      if (on) ask(raycaster);
    }
    return on && { ...on, button: false };
  };
  /** What this hand is on, of the kit's or the world's, and what the line would say there. */
  const look = (hand: AimingHand, frame: MenuAimFrame, slot: number): HandFound => {
    const f = (places[slot] ??= { hand, worth: 0, on: null, what: null, says: null, from: new THREE.Vector3(), hit: { point: new THREE.Vector3(), facing: new THREE.Vector3() } });
    Object.assign(f, { hand, worth: 0, on: null, what: null, says: null });
    const keep = (hit: RayHit | null) => {
      if (hit) f.hit.point.copy(hit.point), f.hit.facing.copy(hit.facing);
    };
    const raycaster = frame.ray(hand.hand);
    f.on = pick(raycaster);
    const hit = f.on ? lastHit(raycaster) : null;
    // The ray is copied before the world is asked: a page may turn it to look about.
    f.from.copy(raycaster.ray.origin);
    if (f.on) {
      keep(hit);
      f.worth = f.on.button ? 3 : 2;
      if (frame.shows?.(hand.hand, f.on) !== false) f.says = f.on.button ? "button" : "empty";
      return f;
    }
    const seen = frame.world?.(hand.hand) ?? null;
    if (!seen) return f;
    f.what = seen.what;
    f.worth = seen.hit ? 3 : seen.what === "floor" ? 1 : 2;
    if (seen.hit && frame.shows?.(hand.hand, null) !== false) {
      keep(seen.hit);
      f.says = "button";
    }
    return f;
  };
  /** The hand that has it this frame. The one that has it already is asked first, and the other only where it could take it. */
  const whose = (hands: readonly AimingHand[], frame: MenuAimFrame): HandFound | null => {
    for (const h of hands) {
      moves.note(h.hand, frame.ray(h.hand).ray, clock);
      if (h.down && !wasDown.has(h.hand)) [holder, holderOnAt] = [h.hand, clock];
      if (h.down) wasDown.add(h.hand);
      else wasDown.delete(h.hand);
    }
    const had = hands.find((h) => h.hand === holder);
    const takes = (h: AimingHand) => !had || (!had.down && moves.later(h.hand, had.hand, clock));
    let best: HandFound | null = null;
    let last: HandFound | null = null;
    let slot = 0;
    for (const h of had ? [had, ...hands.filter((x) => x !== had)] : hands) {
      if (best?.worth === 3 && (best.hand !== had || !takes(h))) continue;
      const f = (last = look(h, frame, slot++));
      if (!best) {
        best = f;
        continue;
      }
      // Between two buttons of a menu for a moment, the other hand doesn't get it by being on one.
      const between = best.hand === had && best.on && best.worth === 2 && clock - holderOnAt < MENU_AIM.keepsS;
      if (f.worth > best.worth ? !between || takes(h) : f.worth === best.worth && f.worth >= 2 && best.hand === had && takes(h)) best = f;
    }
    // Asked last, the other hand left the menu thinking of its own place: this one's is said again.
    if (best?.on && last !== best) pick(frame.ray(best.hand.hand));
    if (!best || best.worth < 2) holder = null;
    else {
      holder = best.hand.hand;
      if (best.worth === 3) holderOnAt = clock;
    }
    return best?.worth ? best : null;
  };

  return {
    pointer,
    pick,
    press(on) {
      (on.of === "card" ? o.crossing : on.of === "menu" ? o.console : on.of === "own" ? on.own : o.panels)?.press(on.id);
    },
    boards,
    update(dt, camera, hands, frame) {
      clock += dt;
      moves.frame(camera);
      const found = whose(hands, frame);
      const on = found?.on ?? null;
      const what = found?.what ?? null;
      const hand = found?.hand.hand ?? null;
      let says: MenuSeen["says"] = found?.says ?? null;
      let down = found?.hand.down ?? false;
      let clear = 1;
      if (found) {
        from.copy(found.from);
        if (says) met.point.copy(found.hit.point), met.facing.copy(found.hit.facing);
      }
      along.set(0, 0, 0);
      if (!says && !on) {
        // Near a menu that is up: the way to it. Drawn along the hand, so it is seen to point beside it.
        const up = boards().filter((b) => b.menu);
        for (const h of up.length ? hands : []) {
          if (frame.shows?.(h.hand, null) === false) continue;
          const raycaster = frame.ray(h.hand);
          const { ray } = raycaster;
          let least: number = MENU_AIM.near;
          for (const b of up) {
            if (b.worn && b.worn === h.side) continue;
            for (const r of aimAreas(b)) {
              const off = offEdge(b, r, ray, edge);
              if (off >= least) continue;
              least = off;
              met.point.copy(edge);
              met.facing.setFromMatrixColumn(b.surface.matrixWorld, 2).normalize();
              // The side the hand sees.
              if (met.facing.dot(edge.sub(ray.origin)) > 0) met.facing.negate();
            }
          }
          if (least >= MENU_AIM.near) continue;
          o.console?.pointedBeside?.(raycaster);
          says = "near";
          clear = Math.min(1, (MENU_AIM.near - least) / MENU_AIM.fadesOver);
          from.copy(ray.origin);
          along.copy(ray.direction);
          down = h.down;
          break;
        }
      }
      o.crossing?.aim(on?.of === "card" ? on.id : null);
      o.console?.aim(on?.of === "menu" ? on.id : null);
      o.panels?.aim(on?.of === "panel" ? on.id : null);
      for (const own of o.own?.() ?? []) own.aim(on?.own === own ? on.id : null);
      sinceTick += dt * 1000;
      const now = on?.button ? `${hand}:${on.of}:${on.id}` : "";
      if (now && now !== felt && sinceTick >= MENU_AIM.apartMs) {
        sinceTick = 0;
        o.tick?.(hand!);
      }
      felt = now;
      pointer.update(dt, camera, says ? { from, hit: met, down, says, clear, ...(says === "near" ? { along } : {}) } : null);
      return { hand, on, what, says };
    },
    hide() {
      felt = "";
      holder = null;
      wasDown.clear();
      pointer.hide();
    },
    dispose: () => pointer.dispose(),
  };
}
