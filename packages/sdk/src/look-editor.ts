/**
 * "Your look" in the menu (docs/plans/docent-figure.md, "Phase 3: your look, in the game"): the visitor changes how
 * others see them, in the game, with their own body drawn live beside the choices. The visitor never sees their own
 * body in the world; they see it here.
 *
 *   addLookEditor(controls, { look: () => kept, save: (look) => keep(look) });
 *
 * - **What can be chosen:** the Docent's shell, trim and glow (the look's `color`, `accent`, `light`), its `finish`,
 *   what is on top (`accessory`), and what its eye and chest show (`eye`, `chest`: their picture, their banner, their
 *   mark, or one emoji). The look's other parts are left as they are.
 * - **Changes show at once** on the preview, and only there: nothing is kept or sent until "Keep this look", and "Back"
 *   puts it as it was.
 * - **Where it is kept is the page's** (`save`): a client's own store (BitPortal's, which hands it to every world through
 *   the Airlock), never a world's. A world's own page with no client above it doesn't offer this; it keeps "Change how
 *   you look", which leads to the client (NSWP-05, "Changing a look").
 * - **The preview** (`createLookPreview`) is one Docent in a small view of its own, drawn only while the section's card
 *   is shown (a card is drawn again many times a second while it is in sight, and never while it isn't), and let go a
 *   few seconds after: nothing at all while the menu is closed. Where they wear a model of their own and this world
 *   draws it (`model`), the preview is that model: the body others see.
 * - **In a headset** (`beside`) the card draws no small view. Their whole body stands instead half a metre to the side of
 *   the menu, away from its chat panel, facing them, at their own size: only while "Your look" is the section open
 *   there. The page steps it each frame with the console it draws.
 */
import { cleanChest, cleanEye, docentScreens, generatedLook, LOOK_PARTS, type Look, type PlayerSize } from "@nswp/core";
import * as THREE from "three";
import { NOT_SOLD_HERE } from "./selling.js";
import { createDocent, DOCENT_STANDING_EYES, docentFile, docentFileNow, type DocentFigure } from "./docent.js";
import { CHEST_DOTS, emojiDots, EYE_DOTS } from "./docent-screens.js";
import { loadPictureDots } from "./picture.js";
import type { XrConsole } from "./console.js";
import type { Controls, UiAction } from "./ui/model.js";

export interface LookEditorOptions {
  /** The look they keep now. */
  look(): Look;
  /** Keep this look: in the page's own store (a client's), never a world's. */
  save(look: Look): void | Promise<unknown>;
  /**
   * The model of their own this world would draw for them, where they wear one and the world allows it
   * (`chooseLooks`), or null: then the preview shows it, and the "Body" row says "Your own model".
   */
  model?(): THREE.Object3D | null;
  /** Their profile picture and banner, where they have them: for the preview's eye and chest. */
  pictures?(): { picture?: string; banner?: string };
  /** Their size as read in a headset (`presence.sizeRead`), or null: the body beside the menu there is drawn to it. */
  size?(): PlayerSize | null;
  /**
   * Their hats (docs/plans/docent-figure.md, phase 3, "Hats"), or null where none are worn here: the "Hat" row lists
   * them, one press to wear, one to take off. A hat is worn, not part of the look: it goes on at the press, through
   * the page (the Bag's `wear`), with nothing to keep.
   */
  hats?(): LookHats | null;
}

