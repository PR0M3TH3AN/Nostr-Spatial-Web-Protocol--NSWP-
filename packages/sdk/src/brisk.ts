/**
 * "brisk": a livelier way to move at a desk, for a world that asks for it (docs/controls-kit.md, "A brisk world").
 *
 * A world says `feel: () => "brisk"`, and at a desk the walk, the run and the jump are quicker, crouching goes lower,
 * crouching in the air pulls the feet up onto things, Alt walks slowly, and the right mouse button or Z looks closer.
 * It is the same in both desk ways, casual and intense. A phone and a headset move as they always do, and so does every
 * world that doesn't ask: `WALK_SPEED`, `JUMP_HEIGHT`, `CROUCH_DROP` and the rest are untouched.
 *
 * Every number is in `BRISK`. Below it are the parts, none of which knows of a page: the body (jumping, crouching,
 * falling, landing), the pace, a step made in parts, and the closer look. `createBrisk` puts them to keys and a camera.
 */
import { heldMeaning, type Controls } from "./ui/model.js";
import { crouchOnCtrl, plainPress, useOnE, walkOnAlt, type Means } from "./means.js";

/** What a world may ask for. */
export type Feel = "brisk";

/** Metres, seconds, and metres a second. */
export const BRISK = {
  walk: 3.6,
  /** Shift held. */
  sprint: 6.5,
  /** Alt held. */
  slow: 2.4,
  crouched: 1.2,
  /** Swimming, whatever else is held. */
  swim: 2.4,
  /** How quickly the pace changes on the ground, and in the air, in metres a second each second: a tenth of a second or so. */
  grip: 50,
  airGrip: 20,
  /** In water: whoever comes in at a sprint is down to a swimmer's pace in half a second. */
  waterGrip: 8,
  /** The eye over the feet while crouched, and how long going down and getting up take. */
  crouchEye: 0.75,
  crouchDown: 0.4,
  crouchUp: 0.2,
  /** How high a jump goes, and how hard it is pulled back. */
  jump: 0.75,
  gravity: 15.2,
  /** How far crouching in the air pulls the feet up, and how long that takes. */
  tuck: 0.65,
  tuckTime: 0.2,
  /** The most a fall speeds up to. */
  fall: 40,
  /** Ground this far below the feet is fallen to; nearer, it is walked down to. */
  ledge: 0.5,
  /** How many times closer the closer look is, and how long it takes to come and go. */
  zoom: 3.5,
  zoomIn: 0.4,
  zoomOut: 0.2,
  /** The longest step made without asking whether one may stand there. */
  part: 0.1,
  /** A page with Ctrl shortcuts of its own: Ctrl alone crouches after this long, so a quick shortcut never dips the view. */
  ctrlWait: 0.35,
} as const;

const smooth = (x: number): number => x * x * (3 - 2 * x);
const clean = (dt: number): number => (Number.isFinite(dt) ? Math.max(0, dt) : 0);

// ---------------------------------------------------------------------------------------------------------- the body

/**
 * What a world with ground of its own answers. Every height is measured from where the visitor last stood: 0 is that
 * floor, 1.3 the top of a crate that high beside it. Left out, the floor is flat and nothing is overhead.
 */
export interface BriskGround {
  /** The highest floor at or below feet at this height, where the visitor is now. */
  floor(feet: number): number;
  /** Whether a body fits there: its feet at this height and its eye `tall` above them. */
  fits(feet: number, tall: number): boolean;
  /** Whether something solid that `floor` doesn't know (the top of a wall) is right at feet at this height, to stand on. */
  holds?(feet: number): boolean;
  /** The least height of the eye over the feet that keeps it out of the water they stand in. 0 or less: any. */
  lowest?(): number;
  /** They stand at this height now, and it is 0 from here on. The view has already come to rest: move nothing twice. */
  land(feet: number): void;
}

const FLAT: BriskGround = { floor: () => 0, fits: () => true, land() {} };

export interface BriskBody {
  /** Leave the floor. False in the air. */
  jump(): boolean;
  /** The frame's step. `crouch`: whether crouch is held. `afloat`: the page has them swim, so nothing falls, lands or jumps. */
  step(dt: number, crouch: boolean, afloat?: boolean): void;
  /** Stop where they are, standing on nothing if need be, and count from there. */
  plant(): void;
  /** The feet over the floor they left, in metres: below 0 while falling past it. */
  readonly feet: number;
  /** The eye over the feet now. */
  readonly tall: number;
  /** The eye against where it is when standing on that floor: what the camera's parent is raised by. */
  readonly raised: number;
  /** Crouched, or held low by what is overhead. */
  readonly down: boolean;
  readonly airborne: boolean;
  /** How fast they rise in the air, in metres a second: below 0 while falling, and 0 on the ground. */
  readonly speed: number;
}

