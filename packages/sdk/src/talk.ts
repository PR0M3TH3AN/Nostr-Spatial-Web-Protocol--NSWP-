/**
 * Talking with a world's character (`addTalk`; docs/backlog/dialogue-into-the-kit.md, PR 2): walk up, use them, and
 * a panel in the sheet's look hangs beside them, turned to the visitor: their line above the visitor's own lines.
 * The conversation is `nswp-sdk/dialogue`'s, its lines as the maker wrote them.
 *
 *   const talk = addTalk(controls, { who: docent.group, name: "Guide", conversation, host: { world, visitor, store },
 *     camera, parent: scene, presenting: () => renderer.xr.isPresenting });
 *   // each frame: talk.update(dt)
 *
 * Used as the kit's meanings are (`controls.means`): `use` on them opens it (F facing them at an intense desk, a
 * click, a tap, the trigger), and each line is a thing `interact` is said of, so a click, a tap or pointing and the
 * trigger says it, through the same press as everything else in the world. No number key ever chooses a line: the
 * number row is the menu bar's (the owner, in the playground: "we need to not use numbers to select dialogue
 * options. Because those collide with the menu bars items").
 *
 * - **Intense desk:** ↑ and ↓, or the wheel, move the mark; a click, F or Enter says it. While it is open those are its
 *   own: they don't walk, and use, shoot or take nothing behind it. A reply can't be taken back, so a click counts only
 *   once the replies have stood for `CLICK_AFTER_MS`, with the lit one in view, and one click says one. While the mouse is still free its pointer
 *   shows, and a press on a reply says that one. W and S still walk, ← and → still step aside. Escape stays the menu's.
 * - **Casual desk:** click a line; ↑ ↓ or the wheel and F too; Escape leaves.
 * - **Phone:** tap a line. The panel hangs nearer, so its lines are larger.
 * - **Headset:** point at a line and pull the trigger, as the kit's menus are pressed. The line pointed at is lit, and
 *   none is while no hand points at one. The stick isn't taken: it walks, and the wrist menu is as it always is.
 *
 * A page that points with the kit's `createMenuAim` hands it the open ones (`own: () => [talk]`): then a hand finds a
 * line as it finds a menu's row, lit, with the dot and one light tick. Under a mouse, `talk.aim(talk.pick(raycaster))`
 * marks the line it is over.
 *
 * Given a `voice` (`nswp-sdk/voice`, where the world switches it on), each line is also heard, in the character's own
 * voice, from where they stand; the lines they may say next are made while the visitor chooses, and closing stops it.
 *
 * Walking away (`WALK_AWAY`) ends it. A line is text: drawn, never run. A conversation can't press the visitor's menu
 * or ask anything of their signer: its effects are the runner's few, and an order is the world's to check.
 *
 * Provenance: the playground's talk panel (nswp-agents `src/embed/talk-panel.ts`, `talkLines`, the keys and the
 * walk-away rule), released under MIT by the owner on 2026-12-15, drawn here on the kit's sheet look and pressed
 * through the kit's meanings instead of the playground's console.
 */
import * as THREE from "three";
import { DialogueRunner, type Conversation, type DialogueHost, type StoryStore, type Turn } from "./dialogue.js";
import { kitBoard } from "./kit-boards.js";
import { MEAN_REACH, type Means } from "./means.js";
import type { PressBoard } from "./press-boxes.js";
import { noteHit } from "./press-pointer.js";
import { tellReplies } from "./replies-up.js";
import type { Controls, ControlsMoving } from "./ui/model.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";

/** Metres along the floor from the one talked to at which walking away ends it. */
export const WALK_AWAY = 4.5;
/** How long after it opens a press on it is still the press that opened it, in ms. */
export const OPENING_MS = 400;
/** How long replies have stood before a click says the lit one, where the mouse is the view, in ms: a click already on its way says none. */
export const CLICK_AFTER_MS = 600;
/** How long the last line stays up when a conversation ends with nothing more to answer, in seconds. */
export const ENDED_STAYS_S = 3;
/**
 * How long a line takes to say, seconds, with no voice to time it: a calm reading pace (about 15 characters a
 * second), never under 0.8 s nor over 6 s. A face speaks for this long (`AddTalkOptions.face`).
 */