/** The hats a visitor may put on from "Your look" (`LookEditorOptions.hats`). */
export interface LookHats {
  /**
   * The hats in their bag that can be worn here, by coordinate and name (the Bag's `hats()`). A hat for sale that isn't
   * theirs has its `price` in words: it is tried on the preview, and bought before it is worn (`buy`). A paid hat that
   * is theirs is `bought`. One for sale that this page can't sell is `elsewhere`: tried on the preview, and not worn.
   */
  list: readonly { item: string; title: string; price?: string; bought?: boolean; elsewhere?: boolean }[];
  /**
   * Hats offered to everyone that aren't in their bag yet (the Bag's `hatsOffered(ours)`), listed after theirs (marked
   * `faint`, not theirs yet). One press puts one on and in their bag (`wear` does both).
   */
  offered?: readonly { item: string; title: string; price?: string; bought?: boolean; elsewhere?: boolean }[];
  /** The one they wear now, by coordinate, or "". */
  wearing: string;
  /**
   * Whether they show others what they bought (`showsBought`, decision 14). False: a `bought` hat is said to be seen by
   * nobody but them, wherever it is named here. Left out, they do.
   */
  showsBought?: boolean;
  /** Put one on (and in their bag, where it is an offered one), or take it off with "" (the Bag's `wear`): what to say. */
  wear(item: string): Promise<{ ok: boolean; said: string }>;
  /** A copy of the hat they wear now, drawn on the preview and on the body beside the menu, or null. */
  model?(): THREE.Object3D | null;
  /** Buy a hat for sale, on their sign-in address's own panel (the Bag's `buy`): what to say. */
  buy?(item: string): Promise<{ ok: boolean; said: string }>;
  /** A copy of any hat, for trying one on the preview before it is theirs (the item store's model of it). */
  modelOf?(item: string): Promise<THREE.Object3D | null>;
}

/**
 * Their whole body beside the headset's menu while "Your look" is open there (docs/plans/docent-figure.md, phase 3,
 * slice 5): the one place a visitor in a headset sees their own body. Add `group` to the scene, and step it each frame
 * with the console the page draws.
 */
export interface LookBeside {
  /** Add this to the scene (not to the camera or the rig). */
  group: THREE.Group;
  /**
   * Each frame: stands their body beside `console` while it shows "Your look" in a headset, and takes it away
   * otherwise. `floor` is the height of the floor they stand on, in the scene (the rig's).
   */
  update(dt: number, console: XrConsole, camera: THREE.Camera, floor: number): void;
  /**
   * For tests and trials: whether it stands, which body, its shell colour where it is the Docent, where (in the scene),
   * and which way it faces (its turn about the up axis: its front, −Z, turned by that).
   */
  info(): { standing: boolean; body: "docent" | "model" | null; shell: string | null; hat: string; at: [number, number, number]; facing: number };
}

export interface LookPreview {
  /** The body others will see, turning, for a card to draw. Null while the Docent's file is coming, or with no view. */
  turning(look: Look, o?: { model?: THREE.Object3D | null; picture?: string; banner?: string; moving?: boolean; hat?: WornHat }): HTMLCanvasElement | null;
  /** For tests and trials: how many times it has drawn, whether its view is held now, and the hat its Docent wears (or ""). */
  info(): { drawn: number; held: boolean; hat: string };
  dispose(): void;
}

/** Pictures already in dots, by size and address: fetched once for the preview and the body beside the menu. */
const dotsKept = new Map<string, HTMLCanvasElement | null>();
const pictureDots = (address: string | undefined, size: readonly [number, number]): HTMLCanvasElement | null => {
  if (!address) return null;
  const key = `${size.join("x")}|${address}`;
  if (!dotsKept.has(key)) {
    dotsKept.set(key, null);
    void loadPictureDots(address, size[0], size[1]).then((c) => void dotsKept.set(key, c));
  }
  return dotsKept.get(key) ?? null;
};
/** What a Docent of theirs shows on its eye and chest, as others will see it (`docentScreens`). */
const paintScreens = (f: DocentFigure, look: Look, o: { picture?: string; banner?: string }) => {
  const { eye, chest } = docentScreens(look, { picture: o.picture, banner: o.banner }, Date.now());
  f.setFace(eye.shows === "emoji" ? emojiDots(eye.emoji) : eye.shows === "picture" ? pictureDots(o.picture, EYE_DOTS) : null);
  f.setChest(chest.shows === "emoji" ? emojiDots(chest.emoji, CHEST_DOTS) : chest.shows === "banner" ? pictureDots(o.banner, CHEST_DOTS) : chest.shows === "picture" ? pictureDots(o.picture, CHEST_DOTS) : null);
};
/** The hat a Docent of theirs wears: which (its coordinate, or "" for none), and a copy of it, asked for once per Docent and hat. */
export type WornHat = { item: string; model: () => THREE.Object3D | null };
/** Put the hat on a Docent of theirs where it changed, a copy of its own: one hat can stand on one figure only. */
const putHatOn = (f: DocentFigure, worn: { item: string } | null, hat: WornHat | undefined) => {
  const want = hat?.item ?? "";
  if ((worn?.item ?? "") === want) return worn;
  if (!want) {
    f.wear(null);
    return { item: "" };
  }
  // Its file not drawn yet: asked again next time.
  const copy = hat!.model();
  if (!copy) return worn;
  f.wear(copy);
  return { item: want };
};
/** Which Docent a look needs: a new one only where its colours, finish or accessory change. */
const docentKey = (look: Look) => JSON.stringify([look.color, look.accent, look.light, look.finish, look.accessory]);

