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
 */
import { cleanChest, cleanEye, docentScreens, generatedLook, LOOK_PARTS, type Look } from "@nswp/core";
import * as THREE from "three";
import { createDocent, docentFile, docentFileNow, type DocentFigure } from "./docent.js";
import { CHEST_DOTS, emojiDots, EYE_DOTS } from "./docent-screens.js";
import { loadPictureDots } from "./picture.js";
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
}

export interface LookPreview {
  /** The body others will see, turning, for a card to draw. Null while the Docent's file is coming, or with no view. */
  turning(look: Look, o?: { model?: THREE.Object3D | null; picture?: string; banner?: string; moving?: boolean }): HTMLCanvasElement | null;
  /** For tests and trials: how many times it has drawn, and whether its view is held now. */
  info(): { drawn: number; held: boolean };
  dispose(): void;
}

/** The preview's size, in pixels: a figure standing, a little taller than wide. */
const PREVIEW_SIZE: [number, number] = [240, 320];
/** How long after the card was last drawn its view is let go, in milliseconds. */
const PREVIEW_LET_GO_MS = 4000;

/** A turning picture of someone's body, in a small view of its own that is let go when it isn't being drawn. */
export function createLookPreview(): LookPreview {
  let stage: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; pivot: THREE.Group } | null = null;
  let docent: { key: string; figure: DocentFigure } | null = null;
  let out: HTMLCanvasElement | null = null;
  let drawn = 0;
  let lastAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const dots = new Map<string, HTMLCanvasElement | null>();
  const pictureDots = (address: string | undefined, size: readonly [number, number]): HTMLCanvasElement | null => {
    if (!address) return null;
    const key = `${size.join("x")}|${address}`;
    if (!dots.has(key)) {
      dots.set(key, null);
      void loadPictureDots(address, size[0], size[1]).then((c) => void dots.set(key, c));
    }
    return dots.get(key) ?? null;
  };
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
        const key = JSON.stringify([look.color, look.accent, look.light, look.finish, look.accessory]);
        if (docent?.key !== key) {
          docent?.figure.dispose();
          const figure = createDocent(look);
          figure.head.position.set(0, 1.6, 0);
          for (let i = 0; i < 3; i++) figure.step(1 / 60, 0);
          docent = { key, figure };
        }
        const { eye, chest } = docentScreens(look, { picture: o.picture, banner: o.banner }, Date.now());
        const f = docent.figure;
        f.setFace(eye.shows === "emoji" ? emojiDots(eye.emoji) : eye.shows === "picture" ? pictureDots(o.picture, EYE_DOTS) : null);
        f.setChest(chest.shows === "emoji" ? emojiDots(chest.emoji, CHEST_DOTS) : chest.shows === "banner" ? pictureDots(o.banner, CHEST_DOTS) : chest.shows === "picture" ? pictureDots(o.picture, CHEST_DOTS) : null);
        body = f.group;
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
    info: () => ({ drawn, held: !!stage }),
    dispose() {
      lastAt = 0;
      if (timer) clearTimeout(timer);
      letGo();
    },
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
export function addLookEditor(controls: Controls, opts: LookEditorOptions): { refresh(): void; preview: LookPreview } {
  const section = "your-look";
  const preview = createLookPreview();
  // Drawn only while the menu is up: whatever draws the menu may ask for its card between frames, and nothing is
  // drawn that nobody sees.
  let menuUp = false;
  controls.onSignal((name) => {
    if (name === "menuOpen") menuUp = true;
    else if (name === "menuClose") menuUp = false;
  });
  /** The look being changed, until it is kept or put back; null while nothing has been changed. */
  let draft: Look | null = null;
  /** Which part's choices are shown, or null for the list of parts. */
  let choosing: Part | null = null;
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
  const change = (patch: Partial<Look>) => {
    draft = { ...now(), ...patch };
    refresh();
  };
  const choices = (part: Part): UiAction[] => {
    const look = now();
    if (part === "color" || part === "accent" || part === "light") {
      const list = part === "light" ? GLOWS : SHELLS;
      const theirs = list.some(([, h]) => h === look[part]) ? [] : ([["Your own", look[part]]] as [string, string][]);
      return [...theirs, ...list].map(([name, hex]) => ({ id: `your-look-${part}-${hex.slice(1)}`, kind: "swatch" as const, color: hex, label: name, on: () => now()[part] === hex, act: () => change({ [part]: hex }) }));
    }
    if (part === "finish") return LOOK_PARTS.finish.map((f) => ({ id: `your-look-finish-${f}`, icon: "look" as const, label: FINISHES[f], on: () => now().finish === f, act: () => change({ finish: f }) }));
    if (part === "accessory") return LOOK_PARTS.accessory.map((a) => ({ id: `your-look-top-${a}`, icon: "you" as const, label: TOPS[a], on: () => now().accessory === a, act: () => change({ accessory: a }) }));
    const words = part === "eye" ? ["picture", "mark"] : ["banner", "picture", "mark"];
    const field = part === "eye" ? "eye" : "chest";
    return [
      ...words.map((w) => ({ id: `your-look-${field}-${w}`, icon: "you" as const, label: SCREEN_WORDS[w]!, on: () => now()[field] === w, act: () => change({ [field]: w }) })),
      ...EMOJI.map((e, i) => ({ id: `your-look-${field}-emoji-${i}`, icon: "chat" as const, label: e, on: () => now()[field] === e, act: () => change({ [field]: e }) })),
      {
        id: `your-look-${field}-type`,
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
    add(
      { id: "your-look-keep", icon: "check", tone: "primary", label: "Keep this look", hidden: () => !changed(), act: () => void keep() },
      { id: "your-look-back", icon: "turn", label: "Back", hidden: () => !changed(), act: () => ((draft = null), refresh()) },
    );
    if (choosing) {
      add(...choices(choosing), { id: "your-look-done", icon: "list", label: "Done", act: () => ((choosing = null), refresh()) });
      return;
    }
    add(
      // Which body others see: the Docent, or a model of their own where this world draws it. Choosing a model of
      // their own is the model tier's (avatars-own-models), and is to go in this row.
      { id: "your-look-body", kind: "line", icon: "you", label: () => `Body: ${opts.model?.() ? "Your own model" : "The Docent"}`, act: () => {} },
      ...PARTS.map(([part, name]) => ({ id: `your-look-part-${part}`, icon: (part === "eye" || part === "chest" ? "you" : "look") as "you" | "look", label: () => `${name}: ${valueWords(part, now())}`, act: () => ((choosing = part), refresh()) })),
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
      draw: () => (menuUp ? preview.turning(now(), { model: opts.model?.() ?? null, ...(opts.pictures?.() ?? {}) }) : null),
    }),
  });
  refresh();
  return { refresh, preview };
}
