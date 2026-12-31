/**
 * The headset console: a world's controls inside an immersive session, where
 * the page and its HUD can't be seen.
 *
 * It is the flat menu itself, drawn for a headset (console-sheet.ts, from the
 * same `controls.view()` and the same measures, `SHEET_LOOK`): the sheet with
 * its tabs and rows, the bar under it, whatever is pointed at come forward,
 * and the chat panel beside it (docs/plans/headset-menu.md). It lives on the
 * arm (docs/backlog/headset-menu-on-the-arm.md):
 *
 *  - Either hand turned palm up, a controller turned over or a tracked hand,
 *    and held a moment, shows the arch on that forearm, and beside it the
 *    world's own tile where it has one (`controls.worldMenu`). Turned back,
 *    they go. A hand pressing a button, or aiming, never brings them up.
 *  - The other hand's press on the arch opens BitPortal's menu; on the world's
 *    tile, the world's own (or the world's own press). The menu is the same
 *    horizontal one with its bar, smaller, and moves with the arm.
 *  - No controller button opens it: every face button is the world's. Where no
 *    hand or controller is tracked at all (gaze and pinch), a small arch floats
 *    low in front instead, as it did before: nothing else opens it there.
 *  - What a page opens ("show:<section>") while no wrist is up waits at the wrist, with a line that says so, and is there
 *    as one comes up (`ON_THE_WRIST`). With a wrist up it is on that arm at once.
 *  - While the other hand holds its trigger on the menu, the menu stands still, a second at the most.
 *  - A field of it is written in where it is, on the arm, with the keys on its lower part (key-sheet.ts). The arm lowered, it
 *    is out of sight and ends nothing: raised again, it goes on in the same place. Only where no arm wears it does it come
 *    before the eyes for that.
 *
 * Hands are never covered: the menu is drawn before them (`MENU_ORDER`). A
 * world can't cover or take the arch. The first time in a headset, a line says
 * where the menu is.
 *
 * A world with an interface of its own can turn this down (`Presence`, in
 * ui/model.ts). Hidden, nothing shows until the world opens it with setOpen().
 *
 * Everything is pressed with `select` (spec §21.2). It is drawn by the world:
 * it is that world's console, not a trusted surface (spec §3.2).
 *
 *   const xrConsole = createConsole(controls, { renderer, rig });
 *   scene.add(xrConsole.group);
 *   // each frame:        xrConsole.update(dt, camera, renderer.xr.isPresenting)
 *   // when aiming a ray: const hit = xrConsole.pick(raycaster); xrConsole.aim(hit);
 *   // on select:         if (hit) xrConsole.press(hit);
 */
import * as THREE from "three";
import { createInFront } from "./in-front.js";
import { setKeyLookOfPage } from "./key-sheet.js";
import { setKeysSayOfPage } from "./keyboard-late.js";
import type { AskWords } from "./menu-press.js";
import { createSheetMenu, type SheetMenu, type SliderGrab } from "./console-sheet.js";
import { archSwaps, KIT_QUESTION_TABS, type Controls, type PanelAnswer, type PanelAsk, type UiView } from "./ui/model.js";
import { createSaidLine, SAID_MORE } from "./said-line.js";
import { worldSigner } from "./ui/identity.js";
import { VR_ASKS_TAB } from "./ui/row-now.js";
import { hypot } from "@nswp/core";
import { ARM_TILE_PX, paintArchTile, paintWorldTile } from "./arm-tiles.js";
import { tileNamed, whereTile, type ConsoleTiles } from "./console-tiles.js";
import { ARM_MENU, ARM_POINT, ARM_TILE, ARM_UP, armGripFromWrist, armPlace, createArmKeeper, createHandsInUse, createPointedArm, FIND_ARM_LINE, FOREARM, FOUND_ARM, ON_THE_WRIST, palmUpNow, rayHand, type ArmHand, type ArmKept, type ArmPlace, type PointingArmHand } from "./arm-up.js";
import { handHolds } from "./hand-holds.js";
import { noteHit } from "./press-pointer.js";
import type { PressBoard } from "./press-boxes.js";
import { createArmHint } from "./arm-hint.js";
import { kitFront } from "./kit-boards.js";
import { BOARD_READ, boardRead, byBoard, clearBoard } from "./board-read.js";

export interface XrConsole {
  readonly gameAnchor?: THREE.Group;
  /** For opt-in wrist workspaces only. Grab immediately after pick. */
  readonly workspaceSurface?: THREE.Mesh | null;
  /** Visible sheet and panel bounds for an editor aim guide. Exclude the supporting wrist. */
  guideSheet?(slot: number): Pick<SheetMenu, "surface" | "layout"> | null;
  grabSlider?(hit: string): SliderGrab | null;
  /** Add this to the scene (not to the camera or the rig). */
  group: THREE.Group;
  /** Also while it is out of sight with a lowered arm, a field of it being written in: there again as the arm comes up. */
  readonly open: boolean;
  /** Whether it is out of sight like that now: it takes no press and no stick, and the hands are the world's. */
  readonly lowered: boolean;
  /** The section it shows while open (its id: "your-look", say), or "" while it is put away. */
  readonly section: string;
  /** Which menu is up, BitPortal's or the world's, on which section, and which question of BitLogin's; "" while it is put away (menu-aim.ts). */
  readonly onPage: string;
  /**
   * Opened, it is on the arm that is up, or waits at the wrist for one (`ON_THE_WRIST`). With `"here"` it opens in front of
   * the eyes where no arm is up: for a trial, or a world that means that. It stays there until it is put away or a wrist is
   * turned up for it (a bare hand's with its palm: one that points shows its back). A section that stays on an arm up or down
   * (`keepWrist`, as the Forge's tools do) is on the arm either way, `"here"` or not.
   */
  setOpen(open: boolean, where?: "here"): void;
  /**
   * Ask for words on the menu itself, while it is open: over the lower part of your own panel where the tab is one, else
   * under the rows of the tab that is up. For a row whose press asks something. The menu stays on the arm that wears it, and
   * the answer says what ended the writing (`PanelAnswer`). Null, not a promise, while the menu is put away or the page has no
   * keyboard: ask with `panels.keyboard.ask` then, which stands in the room.
   */
  ask(o: PanelAsk): Promise<PanelAnswer | null> | null;
  /** What this ray points at on the console: a name to hand to aim() and press(), or null. */
  pick(raycaster: THREE.Raycaster): string | null;
  /**
   * A ray points just beside the open menu, and the way to it is shown (menu-aim.ts): the hand it comes from is still
   * using the menu, if it was on it a moment ago, and doesn't take it to its own arm.
   */
  pointedBeside(raycaster: THREE.Raycaster): void;
  aim(hit: string | null): void;
  press(hit: string): void;
  /** What of it can be pressed now, and where: the said line's More, the tiles, the open menu (menu-aim.ts). */
  boards(): PressBoard[];
  /** Call every frame. `presenting` is whether a headset session is running. */
  update(dt: number, camera: THREE.Camera, presenting: boolean): void;
  /** What the kit is saying in the headset just now, low in view (said-line.ts), or "". For tests. */
  readonly saying: string;
  /** What it shows right now, in words. For tests. */
  describe(): { showing: boolean; open: boolean; mount: "wrist" | "floating"; scale: number; section: string; sections: string[]; buttons: string[]; lines: string[]; linesPage: { page: number; pages: number }; note: string; card: string; clock: string; arm: "left" | "right" | ""; menu: "world" | "kit" };
  /** Press the thing with these words: a button, a section, "Menu" (the arch), the world's tile by its name, or "Close". For tests. */
  pressLabelled(label: string): boolean;
  /**
   * Whether a ray rests on the menu, so that a stick scrolls it and doesn't also walk or turn the visitor: give it to
   * the input layer (`createXrInput({ sticksTaken: () => xrConsole.scrolling })`).
   */
  readonly scrolling: boolean;
  /**
   * For tests: where a thing is in the room, by the words `pressLabelled` takes: "Menu" (the arch), the world's tile by
   * its name, or anything on the open menu (console-sheet.ts, `whereIs`); and the menu's state.
   */
  sheet: { whereIs(label: string): [number, number, number] | null; readonly state: { rowsScroll: number; forward: string; lifted: number; chat: string } };
}