/** The preview's size, in pixels: a figure standing, a little taller than wide. */
const PREVIEW_SIZE: [number, number] = [240, 320];
/** How long after the look editor is made the Docent's file is asked for, unless the menu comes up first, in milliseconds. */
export const LOOK_DOCENT_EARLY_MS = 3000;
/** How long after the card was last drawn its view is let go, in milliseconds. */
const PREVIEW_LET_GO_MS = 4000;

/** A turning picture of someone's body, in a small view of its own that is let go when it isn't being drawn. */
export function createLookPreview(): LookPreview {
  let stage: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; pivot: THREE.Group } | null = null;
  let docent: { key: string; figure: DocentFigure; hat: { item: string } | null } | null = null;
  let out: HTMLCanvasElement | null = null;
  let drawn = 0;
  let lastAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const letGo = () => {
    timer = null;
    if (performance.now() - lastAt < PREVIEW_LET_GO_MS) return void (timer = setTimeout(letGo, PREVIEW_LET_GO_MS));
    docent?.figure.dispose();
    docent = null;
    if (stage) {
      stage.renderer.dispose();
      stage.renderer.forceContextLoss();
      stage = null;
    }
  };
  const stageNow = () => {
    if (stage) return stage;
    if (typeof document === "undefined") return null;
    try {
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(1);
      renderer.setSize(PREVIEW_SIZE[0], PREVIEW_SIZE[1], false);
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x29323d, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(1.4, 2.6, 2.4);
      const rim = new THREE.DirectionalLight(0xbfd8ff, 1.2);
      rim.position.set(-2, 1.4, -2.4);
      const pivot = new THREE.Group();
      scene.add(key, rim, pivot);
      const camera = new THREE.PerspectiveCamera(30, PREVIEW_SIZE[0] / PREVIEW_SIZE[1], 0.05, 20);
      camera.position.set(0, 1.05, 3.6);
      camera.lookAt(0, 0.9, 0);
      return (stage = { renderer, scene, camera, pivot });
    } catch {
      return null;
    }
  };
  return {
    turning(look, o = {}) {
      lastAt = performance.now();
      timer ??= setTimeout(letGo, PREVIEW_LET_GO_MS);
      const s = stageNow();
      if (!s) return null;
      let body: THREE.Object3D;
      if (o.model) body = o.model;
      else {
        // The Docent's one file, as everywhere: fetched once, and nothing drawn until it has come.
        if (!docentFileNow()) return void docentFile(), null;
        const key = docentKey(look);
        if (docent?.key !== key) {
          docent?.figure.dispose();
          const figure = createDocent(look);
          figure.head.position.set(0, 1.6, 0);
          for (let i = 0; i < 3; i++) figure.step(1 / 60, 0);
          docent = { key, figure, hat: null };
        }
        docent.hat = putHatOn(docent.figure, docent.hat, o.hat);
        paintScreens(docent.figure, look, o);
        body = docent.figure.group;
      }
      s.pivot.clear();
      s.pivot.add(body);
      s.pivot.rotation.y = o.moving === false ? -0.5 : (performance.now() / 1000) * 0.6;
      s.renderer.render(s.scene, s.camera);
      s.pivot.remove(body);
      drawn++;
      if (!out) {
        out = document.createElement("canvas");
        [out.width, out.height] = PREVIEW_SIZE;
      }
      const g = out.getContext("2d");
      if (!g) return null;
      g.clearRect(0, 0, out.width, out.height);
      g.drawImage(s.renderer.domElement, 0, 0, out.width, out.height);
      return out;
    },
    info: () => ({ drawn, held: !!stage, hat: docent?.hat?.item ?? "" }),
    dispose() {
      lastAt = 0;
      if (timer) clearTimeout(timer);
      letGo();
    },
  };
}

