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
import { createSheetMenu } from "./console-sheet.js";
import type { Controls, UiView } from "./ui/model.js";
import { ICONS } from "./ui/icons.js";
import { MARK, paintMark } from "./ui/mark.js";
import { createSaidLine } from "./said-line.js";
import { hypot } from "@nswp/core";

export interface XrConsole {
  /** Add this to the scene (not to the camera or the rig). */
  group: THREE.Group;
  readonly open: boolean;
  /** The section it shows while open (its id: "your-look", say), or "" while it is put away. */
  readonly section: string;
  setOpen(open: boolean): void;
  /** What this ray points at on the console: a name to hand to aim() and press(), or null. */
  pick(raycaster: THREE.Raycaster): string | null;
  aim(hit: string | null): void;
  press(hit: string): void;
  /** Call every frame. `presenting` is whether a headset session is running. */
  update(dt: number, camera: THREE.Camera, presenting: boolean): void;
  /** What the kit is saying in the headset just now, low in view (said-line.ts), or "". For tests. */
  readonly saying: string;
  /** What it shows right now, in words. For tests. */
  describe(): { showing: boolean; open: boolean; mount: "wrist" | "floating"; section: string; sections: string[]; buttons: string[]; lines: string[]; linesPage: { page: number; pages: number }; note: string; card: string; arm: "left" | "right" | ""; menu: "world" | "kit" };
  /** Press the thing with these words: a button, a section, "Menu" (the arch), the world's tile by its name, or "Close". For tests. */
  pressLabelled(label: string): boolean;
  /**
   * Whether a ray rests on the menu, so that a stick scrolls it and doesn't also walk or turn the visitor: give it to
   * the input layer (`createXrInput({ sticksTaken: () => xrConsole.scrolling })`).
   */
  readonly scrolling: boolean;
  /** For tests: where a thing is in the room (console-sheet.ts, `whereIs`), and its state. */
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
    ask?: (o: { title: string; maxLength?: number; multiline?: boolean }) => Promise<string | null>;
    /**
     * Whether a hand is busy with something of the world's (a held blaster being aimed): its palm turned up then
     * doesn't bring the arch up. A hand pressing any of its buttons never does.
     */
    busy?: (hand: "left" | "right") => boolean;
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
  const sm = createSheetMenu(sheetControls, { menuOrder: MENU_ORDER, motion: () => controls.theme.motion, shown: () => group.visible, ...(opts.ask ? { ask: opts.ask } : {}), open: () => setOpen(true, "floating") });
  sm.root.visible = false;
  group.add(sm.root);

