/**
 * The headset console: a world's controls inside an immersive session, where
 * the page and its HUD can't be seen.
 *
 * It is the flat menu itself, drawn for a headset (console-sheet.ts, from the
 * same `controls.view()` and the same measures, `SHEET_LOOK`): the sheet with
 * its tabs and rows, 1.0 m wide, the bar under it, whatever is pointed at come
 * forward, and the chat panel beside it (docs/plans/headset-menu.md). Two ways
 * to reach it, and a visitor always has the second:
 *
 *  - On the wrist. Where the headset tracks a hand or controller, raising it
 *    in front of the face brings the menu up above it, in the narrow layout,
 *    and the other hand points at it. Which wrist, or none, is the visitor's
 *    choice.
 *  - A small arched Menu button that keeps low and in front of the visitor,
 *    and opens the menu floating there. It needs no tracked hand, so it works
 *    with gaze-and-pinch too.
 *
 * A world with an interface of its own can turn this down (`Presence`, in
 * ui/model.ts). Quiet, the Menu button shows only where no hand is tracked,
 * and smaller. Hidden, nothing shows until the world opens it with setOpen().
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
import type { Controls } from "./ui/model.js";
import { MARK, paintMark } from "./ui/mark.js";
import { createSaidLine } from "./said-line.js";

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
  describe(): { showing: boolean; open: boolean; mount: "wrist" | "floating"; section: string; sections: string[]; buttons: string[]; lines: string[]; linesPage: { page: number; pages: number }; note: string; card: string };
  /** Press the thing with these words: a button, a section, "Menu" or "Close". For tests. */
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
  },
): XrConsole {
  const group = new THREE.Group();
  group.name = "nswp-console";
  group.visible = false;
  // The flat menu itself: the sheet, the bar under it, what is pointed at come forward, the chat panel beside it.
  const sm = createSheetMenu(controls, { menuOrder: MENU_ORDER, motion: () => controls.theme.motion, shown: () => group.visible, ...(opts.ask ? { ask: opts.ask } : {}), open: () => setOpen(true, "floating") });
  sm.root.visible = false;
  group.add(sm.root);

  // ------------------------------------------- the button that opens it
  const openerCanvas = document.createElement("canvas");
  openerCanvas.width = 256;
  openerCanvas.height = 300;
  const openerTexture = new THREE.CanvasTexture(openerCanvas);
  openerTexture.colorSpace = THREE.SRGBColorSpace;
  const opener = new THREE.Mesh(new THREE.PlaneGeometry(0.15, (0.15 * 300) / 256), new THREE.MeshBasicMaterial({ map: openerTexture, transparent: true, depthTest: false }));
  opener.renderOrder = MENU_ORDER;
  group.add(opener);
  // What the kit says, low in view for a few seconds, whether or not the menu is open: in a headset the flat
  // controls' strip isn't drawn (said-line.ts).
  const said = createSaidLine(controls);
  group.add(said.object);
  const menuBox = new THREE.Box3();
  const beside = { at: new THREE.Vector3(), up: false };
  /** Where the said line goes while the menu is open: under its bar floating, over it on the wrist (said-line.ts). */
  const besideMenu = () => {
    if (!open || !said.showing) return null;
    menuBox.setFromObject(sm.root);
    if (menuBox.isEmpty()) return null;
    beside.up = mount === "wrist";
    // At the menu's own distance, a little nearer, so it is drawn in front of nothing of it.
    beside.at.set(group.position.x, beside.up ? menuBox.max.y + 0.02 : menuBox.min.y - 0.02, group.position.z).lerp(head, 0.03);
    beside.at.y = beside.up ? menuBox.max.y + 0.02 : menuBox.min.y - 0.02;
    return beside;
  };

  let open = false;
  let mount: "wrist" | "floating" = "floating";
  let unfold = 1;
  let sinceRead = 0;
  let placed = false;
  let settling = false;
  let wristFor = 0; // seconds the wrist has been held up
  let wristAway = 0;
  /** The Menu button pointed at, while the menu is put away. */
  let openerAimed = false;

  const paintOpener = (hot: boolean) => {
    const t = controls.theme;
    const c = openerCanvas.getContext("2d")!;
    const w = openerCanvas.width;
    const h = openerCanvas.height;
    c.clearRect(0, 0, w, h);
    // The mark, with no words: the same tile and doorway as the flat menu's button (ui/mark.ts), lit while aimed at.
    // Nothing blurs behind it here, so its glass covers more.
    // A little room at the canvas's edge, so the tile's own edge isn't cut off.
    const scale = Math.min((w - 8) / MARK.tile.w, (h - 8) / MARK.tile.h);
    paintMark(c, { x: (w - MARK.tile.w * scale) / 2, y: (h - MARK.tile.h * scale) / 2, scale, accent: t.accent, ink: t.ink, glass: t.glass, lit: hot, glassAlpha: 0.86 });
    openerTexture.needsUpdate = true;
  };

  // ----------------------------------------------------------- the wrists
  // The grip spaces move with a tracked controller or hand. Which hand each is arrives when it connects.
  const grips = [0, 1].map((i) => {
    const grip = opts.renderer.xr.getControllerGrip(i);
    const info = { grip, hand: "" };
    grip.addEventListener("connected", ((e: { data?: { handedness?: string } }) => {
      info.hand = e.data?.handedness ?? "";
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

  // Something asks for the controls on one of their sections ("show:<section>": the kit's first-time question,
  // someone's picture pressed): in a headset the menu opens there, as the flat menu does on a screen.
  controls.onSignal((name) => {
    if (!name.startsWith("show:") || !opts.renderer.xr.isPresenting) return;
    sm.section = name.slice(5);
    setOpen(true, "floating");
  });
  const setOpen = (next: boolean, where: "wrist" | "floating" = "floating") => {
    if (open === next && mount === where) return;
    if (open !== next) controls.signal(next ? "menuOpen" : "menuClose");
    open = next;
    mount = where;
    placed = false;
    openerAimed = false;
    unfold = controls.theme.motion && next ? 0 : 1;
    sm.root.visible = next;
    sm.aim(null);
    opener.visible = !next;
    if (next) sm.paint(where);
  };

  const stop = controls.subscribe(() => {
    if (open) sm.paint(mount);
    paintOpener(openerAimed);
  });
  void stop;
  paintOpener(false);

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
    setOpen: (next) => setOpen(next, "floating"),
    pick(raycaster) {
      if (!group.visible) return null;
      if (!open) return opener.visible && raycaster.intersectObject(opener, false).length ? "open" : null;
      return sm.pick(raycaster);
    },
    aim(hit) {
      if (open) return sm.aim(hit);
      const next = hit === "open";
      if (next === openerAimed) return;
      openerAimed = next;
      paintOpener(openerAimed);
    },
    press(hit) {
      if (hit === "open") return setOpen(true, "floating");
      if (!open || hit === "pane") return;
      if (sm.press(hit) === "close") setOpen(false, mount);
      sinceRead = 1;
    },
    update(dt, camera, presenting) {
      if (!presenting) {
        said.update(dt, head, facing, group, false);
        if (group.visible) {
          group.visible = false;
          setOpen(false);
        }
        return;
      }
      camera.getWorldPosition(head);
      camera.getWorldDirection(facing);
      const t = controls.theme;
      const presence = controls.presence;

      // Raising the chosen wrist close in front of the face opens the menu above it; lowering it puts it away.
      // A hidden console answers to nothing but the world.
      // A HUD of the world's own (protocol/11-the-visitors-console.md, "A world's skin"): nothing of the client's in a
      // headset until it is called, by the summons (B or Y held), as at "hidden".
      const own = controls.hud === "own";
      const tracked = t.wrist === "off" || presence === "hidden" || own ? undefined : grips.find((x) => x.hand === t.wrist && x.grip.visible);
      if (tracked) {
        tracked.grip.getWorldPosition(hand);
        toHand.copy(hand).sub(head);
        const far = toHand.length();
        const inView = toHand.normalize().dot(facing);
        if (far < 0.48 && inView > 0.88) {
          wristFor += dt;
          wristAway = 0;
        } else if (far > 0.6 || inView < 0.72) {
          wristAway += dt;
          wristFor = 0;
        }
        if (!open && wristFor > 0.35) setOpen(true, "wrist");
        if (open && mount === "wrist" && wristAway > 0.4) setOpen(false, "wrist");
      } else if (open && mount === "wrist") setOpen(false, "wrist");

      const flat = Math.hypot(facing.x, facing.z) || 1;
      if (open && mount === "wrist" && tracked) {
        // Above the wrist, turned to the eyes. It follows the hand, eased so a shaky hand doesn't shake it.
        want.set(hand.x, hand.y + 0.16, hand.z);
        if (!placed) group.position.copy(want);
        else group.position.lerp(want, Math.min(1, dt * 14));
        placed = true;
        group.lookAt(head);
      } else {
        const reach = open ? 1.05 : 0.75;
        want.set(head.x + (facing.x / flat) * reach, Math.max(0.4, head.y - (open ? 0.18 : 0.52)), head.z + (facing.z / flat) * reach);
        if (!placed) {
          group.position.copy(want);
          placed = true;
          settling = false;
        } else if (open) {
          // Open, it stays where it opened, so it can be aimed at. Walk away and it closes.
          if (Math.hypot(head.x - group.position.x, head.z - group.position.z) > 2.6) setOpen(false);
        } else {
          // Closed, the button keeps to the visitor's side, but lazily: it moves once they have turned or walked well away.
          if (group.position.distanceTo(want) > 0.6) settling = true;
          if (settling) {
            group.position.lerp(want, Math.min(1, dt * 6));
            if (group.position.distanceTo(want) < 0.02) settling = false;
          }
        }
        group.rotation.set(0, Math.atan2(head.x - group.position.x, head.z - group.position.z), 0);
      }
      group.visible = true;
      said.update(dt, head, facing, group, true, besideMenu());

      if (open) {
        // It unfolds upward as it opens, then scrolls and brings things forward.
        unfold = Math.min(1, unfold + dt * 4.5);
        sm.root.scale.set(1, t.motion ? 0.2 + 0.8 * (1 - (1 - unfold) ** 2) : 1, 1);
        sm.update(dt, opts.renderer.xr.getSession(), mount, presence);
        if ((sinceRead += dt) > 0.3) {
          sinceRead = 0;
          sm.paint(mount);
        }
      } else {
        // The button is there for anyone in full; in quiet, only for someone with no wrist to raise.
        opener.visible = !own && (presence === "full" || (presence === "quiet" && !tracked));
        opener.scale.setScalar((presence === "quiet" ? 0.7 : 1) * (openerAimed ? 1.1 : 1));
      }
    },
    describe() {
      const said = sm.describe();
      return { showing: group.visible, open, mount, section: open ? said.section : "", sections: open ? said.sections : [], buttons: open ? said.buttons : opener.visible ? ["Menu"] : [], lines: open ? said.lines : [], linesPage: { page: open ? 1 : 0, pages: open ? 1 : 0 }, note: open ? said.note : "", card: open ? said.card : "" };
    },
    pressLabelled(label) {
      if (!open) {
        if (label !== "Menu" || !opener.visible) return false;
        con.press("open");
        return true;
      }
      if (label === "Close") {
        setOpen(false, mount);
        return true;
      }
      return sm.pressLabelled(label);
    },
  };
  return con;
}