/** How far beyond the headset menu's edge their body stands, in metres (the plan's "half a metre to the side"). */
export const LOOK_BESIDE_GAP = 0.5;
/** Half the floating menu's width in a headset, in metres (console-sheet.ts draws it 1.0 m wide). */
const MENU_HALF = 0.5;
/** The least distance from their eyes their body stands at, in metres: a menu on the wrist is nearer than that. */
const BESIDE_LEAST = 1.2;

/** Their whole body beside the headset's menu, while it shows `section` (`LookBeside`). */
function createLookBeside(section: string, now: () => Look, opts: LookEditorOptions, wornHat: () => WornHat | undefined): LookBeside {
  const group = new THREE.Group();
  group.name = "your-look-beside";
  group.visible = false;
  let docent: { key: string; figure: DocentFigure; hat: { item: string } | null } | null = null;
  /** Their own model, while it stands here in place of the Docent. */
  let model: THREE.Object3D | null = null;
  let standing = false;
  let idle = 0;
  const head = new THREE.Vector3();
  const at = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const left = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const dropModel = () => {
    if (model) group.remove(model);
    model = null;
  };
  const takeAway = () => {
    standing = false;
    group.visible = false;
    dropModel();
  };
  return {
    group,
    update(dt, con, camera, floor) {
      if (!(con.open && con.section === section)) {
        if (standing) takeAway();
        // Let go a few seconds after it was last shown, as the small view is: nothing kept while the menu is elsewhere.
        idle += dt;
        if (docent && idle * 1000 > PREVIEW_LET_GO_MS) {
          group.remove(docent.figure.group);
          docent.figure.dispose();
          docent = null;
        }
        return;
      }
      idle = 0;
      camera.getWorldPosition(head);
      con.group.getWorldPosition(at);
      // The menu faces their eyes, its +Z toward them: its −X is their left, the side away from the chat panel.
      left.set(-1, 0, 0).applyQuaternion(con.group.getWorldQuaternion(turn));
      left.y = 0;
      if (left.lengthSq() < 1e-6) left.set(-1, 0, 0);
      left.normalize();
      toward.set(at.x - head.x, 0, at.z - head.z);
      const far = toward.length();
      if (far < 1e-6) toward.set(-left.z, 0, left.x);
      toward.normalize();
      const reach = Math.max(far, BESIDE_LEAST);
      const x = head.x + toward.x * reach + left.x * (MENU_HALF + LOOK_BESIDE_GAP);
      const z = head.z + toward.z * reach + left.z * (MENU_HALF + LOOK_BESIDE_GAP);
      group.position.set(x, floor, z);
      // Facing them: a body's front is its −Z, as the Docent's file and a model of one's own are made.
      group.rotation.set(0, Math.atan2(x - head.x, z - head.z), 0);
      const own = opts.model?.() ?? null;
      if (own) {
        if (model !== own) {
          dropModel();
          group.add(own);
          model = own;
        }
        if (docent) docent.figure.group.visible = false;
      } else {
        dropModel();
        // The Docent's one file, as everywhere: nothing stands until it has come.
        if (!docentFileNow()) {
          void docentFile();
          group.visible = false;
          standing = false;
          return;
        }
        const look = now();
        const key = docentKey(look);
        if (docent?.key !== key) {
          if (docent) {
            group.remove(docent.figure.group);
            docent.figure.dispose();
          }
          docent = { key, figure: createDocent(look), hat: null };
          group.add(docent.figure.group);
        }
        const f = docent.figure;
        docent.hat = putHatOn(f, docent.hat, wornHat());
        const size = opts.size?.() ?? null;
        if (f.size !== size) f.setSize(size);
        f.head.position.set(0, size ? size.eye : DOCENT_STANDING_EYES, 0);
        f.head.rotation.set(0, 0, 0);
        paintScreens(f, look, opts.pictures?.() ?? {});
        f.group.visible = true;
        f.step(dt, 0);
      }
      standing = true;
      group.visible = true;
    },
    info: () => ({ standing, body: !standing ? null : model ? "model" : "docent", shell: standing && !model && docent ? (JSON.parse(docent.key) as string[])[0]! : null, hat: standing && !model ? (docent?.hat?.item ?? "") : "", at: [group.position.x, group.position.y, group.position.z], facing: group.rotation.y }),
  };
}

