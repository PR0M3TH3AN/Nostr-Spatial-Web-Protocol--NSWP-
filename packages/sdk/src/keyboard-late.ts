/**
 * The keyboard before its keys have come (keyboard.ts): what a page makes at its start, small, with every call of the
 * keyboard's. The keys are a file of their own, fetched as a headset's session begins, or by the first who asks for
 * words. That first asking is kept and answered when they are here, so no press on a field is lost; until then nothing
 * is put up, so nobody looks at keys that can't be pressed.
 */
import * as THREE from "three";
import { copiedRefused } from "./client-frame.js";
import type { AskOptions, Keyboard, KeyboardOptions, LiveOptions } from "./keyboard.js";
import { askAgain } from "./late.js";
import { createVoice } from "./speech.js";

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

export const KEYS_LATE = {
  /** Keys that come sooner than this after the press aren't announced: they are the answer themselves. In ms. */
  slowMs: 600,
  /** Asked this long ago and only here now, they don't come up by themselves: somebody may be at something else. In ms. */
  keptMs: 15_000,
  coming: "One moment, the keyboard is loading…",
  failed: "The keyboard didn't load. Press again, or refresh the page.",
  ready: "The keyboard is here now. Press again.",
} as const;

let sayOnPage: ((line: string) => void) | null = null;
let takeBack: ((line: string) => void) | null = null;
/** The page's own line, for what the keyboard has to say before it is there to say it, and the taking back of it (console.ts). */
export function setKeysSayOfPage(say: (line: string) => void, unsay?: (line: string) => void): void {
  sayOnPage = say;
  takeBack = unsay ?? null;
}

type Asked = { at: number; o: AskOptions; answer: (text: string | null) => void };

/** `load` is for tests: the file with the keys. */
export function createKeyboard(o: KeyboardOptions, load: () => Promise<Pick<typeof import("./keyboard.js"), "createKeys">> = askAgain(() => import("./keyboard.js"), import.meta.url)): Keyboard {
  const group = new THREE.Group();
  group.name = "keyboard";
  group.visible = false;
  o.scene.add(group);
  const voice = o.voice ?? createVoice({ session: o.session });
  let keys: Keyboard | null = null;
  let coming = false;
  let tried = false;
  let gone = false;
  let asked: Asked | null = null;
  let live: LiveOptions | null = null;
  let slow: ReturnType<typeof setTimeout> | undefined;

  let announced = false;
  /** Nobody waits any more: "loading" isn't said later, nor does it stand on under the keys. */
  const hush = () => {
    clearTimeout(slow);
    if (announced) takeBack?.(KEYS_LATE.coming);
    announced = false;
  };
  /** What waited is over, with no keys put up for it. */
  const drop = () => {
    hush();
    const [was, put] = [asked, live];
    asked = live = null;
    was?.answer(null);
    put?.onClose?.();
  };
  const come = () => {
    if (keys || coming || gone) return;
    coming = tried = true;
    load().then(
      ({ createKeys }) => {
        coming = false;
        hush();
        if (gone) return;
        keys = createKeys({ ...o, voice, group });
        const [was, put] = [asked, live];
        asked = live = null;
        if (put) return keys.live(put);
        if (!was) return;
        // The menu put away meanwhile, or another tab: keys coming up now would be in somebody's way.
        if (was.o.on?.there === false) return was.answer(null);
        if (performance.now() - was.at <= KEYS_LATE.keptMs) return void keys.ask(was.o).then(was.answer);
        was.answer(null);
        sayOnPage?.(KEYS_LATE.ready);
      },
      () => {
        coming = false;
        const wanted = asked || live;
        drop();
        if (wanted && !gone) sayOnPage?.(KEYS_LATE.failed);
      },
    );
  };
  /** Somebody waits for them. */
  const want = () => {
    // Said only where it takes a moment.
    slow = setTimeout(() => {
      announced = true;
      sayOnPage?.(KEYS_LATE.coming);
    }, KEYS_LATE.slowMs);
    come();
  };

  return {
    group,
    voice,
    get open() {
      return !!keys?.open;
    },
    get isLive() {
      return keys ? keys.isLive : !!live;
    },
    get inMenu() {
      return !!keys?.inMenu;
    },
    live(l) {
      if (keys) return keys.live(l);
      drop();
      live = l;
      want();
    },
    closeLive() {
      if (keys) keys.closeLive();
      else if (live) drop();
    },
    ask(a) {
      if (keys) return keys.ask(a);
      drop();
      return new Promise((answer) => {
        asked = { at: performance.now(), o: a, answer };
        want();
      });
    },
    cancel() {
      if (keys) keys.cancel();
      else drop();
    },
    pick: (raycaster) => keys?.pick(raycaster) ?? null,
    aim: (hit, hand) => keys?.aim(hit, hand),
    press: (hit) => keys?.press(hit),
    down: (hit, hand) => !!keys?.down(hit, hand),
    up: (hit, hand) => !!keys?.up(hit, hand),
    drop: (hand) => keys?.drop(hand),
    boards: () => keys?.boards() ?? [],
    pointOf: (hit) => keys?.pointOf(hit) ?? null,
    info: () => keys?.info() ?? { open: false, live: false, title: "", value: "", layer: "letters", shift: "off", ctrl: false, keys: [], voice: voice.state, notice: "" },
    update(t) {
      if (keys) keys.update(t);
      // In a headset somebody may write any moment. Where it failed, only a press asks again.
      else if (!tried && o.session?.()) come();
    },
    dispose() {
      gone = true;
      drop();
      if (keys) keys.dispose();
      else o.scene.remove(group);
    },
  };
}
