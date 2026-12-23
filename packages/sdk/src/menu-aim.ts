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
  /**
   * Whether a press just beside a button is that button's, for this hand now: false for a hand whose trigger must do its
   * own thing (a gun's, a cockpit's). Then a button counts, and is lit, only while the ray is on it. Yes where not given.
   * A page that gives it says which hand in `pick` as well, so that what is lit is what is pressed.
   */
  beside?: (hand: number) => boolean;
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
   * points.
   */
  world?(hand: number): { hit?: RayHit | null; what: string } | null;
  /** Whether the line and dot may show from this hand now: false for one with a guide or a mark of its own. */
  shows?(hand: number, on: MenuOn | null): boolean;
}

export interface MenuSeen {
  /** The hand whose target is lit, or null. */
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
  /**
   * What this ray is on of the kit's, or the button just beside it. The ray is left as it was. `hand`: whose ray it is,
   * for `beside`. Where the page gives `beside` and no hand is said, only the button the ray is on counts.
   */
  pick(raycaster: THREE.Raycaster, hand?: number): MenuOn | null;
  press(on: MenuOn): void;
  /** Each frame in a headset: lights what is pointed at, ticks, and draws the line and dot. `hands`: the lead first. */
  update(dt: number, camera: THREE.Camera, hands: readonly AimingHand[], frame: MenuAimFrame): MenuSeen;
  /** Everything of the kit's that can be pressed now, the front one first. */
  boards(): PressBoard[];
  /** Out of the headset: nothing is drawn. */
  hide(): void;
  dispose(): void;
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
  const pick = (raycaster: THREE.Raycaster, hand?: number): MenuOn | null => {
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
    const helped = !o.beside || (hand !== undefined && o.beside(hand));
    // Off all of the kit's, only a menu that is up reaches past its edge: never what hangs in the room.
    if (helped && besideButton(on ? up : up.filter((b) => b.menu), raycaster.ray, meant)) {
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
  const keep = (hit: RayHit | null) => {
    if (hit) met.point.copy(hit.point), met.facing.copy(hit.facing);
  };

  return {
    pointer,
    pick,
    press(on) {
      (on.of === "card" ? o.crossing : on.of === "menu" ? o.console : on.of === "own" ? on.own : o.panels)?.press(on.id);
    },
    boards,
    update(dt, camera, hands, frame) {
      let hand: number | null = null;
      let on: MenuOn | null = null;
      let what: string | null = null;
      let says: MenuSeen["says"] = null;
      let down = false;
      let clear = 1;
      // The lead has the say; the other only where the lead is on nothing.
      for (const h of hands) {
        const raycaster = frame.ray(h.hand);
        on = pick(raycaster, h.hand);
        const hit = on ? lastHit(raycaster) : null;
        // The ray is copied before the world is asked: a page may turn it to look about.
        from.copy(raycaster.ray.origin);
        if (on) {
          keep(hit);
          if (frame.shows?.(h.hand, on) !== false) says = on.button ? "button" : "empty";
        } else {
          const seen = frame.world?.(h.hand) ?? null;
          if (!seen) continue;
          what = seen.what;
          if (seen.hit && frame.shows?.(h.hand, null) !== false) {
            keep(seen.hit);
            says = "button";
          }
        }
        [hand, down] = [h.hand, h.down];
        break;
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
      pointer.hide();
    },
    dispose: () => pointer.dispose(),
  };
}
