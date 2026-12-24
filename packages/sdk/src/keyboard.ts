/**
 * A keyboard to type on inside a headset.
 *
 * It is drawn by the page, in the scene, so it works on every headset: the
 * keys are pressed with a select, like everything else. A real keyboard
 * joined to the headset types into it as well, and so does a paste. Where a
 * headset's browser offers its own keyboard to a page, one key hands over to
 * it; that is the visitor's choice, because few browsers have it and it has
 * been tried on none here. A Paste key types what is on the headset's
 * clipboard, where the browser gives it to the page; where it won't, the
 * keyboard says so in the headset and hands over to the headset's own
 * keyboard, whose paste is the browser's own. Never by ending the session.
 *
 *   const keyboard = createKeyboard({ scene, camera, accent });
 *   const text = await keyboard.ask({ title: "A note", multiline: true });   // null if they gave up
 *   // each frame: keyboard.update(t)
 *   // with a ray: const hit = keyboard.pick(raycaster); keyboard.aim(hit); on select: keyboard.press(hit)
 *
 * Better, and what `createMenuAim` (menu-aim.ts) does for a page: hand by hand, `down` as the trigger goes down and `up`
 * as it is let go. The key under the hand then is the one typed, at once, however the hand moves while it pulls.
 */
import * as THREE from "three";
import { copiedRefused } from "./client-frame.js";
import { endsWriting, keyMeant, placeKeys, TextEntry, type PlacedKey } from "./keys.js";
import { createKeyMarks, type KeyMark } from "./key-marks.js";
import { wrapText } from "./panel-store.js";
import { createVoice, type Voice } from "./speech.js";
import { LiveKeys, placeLiveKeys } from "./term-keys.js";
import { noteHit } from "./press-pointer.js";
import type { PressBoard } from "./press-boxes.js";
import { kitBoard } from "./kit-boards.js";

export interface KeyboardOptions {
  scene: THREE.Scene;
  camera: THREE.Camera;
  accent?: THREE.ColorRepresentation;
  textColor?: string;
  /** The headset session, if there is one: asked whether its browser has a keyboard of its own to offer. */
  session?: () => XRSession | null | undefined;
  /** What turns speech into words, where a page has its own. Left out, the keyboard makes one. */
  voice?: Voice;
}

export interface AskOptions {
  /** What is being asked for, shown over the words. */
  title: string;
  value?: string;
  /** More than one line: enter starts a new one, and Done ends. */
  multiline?: boolean;
  maxLength?: number;
}

export interface LiveOptions {
  /** What the keys go to, shown over them. */
  title: string;
  /** Each press, as it happens: the bytes a terminal takes. */
  onKey(bytes: string): void;
  /** The visitor put it away, or something else took the keyboard. */
  onClose?(): void;
}