/**
 * Jumping, crouching and falling. A jump takes the same time and height at any frame rate: each stretch of it is worked
 * out, not added up. Landing counts from the feet, and is looked for from where the feet were, so a long frame can't
 * carry anyone through a floor.
 */
export function createBriskBody(o: { eye: number; ground?: () => BriskGround | undefined; onJump?: () => void; onLand?: () => void }): BriskBody {
  const ground = () => o.ground?.() ?? FLAT;
  /** The height of the feet with the legs straight, and how fast it changes. */
  let at = 0;
  let speed = 0;
  let airborne = false;
  /** 0 standing to 1 crouched; 0 legs straight to 1 pulled up. Eased where they are read. */
  let low = 0;
  let tuck = 0;
  let down = false;
  /** Put here by a page, from the map or another place: whether they can stand up here is asked once, before they do. */
  let arrived = true;
  /** How low the water they stand in lets the eye go. */
  let least = 0;
  const feet = () => at + BRISK.tuck * smooth(tuck);
  const legs = () => o.eye - (o.eye - BRISK.crouchEye) * smooth(low);
  const tall = () => Math.max(legs(), least);
  const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

  const land = (height: number) => {
    at = speed = tuck = 0;
    airborne = false;
    ground().land(height);
  };

  const inAir = (h: number, crouch: boolean) => {
    const g = ground();
    const was = feet();
    const eyeWas = was + tall();
    const tuckWas = tuck;
    // Let go in the air, the legs come down again where there is room to stand up.
    down = crouch || ((tuck > 0 || low > 0) && !g.fits(Math.max(at, g.floor(was)), o.eye));
    if (crouch || !down) tuck = toward(tuck, crouch ? 1 : 0, h / BRISK.tuckTime);
    low = toward(low, down ? 1 : 0, h / BRISK.tuckTime);
    const next = Math.max(-BRISK.fall, speed - BRISK.gravity * h);
    const before = at;
    at += ((speed + next) / 2) * h;
    speed = next;
    if (feet() + tall() > eyeWas && !g.fits(feet(), tall())) {
      // Something overhead: up no further, by the jump or by the legs.
      at = before;
      tuck = Math.min(tuck, tuckWas);
      speed = Math.min(0, speed);
    }
    const now = feet();
    if (now >= was) return;
    const floor = g.floor(was);
    if (floor >= now) {
      land(Math.max(now, Math.min(floor, was)));
      return o.onLand?.();
    }
    // A solid thing whose top is no floor (a wall): its top holds them all the same.
    if (!g.holds?.(now) || g.holds(was)) return;
    let over = was;
    let under = now;
    for (let i = 0; i < 8; i++) {
      const mid = (over + under) / 2;
      if (g.holds(mid)) under = mid;
      else over = mid;
    }
    land(over);
    o.onLand?.();
  };

  /** Crouched in water, the eye stays over it, unless a roof is lower than that. */
  const wade = (dt: number) => {
    if (!low) return void (least = 0);
    let most = airborne ? 0 : Math.min(o.eye, ground().lowest?.() ?? 0);
    if (most > legs() && !ground().fits(0, most)) most = 0;
    if (most > tall()) least = Math.min(most, tall() + 4 * dt);
    else least = Math.max(most, least - 4 * dt);
  };

  return {
    jump() {
      if (airborne) return false;
      airborne = true;
      at = tuck = 0;
      speed = Math.sqrt(2 * BRISK.gravity * BRISK.jump);
      o.onJump?.();
      return true;
    },
    step(dt, crouch, afloat = false) {
      if (afloat && airborne) land(feet());
      if (afloat) crouch = false;
      // Walked off an edge: they fall from where they are.
      if (!afloat && !airborne && ground().floor(0) < -BRISK.ledge) {
        airborne = true;
        at = speed = tuck = 0;
      }
      if (arrived && !airborne && low === 0 && !ground().fits(0, o.eye) && ground().fits(0, BRISK.crouchEye)) low = 1;
      arrived = false;
      for (let left = clean(dt); left > 1e-9; ) {
        const h = Math.min(left, 1 / 60);
        left -= h;
        if (airborne) inAir(h, crouch);
        else {
          down = crouch || (low > 0 && !ground().fits(0, o.eye));
          low = toward(low, down ? 1 : 0, h / (down ? BRISK.crouchDown : BRISK.crouchUp));
        }
      }
      if (!afloat || !low) wade(clean(dt));
    },
    plant() {
      const height = feet();
      const was = airborne;
      land(height);
      if (!was) low = least = 0;
      down = false;
      arrived = true;
    },
    get feet() {
      return feet();
    },
    get tall() {
      return tall();
    },
    get raised() {
      return feet() + tall() - o.eye;
    },
    get down() {
      return down && least < o.eye;
    },
    get airborne() {
      return airborne;
    },
    get speed() {
      return airborne ? speed : 0;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------- the pace

/** What is held to walk with. */
export interface BriskHeld {
  forward?: boolean;
  back?: boolean;
  left?: boolean;
  right?: boolean;
  sprint?: boolean;
  slow?: boolean;
}

/** How fast they mean to go. In the air crouching slows nobody: a jump carries on as it began. */
export const briskPace = (held: Pick<BriskHeld, "sprint" | "slow">, down: boolean, airborne = false): number =>
  down && !airborne ? BRISK.crouched : held.sprint ? BRISK.sprint : held.slow ? BRISK.slow : BRISK.walk;

export interface BriskWalk {
  /** How far they go in this time, wanting this speed over the floor (metres a second along x and z). */
  step(dt: number, x: number, z: number, airborne: boolean, afloat?: boolean): [number, number];
  stop(): void;
}

/** Getting up to a pace and coming to a stop, a tenth of a second or so, the same distance at any frame rate. */
export function createBriskWalk(): BriskWalk {
  let vx = 0;
  let vz = 0;
  return {
    step(dt, x, z, airborne, afloat = false) {
      const t = clean(dt);
      const off = Math.hypot(x - vx, z - vz);
      const needs = off / (afloat ? BRISK.waterGrip : airborne ? BRISK.airGrip : BRISK.grip);
      const part = needs > t ? t / needs : 1;
      const easing = Math.min(needs, t);
      const [wx, wz] = [vx, vz];
      vx += (x - vx) * part;
      vz += (z - vz) * part;
      return [((wx + vx) / 2) * easing + x * (t - easing), ((wz + vz) / 2) * easing + z * (t - easing)];
    },
    stop() {
      vx = vz = 0;
    },
  };
}

/** The speed over the floor that the held keys mean, for somebody facing `yaw`: [x, z]. */
export function briskWant(held: BriskHeld, yaw: number, pace: number): [number, number] {
  const f = (held.forward ? 1 : 0) - (held.back ? 1 : 0);
  const s = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (!f && !s) return [0, 0];
  const k = pace / Math.hypot(f, s);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return [(s * cos - f * sin) * k, (-s * sin - f * cos) * k];
}

/**
 * Move by (dx, dz) in parts no longer than `BRISK.part`, asking at each: a sprint on a slow machine goes a third of a
 * metre in a frame, and would step over a thin wall. Each part whole, then each direction alone, so they slide along a
 * wall. False where something stopped them altogether.
 */
export function moveInParts(o: { where(): readonly [number, number]; canStand(x: number, z: number): boolean; move(dx: number, dz: number): void }, dx: number, dz: number): boolean {
  const far = Math.hypot(dx, dz);
  if (!(far > 0) || !Number.isFinite(far)) return true;
  const parts = Math.ceil(far / BRISK.part - 1e-9);
  const px = dx / parts;
  const pz = dz / parts;
  let [x, z] = o.where();
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < parts; i++) {
    let mx = 0;
    let mz = 0;
    if (o.canStand(x + px, z + pz)) [mx, mz] = [px, pz];
    else if (px && o.canStand(x + px, z)) mx = px;
    else if (pz && o.canStand(x, z + pz)) mz = pz;
    else break;
    x += mx;
    z += mz;
    sx += mx;
    sz += mz;
  }
  if (!sx && !sz) return false;
  o.move(sx, sz);
  return true;
}

// ------------------------------------------------------------------------------------------------- the closer look

/** A field of view seen `times` closer, in degrees. */
export const closerFov = (fov: number, times: number): number => (Math.atan(Math.tan((fov * Math.PI) / 360) / times) * 360) / Math.PI;

export type BriskZoomBy = "right" | "left" | "key";

export interface BriskZoom {
  hold(by: BriskZoomBy, on: boolean): void;
  /** Let every key and button go. The view eases back out. */
  release(): void;
  /** The frame's step: how many times closer the view is, from 1. `allowed` false ends it at once and lets go. */
  step(dt: number, allowed: boolean): number;
  readonly times: number;
  readonly held: boolean;
}

/** Looking closer while something is held. */
export function createBriskZoom(): BriskZoom {
  const held = new Set<BriskZoomBy>();
  let along = 0;
  const times = () => Math.pow(BRISK.zoom, smooth(along));
  return {
    hold(by, on) {
      if (on) held.add(by);
      else held.delete(by);
    },
    release: () => held.clear(),
    step(dt, allowed) {
      if (!allowed) {
        held.clear();
        along = 0;
      } else if (held.size) along = Math.min(1, along + clean(dt) / BRISK.zoomIn);
      else along = Math.max(0, along - clean(dt) / BRISK.zoomOut);
      return times();
    },
    get times() {
      return times();
    },
    get held() {
      return held.size > 0;
    },
  };
}

// --------------------------------------------------------------------------------------------------- keys and camera

/** Whether a press is plain for the kit's keys in a brisk world: Alt there is the slow walk, and stops nothing. */
export const briskPress = (e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">): boolean => plainPress({ ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: false });

/** Keys a browser acts on with Alt (its menus, its address bar, a page back), which here are walking slowly. */
const ALT_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyF", "KeyC", "KeyZ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const WALKING = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
/** Keys that go with a held Ctrl and still leave it crouch. Any other makes it a shortcut. */
const WITH_CROUCH = new Set(["ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight", "AltLeft", "Space", "KeyE", "KeyF", "KeyC"]);

export interface BriskOptions {
  controls: Controls;
  /** The canvas. */
  dom: HTMLElement;
  camera: { fov: number; updateProjectionMatrix(): void };
  /** The eye over the feet, standing. */
  eye: number;
  /** Whether the world asks for it now, at a desk, on foot, out of a headset. */
  asked(): boolean;
  /** The menu is open, or a panel has the keys: nothing is walked, crouched or looked closer at. */
  covered(): boolean;
  /** What they hold uses the right mouse button, or has its sight up. */
  sight(): { button: boolean; up: boolean };
  /** The page has Ctrl shortcuts of its own just now (undo while building). */
  shortcuts?(): boolean;
  /** Deep water has them: the page moves them up and down, and jumping, falling, landing and crouching rest. */
  swims?(): boolean;
  /** Not on foot just now (a map seen from above): nobody is kept low there. */
  above?(): boolean;
  /** They crouched on Ctrl. The page may tell them once what else Ctrl does (`tellOfCtrlW`). */
  onCtrlCrouch?(): void;
  ground?(): BriskGround | undefined;
  where(): readonly [number, number];
  canStand(x: number, z: number): boolean;
  move(dx: number, dz: number): void;
  onBlocked?(): void;
  onJump?(): void;
  onLand?(): void;
}

export interface Brisk {
  /** Whether it has the visitor's movement now. */
  readonly on: boolean;
  /** Once a frame, before anything walks: how far the camera's parent is raised, or null while it isn't on. */
  update(dt: number): number | null;
  /** The keys' walk for this frame. */
  walk(dt: number, held: BriskHeld, yaw: number): void;
  /** Come to a stop at once: something else moves them now. */
  halt(): void;
  jump(): boolean;
  /** Stop in the air or on the ground, before a page puts them somewhere else. */
  plant(): void;
  /** The left button was pressed on nothing: held on, it looks closer. */
  left(): void;
  endZoom(): void;
  /** The share by which the mouse turns the view, slowed with the closer look. */
  readonly look: number;
  readonly zoom: number;
  readonly slow: boolean;
  readonly afloat: boolean;
  /** Crouch is held while they swim, and was pressed in the water: down. */
  readonly dives: boolean;
  readonly body: Pick<BriskBody, "feet" | "tall" | "raised" | "down" | "airborne" | "speed">;
  /** Ended under something low: how far the eye is still kept down, until there is room to stand up. Otherwise 0. */
  readonly stoop: number;
  dispose(): void;
}

/** Said once on a device, the first time someone crouches on Ctrl where W with it closes the tab. */
export const CTRL_W_WORDS = "C also crouches. Ctrl+W would close this tab.";
const CTRL_W_KEY = "nswp:ctrl-w-told";
/** Say it, unless it was said here before, the page is in full screen, or this is a Mac (its key for that is Cmd). */
export function tellOfCtrlW(say: (words: string) => void): void {
  try {
    if (document.fullscreenElement || globalThis.matchMedia?.("(display-mode: fullscreen)").matches || /Mac/.test(globalThis.navigator?.platform ?? "")) return;
    if (localStorage.getItem(CTRL_W_KEY)) return;
    localStorage.setItem(CTRL_W_KEY, "1");
  } catch {
    // Where nothing can be kept it would be said at every crouch.
    return;
  }
  say(CTRL_W_WORDS);
}

export function createBrisk(o: BriskOptions): Brisk {
  const body = createBriskBody({ eye: o.eye, ground: () => o.ground?.(), ...(o.onJump ? { onJump: o.onJump } : {}), ...(o.onLand ? { onLand: o.onLand } : {}) });
  const pace = createBriskWalk();
  const zoom = createBriskZoom();
  let on = false;
  let means: Means | null = null;
  let slow = false;
  let walking = false;
  /** How long Ctrl has been down, and whether a shortcut was made with it. */
  let ctrlFor = 0;
  let shortcut = false;
  /** Whether they were walking already as Ctrl went down: a crouch then, more likely than a shortcut. */
  let ctrlWalking = false;
  let ctrlCrouched = false;
  let stoop = 0;
  let afloat = false;
  /** Crouch was let go since they came into the water: a crouch they fell in with takes nobody down. */
  let fresh = false;
  let dives = false;
  /** The view's own width, and the last one set here: any other that turns up is somebody else's, and is the new one. */
  let base = o.camera.fov;
  let set = o.camera.fov;

  const typing = (e: Event): boolean => {
    const at = (e.composedPath?.()[0] ?? e.target) as HTMLElement | null;
    return !!at && (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName ?? ""));
  };
  const show = (times: number) => {
    if (o.camera.fov !== set) base = o.camera.fov;
    const fov = times === 1 ? base : closerFov(base, times);
    set = fov;
    if (o.camera.fov === fov) return;
    o.camera.fov = fov;
    o.camera.updateProjectionMatrix();
  };
  const walkSlowly = (now: boolean) => {
    slow = now;
    walkOnAlt(pace, now);
  };
  const letGo = () => {
    zoom.release();
    walkSlowly(false);
    ctrlFor = 0;
    shortcut = false;
  };
  const crouching = (dt: number): boolean => {
    if (!crouchOnCtrl()) {
      ctrlCrouched = false;
      ctrlFor = 0;
      shortcut = false;
      return heldMeaning(o.controls, "crouch");
    }
    ctrlFor += dt;
    if (o.shortcuts?.() ? shortcut || waiting() : !heldMeaning(o.controls, "crouch")) return false;
    if (!ctrlCrouched) o.onCtrlCrouch?.();
    ctrlCrouched = true;
    return true;
  };
  /** Ctrl is down, and may be the beginning of a shortcut. In the air it can only be a crouch. */
  const waiting = () => !!o.shortcuts?.() && crouchOnCtrl() && !body.airborne && !body.down && ctrlFor < BRISK.ctrlWait;

  const onKey = (e: KeyboardEvent) => {
    if (!on || typing(e)) return;
    if (e.code === "AltLeft") {
      walkSlowly(true);
      // A browser would go to its own menu as Alt is let go.
      return e.preventDefault();
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && ALT_KEYS.has(e.code)) e.preventDefault();
    if ((e.code === "ControlLeft" || e.code === "ControlRight") && !e.repeat) ctrlWalking = walking;
    if ((e.ctrlKey || e.metaKey) && !WALKING.has(e.code) && !WITH_CROUCH.has(e.code)) shortcut = true;
    // Z with Ctrl is Undo.
    if (e.code === "KeyZ" && !e.repeat && !e.ctrlKey && !e.metaKey && !o.covered()) zoom.hold("key", true);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === "AltLeft") {
      walkSlowly(false);
      if (on && !typing(e)) e.preventDefault();
    }
    if (e.code === "KeyZ") zoom.hold("key", false);
    if (e.code === "ControlLeft" || e.code === "ControlRight") {
      ctrlFor = 0;
      shortcut = false;
    }
  };
  const onDown = (e: MouseEvent) => {
    if (on && e.button === 2 && !o.covered() && !o.sight().button) zoom.hold("right", true);
  };
  const onUp = (e: MouseEvent) => {
    if (e.button === 2) zoom.hold("right", false);
    if (e.button === 0) zoom.hold("left", false);
  };
  // A button let go outside the window says nothing here: the next move of the mouse does.
  const onMove = (e: MouseEvent) => {
    if (!zoom.held) return;
    if (!(e.buttons & 2)) zoom.hold("right", false);
    if (!(e.buttons & 1)) zoom.hold("left", false);
  };
  const onMenu = (e: Event) => {
    if (on) e.preventDefault();
  };
  const onLock = () => {
    if (!document.pointerLockElement) zoom.release();
  };
  addEventListener("keydown", onKey, true);
  addEventListener("keyup", onKeyUp, true);
  addEventListener("blur", letGo);
  addEventListener("mouseup", onUp, true);
  addEventListener("mousemove", onMove, true);
  o.dom.addEventListener("mousedown", onDown);
  o.dom.addEventListener("contextmenu", onMenu);
  document.addEventListener("pointerlockchange", onLock);
  document.addEventListener("visibilitychange", letGo);

  const setOn = (now: boolean) => {
    if (now === on) return;
    on = now;
    useOnE(pace, on);
    pace.stop();
    letGo();
    stoop = 0;
    afloat = dives = fresh = false;
    if (on) {
      means = o.controls.means([{ meaning: "crouch" }]);
      return;
    }
    means?.done();
    means = null;
    show(zoom.step(0, false));
    const low = body.airborne ? 0 : o.eye - body.tall;
    body.plant();
    if (low > 0 && !roomToStand()) stoop = low;
  };
  const roomToStand = () => !!o.above?.() || (o.ground?.()?.fits(0, o.eye) ?? true);

  return {
    get on() {
      return on;
    },
    update(dt) {
      setOn(o.asked());
      if (!on) {
        if (stoop && roomToStand()) stoop = o.above?.() ? 0 : Math.max(0, stoop - ((o.eye - BRISK.crouchEye) * clean(dt)) / BRISK.crouchUp);
        return null;
      }
      const covered = o.covered();
      if (covered) {
        pace.stop();
        zoom.release();
        walkSlowly(false);
      }
      const low = !covered && crouching(dt);
      afloat = !!o.swims?.();
      if (!afloat || !low) fresh = afloat;
      dives = afloat && low && fresh;
      body.step(dt, low && !afloat, afloat);
      if (zoom.held || zoom.times !== 1) show(zoom.step(dt, !o.sight().up));
      return body.raised;
    },
    walk(dt, held, yaw) {
      walking = !!(held.forward || held.back || held.left || held.right);
      // Ctrl with S or D may be a shortcut: no step is made of it until it is a crouch.
      const now = { ...(waiting() && !ctrlWalking ? {} : held), slow };
      const [x, z] = briskWant(now, yaw, afloat ? BRISK.swim : briskPace(now, body.down, body.airborne));
      const [dx, dz] = pace.step(dt, x, z, body.airborne, afloat);
      if (!moveInParts(o, dx, dz) && walking) o.onBlocked?.();
    },
    halt() {
      walking = false;
      pace.stop();
    },
    jump: () => on && !afloat && body.jump(),
    plant: () => body.plant(),
    left() {
      if (on && !o.covered() && !o.sight().button) zoom.hold("left", true);
    },
    endZoom: () => show(zoom.step(0, false)),
    get look() {
      return 1 / zoom.times;
    },
    get zoom() {
      return zoom.times;
    },
    get slow() {
      return slow;
    },
    get afloat() {
      return on && afloat;
    },
    get dives() {
      return on && dives;
    },
    body,
    get stoop() {
      return stoop;
    },
    dispose() {
      setOn(false);
      removeEventListener("keydown", onKey, true);
      removeEventListener("keyup", onKeyUp, true);
      removeEventListener("blur", letGo);
      removeEventListener("mouseup", onUp, true);
      removeEventListener("mousemove", onMove, true);
      o.dom.removeEventListener("mousedown", onDown);
      o.dom.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("pointerlockchange", onLock);
      document.removeEventListener("visibilitychange", letGo);
    },
  };
}