/**
 * Where the menu a headset shows comes in the order of drawing: over the room, whatever is nearer, and under the
 * visitor's own hands (`HANDS_ORDER`, input.ts), which are drawn after it.
 */
export const MENU_ORDER = 30;

export function createConsole(
  controls: Controls,
  opts: {
    renderer: THREE.WebGLRenderer;
    rig: THREE.Object3D;
    /** Ask for words on the kit's keyboard in the headset (`panels.keyboard.ask`): for a row to type in, and the chat panel. */
    ask?: AskWords;
    /**
     * Whether a hand is busy with something of the world's (a held blaster being aimed): its palm turned up then
     * doesn't bring the arch up. A hand pressing any of its buttons never does.
     */
    localPanel?: (section: string) => import("./ui/model.js").ConsolePanel | undefined;
    busy?: (hand: "left" | "right") => boolean;
    /** Keep a non-modal workspace on the same tracked arm until explicitly dismissed. */
    keepWrist?: (section: string) => boolean;
    /**
     * The boards of your world that people read: a lectern, a search panel, a wall of text. While somebody reads one,
     * what the kit says in a headset comes over its top edge, never over the board, and the first-time hint for the menu on
     * the wrist waits (board-read.ts, arm-hint.ts). The kit's own panels and keyboard count by themselves. Asked ten times
     * a second while something is being said or that hint is still to come, and never else.
     */
    reading?: () => Iterable<THREE.Object3D | null | undefined>;
  },
): XrConsole {
  const group = new THREE.Group();
  group.name = "nswp-console";
  group.visible = false;
  // The sheet shows one menu at a time: the world's own (its tile's tabs, in the world's colour) or BitPortal's.
  const ofMenu = (v: UiView): UiView => {
    if (controls.menuOf !== "world" || !v.world) return { ...v, sections: v.sections.filter((x) => !x.world) };
    return { ...v, sections: v.sections.filter((x) => x.world), theme: { ...v.theme, accent: v.world.accent } };
  };
  const sheetControls = new Proxy(controls, { get: (t, k) => (k === "view" ? () => ofMenu(t.view()) : Reflect.get(t, k, t)) }) as Controls;
  // The flat menu itself: the sheet, the bar under it, what is pointed at come forward, the chat panel beside it.
  const sm = createSheetMenu(sheetControls, { menuOrder: MENU_ORDER, ...(opts.localPanel && { localPanel: opts.localPanel }), motion: () => controls.theme.motion, shown: () => group.visible, worn: () => (mount === "wrist" ? arm || "lowered" : ""), waits: () => armDown, ...(opts.ask ? { ask: opts.ask } : {}), open: () => setOpen(true, "floating") });
  sm.root.visible = false;
  group.add(sm.root);
  // Words a scene asks for with no menu up are written on a sheet with this menu's look.
  setKeyLookOfPage(() => controls.view());
  setKeysSayOfPage((line) => controls.say(line), (line) => controls.unsay?.(line));
  /** A field of it was being written in as its arm went down: it is out of sight, and goes on in the same place with the next arm that comes up. */
  let armDown = false;
  /** Where the menu stands while a field of it is written in and no arm wears it: in front of the eyes. After it, back. */
  const front = createInFront();
  let inFront = false;
  let homing = false;
  /** Written in with no arm up to go home to: it stays as large as it was read, until an arm comes up or it is put away. */
  let staysNear = false;

  // ------------------------------------------- the arch and the world's tile
  // Two of the kit's glass tiles, as the flat menu's (ui/mark.ts): the arch, and the world's in its colour beside it.
  // Each a plane with a picture on it: no new shape. On the forearm while a palm is up; the arch alone floats low in
  // front only where no hand is tracked at all.
  const tileCanvas = () => {
    const c = document.createElement("canvas");
    c.width = ARM_TILE_PX.w;
    c.height = ARM_TILE_PX.h;
    return c;
  };
  const archCanvas = tileCanvas();
  const worldCanvas = tileCanvas();
  const tileMesh = (canvas: HTMLCanvasElement, name: string) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, canvas.height / canvas.width), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false }));
    m.name = name;
    m.renderOrder = MENU_ORDER;
    m.visible = false;
    // What a ray presses, about the tile's middle: never drawn, and on the arm larger than the tile (`ARM_TILE.press`).
    const pad = new THREE.Mesh(m.geometry, m.material);
    pad.visible = false;
    m.add(pad);
    return { mesh: m, pad, texture };
  };
  const arch = tileMesh(archCanvas, "nswp-arch");
  const worldTile = tileMesh(worldCanvas, "nswp-world-tile");
  // The arch on the arm and the world's tile beside it, in a group of their own that follows the forearm.
  const onArm = new THREE.Group();
  onArm.name = "nswp-on-arm";
  onArm.add(arch.mesh, worldTile.mesh);
  const gameAnchor = new THREE.Group();
  gameAnchor.visible = false;
  gameAnchor.position.set(0, 0.088, 0);
  onArm.add(gameAnchor);
  group.add(onArm);
  // What the kit says, low in view for a few seconds, whether or not the menu is open: in a headset the flat
  // controls' strip isn't drawn (said-line.ts).
  const said = createSaidLine(controls);
  group.add(said.object);
  const menuBox = new THREE.Box3();
  const beside: { at: THREE.Vector3; up: boolean; lies: THREE.Quaternion | null } = { at: new THREE.Vector3(), up: false, lies: null };
  const menuLies = new THREE.Quaternion();
  /** Where the said line goes while the menu is open: under it, at its own distance (said-line.ts). */
  const meshBox = new THREE.Box3();
  const toGroup = new THREE.Matrix4();
  const fromRoom = new THREE.Matrix4();
  const lower = new THREE.Vector3();
  const besideMenu = (onForearm: ArmPlace | null) => {
    if (!open || !said.showing) return null;
    // The menu's box in its own frame (the group's): its lower edge is its own, whichever way the menu lies.
    group.updateMatrixWorld(true);
    fromRoom.copy(group.matrixWorld).invert();
    menuBox.makeEmpty();
    const boxOf = (m: THREE.Mesh) => {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      return meshBox.copy(m.geometry.boundingBox!).applyMatrix4(toGroup.multiplyMatrices(fromRoom, m.matrixWorld));
    };
    sm.root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) menuBox.union(boxOf(m));
    });
    if (menuBox.isEmpty()) return null;
    beside.up = false;
    // The middle of that lower edge, in the room, and just below it. Under an upright menu, as ever. On the arm, where the
    // menu lies nearly flat, it is the edge nearest the eyes (the bar's): the words hang below the menu in view. Under
    // the middle of the box in the room, they were beneath the sheet, hidden by the menu they were about (2026-12-16).
    beside.at.set((menuBox.min.x + menuBox.max.x) / 2, menuBox.min.y, (menuBox.min.z + menuBox.max.z) / 2).applyMatrix4(group.matrixWorld);
    beside.lies = null;
    if (mount === "wrist") {
      // On the arm the line lies as the menu does, 1 cm below that edge along the menu itself, or below the arch and the
      // world's tile, which lie there too: over them it hid them, and took the presses meant for them.
      beside.lies = group.getWorldQuaternion(menuLies);
      let low = menuBox.min.y;
      for (const tile of [arch.mesh, worldTile.mesh]) if (tile.visible) low = Math.min(low, boxOf(tile).min.y);
      beside.at.add(lower.set(0, (low - menuBox.min.y) * group.scale.y - 0.01, 0).applyQuaternion(menuLies));
      // Beside the arch also where the menu is slid toward the hand (`FOREARM.aside`): along with it, the line's end and
      // its More were behind the fingers.
      const slid = onForearm?.aside ?? 0;
      if (onForearm && slid) beside.at.addScaledVector(lower.set(...onForearm.elbow), FOREARM.menu.along - FOREARM.aside.end + slid / 2);
      return beside;
    }
    const y = beside.at.y - 0.02;
    beside.at.lerp(head, 0.03);
    beside.at.y = y;
    return beside;
  };

  let open = false;
  /** Floating where no hand is tracked (or opened by the world), else on the arm of the hand turned palm up. */
  let mount: "wrist" | "floating" = "floating";
  let unfold = 1;
  let sinceRead = 0;
  let placed = false;
  /** Their menu is the arm's: they have hands or controllers, tracked just now or not. */
  let armVisitor = false;
  const hasWrist = (): boolean => armVisitor || (controls.theme.wrist !== "off" && controls.presence !== "hidden" && controls.hud !== "own" && handsCame);
  let settling = false;
  // Seconds in the headset this time, and whether a hand or controller has come in it (`ARM_MENU.waitS`).
  let presentFor = 0;
  let handsCame = false;
  /** The hand whose arm the arch is on, or "" for none: kept from frame to frame as in every world (arm-up.ts). */
  let arm: "left" | "right" | "" = "";
  const armKeeper = createArmKeeper();
  /** The hands pressing, or pointing at the arch, the world's tile or the menu, and for a moment after: neither takes the arm. */
  const inUse = createHandsInUse();
  /** The arm the other hand reaches for (arm-up.ts `createPointedArm`): and whether one does now, for the way to the arch. */
  const reach = createPointedArm();
  let pointedArm: "left" | "right" | "" = "";
  /** That arm got the arch by being reached for: any of its four sides may carry it (`armPlace`, `allRound`). */
  let armRound = false;
  /** What a ray rests on while the menu is put away: the arch or the world's tile. */
  let aimedTile: "open" | "world" | null = null;
  const tileMiddle = new THREE.Vector3();
  /** Where the last ray met the tile `tileOn` named. */
  let tileHit: THREE.Intersection | undefined;

  /**
   * The arch's spot is the way back to the game: a world whose arch is a toggle with its own interface
   * (`worldMenu`'s `toggle`), with BitPortal's menu open. The arch then wears the world's tile, and its press goes back.
   */
  const backToGame = () => open && controls.menuOf === "kit" && archSwaps(controls.view());
  /** The arch and the world's tile as they stand, for finding or pressing them by their words (console-tiles.ts). */
  const tilesNow = (): ConsoleTiles => ({ arch: arch.mesh, worldTile: worldTile.mesh, world: controls.view().world?.name ?? null, backToGame: backToGame() });
  const paintArch = (hot: boolean) => {
    if (backToGame()) paintWorldTile(archCanvas.getContext("2d")!, archCanvas.width, archCanvas.height, controls.view(), hot);
    else paintArchTile(archCanvas.getContext("2d")!, archCanvas.width, archCanvas.height, controls.theme, hot);
    arch.texture.needsUpdate = true;
  };
  let worldPainted = "";
  const paintWorld = (hot: boolean) => {
    // Read from the tile and the colours themselves, not from `controls.view()`: this is asked at every change, dozens
    // of them while a world is set up, headset or none, and the whole view builds every tab and row.
    const tile = controls.worldTile;
    const theme = controls.theme;
    const w = tile && { icon: tile.icon ?? null, ...(tile.picture ? { picture: tile.picture } : {}), accent: controls.worldColours.accent };
    const picture = w?.picture?.() ?? null;
    const sig = JSON.stringify([tile?.name, w?.icon, w?.accent, hot, theme.glass, picture ? 1 : 0]);
    if (sig === worldPainted && !picture) return;
    worldPainted = sig;
    paintWorldTile(worldCanvas.getContext("2d")!, worldCanvas.width, worldCanvas.height, { theme, world: w }, hot);
    worldTile.texture.needsUpdate = true;
  };

  // ----------------------------------------------------------- the hands
  /** The menu on the arm, held where it was for them as a trigger was pulled on it: by which hand, for how long, and where. */
  let still: { by: "left" | "right" | ""; s: number; at: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  /** The last frame each hand's ray was on the open menu. */
  const onMenuAt = { left: -9, right: -9 };
  let frameNo = 0;
  const holdStill = (by: "left" | "right" | "") => {
    if (!by || by === arm || !open || !placed || mount !== "wrist" || (!sm.writing && frameNo - onMenuAt[by] > 1)) return;
    // Kept where it is for THEM, not for the room: they may be walking.
    opts.rig.updateWorldMatrix(true, false);
    const from = opts.rig.getWorldQuaternion(new THREE.Quaternion()).invert();
    still = { by, s: 0, at: opts.rig.worldToLocal(group.position.clone()), turn: from.multiply(group.quaternion) };
  };
  // The grip spaces move with a tracked controller or hand. Which hand each is arrives when it connects.
  // `held` is the controller's grip, or for a bare hand the one a controller would have on the same forearm (`bareGrips`).
  const grips = [0, 1].map((i) => {
    const grip = opts.renderer.xr.getControllerGrip(i);
    const bare = new THREE.Object3D();
    bare.name = "nswp-bare-forearm";
    bare.visible = false;
    const info = { held: grip as THREE.Object3D, bare, wrist: null as XRJointSpace | null, hand: "" as "left" | "right" | "" };
    grip.addEventListener("connected", ((e: { data?: Partial<XRInputSource> }) => {
      const h = e.data?.handedness;
      info.hand = h === "left" || h === "right" ? h : "";
      info.wrist = e.data?.hand?.get?.("wrist") ?? null;
      info.held = info.wrist ? bare : grip;
      bare.visible = false;
    }) as never);
    grip.addEventListener("disconnected", (() => {
      if (still?.by === info.hand) still = null;
      if (info.hand) pulled[info.hand] = false;
      info.hand = "";
      info.wrist = null;
      info.held = grip;
      bare.visible = false;
    }) as never);
    // The pull of a trigger on the menu, and its release, which is told after the press itself: the menu stands still between.
    grip.addEventListener("selectstart", (() => {
      if (info.hand) pulled[info.hand] = true;
      holdStill(info.hand);
    }) as never);
    grip.addEventListener("selectend", (() => {
      if (info.hand) pulled[info.hand] = false;
      if (still?.by === info.hand) still = null;
    }) as never);
    opts.rig.add(grip, bare);
    return info;
  });
  /**
   * The bare hands' forearms this frame, from their wrist joints. three.js reads a tracked hand's grip only where nobody
   * draws its joints, and the kit does; and that grip isn't turned to the forearm as a controller's is (`armGripFromWrist`).
   */
  const bareGrips = () => {
    const frame = opts.renderer.xr.getFrame?.() ?? null;
    const space = opts.renderer.xr.getReferenceSpace?.() ?? null;
    for (const g of grips) {
      if (!g.wrist) continue;
      let pose: XRJointPose | undefined;
      try {
        pose = frame && space && g.hand ? frame.getJointPose?.(g.wrist, space) : undefined;
      } catch {
        pose = undefined;
      }
      g.bare.visible = !!pose;
      if (!pose || !g.hand) continue;
      const m = pose.transform.matrix;
      const own = armGripFromWrist({ at: [m[12]!, m[13]!, m[14]!], y: [m[4]!, m[5]!, m[6]!], z: [m[8]!, m[9]!, m[10]!] }, g.hand);
      gripZ.set(...own.z);
      palm.set(...own.palm).multiplyScalar(g.hand === "left" ? 1 : -1);
      g.bare.position.set(...own.at);
      g.bare.quaternion.setFromRotationMatrix(basis.makeBasis(palm, across.crossVectors(gripZ, palm), gripZ));
      g.bare.updateMatrixWorld(true);
    }
  };

  const head = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const want = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const menuTurn = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  const gripZ = new THREE.Vector3();
  const rayGrip = new THREE.Vector3();
  const menuUp = new THREE.Vector3();
  const part = new THREE.Box3();
  /** The face of the forearm seen last frame and the edge the menu was beside, and on which arm, so neither flickers. */
  let armSeen: ArmKept | undefined;
  let armSeenOn = "";
  const flatTurn = new THREE.Quaternion();
  const groupTurn = new THREE.Quaternion();
  /** The lowest edge of what the menu shows, below the group's middle at its own size: its sheet, its bar, its chat. */
  const menuFoot = () => {
    let low = 0;
    sm.root.updateMatrix();
    for (const c of sm.root.children) {
      const g = (c as THREE.Mesh).geometry;
      if (!c.visible || !g) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      c.updateMatrix();
      part.copy(g.boundingBox!).applyMatrix4(c.matrix).applyMatrix4(sm.root.matrix);
      low = Math.min(low, part.min.y);
    }
    return low;
  };
  /** How wide the open menu's bar is on the arm. A workspace (the Forge's palette) keeps its own place: none, for it. */
  const armBar = () => (sm.writing ? barWas : (barWas = sm.layout?.workspace ? 0 : sm.barWide(controls.presence) * ARM_MENU.scale));
  /** The same while a field of it is written in, with the bar away: the menu keeps its place on the arm. */
  let barWas = 0;
  /** Where the arch and the menu go on the arm's forearm this frame (arm-up.ts `armPlace`). */
  const placeOnArm = (grip: THREE.Object3D, side: "left" | "right"): ArmPlace => {
    grip.getWorldPosition(hand);
    grip.getWorldQuaternion(turned);
    palmOf(grip, side, palm);
    gripZ.set(0, 0, 1).applyQuaternion(turned);
    if (armSeenOn !== side) armSeen = undefined;
    const place = armPlace({ at: [hand.x, hand.y, hand.z], palm: [palm.x, palm.y, palm.z], z: [gripZ.x, gripZ.y, gripZ.z] }, side, [head.x, head.y, head.z], armSeen, open ? armBar() : undefined, armRound);
    armSeen = { seen: place.seen, edge: place.edge, aside: place.aside, sideways: place.sideways };
    armSeenOn = side;
    return place;
  };

  /**
   * The way a hand's palm faces, in the room. A grip space's x runs across the palm (WebXR, "grip space"): out of
   * the palm of the left hand, into the palm of the right.
   */
  const palmOf = (grip: THREE.Object3D, side: "left" | "right", out: THREE.Vector3) => {
    grip.getWorldQuaternion(turned);
    return out.set(side === "left" ? 1 : -1, 0, 0).applyQuaternion(turned);
  };
  /** The triggers and pinches down now: a bare hand has no buttons in some headsets. */
  const pulled = { left: false, right: false };
  const rayTurn = new THREE.Quaternion();
  /** A hand as the rule for the other one's reach needs it (`createPointedArm`): where it points, and what it is busy with. */
  const reaching = (h: ArmHand, i: number): PointingArmHand => {
    const session = opts.renderer.xr.getSession();
    const pad = [...(session?.inputSources ?? [])].find((s) => s.handedness === h.side)?.gamepad;
    const ray = opts.renderer.xr.getController?.(i);
    let points: PointingArmHand["ray"] = null;
    if (ray?.visible) {
      ray.getWorldPosition(rayGrip);
      gripZ.set(0, 0, -1).applyQuaternion(ray.getWorldQuaternion(rayTurn));
      points = { at: [rayGrip.x, rayGrip.y, rayGrip.z], toward: [gripZ.x, gripZ.y, gripZ.z] };
    }
    gripZ.set(0, 0, 1).applyQuaternion(grips[i]!.held.getWorldQuaternion(rayTurn));
    return {
      ...h,
      z: [gripZ.x, gripZ.y, gripZ.z],
      ray: points,
      holds: handHolds(opts.rig, h.side) || !!opts.busy?.(h.side),
      pressing: pulled[h.side] || !!pad?.buttons.some((b) => b.pressed) || !!pad?.axes?.some((a) => Math.abs(a) > ARM_POINT.stick),
    };
  };
  /**
   * A hand pressing anything, or busy with something of the world's, doesn't bring the arch up. Nor does one that
   * pressed, or pointed at the menu, a moment ago (`inUse`): it doesn't take the menu from the other arm.
   */
  const handBusy = (side: "left" | "right") => {
    if (opts.busy?.(side)) return true;
    const session = opts.renderer.xr.getSession();
    for (const source of session?.inputSources ?? []) {
      if (source.handedness !== side || !source.gamepad) continue;
      if (source.gamepad.buttons.some((b) => b.pressed)) {
        inUse.use(side);
        return true;
      }
    }
    return inUse.busy(side);
  };
  /** What a ray rests on of the console's: the said line's More, the menu, the world's tile or the arch. */
  const pickOn = (raycaster: THREE.Raycaster): string | null => {
    if (!group.visible) return null;
    // A said line with the rest behind More, low in view or under the open menu: More, pressed by a ray.
    if (said.hit(raycaster)) return SAID_MORE;
    const tile = tileOn(raycaster);
    // Just opened, it stands where the last frame left the group, at another size: no ray is on it before its own first frame.
    if (open && placed && !armDown) {
      const onSheet = sm.pick(raycaster);
      // On the arm the arch and the world's tile stand off the skin, a little nearer the eyes than the menu beside them:
      // a ray that meets one as it is drawn, before the menu, is on it. The unseen room round it is never the menu's.
      const drawn = onSheet && tile ? raycaster.intersectObject((tile === "world" ? worldTile : arch).mesh, false)[0] : undefined;
      if (onSheet && !(drawn && drawn.distance < sm.far)) return onSheet;
    }
    // Met in the unseen room round a tile, the pointer's dot stays on the tile's edge: never in the air beside it.
    if (tile && tileHit) {
      const { mesh } = tile === "world" ? worldTile : arch;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      mesh.localToWorld(mesh.geometry.boundingBox!.clampPoint(mesh.worldToLocal(tileHit.point), tileHit.point));
      noteHit(raycaster, tileHit);
    }
    return tile;
  };
  /** The tile a ray rests on; where their pressed areas meet, the one whose middle is nearer. */
  const tileOn = (raycaster: THREE.Raycaster): "open" | "world" | null => {
    let on: "open" | "world" | null = null;
    let least = Infinity;
    tileHit = undefined;
    for (const [name, tile] of [["world", worldTile], ["open", arch]] as const) {
      const hit = tile.mesh.visible ? raycaster.intersectObject(tile.pad, false)[0] : undefined;
      const off = hit ? hit.point.distanceTo(tile.mesh.getWorldPosition(tileMiddle)) : Infinity;
      if (off < least) [on, least, tileHit] = [name, off, hit];
    }
    return on;
  };
  /** The hand a ray on the console comes from: the tracked grip it starts nearest. */
  const pointedBy = (raycaster: THREE.Raycaster) => {
    const o = raycaster.ray.origin;
    const hands = grips.filter((g) => g.hand && g.held.visible).map((g) => ({ side: g.hand as "left" | "right", at: g.held.getWorldPosition(rayGrip).toArray() as [number, number, number] }));
    return rayHand([o.x, o.y, o.z], hands);
  };

  // Something asks for the controls on one of their sections ("show:<section>": the kit's first-time question,
  // someone's picture pressed): in a headset the menu opens there, floating, as the flat menu does on a screen.
  controls.onSignal((name) => {
    // Put away again by what brought it up ("hide:<section>": the first-time note, gone by itself), if it is still there.
    if (name.startsWith("hide:")) {
      if (panelWaits?.section === name.slice(5)) panelAtWrist(null);
      if (open && sm.section === name.slice(5)) setOpen(false, mount);
      return;
    }
    // Something pressed in the menu that needs the room clear (comment-tool.ts).
    if (name === "closeMenu") {
      panelAtWrist(null);
      return void (open && setOpen(false, mount));
    }
    // The question they were shown is over: back to where they were, unless they have gone to another tab since.
    if (name === `away:${VR_ASKS_TAB}`) {
      asksAtWrist(false);
      const by = cameBy;
      cameBy = null;
      if (!by || !open || sm.section !== VR_ASKS_TAB) return;
      sm.section = by.section;
      sm.scrolled = by.at;
      if (!by.open) setOpen(false, mount);
      return;
    }
    if (!name.startsWith("show:") || !opts.renderer.xr.isPresenting) return;
    const were = { open, section: sm.section, at: sm.scrolled };
    // Out of sight with what is being written in it: another tab ends that, and waits at the wrist as with the menu put away.
    if (armDown && sm.section !== name.slice(5)) setOpen(false, "wrist");
    if (name === `show:${VR_ASKS_TAB}`) {
      if (!(open && sm.section === VR_ASKS_TAB)) cameBy = were;
      // Where their menu is, if it is up. Else on the wrist, once they turn it up: never by itself in front of the face.
      if (!open && !arm && hasWrist()) return asksAtWrist(true);
      if (open) {
        controls.menuOf = "kit";
        sm.section = VR_ASKS_TAB;
        return;
      }
    }
    const section = name.slice(5);
    const of = controls.view().sections.find((x) => x.id === section)?.world ? "world" : "kit";
    controls.menuOf = of;
    if (!open && waitsForArm(section)) return;
    sm.section = section;
    setOpen(true, arm ? "wrist" : "floating");
  });
  /** Where they were as a question came up in the menu (ui/vr-way.ts). */
  let cameBy: { open: boolean; section: string; at: number } | null = null;
  /** A question waits for the wrist to be turned up, and a line says so. */
  let askWaits = false;
  const asksAtWrist = (next: boolean) => {
    if (next) panelAtWrist(null);
    askWaits = next;
    if (controls.rowsNow) controls.rowsNow.waits = next ? "BitLogin is asking. Look at your wrist." : "";
  };
  /** What a page opened while no wrist was up: there as soon as one is. */
  let panelWaits: { section: string; of: "kit" | "world"; s: number } | null = null;
  const panelAtWrist = (next: typeof panelWaits) => {
    // Only its own line is taken back: a question's stays.
    if (panelWaits && controls.rowsNow?.waits === ON_THE_WRIST.line) controls.rowsNow.waits = "";
    panelWaits = next;
  };
  /** Seconds since a hand or controller was last tracked. */
  let lostFor = 0;
  /** The last hands tracked were bare ones. At rest a headset doesn't see them, however long: they are still there. */
  let bareHands = false;
  /** Whether they have hands or controllers to turn a wrist up with, tracked now or a moment ago. */
  const wristNear = () => controls.theme.wrist !== "off" && controls.presence !== "hidden" && controls.hud !== "own" && handsCame && (bareHands || lostFor < ARM_MENU.waitS);
  /**
   * This section waits for a wrist, where none is up and they have one. One that stays on an arm up or down doesn't wait, nor
   * does the kit's first-time note: it floats up by itself, as the owner asked (2026-12-11), for somebody who may not know
   * of the wrist yet.
   */
  const waitsForArm = (section: string): boolean => {
    if (arm || !wristNear() || KIT_QUESTION_TABS.includes(section) || opts.keepWrist?.(section)) return false;
    // A question of BitLogin's goes first, and this is what they come back to after it.
    if (askWaits) cameBy = { open: true, section, at: 0 };
    else panelAtWrist({ section, of: controls.menuOf, s: 0 });
    return true;
  };
  /** Opened some other way than by the wrist turned up, with no tab named: what waits there is what it opens on. */
  const toWhatWaits = (): boolean => {
    if (!askWaits && panelWaits) {
      const { section, of } = panelWaits;
      controls.menuOf = of;
      sm.section = section;
      return true;
    }
    if (!askWaits) return false;
    asksAtWrist(false);
    controls.menuOf = "kit";
    sm.section = VR_ASKS_TAB;
    return true;
  };
  /** Closed by a press of theirs, and not as an arm went down: on a question that is a no (ui/vr-way.ts). */
  const closePressed = () => {
    if (open && sm.section === VR_ASKS_TAB) {
      cameBy = null;
      controls.signal(`closed:${VR_ASKS_TAB}`);
    }
    setOpen(false, mount);
  };
  const setOpen = (next: boolean, where: "wrist" | "floating" = "floating") => {
    panelAtWrist(null);
    if (open === next && mount === where) return;
    still = null;
    if (!next) sm.away();
    if (open !== next) controls.signal(next ? "menuOpen" : "menuClose");
    open = next;
    mount = where;
    armDown = false;
    staysNear = false;
    placed = false;
    aimedTile = null;
    // Floating, it unfolds upward as it opens. On the arm it is there whole from its first frame, where it will stay: an
    // unfolding sheet moved its tabs up to 10 cm in its first half second, under a press already on its way (and its
    // place on the arm follows its height, so that moved too).
    unfold = controls.theme.motion && next && where !== "wrist" ? 0 : 1;
    sm.root.scale.set(1, unfold < 1 ? 0.2 : 1, 1);
    sm.root.visible = next;
    sm.aim(null);
    // The horizontal menu with its bar, always: smaller on the arm.
    if (next) sm.paint("floating");
    paintArch(false);
    paintWorld(false);
  };
  /** The arch pressed: BitPortal's menu. The world's tile: the world's own, or its press. Pressed again, put away. */
  const openMenu = (which: "kit" | "world") => {
    if (!armHint.done) armFound();
    const w = controls.view().world;
    // The arch, worn as the game's tile while BitPortal's menu is open: back to the game, as Close puts the menu away
    // (the game hears menuClose; its press would toggle its own menu).
    if (which === "kit" && backToGame()) return closePressed();
    if (which === "world" && w?.press) {
      controls.worldTile?.press?.();
      return;
    }
    if (which === "world" && !w) return;
    if (open && controls.menuOf === which) return closePressed();
    controls.menuOf = which;
    sm.section = which === "world" ? (w?.tabs[0] ?? "") : "";
    if (which === "kit") toWhatWaits();
    if (open) sm.paint("floating");
    else setOpen(true, arm ? "wrist" : "floating");
  };

  const stop = controls.subscribe(() => {
    if (open) sm.paint("floating");
    paintArch(aimedTile === "open");
    paintWorld(aimedTile === "world");
  });
  void stop;
  paintArch(false);

  // What is said is never over a board somebody is reading: it goes by the board instead (board-read.ts).
  let readBoard: THREE.Object3D | null = null;
  /** The board the line goes by, for a moment after the eyes have left it too. */
  let lineBy: THREE.Object3D | null = null;
  let readAt = 0;
  let lookedAt = -Infinity;
  let lookedFor = "";
  const lookAtBoards = (now: number) => {
    const words = said.showing;
    if (armHint.done && !words) {
      readBoard = lineBy = null;
      lookedFor = "";
      return;
    }
    // A line just said is placed by a look of its own: never a tenth of a second over the board first.
    if (words === lookedFor && now - lookedAt < BOARD_READ.lookS) return;
    [lookedAt, lookedFor] = [now, words];
    const boards = [...(opts.reading?.() ?? [])];
    readBoard = boardRead(boards, head, facing, readBoard);
    if (readBoard) [lineBy, readAt] = [clearBoard(boards, readBoard, head), now];
    else if (now - readAt > BOARD_READ.keepS) lineBy = null;
  };
  /** Where the line goes by a board; null for low in front of the eyes, as ever. */
  const besideBoard = () => {
    if (!lineBy || !said.showing) return null;
    const up = byBoard(lineBy, head, beside.at);
    // Put away a moment ago.
    if (up === null) return (lineBy = null);
    beside.up = up;
    beside.lies = null;
    return beside;
  };

  // Said once ever, the first time in a headset: where the menu is now there is no floating arch. Not while somebody is
  // reading, and not to somebody who has opened the menu (arm-hint.ts).
  const armHint = createArmHint();
  let hintKnown = false;
  const armFound = () => {
    armHint.stop();
    try {
      localStorage.setItem(FOUND_ARM, "1");
    } catch {
      /* known for this visit, then */
    }
  };
  const tellOfArm = () => {
    if (!hintKnown) {
      hintKnown = true;
      try {
        if (localStorage.getItem(FOUND_ARM)) armHint.stop();
      } catch {
        /* said each visit, then */
      }
    }
    const now = performance.now() / 1000;
    lookAtBoards(now);
    if (!armHint.frame(now, !!readBoard, !!said.showing)) return;
    armFound();
    controls.say(FIND_ARM_LINE);
    lookAtBoards(now);
  };

  const con: XrConsole = {
    group, gameAnchor,
    guideSheet(slot) {
      if (!open || !group.visible || (mount === "wrist" && arm && grips[slot]?.hand === arm)) return null;
      return sm;
    },
    get workspaceSurface() {
      return open && !sm.writing && opts.keepWrist?.(sm.section) ? sm.surface : null;
    },
    grabSlider(hit) {
      return con.workspaceSurface ? sm.grabSlider(hit) : null;
    },
    get open() {
      return open;
    },
    get section() {
      return open ? sm.section : "";
    },
    get onPage() {
      if (!open) return "";
      // BitLogin's questions share one tab and its buttons: each question is a page of its own.
      const asked = sm.section === VR_ASKS_TAB ? (worldSigner().confirming?.confirm ?? "") : "";
      return `${controls.menuOf}:${sm.section}:${asked}`;
    },
    get saying() {
      return said.showing;
    },
    get lowered() {
      return armDown;
    },
    get scrolling() {
      return open && !armDown && sm.holding;
    },
    sheet: {
      // The arch and the world's tile first, by the words that press them; then the menu's own.
      whereIs: (label: string) => (tileNamed(label, tilesNow()) ? whereTile(label, tilesNow()) : null) ?? sm.whereIs(label),
      get state() {
        return sm.state;
      },
    },
    setOpen(next, where) {
      if (next && !open && !(askWaits && toWhatWaits()) && where !== "here" && waitsForArm(sm.section)) return;
      setOpen(next, arm ? "wrist" : "floating");
    },
    ask: (o) => (open ? sm.ask(o) : null),
    pick(raycaster) {
      const hit = pickOn(raycaster);
      // Not the said line: it comes and goes by itself, and a forearm turned up to take the menu pointed its hand at it,
      // which held the menu off that arm until the line had gone (8 s in the trial, 2026-12-22).
      if (hit && hit !== SAID_MORE) {
        const side = pointedBy(raycaster);
        if (side) inUse.use(side);
        if (side && open && hit !== "open" && hit !== "world") onMenuAt[side] = frameNo;
      }
      return hit;
    },
    pointedBeside(raycaster) {
      const side = open ? pointedBy(raycaster) : "";
      // A hand that comes from elsewhere may be the wrist being looked at, and a palm turned up asks for the menu: those get it.
      if (!side || !inUse.busy(side)) return;
      const grip = grips.find((g) => g.hand === side)?.held;
      if (grip && palmOf(grip, side, palm).y <= ARM_UP.up) inUse.use(side);
    },
    aim(hit) {
      if (open && hit !== "open" && hit !== "world" && hit !== SAID_MORE) sm.aim(hit);
      else if (open) sm.aim(null);
      const next = hit === "open" || hit === "world" ? hit : null;
      if (next === aimedTile) return;
      aimedTile = next;
      paintArch(aimedTile === "open");
      paintWorld(aimedTile === "world");
    },
    boards() {
      if (!group.visible) return [];
      const line = said.board();
      const tiles = ([["world", worldTile], ["open", arch]] as const).filter(([, tile]) => tile.mesh.visible);
      return [
        ...(line ? [line] : []),
        // A hand that reaches for the wrist is shown the way to the arch there, as to an open menu.
        ...tiles.map(([id, tile]) => ({ surface: tile.pad, width: 1, height: 1, boxes: [{ id, x: 0, y: 0, w: 1, h: 1 }], menu: !!arm && pointedArm === arm, ...(arm && { worn: arm }) })),
        ...(open && placed && !armDown ? sm.boards(mount === "wrist" && arm ? arm : undefined) : []),
      ];
    },
    press(hit) {
      // The rest in place: on the said line and in the menu's own strip alike (`said:more`).
      if (hit === SAID_MORE) return controls.signal("said:more");
      if (hit === "open") return openMenu("kit");
      if (hit === "world") return openMenu("world");
      if (!open || hit === "pane") return;
      controls.signal("menuUsed");
      if (sm.press(hit) === "close") closePressed();
      sinceRead = 1;
    },
    update(dt, camera, presenting) {
      inUse.frame(dt);
      frameNo++;
      if (!presenting) {
        panelAtWrist(null);
        still = null;
        lostFor = 0;
        said.update(dt, head, facing, group, false);
        armHint.away();
        readBoard = lineBy = null;
        if (group.visible) {
          group.visible = false;
          armKeeper.drop();
          arm = "";
          setOpen(false);
        }
        presentFor = 0;
        handsCame = bareHands = false;
        return;
      }
      presentFor += dt;
      camera.getWorldPosition(head);
      camera.getWorldDirection(facing);
      tellOfArm();
      const t = controls.theme;
      const presence = controls.presence;

      // Either hand turned palm up, near and in view, held a moment: the arch on that forearm. Turned back a moment,
      // it goes, and the menu with it if it was opened there. A hidden console answers to nothing but the world, and
      // so does a HUD of the world's own, until the world calls it.
      const own = controls.hud === "own";
      const armsOn = t.wrist !== "off" && presence !== "hidden" && !own;
      bareGrips();
      const tracked = grips.filter((g) => g.hand && g.held.visible);
      if (tracked.length) bareHands = tracked.some((g) => g.wrist);
      if (grips.some((g) => g.hand)) handsCame = true;
      lostFor = tracked.length ? 0 : lostFor + dt;
      // A visitor with hands or controllers, whose poses may not be tracked yet: their menu is the arm's, and its size.
      // Nothing tracked for the first seconds after a crossing is a Quest's hands still on their way, not a visitor
      // without hands (the owner's Quest, 2026-12-16: the menu opened then came up full size, 1 m ahead, and stayed).
      armVisitor = armsOn && (handsCame || presentFor < ARM_MENU.waitS);
      const pinned = armsOn && open && opts.keepWrist?.(sm.section);
      let nowUp: "left" | "right" | "" = "";
      let atOnce = false;
      pointedArm = "";
      if (armsOn) {
        // The menu open in front of the eyes, and a bare hand pointing: it shows its back, as a watch looked at does, and took the
        // menu to its own wrist, where it can't press it. There a bare hand takes it with its palm turned up, and no other way.
        const inFrontOfThem = open && mount === "floating";
        const seen: ArmHand[] = tracked.map((g) => {
          const side = g.hand as "left" | "right";
          g.held.getWorldPosition(hand);
          palmOf(g.held, side, palm);
          const points = inFrontOfThem && !!g.wrist && palm.y <= ARM_UP.up;
          return { side, at: [hand.x, hand.y, hand.z], palm: [palm.x, palm.y, palm.z], busy: handBusy(side) || points };
        });
        const [eyes, ahead] = [[head.x, head.y, head.z], [facing.x, facing.y, facing.z]] as const;
        // The other hand reaches for a wrist: the arch is there, however that arm is turned, and what is opened there stays.
        const menu = !open || armDown ? "away" : mount === "wrist" && !pinned ? "arm" : "front";
        const reached = reach.frame(dt, seen.map((h, i) => reaching(h, grips.indexOf(tracked[i]!))), eyes, ahead, arm, menu);
        // The hand that reaches is using the menu: its own wrist, its back to the eyes, never takes it.
        if (reached.by) {
          inUse.use(reached.by);
          pointedArm = reached.arm;
        }
        atOnce = !!reached.arm;
        armRound = reached.round;
        nowUp = reached.arm || palmUpNow(seen, eyes, ahead, arm);
      }
      // A persistent workspace can open before the first palm-up gesture.
      // Use the existing arm if possible, otherwise prefer the left hand.
      if (pinned) {
        const grip = tracked.find(g => g.hand === arm) ?? tracked.find(g => g.hand === "left") ?? tracked[0];
        if (grip) nowUp = grip.hand as "left" | "right";
      }
      const step = armKeeper.frame(dt, nowUp, atOnce);
      arm = step.arm;
      // Such a workspace never stands in the air first, for the moment a wrist turned up is waited for.
      if (pinned && nowUp && !arm) {
        armKeeper.take(nowUp);
        arm = nowUp;
      }
      // Written in, it waits for the arm instead (`armDown`, below).
      if (step.dropped && open && mount === "wrist" && !sm.writing) {
        // An arm that goes down answers nothing: the question is there again as it comes up.
        if (sm.section === VR_ASKS_TAB && !pinned) asksAtWrist(true);
        setOpen(!!pinned, pinned ? "floating" : "wrist");
      }
      const armGrip = arm ? tracked.find((g) => g.hand === arm)?.held : undefined;
      // The arm that wears the menu lost for a moment (the other hand over it, a controller put down): the menu keeps its
      // place, and goes as an arm that went down does (`ARM_UP.hideAfter`), never up into the air. While a window of the
      // browser's has the hands ("visible-blurred"), it waits in front, as before.
      const session = opts.renderer.xr.getSession();
      const armLost = !!arm && !armGrip && open && placed && mount === "wrist" && !pinned && (session?.visibilityState ?? "visible") === "visible";
      if (arm && !armGrip && !armLost) {
        if (pinned && !sm.writing) setOpen(true, "floating");
        armKeeper.drop();
        arm = "";
      }
      // An arm that goes down while a field is written in takes the menu out of sight and ends nothing: the words, the tab and
      // the place in them are there again as an arm comes up. While a window of the browser's has the hands (the headset's own
      // keyboard), it stays in sight where it was.
      const written = open && mount === "wrist" && sm.writing;
      const seen = (session?.visibilityState ?? "visible") === "visible";
      const down = written && !arm && (armDown || seen);
      // Over while it was out of sight (the page took its question back): put away, as a menu on a lowered arm is.
      if (armDown && !written && !arm && !pinned) setOpen(false, "wrist");
      if (down !== armDown) {
        armDown = down;
        sm.root.visible = open && !down;
        still = null;
        if (down) sm.aim(null);
        // It comes up where the arm is, never sliding there from where it went out of sight.
        else placed = false;
      }

      // Nothing tracked at all (gaze and pinch): the arch floats low in front, the one way to the menu there.
      // Bare hands at rest are out of the headset's sight: they come up with the arch on their wrist, and none floats meanwhile.
      const floats = tracked.length === 0 && !bareHands && presence !== "hidden" && !own;
      const showTiles = !!armGrip || (floats && !open);
      arch.mesh.visible = showTiles;
      // A toggle has no tile beside the arch: the arch wears it while BitPortal's menu is open.
      // Read from the world's tile itself, not from `controls.view()`: this runs every frame in a headset, and the whole
      // view (every section, item and card) cost a tenth of the main thread on Cyberspace's arrival (Performance,
      // 2026-12-15, 2.1 s of 23.8 s busy). The view is built only when the answer needs it: BitPortal's menu open on the arm.
      const tile = controls.worldTile;
      worldTile.mesh.visible = showTiles && !!armGrip && !!tile && !(!!tile.press && tile.toggle === true) && !(open && controls.menuOf === "kit" && archSwaps(controls.view()));

      const flat = hypot(facing.x, facing.z) || 1;
      const onForearm = armGrip ? placeOnArm(armGrip, arm as "left" | "right") : null;
      gameAnchor.visible = !!onForearm && !open;
      if (onForearm && !open && toWhatWaits()) setOpen(true, "wrist");
      if (panelWaits) {
        panelWaits.s += dt;
        const { section, of, s } = panelWaits;
        if (!wristNear()) {
          // No hands after all: where it opens without them.
          controls.menuOf = of;
          sm.section = section;
          setOpen(true, "floating");
        } else if (s > ON_THE_WRIST.forS) panelAtWrist(null);
        else if (s > ON_THE_WRIST.sayAfterS && controls.rowsNow && !controls.rowsNow.waits) controls.rowsNow.waits = ON_THE_WRIST.line;
      }
      // Opened before a forearm was there to hold it, at the arm's size: once one turns up, it goes on to it.
      // Written in, it stays on the arm like that. In front of the eyes it stands only where no arm wears it, and a page's
      // own panel stays where it is even then: it is as large as it was read.
      if (open && mount === "floating" && armVisitor && onForearm) setOpen(true, "wrist");
      const typing = open && sm.writing && mount === "floating" && !sm.writingOnPanel;
      if (typing !== inFront) {
        inFront = typing;
        front.begin(t.motion);
        // Written, and no arm up to go home to: it stays near, with what came of the words, until one is.
        homing = !typing;
        staysNear = !typing && open && !onForearm;
        if (staysNear) mount = "floating";
      }
      if (typing) {
        front.update(dt, camera, group);
        group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, 1, t.motion ? Math.min(1, dt * 14) : 1));
        placed = true;
      } else if (open && mount === "wrist" && onForearm) {
        // The menu lying flat beside the forearm in its plane, its lower edge at `foot`, turning with the arm's roll and
        // never to the eyes (`armPlace`): moving with the arm, eased, so a shaky hand doesn't shake it.
        const m = onForearm.menu;
        menuUp.set(...m.up);
        want.set(...m.foot).addScaledVector(menuUp, -menuFoot() * ARM_MENU.scale);
        basis.makeBasis(new THREE.Vector3(...m.right), menuUp, new THREE.Vector3(...m.face));
        menuTurn.setFromRotationMatrix(basis);
        if (still && (still.s += dt) > ON_THE_WRIST.stillS) still = null;
        if (!placed) {
          group.position.copy(want);
          group.quaternion.copy(menuTurn);
        } else if (still) {
          // Under a held trigger: a button never slides away between the pull and the release.
          group.position.copy(opts.rig.localToWorld(want.copy(still.at)));
          opts.rig.getWorldQuaternion(group.quaternion).multiply(still.turn);
        } else {
          group.position.lerp(want, Math.min(1, dt * 14));
          group.quaternion.slerp(menuTurn, Math.min(1, dt * 14));
        }
        placed = true;
        group.scale.setScalar(ARM_MENU.scale);
      } else if (armLost || written) {
        // Where it was, or out of sight.
      } else if (!open && armGrip) {
        // Put away on the arm: the group is where the arch is, and the arch is placed from it.
        armGrip.getWorldPosition(hand);
        group.position.copy(hand);
        group.quaternion.identity();
        group.scale.setScalar(1);
        placed = false;
      } else {
        // Open with no forearm to hold it, for a visitor whose hands are the way to it: the arm's size, near, where a
        // forearm would hold it (`ARM_MENU.ahead`), so it is the same size to the eyes as it will be on the arm.
        const near = open && armVisitor && !staysNear;
        group.scale.setScalar(near ? ARM_MENU.scale : 1);
        const reach = near ? ARM_MENU.ahead : open ? 1.05 : 0.75;
        want.set(head.x + (facing.x / flat) * reach, Math.max(0.4, head.y - (near ? ARM_MENU.below : open ? 0.18 : 0.52)), head.z + (facing.z / flat) * reach);
        if (!placed) {
          group.position.copy(want);
          placed = true;
          settling = false;
        } else if (open) {
          // Open, it stays where it opened, so it can be aimed at. Walk away and it closes.
          // A question of BitLogin's, or what came of it, comes along instead.
          if (hypot(head.x - group.position.x, head.z - group.position.z) > 2.6) sm.section === VR_ASKS_TAB ? (placed = false) : setOpen(false);
          else if (homing) {
            group.position.lerp(want, Math.min(1, dt * 14));
            homing = group.position.distanceTo(want) > 0.01;
          }
        } else {
          // Closed, the arch keeps to the visitor's side, but lazily: it moves once they have turned or walked well away.
          if (group.position.distanceTo(want) > 0.6) settling = true;
          if (settling) {
            group.position.lerp(want, Math.min(1, dt * 6));
            if (group.position.distanceTo(want) < 0.02) settling = false;
          }
        }
        group.rotation.set(0, Math.atan2(head.x - group.position.x, head.z - group.position.z), 0);
      }
      // The tiles, placed once the group is: a watch face just behind the wrist, flat on the face of the forearm the
      // eyes see and turning with it, its up toward the thumb's side, and the world's tile beside it towards the elbow
      // (`armPlace`). Their size is their own, whatever the menu's.
      group.updateMatrixWorld(true);
      if (armGrip && onForearm) {
        along.set(...onForearm.elbow);
        want.set(...onForearm.tiles);
        onArm.position.copy(group.worldToLocal(want));
        onArm.scale.setScalar(1 / group.scale.x);
        const a = onForearm.arch;
        basis.makeBasis(across.set(...a.right), menuUp.set(...a.up), new THREE.Vector3(...a.face));
        flatTurn.setFromRotationMatrix(basis);
        group.getWorldQuaternion(groupTurn);
        onArm.quaternion.copy(groupTurn.invert().multiply(flatTurn));
        const archW = ARM_TILE.width;
        for (const tile of [arch, worldTile]) tile.pad.scale.setScalar(ARM_TILE.press / archW);
        arch.mesh.scale.setScalar(archW * (aimedTile === "open" ? 1.08 : 1));
        worldTile.mesh.scale.setScalar(archW * (aimedTile === "world" ? 1.08 : 1));
        // The world's tile on the elbow's side of the arch, along the forearm.
        const elbowSide = Math.sign(along.dot(across)) || 1;
        arch.mesh.position.set(0, 0, 0);
        worldTile.mesh.position.set(elbowSide * (archW + ARM_TILE.gap), 0, 0);
      } else {
        onArm.position.set(0, 0, 0);
        onArm.quaternion.identity();
        onArm.scale.setScalar(1);
        arch.mesh.scale.setScalar(0.15 * (aimedTile === "open" ? 1.1 : 1));
        arch.pad.scale.setScalar(1);
        arch.mesh.position.set(0, 0, 0);
      }
      // Floating, the arch steps aside while the menu is open.
      if (open && !armGrip) arch.mesh.visible = false;
      // Opened before the headset's first frame, the menu has nothing on it yet: nothing is painted while the group is hidden,
      // and it stood there blank and white until it was next looked over. So it is painted in the frame it comes up in.
      if (!group.visible) sinceRead = 1;
      group.visible = true;
      said.update(dt, head, facing, group, true, besideMenu(onForearm) ?? besideBoard());

      if (open) {
        // It unfolds upward as it opens, then scrolls and brings things forward.
        unfold = Math.min(1, unfold + dt * 4.5);
        sm.root.scale.set(1, t.motion ? 0.2 + 0.8 * (1 - (1 - unfold) ** 2) : 1, 1);
        sm.update(dt, opts.renderer.xr.getSession(), "floating", presence);
        if ((sinceRead += dt) > 0.3) {
          sinceRead = 0;
          sm.paint("floating");
        }
      }
    },
    describe() {
      const said = sm.describe();
      const w = controls.view().world;
      const tiles = [...(arch.mesh.visible ? [backToGame() && w ? `Back to ${w.name}` : "Menu"] : []), ...(worldTile.mesh.visible && w ? [w.name] : [])];
      return { showing: group.visible, open, mount, scale: group.scale.x, section: open ? said.section : "", sections: open ? said.sections : [], buttons: open ? [...said.buttons, ...tiles] : tiles, lines: open ? said.lines : [], linesPage: { page: open ? 1 : 0, pages: open ? 1 : 0 }, note: open ? said.note : "", card: open ? said.card : "", clock: open ? said.clock : "", arm, menu: controls.menuOf };
    },
    pressLabelled(label) {
      const named = tileNamed(label, tilesNow());
      if (named?.tile.visible) {
        con.press(named.does);
        return true;
      }
      if (!open) return false;
      if (label === "Close") {
        setOpen(false, mount);
        return true;
      }
      return sm.pressLabelled(label);
    },
  };
  kitFront(con);
  return con;
}

export { ARM_MENU, ARM_TILE } from "./arm-up.js";
