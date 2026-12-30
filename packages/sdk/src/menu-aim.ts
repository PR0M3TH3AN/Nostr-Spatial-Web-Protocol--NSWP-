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
 *   other presses, or is clearly moved there (`LEAD_HAND`): a hand's own sway is no such move, and nor is walking.
 * - **The word More on a line just said** hangs low in view and in front of the room, so it gives way: a door, a panel's
 *   button or a thing of the world's behind it is what the hand is on. The floor behind it is not.
 *
 * Every menu of the kit says where its pressable things are (`boards()`), and nothing else here knows any of them, so a
 * new one is a new `boards()` and no page changes. A page does this each frame in a headset, and the same `pick` where a
 * trigger is let go, so what was lit is what is pressed. The keyboard's keys are pressed as the trigger goes down.
 * What came up while the trigger was held isn't pressed by letting it go: a menu, another page of it, a row (`up`).
 *
 *   const menus = createMenuAim(scene, { console: xrConsole, panels, crossing, tick: (hand) => input.pulse(hand, ...MENU_AIM.tick) });
 *   const seen = menus.update(dt, camera, hands, { ray, world });   // hands: the lead first (`createLeadHand`)
 *   if (menus.down(raycaster, hand)) return;                        // on `selectstart`: a key of the keyboard, typed now
 *   if (menus.up(raycaster, hand)) return;                          // on `select`: that press was the keyboard's, or is nobody's
 *   const on = menus.pick(raycaster); if (on) menus.press(on);      // and else, before anything of the world's
 *   menus.drop(hand);                                               // on `selectend`, whatever came of it
 */
import * as THREE from "three";
import type { Keyboard } from "./keyboard.js";
import { createLeadHand, LEAD_HAND, type HandPose } from "./lead-hand.js";
import type { PressBoard, PressBox } from "./press-boxes.js";
import { SAID_MORE } from "./said-line.js";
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
  /** And as a key of the keyboard goes down. */
  pressed: [0.5, 20],
  /**
   * How long a hand keeps the line on an empty place of a menu, with the other on a button: longer than an arm's sway off
   * a button and back, or the line hops from hand to hand while both only sway (at 0.4 s, 32 times in 20 s; BitPortal,
   * 2026-12-24). The other's press takes it at once, a clear movement as it arrives.
   */
  keepsS: 1.5,
  /** A hand clearly moved has arrived, and takes the line, once it turns by less than this, in degrees a second. */
  arrives: 25,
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
  /** Which menu is up, and on which page, for one that has several; "" with none up. Not what is drawn on it. */
  readonly onPage?: string;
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
  panels?: Aimable & { keyboard: { pick(raycaster: THREE.Raycaster): string | null } & Partial<Pick<Keyboard, "aim" | "down" | "up" | "drop">> };
  /**
   * Panels of the page's own that are up: a palette, a cockpit's dash. Before the kit's hanging panels, behind its menu.
   * The same object for a panel each time: a new one is a panel that has just come (`MenuAim.up`).
   */
  own?: () => readonly Aimable[];
  /** True while only the keyboard may be pointed at (one docked over a menu being typed into). */
  typing?: () => boolean;
  /** The light tick as a hand arrives on a button: `(hand) => input.pulse(hand, ...MENU_AIM.tick)`. */
  tick?: (hand: number) => void;
  /** The firmer one as a key goes down: `(hand) => input.pulse(hand, ...MENU_AIM.pressed)`. */
  pressed?: (hand: number) => void;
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
  /** This hand's trigger went down. True where that is the keyboard's: the key there is pressed now, and this press is nobody else's. */
  down(raycaster: THREE.Raycaster, hand: number): boolean;
  /**
   * It was let go, as a press. True where that press is nobody else's: it began on the keyboard, or it is let go on what
   * wasn't there as it began (a menu since opened, another page of it, a row or a panel that came), or on what has come to
   * mean something else since (`PressBox.means`: "Join them", now "Leave"). Where it began otherwise doesn't matter, nor a
   * count that has changed in its words.
   */
  up(raycaster: THREE.Raycaster, hand: number): boolean;
  /** It ended, with or without a press. */
  drop(hand: number): void;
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

