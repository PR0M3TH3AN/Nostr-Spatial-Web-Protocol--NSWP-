/**
 * A keyboard to type on inside a headset.
 *
 * Asked for by a field of the kit's menu, its keys are the lower part of that menu, right under the field; asked for by
 * a scene, it is a sheet of its own with the menu's look (key-sheet.ts). For a terminal it is a board under the screen.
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
import { PASTE_SAID } from "./keyboard-late.js";
import { endsWriting, keyMeant, kindOfKey, TextEntry, type FieldFits, type PlacedKey } from "./keys.js";
import { createKeyMarks, type KeyMark } from "./key-marks.js";
import { createVoice, type Voice } from "./speech.js";
import { LiveKeys, placeLiveKeys } from "./term-keys.js";
import { noteHit } from "./press-pointer.js";
import { SHEET_LOOK } from "./ui/sheet-look.js";
import type { PressBoard, PressBox } from "./press-boxes.js";
import { kitBoard } from "./kit-boards.js";
import { createInFront } from "./in-front.js";
import type { KeySheet, SheetKeys } from "./key-sheet.js";
import { pageInVr } from "./in-vr.js";
import { keysAreUp, keysToldAgain } from "./keys-told.js";
import { writeWith } from "./menu-drawing.js";
import * as writing from "./menu-writing.js";
import { createKeySheet } from "./own-key-sheet.js";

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
  /** What it is for, where that decides its keys: a number, a color, or something written as it is (an address, a search). */
  fits?: FieldFits;
  /** What the key that ends it says: "Search", "Send". "Done" where it isn't said. */
  does?: string;
  /** The menu's own: which of its fields this is, and the sheet its keys come up on. */
  id?: string;
  /** Which thing the field is about (`UiAction.about`): what isn't sent is kept for it. Left out, nothing is kept. */
  about?: string;
  on?: KeySheet;
  /** They gave it up on purpose (Escape): told before the answer, which is null for whatever else ends it too. */
  gaveUp?(): void;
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
  /** Whether it is up. Not while the menu it is part of is out of sight with a lowered arm: buttons are the world's then. */
  readonly open: boolean;
  /** Whether it is up for a terminal: every key sent as it is pressed. */
  readonly isLive: boolean;
  /** Whether it is up as the lower part of a menu, under that menu's own field: then the menu isn't put away for it. */
  readonly inMenu: boolean;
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

const ENDING_SAID = "Working out what you said… Press again to go on without it.";

const W = 1024;
const SHOW = 300; // where a terminal's keys begin, its one line above them
const KEYS = 520; // and for the keys
const LIVE_STRIP = 92; // for a terminal, one line above the keys
const WIDTH = 0.8; // metres across
/** The words themselves, as a thing to press: the caret goes there. */
const WORDS = "words";
/** Seconds: a trigger pulled and let go within `quick` is a press wherever the hand went; a held key waits, repeats, and after a while takes whole words. */
const HOLD = { quick: 0.4, waits: 0.45, every: 0.09, wordsAfter: 1.7, wordEvery: 0.24, shown: 0.12 } as const;
const REPEATS = new Set(["back", "up", "down", "left", "right", "pgup", "pgdn"]);
const AT_THE_END = new Set(["mic", "paste", "system", "clear"]);
/** A key's corner and edge on the terminal's board, in its pixels; on a sheet the edge is the menu's own. */
const BOARD_KEY = { round: 16, edge: 5 } as const;