export interface Keyboard {
  readonly group: THREE.Group;
  /** Whether it is up. */
  readonly open: boolean;
  /** Whether it is up for a terminal: every key sent as it is pressed. */
  readonly isLive: boolean;
  /** Position a text prompt in a wrist workspace. Pass null to release it. */
  dock?(surface: THREE.Mesh | null): void;
  /**
   * Speaking instead of typing. Where something can turn speech into words
   * (the visitor's own computer, or their browser), the keyboard has a Speak
   * key. Anything else that takes text can use the same one button.
   */
  readonly voice: Voice;
  /**
   * Put the keyboard up for something that takes keys as they are typed, a
   * terminal. It has Esc, Tab, Ctrl and the arrows, and stays up until it is
   * put away. A real keyboard is the caller's to listen to.
   */
  live(o: LiveOptions): void;
  closeLive(): void;
  /** Put the keyboard up in front of the visitor and wait. Resolves with what they wrote, or null if they gave up. */
  ask(o: AskOptions): Promise<string | null>;
  /** Put it away, as if they gave up. */
  cancel(): void;
  /** What this ray points at: a name to hand to `aim()` and `press()`, or null. While it is up it is in the way of what is behind it. */
  pick(raycaster: THREE.Raycaster): string | null;
  /** Mark the key this hand points at. A page that points with one hand at a time leaves `hand` out. */
  aim(hit: string | null, hand?: number): void;
  /** A whole press at once, for a page that has only that. */
  press(hit: string): void;
  /**
   * This hand's trigger went down on `hit`: a letter is typed now, and delete or an arrow repeats while it is held. What
   * ends the writing, and what a browser allows only at a finished press (Speak, Paste, the headset's own keyboard), is
   * done as it is let go. True where there was a key.
   */
  down(hit: string, hand: number): boolean;
  /** Let go, on `hit` or null. True where this press began on the keyboard: then it is no press of anything else. */
  up(hit: string | null, hand: number): boolean;
  /** This hand's press came to nothing: its trigger ended with no press, or the hand is gone. */
  drop(hand: number): void;
  /** Its keys, and where they are, while it is up (menu-aim.ts). */
  boards(): PressBoard[];
  /** Where a key is in the world, for a test to point at. */
  pointOf(hit: string): THREE.Vector3 | null;
  /** What is written so far, and which keys are showing. */
  info(): { open: boolean; live: boolean; title: string; value: string; layer: string; shift: string; ctrl: boolean; keys: string[]; voice: string; notice: string };
  update(t: number): void;
  dispose(): void;
}

/**
 * What the keyboard says when Paste gets nothing, in the headset, in place of its title. Refused with no keyboard of
 * the headset's own to hand over to, it says what every row that reads what was copied says (`copiedRefused`,
 * client-frame.ts): in a world shown inside another page, why, and what does work.
 */
export const PASTE_SAID = {
  empty: "Nothing to paste: the clipboard is empty.",
  /** The browser refused, and the headset has its own keyboard: handed over to it. */
  toSystem: "This browser keeps its clipboard from the page. Paste with the headset's keyboard, open now.",
  /** The browser refused, and there is no keyboard of the headset's own: `copiedRefused`'s words, for "the words". */
  refused: (inFrame?: boolean): string => copiedRefused("Copy the words", inFrame),
} as const;

const W = 1024;
const SHOW = 300; // pixels for the words, above the keys
const KEYS = 520; // and for the keys
const LIVE_STRIP = 92; // for a terminal, one line above the keys
const WIDTH = 0.8; // metres across
/** Seconds: a trigger pulled and let go within `quick` is a press wherever the hand went; a held key waits, repeats, and after a while takes whole words. */
const HOLD = { quick: 0.4, waits: 0.45, every: 0.09, wordsAfter: 1.7, wordEvery: 0.24, shown: 0.12 } as const;
const REPEATS = new Set(["back", "up", "down", "left", "right", "pgup", "pgdn"]);
const AT_THE_END = new Set(["mic", "paste", "system"]);