export function lineSeconds(text: string): number {
  const n = text.replace(/\s+/g, " ").trim().length;
  return Math.min(6, Math.max(0.8, n / 15));
}
/**
 * The panel: metres wide; how far from the eyes, at a desk and on a phone; below the eyes; and to the side of the line
 * to them, far enough that its edge clears their face (half its width and 0.15 m). Where a screen is too narrow for it
 * beside them (a phone held upright), it hangs under their face instead, `underFace` below the line to it at its top.
 */
export const TALK_PANEL = { wide: 0.62, far: 1.05, phoneFar: 0.78, below: 0.14, beside: 0.46, underFace: 0.06 } as const;

/** What the hint under the lines says, in each way of playing. Never a number key. */
export const TALK_HINT: Readonly<Record<ControlsMoving, string>> = {
  intense: "↑ ↓ or the wheel to choose, then click or F to say it",
  casual: "Click a line, or ↑ ↓ and F. Esc leaves",
  touch: "Tap a line",
  headset: "Point at a line and pull the trigger",
};

const BYE = /^(good)?bye\b|^farewell|^see you/i;

/**
 * The lines the visitor can say now: the turn's own options, and "Goodbye." last where the conversation has no
 * farewell of its own; over, only "Goodbye.". `own` is how many of them are the conversation's.
 */
export function talkLines(turn: Turn | null): { lines: string[]; own: number } {
  const own = turn && !turn.ended ? turn.options.map((x) => x.say) : [];
  const lines = own.some((l) => BYE.test(l)) ? own : [...own, "Goodbye."];
  return { lines, own: own.length };
}

export interface AddTalkOptions {
  /** The character: what `use` is said of, and walked away from. Its world position is where they stand. */
  who: THREE.Object3D;
  /** Their name, over their lines. */
  name: string;
  conversation: Conversation;
  /**
   * The runner's host (`DialogueHost`): the world, the visitor, the story's store, and whatever the conversation asks
   * of the world. Its `say` is told each line as it is said, beside the panel showing it (a face, a voice). The store
   * may be on its way (`savedStories(...)` is): the panel opens once it is here.
   */
  host: Omit<DialogueHost, "say" | "store"> & { say?(text: string): void; store: StoryStore | Promise<StoryStore> };
  /** Keep the choices in view on flat screens even when summoned from a menu facing away. */
  frameReplies?: boolean;
  camera: THREE.Camera;
  /** Where the panel hangs: the scene, or the world's root. */
  parent: THREE.Object3D;
  /** Whether the visitor is in a headset now. */
  presenting: () => boolean;
  /** The world's words for using them: "Talk to <name>" unless said. */
  says?: string;
  /** A line as shown: a maker's face or sound marks taken out. */
  show?(line: string): string;
  /**
   * Their face, told to speak each line for as long as it takes to say (`lineSeconds`) and to stop when the panel
   * closes: a Docent (`speaking`) or anything with the same call.
   */
  face?: { speaking(seconds: number): void };
  /**
   * Their voice: each line heard as it is shown (`nswp-sdk/voice`'s `createVoice`, or anything with the same calls).
   * It may be on its way (the world loads it when first wanted): lines said before it is here are only shown.
   */
  voice?: TalkVoice | Promise<TalkVoice>;
}

/** What a talk asks of a voice: `nswp-sdk/voice`'s `Voice` is one. */
export interface TalkVoice {
  /** Say a line as `who`, from `where` (`pan` -1 left to 1 right, `gain` 0 to 1). True if it was heard. */
  say(who: string, text: string, where?: { pan: number; gain: number }): Promise<boolean>;
  /** Lines `who` may say soon: made ahead. */
  expect?(who: string, lines: readonly string[]): void;
  /** Stop whatever is being said. */
  hush?(): void;
}

/**
 * Where a character is heard from, by a listener's ears: `pan` -1 full left to 1 full right, by the side they are on
 * from the way `camera` faces. Near enough to talk to, they are heard at full loudness.
 */