/** The keyboard itself. A page makes it through `createKeyboard` (keyboard-late.ts), which fetches this file. */
export function createKeys(o: KeyboardOptions & { group?: THREE.Group }): Keyboard {
  writeWith(writing);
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
  const group = o.group ?? new THREE.Group();
  group.name = "keyboard";
  group.add(board);
  const marks = createKeyMarks();
  group.add(marks.mesh);
  const own = createKeySheet({ accent, ink });
  group.add(own.mesh);
  const front = createInFront();
  group.visible = false;
  o.scene.add(group);
  const unread = kitBoard(group);

  let entry = new TextEntry();
  let title = "";
  /** The keys, each placed from 0 to 1 over `area` of what they are drawn on. */
  let keys: PlacedKey[] = [];
  let keptKeys: { keys: PlacedKey[]; worn: "left" | "right" | undefined; boards: PressBoard[] } | null = null;
  /** What the words asked for are written on: a menu's sheet, or the keyboard's own. */
  let seat: { sheet: KeySheet; id: string; does: string } | null = null;
  /** The sheet as it was last laid out; null for a terminal. */
  let laid: SheetKeys | null = null;
  /** Where on the words the last ray met them. */
  let onWords = { x: 0, y: 0 };
  /** Words heard that may still change: shown where they will go. */
  let unsettled = "";
  /** They have pressed Done while their words were still being worked out. */
  let ending = false;
  /** The headset's session is over: it is put away once words still being worked out have come. */
  let leaving = false;
  let unworn: (() => void) | null = null;
  /** The key each hand is on; -1 for a page that doesn't say which hand. */
  const over = new Map<number, string>();
  const held = new Map<number, { id: string; since: number; next: number; late: boolean }>();
  /** Keys shown pressed until then, so that a quick press is seen too. */
  const lately = new Map<string, number>();
  let clock = 0;
  let done: ((value: string | null) => void) | null = null;
  let gaveUp: (() => void) | undefined;
  let stale = true;
  let field: HTMLTextAreaElement | null = null; // the page's own text box, while the headset's keyboard has it
  let live: { keys: LiveKeys; o: LiveOptions } | null = null;
  const voice = o.voice ?? createVoice({ session: o.session });
  let notice = ""; // a line about listening, in place of the title while there is something to say
  const say = (message: string) => {
    notice = message;
    stale = true;
  };
  const canPaste = () => typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function";
  const systemOffered = () => !!(o.session?.() as unknown as { isSystemKeyboardSupported?: boolean } | null | undefined)?.isSystemKeyboardSupported;
  /** Nothing here can listen, now: Speak stays in its place, dim, and says so when it is pressed. */
  const deaf = () => voice.state === "idle" && !voice.source;
  const lay = () => {
    if (live) keys = placeLiveKeys(live.keys.layer, { mic: true });
    stale = true;
  };
  /** What the keys are drawn on now, and which part of it they are placed over, in its own units. */
  const surfaceNow = () =>
    laid
      ? { surface: laid.surface, width: laid.width, height: laid.height, area: keyArea(laid), round: laid.round, edge: SHEET_LOOK.aimed.line }
      : { surface: board, width: W, height: canvas.height, area: { x: 0, y: SHOW, w: W, h: KEYS }, ...BOARD_KEY };
  const keyArea = (L: SheetKeys) => {
    const y = L.keys[0]!.y - SHEET_LOOK.keys.pad[0];
    return { x: 0, y, w: L.width, h: L.height - y };
  };
  /** A key's box in the units of what it is drawn on. */
  const boxOf = (k: PlacedKey, { area } = surfaceNow()) => ({ x: area.x + k.x * area.w, y: area.y + k.y * area.h, w: k.width * area.w, h: k.height * area.h });
  /** The words, with what is being heard where it will go. */
  const spaced = (text: string) => {
    const [before, after] = [entry.value.slice(0, entry.caret), entry.value.slice(entry.caret)];
    return `${before && !/\s$/.test(before) ? " " : ""}${text}${after && !/^\s/.test(after) ? " " : ""}`;
  };
  /** Say to the sheet how the words stand. */
  const tellSheet = () => {
    if (!seat) return;
    const more = unsettled ? spaced(unsettled) : "";
    const caret = entry.caret + more.length;
    const byHand = entry.shift !== "off" && !entry.auto;
    seat.sheet.write(
      {
        id: seat.id, words: entry.value.slice(0, entry.caret) + more + entry.value.slice(entry.caret), caret, does: seat.does, layer: entry.layer, ...(entry.pad ? { pad: entry.pad } : {}), shift: entry.shift !== "off", byHand,
        paste: canPaste(), system: systemOffered(), lines: entry.multiline, listening: voice.state === "listening", ...(deaf() ? { deaf: true } : {}), ...(notice ? { says: notice } : {}),
      },
      // The headset gone, the menu goes too: the words still on their way are waited for (`putAway`).
      () => {
        if (leaving) return;
        tellSheet();
        finish(null);
      },
    );
  };
  /** The same, and take from it where its keys are. */
  const write = () => {
    tellSheet();
    if (!seat) return;
    const L = seat.sheet.keys;
    if (!L) {
      if (rests()) return;
      // No menu to be part of, or it has been put away: a sheet of its own, with the same words.
      if (seat.sheet !== own) sitOnOwn();
      return;
    }
    if (laid && laid.keys === L.keys && laid.buttons === L.buttons) return void (laid = L);
    laid = L;
    const area = keyArea(L);
    keys = [...L.keys, ...L.buttons].map((b) => {
      const id = b.id.slice(3);
      return { id, label: b.lines?.[0] ?? id, kind: kindOfKey(id), w: 1, x: (b.x - area.x) / area.w, y: (b.y - area.y) / area.h, width: b.w / area.w, height: b.h / area.h };
    });
  };
  /** The menu it is part of is out of sight with its arm (`KeySheet.waits`). */
  const rests = () => !!done && !!seat?.sheet.waits;
  let rested = false;
  const sitOnOwn = () => {
    own.title = title;
    seat = { sheet: own, id: "", does: seat?.does ?? "Done" };
    laid = null;
    group.visible = true;
    front.begin(false);
    front.update(0, o.camera, group);
    write();
  };

  const paint = () => {
    stale = false;
    if (!live) return write();
    g.clearRect(0, 0, W, canvas.height);
    // The words are on the terminal, so there is one line here and nothing in the way above it.
    const top = SHOW - LIVE_STRIP;
    g.fillStyle = "rgba(10, 16, 24, 0.94)";
    g.beginPath();
    g.roundRect(0, top, W, SHOW - 16 - top, 26);
    g.fill();
    g.textBaseline = "top";
    g.fillStyle = accent;
    g.font = "bold 30px system-ui, sans-serif";
    g.fillText(notice || (live.keys.ctrl ? `${title}. Ctrl is on for the next key.` : title), 36, top + 22, W - 72);
    // The keys.
    for (const k of keys) {
      const [x, y, w, h] = [k.x * W, SHOW + k.y * KEYS, k.width * W, k.height * KEYS];
      const shift = live.keys.shift;
      const on = (k.kind === "shift" && shift !== "off") || (k.kind === "ctrl" && live.keys.ctrl) || (k.kind === "mic" && voice.state !== "idle");
      g.fillStyle = on ? accent : k.kind === "char" || k.kind === "space" ? "#162231" : k.kind === "done" ? "#24384c" : "#0e1722";
      g.beginPath();
      g.roundRect(x, y, w, h, 16);
      g.fill();
      if (k.kind === "shift" && shift === "lock") {
        g.fillStyle = "#04070b";
        g.fillRect(x + w / 2 - 22, y + h - 16, 44, 5);
      }
      g.fillStyle = on ? "#04070b" : ink;
      g.globalAlpha = k.kind === "mic" && deaf() ? 0.4 : 1;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = k.kind === "char" ? "44px system-ui, sans-serif" : "bold 28px system-ui, sans-serif";
      g.fillText(live.keys.label(k), x + w / 2, y + h / 2 + 2, w - 12);
      g.globalAlpha = 1;
      g.textAlign = "left";
    }
    texture.needsUpdate = true;
  };

  /** A browser with a keyboard of its own hears whether these keys are in sight (keys-told.ts). */
  const tellBrowser = () => keysAreUp(group, api.open && !leaving && (o.session ? !!o.session() : pageInVr()));
  const awake = () => document.visibilityState === "visible" && keysToldAgain();
  document.addEventListener?.("visibilitychange", awake);

  /** The session it was opened in ends with it up: nobody sees it now, and it mustn't take a desk's keys. */
  const whileWorn = () => {
    takenOff();
    const session = o.session?.();
    if (!session?.addEventListener) return;
    const back = () => session.visibilityState === "visible" && keysToldAgain();
    const gone = () => {
      removeEventListener("keydown", onKey, true);
      removeEventListener("paste", onPaste, true);
      group.visible = false;
      leaving = true;
      tellBrowser();
      putAway();
      // The kit's own voice hears the session end by itself. One of the page's may not: it is told that they have finished.
      setTimeout(() => leaving && voice.state === "listening" && strike("mic"));
    };
    session.addEventListener("end", gone);
    session.addEventListener("visibilitychange", back);
    unworn = () => {
      session.removeEventListener("end", gone);
      session.removeEventListener("visibilitychange", back);
    };
  };
  const takenOff = () => {
    unworn?.();
    unworn = null;
    leaving = false;
  };
  /** As Close: a menu's field keeps what was written, where it says what it is about; a scene that asked gets null. */
  const putAway = () => {
    if (!leaving || ["listening", "working"].includes(voice.state)) return;
    if (done) tellSheet();
    finish(null);
    closeLive();
  };

  const finish = (value: string | null) => {
    if (!done) return;
    voice.cancel();
    notice = unsettled = "";
    ending = false;
    takenOff();
    const resolve = done;
    const was = seat;
    done = null;
    seat = laid = null;
    keys = [];
    held.clear();
    marks.show([]);
    group.visible = false;
    was?.sheet.write(null);
    over.clear();
    lately.clear();
    field?.remove();
    field = null;
    removeEventListener("keydown", onKey, true);
    removeEventListener("paste", onPaste, true);
    tellBrowser();
    resolve(value);
  };

  const giveUp = () => {
    gaveUp?.();
    finish(null);
  };
  /** The key that ends it. Words still being worked out are waited for; pressed once more, it goes on without them. */
  const end = () => {
    if (ending || !["listening", "working"].includes(voice.state)) return finish(entry.value);
    ending = true;
    if (voice.state === "listening") speak();
    if (ending) say(ENDING_SAID);
  };
  /** The Speak key: what is said goes where the caret is. */
  const speak = () => {
    const into = entry;
    voice.toggle({
      onText(text) {
        unsettled = "";
        if (into === entry) into.type(spaced(text));
        stale = true;
      },
      onWords(text) {
        unsettled = into === entry ? text : "";
        stale = true;
      },
      say,
    });
  };

  // A real keyboard joined to the headset, or the one on a desk: it types here, and nothing behind hears it.
  const onKey = (e: KeyboardEvent) => {
    if (e.target === field) return; // the headset's keyboard is writing into the page's own box
    if (e.ctrlKey || e.metaKey || e.altKey) return; // a paste, or the browser's own business
    let handled = true;
    if (e.key === "Escape") giveUp();
    else if (e.key === "Backspace") entry.erase();
    else if (e.key === "Enter") {
      if (entry.multiline && !e.shiftKey) entry.type("\n");
      else end();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") entry.step(e.key === "ArrowLeft" ? -1 : 1);
    else if (e.key === "Home" || e.key === "End") entry.moveTo(e.key === "Home" ? 0 : entry.value.length);
    else if (e.key.length === 1 || [...e.key].length === 1) entry.type(e.key);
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
      entry.set(field!.value);
      stale = true;
    });
    document.body.append(field);
    field.focus();
  };

  // A way to listen that comes or goes changes which keys there are; listening starting or ending changes how one is lit.
  const unheard = voice.subscribe(() => {
    if (!done && !live) return;
    lay();
    if (voice.state === "idle") unsettled = "";
    if (leaving) return queueMicrotask(putAway);
    if (!ending) return;
    // Their words have come, or were not to be made out: then they are still here to see so.
    if (voice.state === "kept") ending = false;
    else if (voice.state === "idle") queueMicrotask(() => ending && finish(entry.value));
  });
  const at = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const local = new THREE.Vector3();
  /** Up for a terminal: lower and nearer than its screen, leaning back, so that it is never between a hand and the screen. */
  const putUnder = () => {
    o.camera.getWorldPosition(at);
    o.camera.getWorldDirection(facing);
    facing.y = 0;
    if (facing.lengthSq() < 1e-6) facing.set(0, 0, -1);
    facing.normalize();
    group.position.set(at.x + facing.x * 0.62, Math.max(0.42, at.y - 0.58), at.z + facing.z * 0.62);
    group.rotation.set(-42 * (Math.PI / 180), Math.atan2(-facing.x, -facing.z), 0, "YXZ");
    group.visible = true;
  };
  const closeLive = () => {
    if (!live) return;
    const was = live;
    live = null;
    takenOff();
    over.clear();
    lately.clear();
    voice.cancel();
    notice = "";
    if (!done) group.visible = false;
    tellBrowser();
    was.o.onClose?.();
  };
  /** The key a hit names, or null. Two have names of before too: "cancel" is the closing one, and "enter" on one line the one that ends it. */
  const keyOf = (hit: string | null): string | null => {
    const id = hit?.startsWith("kb:") ? hit.slice(3) : "";
    if (live) return id || null;
    return id === "cancel" ? "close" : id === "enter" && !entry.multiline ? "done" : id || null;
  };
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
    if (id === WORDS) {
      if (laid) entry.moveTo(laid.caretAt(onWords.x, onWords.y));
      return lay();
    }
    const what = entry.press(id, keys);
    if (what === "mic") speak();
    if (what === "done") return end();
    if (what === "cancel") return giveUp();
    if (what === "system") useSystem();
    if (what === "paste") void pasteInto(entry);
    lay();
  };
  const api: Keyboard = {
    group,
    get open() {
      return (!!done && !rests()) || !!live;
    },
    get inMenu() {
      return !!done && !!seat && seat.sheet !== own;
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
      board.visible = true;
      putUnder();
      whileWorn();
      tellBrowser();
      voice.warm?.();
    },
    closeLive,
    ask(a) {
      if (done) finish(null);
      closeLive();
      entry = new TextEntry({ ...(a.value !== undefined ? { value: a.value } : {}), ...(a.multiline !== undefined ? { multiline: a.multiline } : {}), ...(a.maxLength !== undefined ? { maxLength: a.maxLength } : {}), ...(a.fits ? { fits: a.fits } : {}) });
      title = a.title;
      board.visible = false;
      const text = new Promise<string | null>((resolve) => (done = resolve));
      gaveUp = a.gaveUp;
      seat = { sheet: a.on ?? own, id: a.id ?? "", does: a.does || "Done" };
      if (a.on) write();
      else sitOnOwn();
      whileWorn();
      tellBrowser();
      voice.warm?.();
      addEventListener("keydown", onKey, true);
      addEventListener("paste", onPaste, true);
      return text;
    },
    cancel() {
      finish(null);
      closeLive();
    },
    pick(raycaster) {
      if ((!done && !live) || rests()) return null;
      const on = surfaceNow();
      const hit = raycaster.intersectObject(on.surface, false)[0];
      if (!hit?.uv) return null;
      const x = hit.uv.x * on.width;
      const y = (1 - hit.uv.y) * on.height;
      const { area } = on;
      const inside = (b: { x: number; y: number; w: number; h: number }) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
      const onKeys = inside(area);
      if (laid) {
        // On a menu's sheet the rest of it is the menu's: another tab is pressed there as ever.
        if (!onKeys && !inside(laid.field) && seat!.sheet !== own) return null;
      } else if (y < SHOW - LIVE_STRIP) return null; // up for a terminal there is nothing above its one line
      noteHit(raycaster, hit);
      if (onKeys) return `kb:${keyMeant(keys.filter((k) => k.y >= 0), (x - area.x) / area.w, (y - area.y) / area.h)?.id ?? ""}`;
      const small = laid && keys.find((k) => k.y < 0 && inside(boxOf(k, on)));
      if (small) return `kb:${small.id}`;
      if (!laid || !inside(laid.words)) return "kb:";
      onWords = { x, y };
      return `kb:${WORDS}`;
    },
    boards() {
      if ((!done && !live) || rests()) return [];
      const worn = seat?.sheet.worn;
      if (keptKeys?.keys !== keys || keptKeys.worn !== worn) {
        const on = surfaceNow();
        // What ends the writing is pressed on itself: Close puts the words by, Done may send them.
        const boxes: PressBox[] = keys.map((k) => ({ id: `kb:${k.id}`, ...boxOf(k, on), ...(endsWriting(k) || k.kind === "clear" ? { careful: true } : {}) }));
        if (laid) boxes.push({ id: `kb:${WORDS}`, x: laid.words.x, y: laid.words.y, w: laid.words.w, h: laid.words.h });
        const areas = live ? [{ x: 0, y: SHOW - LIVE_STRIP, w: W, h: KEYS + LIVE_STRIP }] : seat?.sheet !== own && laid ? [on.area, laid.field] : null;
        keptKeys = { keys, worn, boards: [{ surface: on.surface, width: on.width, height: on.height, boxes, ...(areas ? { areas } : {}), ...(worn ? { worn } : {}), menu: true }] };
      }
      return keptKeys.boards;
    },
    aim(hit, hand = -1) {
      const id = keyOf(hit);
      if (id) over.set(hand, id);
      else over.delete(hand);
    },
    down(hit, hand) {
      const id = keyOf(hit);
      // The caret goes where the words were pressed.
      if (id === WORDS && done) {
        held.set(hand, { id: "", since: clock, next: Infinity, late: false });
        strike(id);
        return true;
      }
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
      if (!done && !live) return null;
      if (stale) paint();
      const id = keyOf(hit);
      const k = keys.find((x) => x.id === id);
      const on = surfaceNow();
      const box = k ? boxOf(k, on) : id === WORDS && laid ? laid.words : null;
      if (!box) return null;
      const size = (on.surface.geometry as THREE.PlaneGeometry).parameters;
      local.set(((box.x + box.w / 2) / on.width - 0.5) * size.width, (0.5 - (box.y + box.h / 2) / on.height) * size.height, 0);
      on.surface.updateWorldMatrix(true, false);
      return on.surface.localToWorld(local.clone());
    },
    voice,
    info: () => ({ voice: voice.state, notice, open: !!done || !!live, live: !!live, title, value: live ? "" : entry.value, layer: live ? live.keys.layer : entry.layer, shift: live ? live.keys.shift : entry.shift, ctrl: !!live?.keys.ctrl, keys: keys.map((k) => k.id) }),
    update(t) {
      const sincePut = Math.max(0, Math.min(0.1, t - clock));
      clock = t;
      if ((!done && !live) || leaving) return;
      tellBrowser();
      if (rests()) {
        rested = true;
        held.clear();
        over.clear();
        return marks.show([]);
      }
      // In sight again: where its keys are now.
      if (rested) stale = true;
      rested = false;
      // Its own sheet comes along; a menu's is the menu's to move, and put away with it.
      if (seat?.sheet === own) front.update(sincePut, o.camera, group);
      else if (seat && !seat.sheet.keys) sitOnOwn();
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
      const on = surfaceNow();
      const lit = new Map<string, KeyMark>();
      const mark = (id: string, pressed: boolean) => {
        const k = keys.find((x) => x.id === id);
        if (!k) return;
        const b = boxOf(k, on);
        lit.set(id, { x: b.x - on.width / 2, y: on.height / 2 - b.y, w: b.w, h: b.h, pressed: pressed || !!lit.get(id)?.pressed });
      };
      for (const id of over.values()) mark(id, false);
      for (const h of held.values()) mark(h.id, true);
      for (const id of lately.keys()) mark(id, true);
      // Beside what the keys are drawn on, in its units, a hair before it.
      const { mesh } = marks;
      const { surface } = on;
      if (mesh.parent !== surface.parent) surface.parent?.add(mesh);
      mesh.quaternion.copy(surface.quaternion);
      mesh.scale.setScalar(((surface.geometry as THREE.PlaneGeometry).parameters.width * surface.scale.x) / on.width);
      mesh.position.set(0, 0, 0.0015).applyQuaternion(surface.quaternion).add(surface.position);
      mesh.renderOrder = surface.renderOrder + 0.5;
      mesh.material.depthTest = (surface.material as THREE.Material).depthTest;
      marks.show([...lit.values()], on);
    },
    dispose() {
      finish(null);
      closeLive();
      document.removeEventListener?.("visibilitychange", awake);
      unheard();
      unread();
      o.scene.remove(group);
      marks.mesh.removeFromParent();
      marks.dispose();
      own.dispose();
      board.geometry.dispose();
      (board.material as THREE.Material).dispose();
      texture.dispose();
    },
  };
  return api;
}