export function createKeyboard(o: KeyboardOptions): Keyboard {
  const accent = `#${new THREE.Color(o.accent ?? 0xffb65c).getHexString()}`;
  const ink = o.textColor ?? "#eef5fb";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = SHOW + KEYS;
  const g = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, (WIDTH * canvas.height) / W), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, transparent: true }));
  board.name = "keyboard";
  const group = new THREE.Group();
  group.name = "keyboard";
  group.add(board);
  const marks = createKeyMarks(WIDTH / W);
  marks.mesh.position.z = 0.0015;
  group.add(marks.mesh);
  group.visible = false;
  o.scene.add(group);
  const unread = kitBoard(group);

  let entry = new TextEntry();
  let title = "";
  let keys: PlacedKey[] = [];
  let keptKeys: { keys: PlacedKey[]; live: boolean; boards: PressBoard[] } | null = null;
  /** The key each hand is on; -1 for a page that doesn't say which hand. */
  const over = new Map<number, string>();
  const held = new Map<number, { id: string; since: number; next: number; late: boolean }>();
  /** Keys shown pressed until then, so that a quick press is seen too. */
  const lately = new Map<string, number>();
  let clock = 0;
  let done: ((value: string | null) => void) | null = null;
  let stale = true;
  let field: HTMLTextAreaElement | null = null; // the page's own text box, while the headset's keyboard has it
  let live: { keys: LiveKeys; o: LiveOptions } | null = null;
  const voice = o.voice ?? createVoice();
  let notice = ""; // a line about listening, in place of the title while there is something to say
  const say = (message: string) => {
    notice = message;
    stale = true;
  };
  const canPaste = () => typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function";
  const systemOffered = () => !!(o.session?.() as unknown as { isSystemKeyboardSupported?: boolean } | null | undefined)?.isSystemKeyboardSupported;
  const lay = () => {
    const mic = !!voice.source;
    keys = live ? placeLiveKeys(live.keys.layer, { mic }) : placeKeys(entry.layer, { multiline: entry.multiline, system: systemOffered(), mic, paste: canPaste() });
    stale = true;
  };

  const paint = () => {
    stale = false;
    g.clearRect(0, 0, W, canvas.height);
    // The words, on glass.
    // For a terminal the words are on the terminal, so there is one line here and nothing in the way above it.
    const top = live ? SHOW - LIVE_STRIP : 0;
    g.fillStyle = "rgba(10, 16, 24, 0.94)";
    g.beginPath();
    g.roundRect(0, top, W, SHOW - 16 - top, 26);
    g.fill();
    g.textBaseline = "top";
    g.fillStyle = accent;
    g.font = "bold 30px system-ui, sans-serif";
    if (live) g.fillText(notice || (live.keys.ctrl ? `${title}. Ctrl is on for the next key.` : title), 36, top + 22, W - 72);
    else {
      g.fillText(notice || title, 36, 24, W - 72);
      g.fillStyle = ink;
      g.font = "40px system-ui, sans-serif";
      const lines = wrapText(`${entry.value}▏`, W - 72, (s) => g.measureText(s).width, 400);
      lines.slice(-4).forEach((line, i) => g.fillText(line, 36, 76 + i * 50));
    }
    // The keys.
    for (const k of keys) {
      const [x, y, w, h] = [k.x * W, SHOW + k.y * KEYS, k.width * W, k.height * KEYS];
      const shift = live ? live.keys.shift : entry.shift;
      const on = (k.kind === "shift" && shift !== "off") || (k.kind === "ctrl" && !!live?.keys.ctrl) || (k.kind === "mic" && voice.state !== "idle");
      g.fillStyle = on ? accent : k.kind === "char" || k.kind === "space" ? "#162231" : k.kind === "done" ? "#24384c" : "#0e1722";
      g.beginPath();
      g.roundRect(x, y, w, h, 16);
      g.fill();
      if (k.kind === "shift" && shift === "lock") {
        g.fillStyle = "#04070b";
        g.fillRect(x + w / 2 - 22, y + h - 16, 44, 5);
      }
      g.fillStyle = on ? "#04070b" : ink;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = k.kind === "char" ? "44px system-ui, sans-serif" : "bold 28px system-ui, sans-serif";
      g.fillText(live ? live.keys.label(k) : entry.label(k), x + w / 2, y + h / 2 + 2, w - 12);
      g.textAlign = "left";
    }
    texture.needsUpdate = true;
  };

  const finish = (value: string | null) => {
    if (!done) return;
    voice.cancel();
    notice = "";
    const resolve = done;
    done = null;
    group.visible = false;
    over.clear();
    lately.clear();
    field?.remove();
    field = null;
    removeEventListener("keydown", onKey, true);
    removeEventListener("paste", onPaste, true);
    resolve(value);
  };

  // A real keyboard joined to the headset, or the one on a desk: it types here, and nothing behind hears it.
  const onKey = (e: KeyboardEvent) => {
    if (e.target === field) return; // the headset's keyboard is writing into the page's own box
    if (e.ctrlKey || e.metaKey || e.altKey) return; // a paste, or the browser's own business
    let handled = true;
    if (e.key === "Escape") finish(null);
    else if (e.key === "Backspace") entry.erase();
    else if (e.key === "Enter") {
      if (entry.multiline && !e.shiftKey) entry.type("\n");
      else finish(entry.value);
    } else if (e.key.length === 1 || [...e.key].length === 1) entry.type(e.key);
    else handled = e.key.length > 1 && !/^F\d+$/.test(e.key);
    if (handled) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    stale = true;
  };
  const onPaste = (e: ClipboardEvent) => {
    if (e.target === field) return;
    const text = e.clipboardData?.getData("text/plain");
    if (!text) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    entry.type(text);
    stale = true;
  };

  /**
   * What is on the clipboard, typed where the words are going. Asked from the press itself, so the browser counts it
   * as the visitor's own. Refused, the headset's own keyboard is handed the words where it has one: its paste is the
   * browser's, which the page never sees.
   */
  const pasteInto = async (into: TextEntry) => {
    let text: string | null;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = null;
    }
    // Put away, or asked for something else, while the browser thought about it.
    if (into !== entry || !done) return;
    if (text) {
      into.type(text);
      notice = "";
      lay();
      return;
    }
    if (text === "") return say(PASTE_SAID.empty);
    if (systemOffered()) {
      say(PASTE_SAID.toSystem);
      useSystem();
    } else say(PASTE_SAID.refused());
  };

  /** Hand over to the headset's own keyboard, where its browser has one: it types into a text box on the page. */
  const useSystem = () => {
    if (field) return;
    field = document.createElement("textarea");
    Object.assign(field.style, { position: "fixed", left: "0", bottom: "0", width: "1px", height: "1px", opacity: "0" });
    field.maxLength = entry.maxLength;
    field.value = entry.value;
    field.addEventListener("input", () => {
      entry.value = "";
      entry.type(field!.value);
      stale = true;
    });
    document.body.append(field);
    field.focus();
  };

  // A way to listen that comes or goes changes which keys there are; listening starting or ending changes how one is lit.
  const unheard = voice.subscribe(() => (done || live ? lay() : undefined));
  const at = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const local = new THREE.Vector3();
  /**
   * Below the eyes and a short reach ahead, leaning back like something on a
   * desk. Up for a terminal it sits lower and nearer, like a keyboard under a
   * screen, so that it is never between the visitor's hand and the panel.
   */
  const putUp = (under = false) => {
    o.camera.getWorldPosition(at);
    o.camera.getWorldDirection(facing);
    facing.y = 0;
    if (facing.lengthSq() < 1e-6) facing.set(0, 0, -1);
    facing.normalize();
    const reach = under ? 0.62 : 0.68;
    group.position.set(at.x + facing.x * reach, Math.max(under ? 0.42 : 0.5, at.y - (under ? 0.58 : 0.4)), at.z + facing.z * reach);
    group.rotation.set((under ? -42 : -32) * (Math.PI / 180), Math.atan2(-facing.x, -facing.z), 0, "YXZ");
    group.visible = true;
    voice.warm?.();
  };
  const closeLive = () => {
    if (!live) return;
    const was = live;
    live = null;
    over.clear();
    lately.clear();
    voice.cancel();
    notice = "";
    if (!done) group.visible = false;
    was.o.onClose?.();
  };
  /** The key a hit names, or null. */
  const keyOf = (hit: string | null): string | null => (hit?.startsWith("kb:") ? hit.slice(3) || null : null);
  /** Do what a key does. */
  const strike = (id: string): void => {
    if (live) {
      const what = live.keys.press(id, keys);
      if (what && "close" in what) return closeLive();
      const to = live.o;
      // What is said is typed, with a space after it, and nothing is pressed for them.
      if (what && "mic" in what) voice.toggle({ onText: (text) => to.onKey(`${text} `), say });
      lay();
      if (what && "send" in what) live.o.onKey(what.send);
      return;
    }
    if (!done) return;
    const what = entry.press(id, keys);
    if (what === "mic") {
      const into = entry;
      voice.toggle({
        onText(text) {
          into.type(into.value && !/\s$/.test(into.value) ? ` ${text}` : text);
          stale = true;
        },
        say,
      });
    }
    if (what === "done") return finish(entry.value);
    if (what === "cancel") return finish(null);
    if (what === "system") useSystem();
    if (what === "paste") void pasteInto(entry);
    lay();
  };
  let docked = false;
  const scale = new THREE.Vector3();
  const api: Keyboard = {
    dock(surface) {
      if (!surface || !done || live) {
        if (!docked) return;
        docked = false;
        board.renderOrder = 0;
        marks.mesh.renderOrder = 0.5;
        board.material.depthTest = board.material.depthWrite = marks.mesh.material.depthTest = true;
        group.scale.setScalar(1);
        if (live || done) putUp(!!live);
        return;
      }
      // The free centre between tools and inspector. Keep normal keyboard hit tests
      // and voice handling, and never inherit nonuniform sheet aspect scaling.
      docked = true;
      board.renderOrder = surface.renderOrder + 2;
      marks.mesh.renderOrder = board.renderOrder + 0.5;
      board.material.depthTest = board.material.depthWrite = marks.mesh.material.depthTest = false;
      surface.localToWorld(group.position.set(-.105, -.06, .012));
      surface.getWorldQuaternion(group.quaternion);
      group.scale.setScalar(surface.getWorldScale(scale).x * .31 / WIDTH);
      group.updateMatrixWorld(true);
    },
    group,
    get open() {
      return !!done || !!live;
    },
    get isLive() {
      return !!live;
    },
    live(l) {
      if (done) finish(null);
      closeLive();
      live = { keys: new LiveKeys(), o: l };
      title = l.title;
      lay();
      putUp(true);
    },
    closeLive,
    ask(a) {
      if (done) finish(null);
      closeLive();
      entry = new TextEntry({ ...(a.value !== undefined ? { value: a.value } : {}), ...(a.multiline !== undefined ? { multiline: a.multiline } : {}), ...(a.maxLength !== undefined ? { maxLength: a.maxLength } : {}) });
      title = a.title;
      lay();
      putUp();
      addEventListener("keydown", onKey, true);
      addEventListener("paste", onPaste, true);
      return new Promise((resolve) => {
        done = resolve;
      });
    },
    cancel() {
      finish(null);
      closeLive();
    },
    pick(raycaster) {
      if (!done && !live) return null;
      const hit = raycaster.intersectObject(board, false)[0];
      if (!hit?.uv) return null;
      const y = (1 - hit.uv.y) * canvas.height;
      // Up for a terminal there is nothing above its one line, and the terminal behind can be pointed at.
      if (live && y < SHOW - LIVE_STRIP) return null;
      noteHit(raycaster, hit);
      const k = y >= SHOW ? keyMeant(keys, hit.uv.x, (y - SHOW) / KEYS) : null;
      return `kb:${k?.id ?? ""}`;
    },
    boards() {
      if (!done && !live) return [];
      if (keptKeys?.keys !== keys || keptKeys.live !== !!live)
        keptKeys = {
          keys,
          live: !!live,
          boards: [
            {
              surface: board,
              width: 1,
              height: canvas.height,
              // What ends the writing is pressed on itself: Cancel loses the words, Done may send them.
              boxes: keys.map((k) => ({ id: `kb:${k.id}`, x: k.x, y: SHOW + k.y * KEYS, w: k.width, h: k.height * KEYS, ...(endsWriting(k) ? { careful: true } : {}) })),
              ...(live ? { areas: [{ x: 0, y: SHOW - LIVE_STRIP, w: 1, h: canvas.height - SHOW + LIVE_STRIP }] } : {}),
              menu: true,
            },
          ],
        };
      return keptKeys.boards;
    },
    aim(hit, hand = -1) {
      const id = keyOf(hit);
      if (id) over.set(hand, id);
      else over.delete(hand);
    },
    down(hit, hand) {
      const id = keyOf(hit);
      const k = id && (done || live) ? keys.find((x) => x.id === id) : undefined;
      const late = !!k && (endsWriting(k) || AT_THE_END.has(k.kind));
      held.set(hand, { id: k?.id ?? "", since: clock, next: k && REPEATS.has(k.kind) ? clock + HOLD.waits : Infinity, late });
      if (!k) return false;
      over.set(hand, k.id);
      if (!late) strike(k.id);
      return true;
    },
    up(hit, hand) {
      const was = held.get(hand);
      if (!was) return false;
      held.delete(hand);
      if (was.id) lately.set(was.id, Math.max(clock, was.since + HOLD.shown));
      // Pulled and let go in one: a press, even where the hand dipped off the key. Held longer, it is still on it, or was thought better of.
      if (was.late && (keyOf(hit) === was.id || clock - was.since <= HOLD.quick)) strike(was.id);
      return true;
    },
    drop(hand) {
      held.delete(hand);
      over.delete(hand);
    },
    press(hit) {
      const id = keyOf(hit);
      if (id) strike(id);
    },
    pointOf(hit) {
      const k = hit.startsWith("kb:") ? keys.find((x) => x.id === hit.slice(3)) : null;
      if (!k || (!done && !live)) return null;
      const height = (WIDTH * canvas.height) / W;
      const v = (SHOW + (k.y + k.height / 2) * KEYS) / canvas.height;
      local.set((k.x + k.width / 2 - 0.5) * WIDTH, (0.5 - v) * height, 0);
      group.updateMatrixWorld(true);
      return board.localToWorld(local.clone());
    },
    voice,
    info: () => ({ voice: voice.state, notice, open: !!done || !!live, live: !!live, title, value: live ? "" : entry.value, layer: live ? live.keys.layer : entry.layer, shift: live ? live.keys.shift : entry.shift, ctrl: !!live?.keys.ctrl, keys: keys.map((k) => k.id) }),
    update(t) {
      clock = t;
      if (!done && !live) return;
      for (const [hand, h] of held) {
        // Off the key it waits; back on it, it goes on.
        if (clock < h.next || over.get(hand) !== h.id) continue;
        const words = !live && clock - h.since > HOLD.wordsAfter;
        h.next = clock + (words ? HOLD.wordEvery : HOLD.every);
        if (words) {
          entry.eraseWord();
          stale = true;
        } else strike(h.id);
      }
      if (stale) paint();
      for (const [id, until] of lately) if (clock >= until) lately.delete(id);
      const lit = new Map<string, KeyMark>();
      const mark = (id: string, pressed: boolean) => {
        const k = keys.find((x) => x.id === id);
        if (k) lit.set(id, { x: k.x * W - W / 2, y: canvas.height / 2 - SHOW - k.y * KEYS, w: k.width * W, h: k.height * KEYS, pressed: pressed || !!lit.get(id)?.pressed });
      };
      for (const id of over.values()) mark(id, false);
      for (const h of held.values()) mark(h.id, true);
      for (const id of lately.keys()) mark(id, true);
      marks.show([...lit.values()]);
    },
    dispose() {
      finish(null);
      closeLive();
      unheard();
      unread();
      o.scene.remove(group);
      marks.dispose();
      board.geometry.dispose();
      (board.material as THREE.Material).dispose();
      texture.dispose();
    },
  };
  return api;
}