export function talkHeardFrom(camera: THREE.Object3D, who: THREE.Object3D): { pan: number; gain: number } {
  const ear = camera.getWorldPosition(new THREE.Vector3());
  const to = who.getWorldPosition(new THREE.Vector3()).sub(ear);
  to.y = 0;
  if (to.lengthSq() < 0.09) return { pan: 0, gain: 1 };
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  right.y = 0;
  if (right.lengthSq() < 1e-6) return { pan: 0, gain: 1 };
  const pan = right.normalize().dot(to.normalize());
  return { pan: Math.round(Math.max(-1, Math.min(1, pan)) * 1000) / 1000, gain: 1 };
}

/** What the panel shows now, for a test or a world that draws its own. */
export interface TalkView {
  open: boolean;
  name: string;
  says: string;
  lines: string[];
  marked: number;
  /** The line drawn lit: the marked one, or in a headset the one a hand points at. Null for none. */
  lit: number | null;
  hint: string;
  way: ControlsMoving;
}

export interface Talk {
  readonly isOpen: boolean;
  /** Open it, as using them does. False if the store isn't here yet. */
  open(): boolean;
  /** End it where it is, as walking away does. */
  close(): void;
  /** Each frame: walking away, the panel's place, a conversation that has ended. */
  update(dt: number): void;
  /** The runner, once the store is here. */
  readonly runner: DialogueRunner | null;
  /** The panel, in its parent. */
  readonly panel: THREE.Group;
  /** What a ray is on of the panel: a line ("line:0"), the rest of it ("sheet"), or null. Nothing while it is closed. */
  pick(raycaster: THREE.Raycaster): string | null;
  /** Light the line pointed at. Under a mouse the mark goes there and stays when it moves off; in a headset it goes out. */
  aim(hit: string | null): void;
  /** Say the line `pick` named. */
  press(hit: string): void;
  /** Its lines and where they are, for a hand's pointer (menu-aim.ts). Empty while it is closed. */
  boards(): PressBoard[];
  /** Which step of the talk is up (menu-aim.ts, `Aimable.onPage`): a pull begun on another says no reply of this one. "" while it is closed. */
  readonly onPage: string;
  describe(): TalkView;
  /** For tests: where a line is in the room (its middle), by its place or its words; null when not shown. */
  whereIs(line: number | string): [number, number, number] | null;
  /** Put it all away: the panel, its meanings and its keys. */
  dispose(): void;
}

const PX = 2;
const W = LOOK.sheet.narrow;
const PAD = 16;
const ROW = LOOK.row.height;
const GAP = LOOK.rows.gap;
const ORDER = 25;

/** The press a talk has already taken: with two up, one press is still one reply. */
let replyPress: Event | null = null;

/** A CSS colour at this alpha. */
function alpha(css: string, a: number): string {
  const c = new THREE.Color(css);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

/** Words to lines no wider than `most`, at most `max` of them, the last cut short with "…". */
function wrap(g: CanvasRenderingContext2D, text: string, most: number, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= most || !line) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = `${out[max - 1]!.replace(/\s*\S*$/, "")}…`;
  }
  return out;
}