/** The colours a shell, a trim and a glow may be picked from, by name. Any other colour of theirs is shown first. */
const SHELLS: [string, string][] = [["Ink", "#1c2530"], ["Slate", "#3a4655"], ["Navy", "#1f3a68"], ["Teal", "#1e6b6b"], ["Forest", "#2f5a32"], ["Olive", "#5c6234"], ["Rust", "#8a3f1f"], ["Wine", "#6b1f3a"], ["Plum", "#4b2a66"], ["Sand", "#b89b6a"], ["Bone", "#d9d2c3"], ["Snow", "#eef1f4"]];
const GLOWS: [string, string][] = [["Mint", "#47f5a1"], ["Cyan", "#3fd2ff"], ["Sky", "#7aa8ff"], ["Violet", "#b07cff"], ["Pink", "#ff5fa2"], ["Red", "#ff4d4d"], ["Orange", "#ff9a3c"], ["Amber", "#ffc93c"], ["Lime", "#b6f23c"], ["Gold", "#ffe14d"], ["Ice", "#d6f5ff"], ["White", "#ffffff"]];
/** A few emoji to choose from in one press; any other is typed. */
const EMOJI = ["🙂", "😎", "🤖", "👾", "🦊", "🐱", "🌟", "❤️", "🔥", "🎮", "🌈", "👋"];
const FINISHES: Record<(typeof LOOK_PARTS.finish)[number], string> = { matte: "Matte", gloss: "Gloss", sheen: "Sheen" };
const TOPS: Record<(typeof LOOK_PARTS.accessory)[number], string> = { none: "Nothing", antenna: "Antenna", halo: "Halo", hat: "Hat", crest: "Crest", fins: "Fins" };
type Part = "color" | "accent" | "light" | "finish" | "accessory" | "eye" | "chest";
const PARTS: [Part, string][] = [["color", "Shell"], ["accent", "Trim"], ["light", "Glow"], ["finish", "Finish"], ["accessory", "On top"], ["eye", "Eye"], ["chest", "Chest"]];
const SCREEN_WORDS: Record<string, string> = { picture: "Your picture", banner: "Your banner", mark: "Your mark" };

/**
 * "Your look", a section of the menu: the visitor's own body, live, and its choices. Saved only through `save`, the
 * page's own store. Returns a way to draw it again (where the look kept, or their model, changed under it).
 */