  // ------------------------------------------- the arch and the world's tile
  // Two of the kit's glass tiles, as the flat menu's (ui/mark.ts): the arch, and the world's in its colour beside it.
  // Each a plane with a picture on it: no new shape. On the forearm while a palm is up; the arch alone floats low in
  // front only where no hand is tracked at all.
  const tileCanvas = () => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 280;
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
    return { mesh: m, texture };
  };
  const arch = tileMesh(archCanvas, "nswp-arch");
  const worldTile = tileMesh(worldCanvas, "nswp-world-tile");
  // The arch on the arm and the world's tile beside it, in a group of their own that follows the forearm.
  const onArm = new THREE.Group();
  onArm.name = "nswp-on-arm";
  onArm.add(arch.mesh, worldTile.mesh);
  group.add(onArm);
  // What the kit says, low in view for a few seconds, whether or not the menu is open: in a headset the flat
  // controls' strip isn't drawn (said-line.ts).
  const said = createSaidLine(controls);
  group.add(said.object);
  const menuBox = new THREE.Box3();
  const beside = { at: new THREE.Vector3(), up: false };
  /** Where the said line goes while the menu is open: under it, at its own distance (said-line.ts). */
  const besideMenu = () => {
    if (!open || !said.showing) return null;
    menuBox.setFromObject(sm.root);
    if (menuBox.isEmpty()) return null;
    beside.up = false;
    beside.at.set((menuBox.min.x + menuBox.max.x) / 2, menuBox.min.y - 0.02, (menuBox.min.z + menuBox.max.z) / 2).lerp(head, 0.03);
    beside.at.y = menuBox.min.y - 0.02;
    return beside;
  };

  let open = false;
  /** Floating where no hand is tracked (or opened by the world), else on the arm of the hand turned palm up. */
  let mount: "wrist" | "floating" = "floating";
  let unfold = 1;
  let sinceRead = 0;
  let placed = false;
  let settling = false;
  /** The hand whose arm the arch is on, or "" for none; and how long its palm has been up, or down. */
  let arm: "left" | "right" | "" = "";
  let palmUpFor = 0;
  let palmDownFor = 0;
  let upHand: "left" | "right" | "" = "";
  /** What a ray rests on while the menu is put away: the arch or the world's tile. */
  let aimedTile: "open" | "world" | null = null;

  const paintArch = (hot: boolean) => {
    const t = controls.theme;
    const c = archCanvas.getContext("2d")!;
    c.clearRect(0, 0, archCanvas.width, archCanvas.height);
    // The mark, with no words: the same tile and doorway as the flat menu's button (ui/mark.ts), lit while aimed at.
    // Nothing blurs behind it here, so its glass covers more. A little room at the edge, so its own edge isn't cut.
    const scale = Math.min((archCanvas.width - 8) / MARK.tile.w, (archCanvas.height - 8) / MARK.tile.h);
    paintMark(c, { x: (archCanvas.width - MARK.tile.w * scale) / 2, y: (archCanvas.height - MARK.tile.h * scale) / 2, scale, accent: t.accent, ink: t.ink, glass: t.glass, lit: hot, glassAlpha: 0.86 });
    arch.texture.needsUpdate = true;
  };
  let worldPainted = "";
  const paintWorld = (hot: boolean) => {
    const v = controls.view();
    const w = v.world;
    const picture = w?.picture?.() ?? null;
    const sig = JSON.stringify([w?.name, w?.icon, w?.accent, hot, v.theme.glass, picture ? 1 : 0]);
    if (sig === worldPainted && !picture) return;
    worldPainted = sig;
    const c = worldCanvas.getContext("2d")!;
    c.clearRect(0, 0, worldCanvas.width, worldCanvas.height);
    if (!w) return void (worldTile.texture.needsUpdate = true);
    const scale = Math.min((worldCanvas.width - 8) / MARK.tile.w, (worldCanvas.height - 8) / MARK.tile.h);
    const x = (worldCanvas.width - MARK.tile.w * scale) / 2;
    const y = (worldCanvas.height - MARK.tile.h * scale) / 2;
    // The same tile, in the world's colour, with no arch: the world's icon or picture inside its frame.
    paintMark(c, { x, y, scale, accent: w.accent, ink: v.theme.ink, glass: v.theme.glass, lit: hot, glassAlpha: 0.86 });
    // The arch the tile was painted with is covered: the tile's glass again over its middle, then the world's face.
    const face = MARK.tile.w * 0.6 * scale;
    const fx = x + (MARK.tile.w * scale - face) / 2;
    const fy = y + (MARK.tile.h * scale - face) / 2;
    c.save();
    c.beginPath();
    c.roundRect(fx - 6, fy - 6, face + 12, face + 12, 10);
    c.fillStyle = v.theme.glass;
    c.fill();
    c.restore();
    if (picture) {
      try {
        c.save();
        c.beginPath();
        c.roundRect(fx, fy, face, face, 12);
        c.clip();
        c.drawImage(picture, fx, fy, face, face);
        c.restore();
        return void (worldTile.texture.needsUpdate = true);
      } catch {
        c.restore();
      }
    }
    const path = new Path2D(ICONS[w.icon ?? "list"]);
    c.save();
    c.translate(fx, fy);
    c.scale(face / 24, face / 24);
    c.strokeStyle = w.accent;
    c.lineWidth = 1.8;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.stroke(path);
    c.restore();
    worldTile.texture.needsUpdate = true;
  };

  // ----------------------------------------------------------- the hands
  // The grip spaces move with a tracked controller or hand. Which hand each is arrives when it connects.
  const grips = [0, 1].map((i) => {
    const grip = opts.renderer.xr.getControllerGrip(i);
    const info = { grip, hand: "" as "left" | "right" | "" };
    grip.addEventListener("connected", ((e: { data?: { handedness?: string } }) => {
      const h = e.data?.handedness;
      info.hand = h === "left" || h === "right" ? h : "";
    }) as never);
    grip.addEventListener("disconnected", (() => {
      info.hand = "";
    }) as never);
    opts.rig.add(grip);
    return info;
  });

  const head = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const want = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const toHand = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  /**
   * The way a hand's palm faces, in the room. A grip space's x runs across the palm (WebXR, "grip space"): out of
   * the palm of the left hand, into the palm of the right.
   */
  const palmOf = (grip: THREE.Object3D, side: "left" | "right", out: THREE.Vector3) => {
    grip.getWorldQuaternion(turned);
    return out.set(side === "left" ? 1 : -1, 0, 0).applyQuaternion(turned);
  };
  /** A hand pressing anything, or busy with something of the world's, doesn't bring the arch up. */
  const handBusy = (side: "left" | "right") => {
    if (opts.busy?.(side)) return true;
    const session = opts.renderer.xr.getSession();
    for (const source of session?.inputSources ?? []) {
      if (source.handedness !== side || !source.gamepad) continue;
      if (source.gamepad.buttons.some((b) => b.pressed)) return true;
    }
    return false;
  };

  // Something asks for the controls on one of their sections ("show:<section>": the kit's first-time question,
  // someone's picture pressed): in a headset the menu opens there, floating, as the flat menu does on a screen.
  controls.onSignal((name) => {
    if (!name.startsWith("show:") || !opts.renderer.xr.isPresenting) return;
    const tab = controls.view().sections.find((x) => x.id === name.slice(5));
    controls.menuOf = tab?.world ? "world" : "kit";
    sm.section = name.slice(5);
    setOpen(true, arm ? "wrist" : "floating");
  });
  const setOpen = (next: boolean, where: "wrist" | "floating" = "floating") => {
    if (open === next && mount === where) return;
    if (open !== next) controls.signal(next ? "menuOpen" : "menuClose");
    open = next;
    mount = where;
    placed = false;
    aimedTile = null;
    unfold = controls.theme.motion && next ? 0 : 1;
    sm.root.visible = next;
    sm.aim(null);
    // The horizontal menu with its bar, always: smaller on the arm.
    if (next) sm.paint("floating");
    paintArch(false);
    paintWorld(false);
  };
  /** The arch pressed: BitPortal's menu. The world's tile: the world's own, or its press. Pressed again, put away. */
  const openMenu = (which: "kit" | "world") => {
    const w = controls.view().world;
    if (which === "world" && w?.press) {
      controls.worldTile?.press?.();
      return;
    }
    if (which === "world" && !w) return;
    if (open && controls.menuOf === which) return setOpen(false, mount);
    controls.menuOf = which;
    sm.section = which === "world" ? (w?.tabs[0] ?? "") : "";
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

  // Said once ever, the first time in a headset: where the menu is now there is no floating arch.
  const FOUND_ARM = "nswp.console.found-arm";
  let toldArm = false;
  const tellOfArm = () => {
    if (toldArm) return;
    toldArm = true;
    try {
      if (localStorage.getItem(FOUND_ARM)) return;
      localStorage.setItem(FOUND_ARM, "1");
    } catch {
      /* said each visit, then */
    }
    controls.say("Turn a hand palm up to find your menu.");
  };

  const con: XrConsole = {
    group,
    get open() {
      return open;
    },
    get section() {
      return open ? sm.section : "";
    },
    get saying() {
      return said.showing;
    },
    get scrolling() {
      return open && sm.holding;
    },
    sheet: {
      whereIs: (label: string) => sm.whereIs(label),
      get state() {
        return sm.state;
      },
    },
    setOpen: (next) => setOpen(next, arm ? "wrist" : "floating"),
    pick(raycaster) {
      if (!group.visible) return null;
      if (open) {
        const onSheet = sm.pick(raycaster);
        if (onSheet) return onSheet;
      }
      if (worldTile.mesh.visible && raycaster.intersectObject(worldTile.mesh, false).length) return "world";
      if (arch.mesh.visible && raycaster.intersectObject(arch.mesh, false).length) return "open";
      return null;
    },
    aim(hit) {
      if (open && hit !== "open" && hit !== "world") sm.aim(hit);
      else if (open) sm.aim(null);
      const next = hit === "open" || hit === "world" ? hit : null;
      if (next === aimedTile) return;
      aimedTile = next;
      paintArch(aimedTile === "open");
      paintWorld(aimedTile === "world");
    },
    press(hit) {
      if (hit === "open") return openMenu("kit");
      if (hit === "world") return openMenu("world");
      if (!open || hit === "pane") return;
      if (sm.press(hit) === "close") setOpen(false, mount);
      sinceRead = 1;
    },
    update(dt, camera, presenting) {
      if (!presenting) {
        said.update(dt, head, facing, group, false);
        if (group.visible) {
          group.visible = false;
          arm = "";
          setOpen(false);
        }
        return;
      }
      tellOfArm();
      camera.getWorldPosition(head);
      camera.getWorldDirection(facing);
      const t = controls.theme;
      const presence = controls.presence;
      const view = controls.view();

      // Either hand turned palm up, near and in view, held a moment: the arch on that forearm. Turned back a moment,
      // it goes, and the menu with it if it was opened there. A hidden console answers to nothing but the world, and
      // so does a HUD of the world's own, until the world calls it.
      const own = controls.hud === "own";
      const armsOn = t.wrist !== "off" && presence !== "hidden" && !own;
      const tracked = grips.filter((g) => g.hand && g.grip.visible);
      let nowUp: "left" | "right" | "" = "";
      if (armsOn) {
        for (const g of tracked) {
          const side = g.hand as "left" | "right";
          g.grip.getWorldPosition(hand);
          toHand.copy(hand).sub(head);
          const far = toHand.length();
          const inView = toHand.normalize().dot(facing);
          // Held on to while it is the arm already: a little less up, a little further, and it stays.
          const keep = side === arm;
          const up = palmOf(g.grip, side, palm).dot(UP);
          if (far < (keep ? 0.8 : 0.7) && inView > (keep ? 0.35 : 0.5) && up > (keep ? 0.35 : 0.6) && !(!keep && handBusy(side))) {
            nowUp = side;
            if (keep) break;
          }
        }
      }
      if (nowUp && nowUp === upHand) palmUpFor += dt;
      else palmUpFor = nowUp ? dt : 0;
      upHand = nowUp;
      if (nowUp) palmDownFor = 0;
      else palmDownFor += dt;
      if (!arm && nowUp && palmUpFor > 0.3) arm = nowUp;
      else if (arm && nowUp && nowUp !== arm && palmUpFor > 0.3) arm = nowUp;
      else if (arm && !nowUp && palmDownFor > 0.5) {
        arm = "";
        if (open && mount === "wrist") setOpen(false, "wrist");
      }
      const armGrip = arm ? tracked.find((g) => g.hand === arm)?.grip : undefined;
      if (arm && !armGrip) arm = "";

      // Nothing tracked at all (gaze and pinch): the arch floats low in front, the one way to the menu there.
      const floats = tracked.length === 0 && presence !== "hidden" && !own;
      const showTiles = !!armGrip || (floats && !open);
      arch.mesh.visible = showTiles;
      worldTile.mesh.visible = showTiles && !!armGrip && !!view.world;

      const flat = hypot(facing.x, facing.z) || 1;
      if (open && mount === "wrist" && armGrip) {
        // The menu above the forearm, turned to the eyes, moving with the arm: eased, so a shaky hand doesn't shake it.
        armGrip.getWorldPosition(hand);
        want.copy(hand).addScaledVector(along, 0.1);
        want.y += ARM_MENU.above;
        want.lerp(head, ARM_MENU.towardEyes);
        if (!placed) group.position.copy(want);
        else group.position.lerp(want, Math.min(1, dt * 14));
        placed = true;
        group.lookAt(head);
        group.scale.setScalar(ARM_MENU.scale);
      } else if (!open && armGrip) {
        // Put away on the arm: the group is where the arch is, and the arch is placed from it.
        armGrip.getWorldPosition(hand);
        group.position.copy(hand);
        group.quaternion.identity();
        group.scale.setScalar(1);
        placed = false;
      } else {
        group.scale.setScalar(1);
        const reach = open ? 1.05 : 0.75;
        want.set(head.x + (facing.x / flat) * reach, Math.max(0.4, head.y - (open ? 0.18 : 0.52)), head.z + (facing.z / flat) * reach);
        if (!placed) {
          group.position.copy(want);
          placed = true;
          settling = false;
        } else if (open) {
          // Open, it stays where it opened, so it can be aimed at. Walk away and it closes.
          if (hypot(head.x - group.position.x, head.z - group.position.z) > 2.6) setOpen(false);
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
      // The tiles, placed once the group is: along the forearm from the wrist, a little off the skin, turned to the
      // eyes, the arch nearer the wrist and the world's tile beside it towards the elbow. The grip's z runs back along
      // the forearm. Their size is their own, whatever the menu's.
      group.updateMatrixWorld(true);
      if (armGrip) {
        armGrip.getWorldPosition(hand);
        armGrip.getWorldQuaternion(turned);
        along.set(0, 0, 1).applyQuaternion(turned);
        palmOf(armGrip, arm as "left" | "right", palm);
        want.copy(hand).addScaledVector(along, 0.1).addScaledVector(palm, 0.035);
        onArm.position.copy(group.worldToLocal(want));
        onArm.scale.setScalar(1 / group.scale.x);
        onArm.lookAt(head);
        const archW = ARM_TILE.width;
        arch.mesh.scale.setScalar(archW * (aimedTile === "open" ? 1.08 : 1));
        worldTile.mesh.scale.setScalar(archW * (aimedTile === "world" ? 1.08 : 1));
        // Beside each other across the view, the world's tile on the elbow's side of the arch.
        across.copy(along).projectOnPlane(facing).normalize();
        onArm.updateMatrixWorld(true);
        const elbowSide = Math.sign(across.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(onArm.getWorldQuaternion(new THREE.Quaternion())))) || 1;
        arch.mesh.position.set(0, 0, 0);
        worldTile.mesh.position.set(elbowSide * (archW + ARM_TILE.gap), 0, 0);
      } else {
        onArm.position.set(0, 0, 0);
        onArm.quaternion.identity();
        onArm.scale.setScalar(1);
        arch.mesh.scale.setScalar(0.15 * (aimedTile === "open" ? 1.1 : 1));
        arch.mesh.position.set(0, 0, 0);
      }
      // Floating, the arch steps aside while the menu is open.
      if (open && !armGrip) arch.mesh.visible = false;
      group.visible = true;
      said.update(dt, head, facing, group, true, besideMenu());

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
      const tiles = [...(arch.mesh.visible ? ["Menu"] : []), ...(worldTile.mesh.visible && w ? [w.name] : [])];
      return { showing: group.visible, open, mount, section: open ? said.section : "", sections: open ? said.sections : [], buttons: open ? [...said.buttons, ...tiles] : tiles, lines: open ? said.lines : [], linesPage: { page: open ? 1 : 0, pages: open ? 1 : 0 }, note: open ? said.note : "", card: open ? said.card : "", arm, menu: controls.menuOf };
    },
    pressLabelled(label) {
      const w = controls.view().world;
      if (label === "Menu" && arch.mesh.visible) {
        con.press("open");
        return true;
      }
      if (w && label === w.name && worldTile.mesh.visible) {
        con.press("world");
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
  return con;
}

/**
 * The arch and the world's tile on the forearm: each 4.5 cm wide, 1 cm apart. At the 45 cm or so a forearm turned up
 * is from the eyes, that is 5.7° across: the floating arch's 15 cm at 75 cm was 11.4°, a pointing target of the same
 * order as the bar's keys.
 */
export const ARM_TILE = { width: 0.045, gap: 0.01 } as const;
/**
 * The menu opened on the arm: the same horizontal menu with its bar, at 0.5 of its floating size, 12 cm above the
 * forearm and a fifth of the way to the eyes. Floating, it is 1.0 m wide at about 1.05 m: 51° across. On the arm it is
 * 0.5 m wide at about 0.45 m: 58° across, so its text is a little larger in view than the floating menu's, which was
 * sized to be read on a Quest 3S (SHEET_LOOK; docs/plans/headset-menu.md).
 */
export const ARM_MENU = { scale: 0.5, above: 0.12, towardEyes: 0.2 } as const;