export function addTalk(controls: Controls, o: AddTalkOptions): Talk {
  const panel = new THREE.Group();
  panel.name = "nswp-talk";
  panel.visible = false;
  o.parent.add(panel);
  // Read close by: nothing the kit says in a headset comes up over it (board-read.ts).
  const unread = kitBoard(panel);
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  sheet.renderOrder = ORDER;
  panel.add(sheet);
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const g = canvas?.getContext("2d") ?? null;
  let texture: THREE.CanvasTexture | null = null;
  /** Each line's own plane, unseen, for a ray to meet: what `interact` is said of. */
  let rows: THREE.Mesh[] = [];
  const hit = new THREE.MeshBasicMaterial({ visible: false });

  let runner: DialogueRunner | null = null;
  let store: StoryStore | null = null;
  // The voice, once it is here: a world loads it when first wanted.
  let voice: TalkVoice | null = null;
  if (o.voice)
    void Promise.resolve(o.voice).then(
      (v) => void (voice = v),
      () => void 0,
    );
  void Promise.resolve(o.host.store).then(
    (s) => void (store = s),
    () => void 0,
  );
  let turn: Turn | null = null;
  /** Counts the steps, over every talk with them. */
  let steps = 0;
  let said = "";
  let marked = 0;
  let aimed: string | null = null;
  let board: PressBoard | null = null;
  let open = false;
  let openedAt = -Infinity;
  /** When the replies now up came up. */
  let repliesAt = -Infinity;
  let endsIn = 0;
  let menuUp = false;
  let lineMeans: Means | null = null;
  const placedFrom = new THREE.Vector3(Infinity, 0, 0);
  const eyes = new THREE.Vector3();
  const there = new THREE.Vector3();
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const way = (): ControlsMoving => (o.presenting() ? "headset" : controls.moving());
  const shown = (line: string) => (o.show ? o.show(line) : line);
  const lineOf = (hit: string | null) => (hit?.startsWith("line:") ? Number(hit.slice(5)) : -1);

  const runnerOf = (): DialogueRunner | null => {
    if (runner || !store) return runner;
    const s = store;
    runner = new DialogueRunner(o.conversation, {
      ...o.host,
      store: s,
      say: (text) => {
        said = text;
        draw();
        o.face?.speaking(lineSeconds(shown(text)));
        o.host.say?.(text);
        // Heard as well as shown, from where they stand; the line before it stops. The voice takes out what is only
        // shown (a maker's face or sound marks), and the marks shade how it is said.
        if (voice) {
          voice.hush?.();
          void voice.say(o.name, text, talkHeardFrom(o.camera, o.who)).catch(() => false);
        }
      },
      // What they may say next, made while the visitor chooses.
      expect: (lines) => {
        o.host.expect?.(lines);
        voice?.expect?.(o.name, lines);
      },
    });
    return runner;
  };

  // ---- Drawing: the sheet's look (ui/sheet-look.ts), on a canvas, a plane in the room.
  const draw = () => {
    if (!open) return;
    const t = controls.theme;
    const { lines } = talkLines(turn);
    const hint = TALK_HINT[way()];
    const lit = o.presenting() ? lineOf(aimed) : marked;
    const textW = W - PAD * 2;
    let theirs: string[] = [];
    const font = (size: number, weight = 400) => `${weight} ${size}px ${LOOK.text.family}`;
    if (g) {
      g.font = font(17);
      theirs = wrap(g, shown(said || turn?.says || "…"), textW, 5);
    } else theirs = [shown(said || turn?.says || "…")];
    const top = PAD + 18 + 8;
    const lineH = 23;
    const rowsTop = top + theirs.length * lineH + 12;
    const height = Math.ceil(rowsTop + lines.length * (ROW + GAP) + 8 + 18 + PAD);
    if (g && canvas) {
      canvas.width = W * PX;
      canvas.height = height * PX;
      g.setTransform(PX, 0, 0, PX, 0, 0);
      g.clearRect(0, 0, W, height);
      const box = (x: number, y: number, w: number, h: number, r: number) => {
        g.beginPath();
        g.roundRect(x, y, w, h, r);
      };
      box(0.5, 0.5, W - 1, height - 1, LOOK.sheet.corners[0]);
      g.fillStyle = alpha(t.glass, 0.88);
      g.fill();
      g.strokeStyle = alpha(t.ink, LOOK.glass.edge);
      g.lineWidth = 1;
      g.stroke();
      // The sheet's top edge, lit.
      g.fillStyle = t.accent;
      g.fillRect(LOOK.sheet.corners[0], 0, W - LOOK.sheet.corners[0] * 2, LOOK.sheet.top.line);
      g.textBaseline = "middle";
      g.font = font(12, 700);
      g.fillStyle = t.accent;
      g.fillText(o.name.toUpperCase().slice(0, 40), PAD, PAD + 9);
      g.font = font(17);
      g.fillStyle = t.ink;
      theirs.forEach((l, i) => g.fillText(l, PAD, top + i * lineH + lineH / 2));
      g.font = font(15);
      lines.forEach((l, i) => {
        const y = rowsTop + i * (ROW + GAP);
        // In a headset only what a hand points at: there are no keys to say a marked line by.
        const on = i === lit;
        box(PAD, y, textW, ROW, LOOK.row.corners);
        g.fillStyle = on ? alpha(t.accent, LOOK.row.primaryFill) : alpha(t.ink, LOOK.row.fill);
        g.fill();
        g.strokeStyle = on ? alpha(t.accent, LOOK.row.primaryEdge) : alpha(t.ink, LOOK.row.edge);
        g.stroke();
        g.fillStyle = t.accent;
        if (on) g.fillText("▸", PAD + 10, y + ROW / 2);
        g.fillStyle = t.ink;
        const words = wrap(g, l, textW - 40, 1)[0] ?? "";
        g.fillText(words, PAD + 28, y + ROW / 2);
      });
      g.font = font(12);
      g.fillStyle = alpha(t.ink, 0.6);
      g.fillText(hint, PAD, height - PAD - 9);
      if (!texture || texture.image !== canvas || texture.userData.h !== canvas.height) {
        texture?.dispose();
        texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.userData = { h: canvas.height };
        material.map = texture;
        material.needsUpdate = true;
      } else texture.needsUpdate = true;
    }
    // The plane, and a plane for each line where it is drawn.
    const perPx = TALK_PANEL.wide / W;
    const grew = Math.abs(sheet.scale.y - height * perPx) > 1e-4;
    sheet.scale.set(TALK_PANEL.wide, height * perPx, 1);
    // Hung under their face, a taller panel would reach up over it: placed again.
    if (grew && open) place(true);
    // An answer can't be taken back, so only a press on it says it, never one just beside it.
    board = { surface: sheet, width: W, height, menu: true, boxes: lines.map((_, i) => ({ id: `line:${i}`, x: PAD, y: rowsTop + i * (ROW + GAP), w: textW, h: ROW, careful: true })) };
    view = { open, name: o.name, says: shown(said || turn?.says || ""), lines, marked, lit: lit >= 0 && lit < lines.length ? lit : null, hint, way: way() };
    // The lines' planes and their meaning, made again only when the lines or the sheet's height have changed.
    const key = `${height}\n${lines.join("\n")}`;
    if (key === rowsKey) return;
    rowsKey = key;
    for (const r of rows) r.removeFromParent(), r.geometry.dispose();
    rows = lines.map((_, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(textW * perPx, ROW * perPx), hit);
      mesh.name = `nswp-talk-line-${i}`;
      const y = rowsTop + i * (ROW + GAP) + ROW / 2;
      mesh.position.set(0, (height / 2 - y) * perPx, 0.002);
      panel.add(mesh);
      return mesh;
    });
    sayLines();
  };
  let rowsKey = "";
  let view: TalkView = { open: false, name: o.name, says: "", lines: [], marked: 0, lit: null, hint: "", way: "casual" };

  /** The lines, said to the kit as things `interact` means: a click, a tap or the trigger on one says it. */
  const sayLines = () => {
    lineMeans?.done();
    lineMeans = controls.means([{ meaning: "interact", says: "Say this", things: rows }]);
    lineMeans.on("interact", (v, thing) => {
      const i = rows.indexOf(thing as THREE.Mesh);
      if (v === true && i >= 0) pressLine(i);
    });
  };

  const mark = (i: number) => {
    const n = talkLines(turn).lines.length;
    marked = ((i % n) + n) % n;
    draw();
  };

  const sayLine = (i: number) => {
    const r = runner;
    if (!open || !r) return;
    if (i >= talkLines(turn).own) return close();
    said = "";
    turn = r.choose(turn!.options[i]!.index);
    steps++;
    repliesAt = now();
    marked = 0;
    // The new reply under a resting dot is looked for anew, moving the intense way.
    if (byMouse()) aimed = null;
    if (!turn) return close();
    if (turn.ended) endsIn = ENDED_STAYS_S;
    draw();
  };

  /** A line pressed: by a click, a tap or a trigger. What is under the pointer after it is marked anew. */
  const pressLine = (i: number) => {
    if (now() - openedAt < OPENING_MS) return;
    aimed = null;
    sayLine(i);
  };

  // ---- Keys and the wheel, at a desk, while it is open: heard first, on the window's way down, and kept.
  const typing = (e: Event) =>
    e.composedPath().some((n) => {
      const el = n as HTMLElement;
      return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable === true;
    });
  const onKey = (e: KeyboardEvent) => {
    if (!open || o.presenting() || menuUp || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    const w = controls.moving();
    if (e.code === "Escape") {
      // On an intense desk Escape is the menu's.
      if (w === "intense") return;
      e.stopPropagation();
      e.preventDefault();
      return close();
    }
    if (!["ArrowUp", "ArrowDown", "KeyF", "Enter", "NumpadEnter"].includes(e.code)) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === "ArrowUp") mark(marked - 1);
    else if (e.code === "ArrowDown") mark(marked + 1);
    else sayLine(marked);
  };
  let wheelAt = -Infinity;
  const onWheel = (e: WheelEvent) => {
    if (!open || o.presenting() || menuUp) return;
    // Over the kit's own menu the wheel is the menu's (its bar scrolls there).
    if (e.composedPath().some((n) => (n as Element).tagName === "NSWP-HUD")) return;
    e.stopPropagation();
    const t = now();
    if (Math.abs(e.deltaY) < 4 || t - wheelAt < 120) return;
    wheelAt = t;
    mark(marked + Math.sign(e.deltaY));
  };

  // ---- The mouse, moving the intense way, where a press's place is otherwise the dot's: heard first, as the keys are.
  // With the mouse the view's, a click says the lit reply, as F does. With the mouse still free, a press on a reply says
  // that reply and leaves the mouse free; one beside the panel goes on, to take the mouse.
  const byClick = () => !o.presenting() && controls.moving() === "intense";
  const byMouse = () => open && !menuUp && byClick();
  const locked = () => typeof document !== "undefined" && !!document.pointerLockElement;
  const mouseRay = new THREE.Raycaster();
  const spot = new THREE.Vector2();
  const litAt = new THREE.Vector3();
  const overView = (e: Event): e is MouseEvent => (e.target as Element | null)?.tagName === "CANVAS";
  const under = (e: MouseEvent): string | null => {
    const r = (e.target as Element).getBoundingClientRect();
    spot.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    mouseRay.setFromCamera(spot, o.camera);
    return pick(mouseRay);
  };
  /** Whether the lit reply is on the screen: a panel that stands in the room can be behind them, and a click says nothing unseen. */
  const litInView = () => {
    const row = rows[marked];
    if (!row) return false;
    row.updateWorldMatrix(true, false);
    o.camera.updateWorldMatrix(true, false);
    const p = row.getWorldPosition(litAt).project(o.camera);
    return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && Math.abs(p.z) <= 1;
  };
  /** A press begun here: what follows of it (its mousedown, its letting go, its click) is no one else's either. */
  let taken = false;
  /** That press is over: replies it put away are now gone for everybody (`repliesUp`). */
  const pressOver = () => {
    taken = false;
    if (!open) tellReplies(panel, null);
  };
  const onPress = (e: PointerEvent) => {
    pressOver();
    if (!byMouse() || e.pointerType === "touch" || e.button !== 0 || !overView(e)) return;
    const on = locked() ? null : under(e);
    if (!locked() && !on) return;
    taken = true;
    e.stopPropagation();
    if (replyPress === e) return;
    replyPress = e;
    if (on) return press(on);
    if (now() - repliesAt >= CLICK_AFTER_MS && litInView()) sayLine(marked);
  };
  const onRest = (e: MouseEvent) => {
    // A mousedown with no press of ours before it: the rest of a press begun before the replies came up.
    const theirs = e.type === "mousedown" && e.button === 0 && byMouse() && locked() && overView(e);
    if (!theirs && !(taken && e.button === 0)) return;
    e.stopPropagation();
    if (e.type === "click") pressOver();
  };
  const onHover = (e: PointerEvent) => {
    if (byMouse() && !locked() && e.pointerType !== "touch" && overView(e)) aim(under(e));
  };
  const REST = ["mousedown", "pointerup", "mouseup", "click"] as const;
  // From the start, not only while it is open: a press that closes it is still wholly its own.
  if (typeof addEventListener === "function") {
    addEventListener("pointerdown", onPress, true);
    addEventListener("pointermove", onHover, true);
    for (const by of REST) addEventListener(by, onRest, true);
  }
  const stopMouse = () => {
    if (typeof removeEventListener !== "function") return;
    removeEventListener("pointerdown", onPress, true);
    removeEventListener("pointermove", onHover, true);
    for (const by of REST) removeEventListener(by, onRest, true);
  };
  const stopMenu = controls.onSignal((name) => {
    if (name === "menuOpen") menuUp = true;
    else if (name === "menuClose") menuUp = false;
  });
  const listen = (on: boolean) => {
    if (typeof addEventListener !== "function") return;
    if (on) {
      addEventListener("keydown", onKey, true);
      addEventListener("wheel", onWheel, { capture: true, passive: true });
    } else {
      removeEventListener("keydown", onKey, true);
      removeEventListener("wheel", onWheel, { capture: true });
    }
  };

  // ---- Using them: `use`, on them; or, at an intense desk, F with them ahead and in reach.
  const ray = new THREE.Raycaster();
  const ahead = () => {
    ray.setFromCamera(new THREE.Vector2(0, 0), o.camera);
    const met = ray.intersectObject(o.who, true)[0];
    return !!met && met.distance <= MEAN_REACH + 0.75;
  };
  const useMeans = controls.means([{ meaning: "use", says: (o.says ?? `Talk to ${o.name}`).slice(0, 60), things: [o.who] }]);
  useMeans.on("use", (v, thing) => {
    if (v !== true || open) return;
    if (thing === o.who || (thing === undefined && controls.moving() === "intense" && !o.presenting() && ahead())) openIt();
  });

  const forward = new THREE.Vector3(), rightward = new THREE.Vector3(), orientation = new THREE.Quaternion();
  let placedAspect = 0, side = 1;
  const place = (force = false) => {
    o.camera.getWorldPosition(eyes);
    const cam = o.camera as THREE.PerspectiveCamera;
    const aspect = cam.isPerspectiveCamera ? cam.aspect : 0;
    if (o.frameReplies && cam.isPerspectiveCamera && !o.presenting()) {
      // Keep the sheet in the camera plane. The panel and its ray targets use the same transform.
      cam.getWorldQuaternion(orientation);
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
      const halfWidth = halfHeight * aspect;
      const far = Math.max(way()==="touch"?TALK_PANEL.phoneFar:TALK_PANEL.far,
        TALK_PANEL.wide/(1.8*halfWidth), sheet.scale.y/(1.5*halfHeight));
      if (force || placedAspect!==aspect) {
        o.who.getWorldPosition(there);
        rightward.set(1,0,0).applyQuaternion(orientation);
        side = there.sub(eyes).dot(rightward)>0 ? -1 : 1;
        placedAspect=aspect;
      }
      const offset = Math.min(TALK_PANEL.beside, Math.max(0,far*halfWidth*.9-TALK_PANEL.wide/2));
      forward.set(side*offset,-Math.min(.1,far*halfHeight*.1),-far).applyQuaternion(orientation).add(eyes);
      panel.position.copy(panel.parent ? panel.parent.worldToLocal(forward) : forward);
      if(panel.parent)panel.parent.getWorldQuaternion(panel.quaternion).invert().multiply(orientation);
      else panel.quaternion.copy(orientation);
      return;
    }
    if (!force && eyes.distanceTo(placedFrom) < 0.4 && aspect === placedAspect) return;
    placedFrom.copy(eyes);
    placedAspect = aspect;
    o.who.getWorldPosition(there);
    const to = new THREE.Vector3(there.x - eyes.x, 0, there.z - eyes.z);
    if (to.lengthSq() < 1e-6) o.camera.getWorldDirection(to).setY(0);
    to.normalize();
    const right = new THREE.Vector3(-to.z, 0, to.x);
    let far = Math.min(way() === "touch" ? TALK_PANEL.phoneFar : TALK_PANEL.far, Math.max(0.5, Math.hypot(there.x - eyes.x, there.z - eyes.z) * 0.7));
    let beside: number = TALK_PANEL.beside;
    // On a screen, the whole panel in view: a phone held upright sees little to either side, so the panel comes in
    // from the side, and if it is still wider than the view, hangs further off (smaller, but all of it there). A
    // headset's view is wide, and its own.
    if (cam.isPerspectiveCamera && !o.presenting()) {
      const halfView = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect * 0.92;
      const half = TALK_PANEL.wide / 2;
      if (half > far * halfView) far = half / halfView;
      beside = Math.max(0, Math.min(beside, far * halfView - half));
    }
    const at = eyes.clone().addScaledVector(to, far).addScaledVector(right, beside);
    at.y = eyes.y - TALK_PANEL.below;
    // Not wholly beside them: under their face, so the face that speaks stays in sight, its top under the line to it.
    if (beside < TALK_PANEL.beside - 1e-3) at.y = Math.min(at.y, eyes.y - TALK_PANEL.underFace - sheet.scale.y / 2);
    panel.parent?.updateWorldMatrix(true, false);
    const local = panel.parent ? panel.parent.worldToLocal(at.clone()) : at;
    panel.position.copy(local);
    panel.lookAt(eyes.x, at.y, eyes.z);
  };

  const openIt = (): boolean => {
    const r = runnerOf();
    if (!r || open) return open;
    open = true;
    openedAt = repliesAt = now();
    tellReplies(panel, byClick);
    said = "";
    marked = 0;
    aimed = null;
    endsIn = 0;
    turn = r.open();
    steps++;
    if (turn.ended) endsIn = ENDED_STAYS_S;
    panel.visible = true;
    place(true);
    listen(true);
    draw();
    return true;
  };

  const close = () => {
    if (!open) return;
    open = false;
    // Put away by a press: they count as up until it is over, for whoever hears the rest of it.
    if (!taken) tellReplies(panel, null);
    runner?.leave();
    o.face?.speaking(0);
    voice?.hush?.();
    turn = null;
    panel.visible = false;
    listen(false);
    lineMeans?.done();
    lineMeans = null;
    rowsKey = "";
    view = { ...view, open: false };
    // The story kept now, where the store keeps it by the minute.
    void (store as { flush?: () => Promise<unknown> } | null)?.flush?.()?.catch?.(() => {});
  };

  const pick = (raycaster: THREE.Raycaster): string | null => {
    if (!open) return null;
    const met = raycaster.intersectObjects(rows, false)[0];
    const on = met ?? raycaster.intersectObject(sheet, false)[0];
    if (!on) return null;
    noteHit(raycaster, on);
    return met ? `line:${rows.indexOf(met.object as THREE.Mesh)}` : "sheet";
  };
  const aim = (hit: string | null): void => {
    if (!open || hit === aimed) return;
    const was = lineOf(aimed);
    const i = lineOf(hit);
    aimed = hit;
    if (o.presenting()) {
      if (i !== was) draw();
    } else if (i >= 0 && i !== marked) mark(i);
  };
  const press = (hit: string): void => {
    const i = lineOf(hit);
    if (open && i >= 0) pressLine(i);
  };

  return {
    get isOpen() {
      return open;
    },
    open: openIt,
    close,
    get runner() {
      return runnerOf();
    },
    panel,
    update(dt) {
      if (!open) return;
      o.camera.getWorldPosition(eyes);
      o.who.getWorldPosition(there);
      if (Math.hypot(there.x - eyes.x, there.z - eyes.z) > WALK_AWAY) return close();
      if (endsIn > 0 && (endsIn -= dt) <= 0) return close();
      if (view.way !== way()) draw();
      place();
      // A panel that stands still in the room can come under the dot: the reply there is the lit one, so that a click
      // never says another than the one they look at.
      if (byMouse() && locked()) {
        mouseRay.setFromCamera(spot.set(0, 0), o.camera);
        aim(pick(mouseRay));
      }
    },
    pick,
    aim,
    press,
    boards: () => (open && board ? [board] : []),
    get onPage() {
      return open ? `${steps}` : "";
    },
    describe: () => ({ ...view, lines: [...view.lines] }),
    whereIs(line) {
      if (!open) return null;
      const i = typeof line === "number" ? line : view.lines.indexOf(line);
      const r = rows[i];
      if (!r) return null;
      r.updateWorldMatrix(true, false);
      const p = r.getWorldPosition(new THREE.Vector3());
      return [p.x, p.y, p.z];
    },
    dispose() {
      close();
      tellReplies(panel, null);
      stopMouse();
      useMeans.done();
      stopMenu();
      unread();
      panel.removeFromParent();
      for (const r of rows) r.geometry.dispose();
      sheet.geometry.dispose();
      material.dispose();
      hit.dispose();
      texture?.dispose();
    },
  };
}