export function addLookEditor(controls: Controls, opts: LookEditorOptions): { refresh(): void; preview: LookPreview; beside: LookBeside } {
  const section = "your-look";
  const preview = createLookPreview();
  // Drawn only while the menu is up: whatever draws the menu may ask for its card between frames, and nothing is
  // drawn that nobody sees.
  let menuUp = false;
  // The Docent's file, asked for before the card first wants it: drawn without it, the card shows only its letter
  // until the file comes (5 to 8 s on BitPortal's live look, kit 0.117.0; the first picture follows the file by a
  // third of a second). Asked for a little after the page starts, so it doesn't stand in the way of the world's own
  // first files, and at once if the menu comes up before that. The same one file everything here draws the Docent from.
  let docentAsked = false;
  const askDocent = () => {
    if (docentAsked) return;
    docentAsked = true;
    void docentFile();
  };
  const early = setTimeout(askDocent, LOOK_DOCENT_EARLY_MS);
  controls.onSignal((name) => {
    if (name === "menuOpen") (menuUp = true), clearTimeout(early), askDocent();
    else if (name === "menuClose") (menuUp = false), (tryingHat = "");
  });
  /** The look being changed, until it is kept or put back; null while nothing has been changed. */
  let draft: Look | null = null;
  /** Which part's choices are shown, the hats, or null for the list of parts. */
  let choosing: Part | "hat" | null = null;
  let shown: string[] = [];
  const now = (): Look => draft ?? opts.look() ?? generatedLook("");
  const colourName = (list: [string, string][], hex: string) => list.find(([, h]) => h === hex)?.[0] ?? "your own";
  const valueWords = (part: Part, look: Look): string => {
    if (part === "color" || part === "accent") return colourName(SHELLS, look[part]);
    if (part === "light") return colourName(GLOWS, look.light);
    if (part === "finish") return FINISHES[look.finish];
    if (part === "accessory") return TOPS[look.accessory];
    const v = part === "eye" ? cleanEye(look.eye) || "picture" : cleanChest(look.chest) || "banner";
    return SCREEN_WORDS[v] ?? v;
  };
  /** The hat they wear now, for the preview and the body beside the menu: a copy of it asked for where it changes. */
  /**
   * A hat for sale being tried on the preview: shown on their own body, to them alone, and worn for nobody until it is
   * bought (docs/plans/selling-try-first.md). A copy of it, once fetched and checked, by coordinate.
   */
  let tryingHat = "";
  const tryModels = new Map<string, THREE.Object3D | null>();
  const tryModel = (item: string): THREE.Object3D | null => {
    if (!tryModels.has(item)) {
      tryModels.set(item, null);
      void opts.hats?.()?.modelOf?.(item).then((m) => void tryModels.set(item, m), () => undefined);
    }
    return tryModels.get(item) ?? null;
  };
  const wornHat = (): WornHat | undefined => {
    const h = opts.hats?.();
    if (tryingHat) return { item: tryingHat, model: () => tryModel(tryingHat) };
    return h?.wearing ? { item: h.wearing, model: () => h.model?.() ?? null } : undefined;
  };
  /** Where they don't show what they bought, a paid hat of theirs is seen by nobody else: said wherever it is named. */
  const unseen = (h: LookHats | null | undefined, x: { bought?: boolean } | undefined) => !!x?.bought && h?.showsBought === false;
  const hatName = (h: LookHats) => {
    const all = [...h.list, ...(h.offered ?? [])];
    if (tryingHat) return `${all.find((x) => x.item === tryingHat)?.title ?? "a hat"}, trying it on`;
    const worn = all.find((x) => x.item === h.wearing);
    return h.wearing ? `${worn?.title ?? "a hat"}${unseen(h, worn) ? ", only you see it" : ""}` : "None";
  };
  /**
   * Wear it, or take it off where it is the one worn: at the press, nothing to keep. A hat for sale that isn't theirs is
   * tried on the preview instead (a second press takes it off it), with "Buy" under it.
   */
  const wearHat = async (item: string) => {
    const h = opts.hats?.();
    if (!h) return;
    const forSale = [...h.list, ...(h.offered ?? [])].find((x) => x.item === item && (x.price || x.elsewhere));
    if (forSale) {
      tryingHat = tryingHat === item ? "" : item;
      controls.say(tryingHat ? `Trying ${forSale.title} on: only you see it. ${forSale.price ? `Buy it to wear it, ${forSale.price}.` : NOT_SOLD_HERE}` : `${forSale.title} is off your preview.`);
      refresh();
      return;
    }
    tryingHat = "";
    const putOn = h.wearing === item ? "" : item;
    const done = await h.wear(putOn);
    const hat = [...h.list, ...(h.offered ?? [])].find((x) => x.item === putOn);
    controls.say(done.ok && unseen(h, hat) ? `${done.said} Only you see it: "Show what I bought" is off, in your Bag.` : done.said);
    refresh();
  };
  const hatChoices = (): UiAction[] => {
    const h = opts.hats?.();
    const list = h?.list ?? [];
    const offered = (h?.offered ?? []).filter((x) => !list.some((y) => y.item === x.item));
    if (!list.length && !offered.length) return [{ id: "your-look-hat-empty", kind: "line", icon: "you", label: "No hat in your bag can be worn here.", act: () => {} }];
    const named = (x: { title: string; price?: string; bought?: boolean; elsewhere?: boolean }) => (x.elsewhere ? `${x.title} · not sold here yet` : x.price ? `${x.title} · ${x.price}` : unseen(h, x) ? `${x.title} · only you see it` : x.title);
    const isOn = (item: string) => tryingHat === item || (!tryingHat && opts.hats?.()?.wearing === item);
    const trying = [...list, ...offered].find((x) => x.item === tryingHat && x.price);
    return [
      ...list.map((x, i) => ({ id: `your-look-hat-${i}`, icon: "you" as const, label: named(x), on: () => isOn(x.item), act: () => void wearHat(x.item) })),
      // Offered to everyone, not theirs yet: faint, and one press puts it on and in their bag.
      ...offered.map((x, i) => ({ id: `your-look-hat-offered-${i}`, icon: "you" as const, label: named(x), faint: () => true, on: () => isOn(x.item), act: () => void wearHat(x.item) })),
      { id: "your-look-hat-none", icon: "close", label: "No hat", on: () => !tryingHat && !opts.hats?.()?.wearing, act: () => void wearHat("") },
      // Where they don't show what they bought and have a paid hat: why nobody sees it on them, and where to change it.
      ...([...list, ...offered].some((x) => unseen(h, x))
        ? [{ id: "your-look-hat-unseen", kind: "line" as const, icon: "you" as const, label: '"Show what I bought" is off: nobody here sees a paid hat on you. Turn it on in your Bag.', act: () => {} }]
        : []),
      // Trying one on: buying it is the next press, on their sign-in address's own panel, and then it is worn.
      ...(trying && h?.buy
        ? [
            {
              id: "your-look-hat-buy",
              icon: "save" as const,
              tone: "primary" as const,
              label: `Buy ${trying.title} · ${trying.price}`,
              act: async () => {
                const item = trying.item;
                controls.say(`Buying ${trying.title}: your sign-in address shows the price and who gets what.`);
                const done = await h.buy!(item);
                if (!done.ok) return void (controls.say(done.said), refresh());
                tryingHat = "";
                const worn = await (opts.hats?.() ?? h).wear(item);
                controls.say(worn.ok ? `${done.said} You're wearing it.` : done.said);
                refresh();
              },
            },
          ]
        : []),
    ];
  };
  const change = (patch: Partial<Look>) => {
    draft = { ...now(), ...patch };
    refresh();
  };
  const choices = (part: Part): UiAction[] => {
    const look = now();
    if (part === "color" || part === "accent" || part === "light") {
      const list = part === "light" ? GLOWS : SHELLS;
      // Their own colour, where it is none of the list's: from the look they keep, so it stays where it is whatever
      // they pick. Worked out from the look being changed, it went as soon as a listed colour was picked, and every
      // swatch after it moved under the pointer.
      const kept = (opts.look() ?? generatedLook(""))[part];
      const theirs = list.some(([, h]) => h === kept) ? [] : ([["Your own", kept]] as [string, string][]);
      return [...theirs, ...list].map(([name, hex]) => ({ id: `your-look-${part}-${hex.slice(1)}`, careful: false, kind: "swatch" as const, color: hex, label: name, on: () => now()[part] === hex, act: () => change({ [part]: hex }) }));
    }
    if (part === "finish") return LOOK_PARTS.finish.map((f) => ({ id: `your-look-finish-${f}`, careful: false, icon: "look" as const, label: FINISHES[f], on: () => now().finish === f, act: () => change({ finish: f }) }));
    if (part === "accessory") return LOOK_PARTS.accessory.map((a) => ({ id: `your-look-top-${a}`, careful: false, icon: "you" as const, label: TOPS[a], on: () => now().accessory === a, act: () => change({ accessory: a }) }));
    const words = part === "eye" ? ["picture", "mark"] : ["banner", "picture", "mark"];
    const field = part === "eye" ? "eye" : "chest";
    return [
      ...words.map((w) => ({ id: `your-look-${field}-${w}`, careful: false, icon: "you" as const, label: SCREEN_WORDS[w]!, on: () => now()[field] === w, act: () => change({ [field]: w }) })),
      ...EMOJI.map((e, i) => ({ id: `your-look-${field}-emoji-${i}`, careful: false, icon: "chat" as const, label: e, on: () => now()[field] === e, act: () => change({ [field]: e }) })),
      {
        id: `your-look-${field}-type`, careful: false,
        kind: "field" as const,
        icon: "chat" as const,
        label: "Type an emoji",
        act: (typed?: string) => {
          const one = (part === "eye" ? cleanEye : cleanChest)(String(typed ?? "").trim());
          if (!one || one === "picture" || one === "banner" || one === "mark") return void controls.say("Only one emoji goes there.");
          change({ [field]: one });
        },
      },
    ];
  };
  const refresh = () => {
    for (const id of shown) controls.remove(id);
    shown = [];
    const add = (...actions: UiAction[]) => {
      for (const a of actions) shown.push(a.id);
      controls.add(...actions.map((a) => ({ section, ...a })));
    };
    const changed = () => draft !== null && JSON.stringify(draft) !== JSON.stringify(opts.look());
    // "Keep this look" and "Back" come after everything else, appearing once something has changed: a row that
    // appears never goes in above the others, where it would push them from under the pointer (BitPortal's live look,
    // kit 0.117.0: the press after the first colour, aimed at the next swatch, kept the look instead). Flat, phone and
    // headset alike, since all three draw these rows in this order.
    const keepRows: UiAction[] = [
      { id: "your-look-keep", icon: "check", tone: "primary", label: "Keep this look", hidden: () => !changed(), act: () => void keep() },
      { id: "your-look-back", icon: "turn", label: "Back", hidden: () => !changed(), act: () => ((draft = null), refresh()) },
    ];
    if (choosing) {
      add(...(choosing === "hat" ? hatChoices() : choices(choosing)), { id: "your-look-done", icon: "list", label: "Done", act: () => ((choosing = null), (tryingHat = ""), refresh()) }, ...keepRows);
      return;
    }
    const parts: UiAction[] = PARTS.map(([part, name]) => ({ id: `your-look-part-${part}`, careful: false, icon: (part === "eye" || part === "chest" ? "you" : "look") as "you" | "look", label: () => `${name}: ${valueWords(part, now())}`, act: () => ((choosing = part), refresh()) }));
    // Their hats, after what is on top of the head, where hats are worn here: a hat is worn, not part of the look.
    if (opts.hats?.()) parts.splice(PARTS.findIndex(([p]) => p === "accessory") + 1, 0, { id: "your-look-part-hat", icon: "you", label: () => {
        const h = opts.hats?.();
        return `Hat: ${h ? hatName(h) : "None"}`;
      }, act: () => ((choosing = "hat"), refresh()) });
    add(
      // Which body others see: the Docent, or a model of their own where this world draws it. Choosing a model of
      // their own is the model tier's (avatars-own-models), and is to go in this row.
      { id: "your-look-body", kind: "line", icon: "you", label: () => `Body: ${opts.model?.() ? "Your own model" : "The Docent"}`, act: () => {} },
      ...parts,
      ...keepRows,
    );
  };
  const keep = async () => {
    if (!draft) return;
    const kept = draft;
    await opts.save(kept);
    draft = null;
    controls.say("Kept. Others see you so from now on.");
    refresh();
  };
  controls.addSection({
    id: section,
    label: "Your look",
    icon: "you",
    card: () => ({
      title: "Your look",
      tag: draft ? "Not kept yet" : "",
      proven: false,
      sub: "",
      copy: "",
      text: opts.model?.() ? "Others see your own model here. The Docent's choices below are for wherever it isn't drawn." : "How others see you. A change shows here at once, and nobody else sees it until you keep it.",
      picture: "",
      color: "",
      now: [],
      // In a headset their whole body stands beside the menu instead (`beside`): no small view as well.
      ...(controls.moving() === "headset" ? {} : { draw: () => (menuUp ? preview.turning(now(), { model: opts.model?.() ?? null, ...(opts.pictures?.() ?? {}), hat: wornHat() }) : null) }),
    }),
  });
  refresh();
  const beside = createLookBeside(section, now, opts, wornHat);
  return { refresh, preview, beside };
}