/** The tool that has the hands for now, by its own aim (comment-tool.ts): every other aim rests meanwhile, but on the menu and the card. */
let handsHeldBy: MenuAim | null = null;
export function holdHands(aim: MenuAim | null): void {
  handsHeldBy = aim;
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
  /** The key the other hand was last on: both type, so both are shown and felt. */
  const onKey = new Map<number, string>();
  let sinceTick = Infinity;
  let clock = 0;
  /** Who leads, as the body holds the hands, so that a stick's walking and turning move neither. */
  let lead = createLeadHand();
  let leads: number | null = null;
  /** Since when the same hand leads, and another has the line, only because the lead is on nothing. */
  let lentAt = 0;
  /** The hand that has the line, and when it was last on something to press. */
  let holder: number | null = null;
  let holderOnAt = -Infinity;
  /** The lead was clearly moved, or pressed, and hasn't had the line since: it was on nothing yet. */
  let claims = false;
  /** Where each hand was a moment ago, twice, the older first: how fast it goes is read from them. */
  let past: [older: { pose: HandPose; t: number } | undefined, newer: { pose: HandPose; t: number }][] = [];
  const body = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const wasDown = new Set<number>();
  /** What stood there to press as each hand's trigger went down: of each menu and panel, its page, its buttons and what each meant. */
  const pulls = new Map<number, Map<Aimable, { page: string; buttons: Map<string, string | undefined> }>>();
  const places: HandFound[] = [];
  /** Whether a tool of another's has the hands (`holdHands`): only the menu, its arch and the card are this one's then. */
  const resting = () => !!handsHeldBy && handsHeldBy !== made;
  /** Where each hand was that pointed through the word More at something of the world's, this frame. */
  const through: THREE.Vector3[] = [];
  let throughs = 0;

  /** Whose boards can be pressed now, the front one first. The panels may come twice: their keyboard, and what hangs. */
  const layers = (): [Aimable, PressBoard[]][] => {
    const card = o.crossing?.boards() ?? [];
    if (card.length) return [[o.crossing!, card]];
    const panels = o.panels?.boards() ?? [];
    // The keyboard's come first of the panels', and is before the menu; what hangs is behind it.
    const keys = panels.filter((b) => b.boxes[0]?.id.startsWith("kb:"));
    const all: [Aimable, PressBoard[]][] = keys.length ? [[o.panels!, keys]] : [];
    if (o.typing?.()) return all;
    if (o.console) all.push([o.console, o.console.boards()]);
    for (const own of o.own?.() ?? []) all.push([own, own.boards()]);
    if (o.panels) all.push([o.panels, panels.filter((b) => !keys.includes(b))]);
    return all;
  };
  const boards = (): PressBoard[] => layers().flatMap(([, b]) => b);
  /** Which of them that is. */
  const whoseIs = (on: MenuOn): Aimable | undefined => (on.of === "card" ? o.crossing : on.of === "menu" ? o.console : on.of === "own" ? on.own : o.panels);
  const ask = (raycaster: THREE.Raycaster): Omit<MenuOn, "button"> | null => {
    const card = o.crossing?.pick(raycaster);
    if (card) return { of: "card", id: card };
    const key = o.panels?.keyboard.pick(raycaster);
    if (key) return { of: "panel", id: key };
    if (o.typing?.()) return null;
    const row = o.console?.pick(raycaster);
    if (row) return { of: "menu", id: row };
    return askPanels(raycaster);
  };
  /** The panels that hang in the room: the page's own, then the kit's. */
  const askPanels = (raycaster: THREE.Raycaster): Omit<MenuOn, "button"> | null => {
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
    let on = ask(raycaster);
    let box = boxOf(on);
    if (on?.id === SAID_MORE && !resting()) {
      // A panel's own button behind the word goes first.
      const behind = askPanels(raycaster);
      const its = boxOf(behind);
      if (behind && its && !its.off) [on, box] = [behind, its];
      else if (behind) ask(raycaster); // so that where the ray was met is the word's again
    }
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
    let seen: ReturnType<NonNullable<MenuAimFrame["world"]>> = null;
    if (f.on?.id === SAID_MORE) {
      if (hit) keep(hit);
      seen = resting() ? null : (frame.world?.(hand.hand) ?? null);
      if (seen && (seen.hit || seen.what !== "floor")) {
        f.on = null;
        (through[throughs++] ??= new THREE.Vector3()).copy(f.from);
      } else {
        f.worth = 3;
        if (frame.shows?.(hand.hand, f.on) !== false) f.says = "button";
        return f;
      }
    }
    if (f.on) {
      keep(hit);
      f.worth = f.on.button ? 3 : 2;
      if (frame.shows?.(hand.hand, f.on) !== false) f.says = f.on.button ? "button" : "empty";
      return f;
    }
    seen ??= frame.world?.(hand.hand) ?? null;
    if (!seen) return f;
    f.what = seen.what;
    f.worth = seen.hit ? 3 : seen.what === "floor" ? 1 : 2;
    if (seen.hit && frame.shows?.(hand.hand, null) !== false) {
      keep(seen.hit);
      f.says = "button";
    }
    return f;
  };
  /** Whether a hand has all but stopped: how fast it turned and went since a twentieth of a second ago, or the frame before. */
  const slowed = (hand: number, now: HandPose): boolean => {
    const [older, newer] = past[hand] ?? [];
    const was = newer && clock - newer.t >= 0.05 ? newer : older;
    if (!was) return false;
    const most = MENU_AIM.arrives * (clock - was.t);
    const turned = (from.set(...was.pose.toward).angleTo(along.set(...now.toward)) * 180) / Math.PI;
    return turned <= most && from.set(...was.pose.at).distanceTo(along.set(...now.at)) <= most / 100;
  };
  /** The hand that has it this frame. The one that has it already is asked first, and the other only where that is on nothing to press. */
  const whose = (hands: readonly AimingHand[], frame: MenuAimFrame, camera: THREE.Camera): HandFound | null => {
    if (camera.parent) body.copy(camera.parent.matrixWorld).invert();
    else body.identity();
    const poses: (HandPose | null)[] = [];
    // At first the page's own first leads.
    if (lead.lead === null && hands[0]) lead.pressed(hands[0].hand);
    for (const h of hands) {
      const { origin, direction } = frame.ray(h.hand).ray;
      at.copy(origin).applyMatrix4(body);
      toward.copy(direction).transformDirection(body);
      poses[h.hand] = { at: [at.x, at.y, at.z], toward: [toward.x, toward.y, toward.z] };
      if (h.down && !wasDown.has(h.hand)) lead.pressed((holder = h.hand));
      if (h.down) wasDown.add(h.hand);
      else wasDown.delete(h.hand);
    }
    const order = lead.order(poses, clock);
    const held = holder !== null && wasDown.has(holder) && order.includes(holder);
    if (order[0] !== leads) {
      [leads, lentAt] = [order[0] ?? null, clock];
      // Clearly moved, it has a claim. While the other's trigger is held only a press takes the line: not this arm moving.
      claims = leads !== holder && !held;
    }
    // The one that has it is asked first, be it the lead or the one it was lent to: a lead that only sways never takes it
    // back. One that was clearly moved has it where it arrives, and not in passing: swung over the menu's edge and back, it
    // had it, lost it and had it again.
    const arrives = claims && leads !== null && !!poses[leads] && slowed(leads, poses[leads]!);
    const first = arrives ? leads : holder;
    if (first !== null && order.includes(first)) order.sort((a, b) => Number(b === first) - Number(a === first));
    poses.forEach((pose, i) => {
      const [, newer] = past[i] ?? [];
      if (pose && (!newer || clock - newer.t >= 0.05)) past[i] = [newer, { pose, t: clock }];
    });
    let best: HandFound | null = null;
    let last: HandFound | null = null;
    let slot = 0;
    for (const i of order) {
      const h = hands.find((x) => x.hand === i);
      if (!h) continue;
      const f = (last = look(h, frame, slot++));
      if (arrives && i === leads && f.worth >= 2) [holder, holderOnAt] = [i, clock];
      // Between two buttons of a menu for a moment, or with its trigger held, the one that has it keeps it.
      const stays = best?.on && best.worth === 2 && best.hand.hand === holder && (best.hand.down || clock - holderOnAt < MENU_AIM.keepsS);
      if (!best || (f.worth > best.worth && !stays)) best = f;
      if (best.worth === 3) break;
    }
    // Asked last, the other hand left the menu thinking of its own place: this one's is said again.
    if (best?.on && last !== best) pick(frame.ray(best.hand.hand));
    holder = best && best.worth >= 2 ? best.hand.hand : null;
    if (holder === leads) claims = false;
    if (best?.worth === 3) holderOnAt = clock;
    // Lent for as long as a lead rests, it is this hand's own: the other, hanging, gets it back only by a move or a press.
    // Gone to the other with no movement of its own, it leads: so the first, clearly brought back, is a hand that moved.
    if (holder !== null && holder !== leads && !claims) lead.given((leads = holder));
    if (holder === null || holder === leads) lentAt = clock;
    else if (clock - lentAt >= LEAD_HAND.restS) lead.pressed(holder);
    return best?.worth ? best : null;
  };

  /** Asked for each time: a page may make its panels later. */
  const board = () => o.panels?.keyboard;
  const keyAtHand = (raycaster: THREE.Raycaster): string | null => {
    const on = pick(raycaster);
    return on?.of === "panel" && on.id.startsWith("kb:") ? on.id : null;
  };
  /** The keyboard's keys, hand by hand: each lights its own, whichever hand has the line. */
  const handsOnKeys = (hands: readonly AimingHand[], frame: MenuAimFrame, seen: MenuOn | null, has: number | null) => {
    const kb = board();
    if (!kb?.aim) return;
    const up = boards().some((b) => b.boxes[0]?.id.startsWith("kb:"));
    if (!up && !onKey.size) return;
    const now = new Set<number>();
    for (const { hand } of up ? hands : []) {
      const key = hand === has ? (seen?.of === "panel" && seen.id.startsWith("kb:") ? seen.id : null) : keyAtHand(frame.ray(hand));
      if (!key) continue;
      now.add(hand);
      kb.aim(key, hand);
      // The hand with the line has its tick with everything else it points at.
      if (hand !== has && key.length > 3 && onKey.get(hand) !== key) o.tick?.(hand);
      onKey.set(hand, key);
    }
    for (const hand of [...onKey.keys()]) if (!now.has(hand)) kb.aim(null, hand), onKey.delete(hand);
  };

  const made: MenuAim = {
    pointer,
    pick(raycaster) {
      const on = pick(raycaster);
      // Pressed as it was shown: through the word More, where this hand was on something behind it.
      return on?.id === SAID_MORE && through.some((at, i) => i < throughs && at.distanceToSquared(raycaster.ray.origin) < 0.01) ? null : on;
    },
    down(raycaster, hand) {
      const there = new Map<Aimable, { page: string; buttons: Map<string, string | undefined> }>();
      for (const [who, its] of layers()) {
        const known = there.get(who) ?? { page: who.onPage ?? "", buttons: new Map<string, string | undefined>() };
        for (const b of its) for (const box of b.boxes) known.buttons.set(box.id, box.means);
        there.set(who, known);
      }
      pulls.set(hand, there);
      const kb = board();
      const key = kb?.down ? keyAtHand(raycaster) : null;
      if (!key) return false;
      if (kb!.down!(key, hand)) o.pressed?.(hand);
      return true;
    },
    up(raycaster, hand) {
      const began = pulls.get(hand);
      pulls.delete(hand);
      if (board()?.up?.(keyAtHand(raycaster), hand)) return true;
      const on = began && made.pick(raycaster);
      if (!on?.button) return false;
      const who = whoseIs(on);
      const was = who && began!.get(who);
      // The word More is a line's, not a page's.
      if (!was?.buttons.has(on.id)) return true;
      const now = layers().filter(([its]) => its === who).flatMap(([, b]) => b).flatMap((b) => b.boxes).find((b) => b.id === on.id);
      if (now && now.means !== was.buttons.get(on.id)) return true;
      return on.id !== SAID_MORE && was.page !== (who!.onPage ?? "");
    },
    drop(hand) {
      pulls.delete(hand);
      board()?.drop?.(hand);
    },
    press(on) {
      whoseIs(on)?.press(on.id);
    },
    boards,
    update(dt, camera, given, frame) {
      clock += dt;
      throughs = 0;
      // A tool has the hands: nothing of this one's is lit or pointed at but the menu, its arch and the card, which a press still reaches.
      const hands = resting() ? given.filter((h) => o.crossing?.pick(frame.ray(h.hand)) || o.console?.pick(frame.ray(h.hand))) : given;
      const found = whose(hands, frame, camera);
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
      handsOnKeys(hands, frame, on, hand);
      pointer.update(dt, camera, says ? { from, hit: met, down, says, clear, ...(says === "near" ? { along } : {}) } : null);
      return { hand, on, what, says };
    },
    hide() {
      throughs = 0;
      felt = "";
      holder = leads = null;
      lead = createLeadHand();
      claims = false;
      past = [];
      wasDown.clear();
      pulls.clear();
      for (const hand of onKey.keys()) board()?.drop?.(hand);
      onKey.clear();
      pointer.hide();
    },
    dispose: () => pointer.dispose(),
  };
  return made;
}
