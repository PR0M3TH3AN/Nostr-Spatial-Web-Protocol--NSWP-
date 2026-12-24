/**
 * A card in the crossing chamber, drawn by the client and never the world (docs/backlog/crossing-chamber-card.md; the
 * shape agreed with BitPortal through the orchestrator, 2026-12-09). BitPortal's Airlock asks with it in a headset:
 * where a door leads, the address whole, what to know first, what goes with the visitor, and Go or Back.
 *
 * Three parts, apart: the model (`createCardModel`), which holds what is up, what was pressed and the guard and the
 * countdown, given the time; the layout (`layCard`), which says where everything is from the model and a way to
 * measure words; and the drawing (`drawCard`), which paints a layout in the menu's own look (ui/sheet-look.ts). The
 * chamber (chamber.ts, `crossing.ask`) puts the drawing on a plane in front of the visitor and presses it by ray.
 *
 * What it promises the caller:
 *  - The address is drawn whole: wrapped, broken inside a word where it must be, never ended with an ellipsis.
 *  - No button is pressed sooner than `CARD.guardMs` after the card came up, or after its buttons changed.
 *  - A press resolves the `ask` that is waiting and leaves the card up. With no `ask` waiting it does nothing, and is
 *    never kept for the next.
 *  - At the countdown's end it resolves `{ button: "timeout" }` and does nothing else: the move is the caller's.
 */
import type { PressBox } from "./press-boxes.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { rgb } from "./ui/theme.js";
import type { Measure } from "./menu-drawing.js";

export interface CardLine {
  text: string;
  /** Said as a warning: drawn in the warning colour. */
  warn?: boolean;
}

export interface CardSwitch {
  id: string;
  /** Its words. Where it can't be changed, the reason goes here too. */
  label: string;
  on: boolean;
  enabled?: boolean;
}

export interface CardChoice {
  id: string;
  label: string;
  options: { id: string; label: string; enabled?: boolean }[];
  /** The option chosen now. */
  chosen: string;
}

export interface CardPage {
  id: string;
  label: string;
  lines: CardLine[];
}

export interface CardButton {
  id: string;
  label: string;
  enabled?: boolean;
  /**
   * In a headset only a press on the button itself is one: a card's buttons decide where somebody goes and what they
   * agree to. `false` for a harmless one ("Back"): a press just beside it is its press too.
   */
  careful?: boolean;
}

export interface CrossingCard {
  /** Where the door leads. */
  title: string;
  /** Its address, drawn whole. */
  address: string;
  lines?: CardLine[];
  switches?: CardSwitch[];
  /** Choices of one ("Go as"). */
  choices?: CardChoice[];
  /** Further pages ("More about this place"), each opened from a row and closed by Back. */
  pages?: CardPage[];
  /** One to three. Any more are left off. */
  buttons: CardButton[];
  /** The one button drawn first, as the way on. */
  lead?: string;
  /** Seconds: "Continuing in N…", with Cancel. At 0 the `ask` waiting resolves "timeout". */
  countdown?: number;
  /** Each switch or choice pressed: what they all are now. */
  onChange?(now: { switches: Record<string, boolean>; choices: Record<string, string> }): void;
}

export interface CrossingAnswer {
  /** A button's id; "cancel" (the countdown's Cancel); or "timeout" (the countdown reached 0). */
  button: string;
  switches: Record<string, boolean>;
  choices: Record<string, string>;
}

/** Everything as drawn, for a trial (`crossing.read`). */
export interface CardRead {
  title: string;
  address: string;
  lines: CardLine[];
  switches: { id: string; label: string; on: boolean; enabled: boolean }[];
  choices: { id: string; label: string; chosen: string; options: { id: string; label: string; enabled: boolean }[] }[];
  buttons: { id: string; label: string; enabled: boolean; lead: boolean; careful: boolean }[];
  pages: { id: string; label: string }[];
  /** The page open, or null for the card itself. */
  page: string | null;
  /** The open page's own lines, as drawn (`lines` stays the card's); none while the card itself is up. */
  pageLines: CardLine[];
  /** Whole seconds left on the countdown, or null where none runs. */
  countdown: number | null;
  /** The Stop button's words while a known world goes straight through, or null. */
  stop: string | null;
  /** Whether an `ask` is waiting for a press. */
  asking: boolean;
  /** Whether the guard still holds its buttons. */
  guarded: boolean;
}

export const CARD = {
  /** No button is pressed sooner than this after the card comes up, or after its buttons change. */
  guardMs: 900,
  /** The most buttons a card has. */
  buttons: 3,
  /** The card's width in the menu's CSS pixels, and the most it is tall before what is on it scrolls. */
  width: 560,
  most: 640,
  pad: 18,
  gap: 10,
  row: 44,
  button: 48,
} as const;

const cleanLines = (lines: readonly CardLine[] | undefined): CardLine[] => (lines ?? []).map((l) => ({ text: String(l.text ?? ""), ...(l.warn ? { warn: true } : {}) }));

/** A card as the kit draws it: its own copy, the buttons cut to three, each choice's chosen one of its options. */
export function cleanCard(c: CrossingCard): CrossingCard {
  const buttons = (c.buttons ?? []).slice(0, CARD.buttons).map((b) => ({ id: String(b.id), label: String(b.label), ...(b.enabled === false ? { enabled: false } : {}), ...(b.careful === false ? { careful: false } : {}) }));
  const choices = (c.choices ?? []).map((ch) => {
    const options = ch.options.map((o) => ({ id: String(o.id), label: String(o.label), ...(o.enabled === false ? { enabled: false } : {}) }));
    const chosen = options.some((o) => o.id === ch.chosen) ? ch.chosen : (options.find((o) => o.enabled !== false)?.id ?? options[0]?.id ?? "");
    return { id: String(ch.id), label: String(ch.label), options, chosen };
  });
  return {
    title: String(c.title ?? ""),
    address: String(c.address ?? ""),
    lines: cleanLines(c.lines),
    switches: (c.switches ?? []).map((s) => ({ id: String(s.id), label: String(s.label), on: !!s.on, ...(s.enabled === false ? { enabled: false } : {}) })),
    choices,
    pages: (c.pages ?? []).map((p) => ({ id: String(p.id), label: String(p.label), lines: cleanLines(p.lines) })),
    buttons,
    ...(c.lead && buttons.some((b) => b.id === c.lead) ? { lead: c.lead } : {}),
    ...(typeof c.countdown === "number" && c.countdown > 0 ? { countdown: c.countdown } : {}),
    ...(c.onChange ? { onChange: c.onChange } : {}),
  };
}

const sameButtons = (a: readonly CardButton[], b: readonly CardButton[]): boolean =>
  a.length === b.length && a.every((x, i) => x.id === b[i]!.id && x.label === b[i]!.label && (x.enabled !== false) === (b[i]!.enabled !== false));

/** What can be pressed on the card, by name: as `layCard` names its boxes, and as `CardModel.press` takes them. */
export type CardTarget = `button:${string}` | `switch:${string}` | `option:${string}` | `page:${string}` | "back" | "cancel" | "stop";

export interface CardModel {
  /** Whether a card, or Stop, is up. */
  readonly up: boolean;
  /** Bumped by everything that changes what is drawn. */
  readonly version: number;
  /** The card, cleaned, or null. */
  readonly card: CrossingCard | null;
  readonly page: string | null;
  readonly stopLabel: string | null;
  /** Put a card up (or redraw the one up, as `update` does) and wait for a press. */
  ask(card: CrossingCard, now: number): Promise<CrossingAnswer>;
  /** Redraw what is up in place: lines, switches, choices, buttons, the countdown. Buttons changed start the guard again. */
  update(part: Partial<CrossingCard>, now: number): void;
  /** Only a Stop button, while a known world goes straight through: resolves when it is pressed. */
  stop(label: string | undefined, now: number): Promise<void>;
  /** Open a page, or (null) go back to the card. Opening one stops the countdown. */
  openPage(id: string | null): void;
  /** Press something: true where it did something. */
  press(target: string, now: number): boolean;
  /** Each frame: the countdown. */
  tick(now: number): void;
  /** Take the card down. What was waiting is never answered. */
  dismiss(): void;
  read(now: number): CardRead | null;
}

export function createCardModel(): CardModel {
  let card: CrossingCard | null = null;
  let stopLabel: string | null = null;
  let stopDone: (() => void) | null = null;
  let page: string | null = null;
  let guardFrom = 0;
  let version = 0;
  let waiting: ((a: CrossingAnswer) => void) | null = null;
  /** The countdown: when it ends, and the number it was given (so an ask again with the same card doesn't restart it). */
  let countdownEnd: number | null = null;
  let countdownGiven: number | null = null;
  let shownSeconds: number | null = null;
  const changed = () => void version++;
  const state = () => ({
    switches: Object.fromEntries((card?.switches ?? []).map((s) => [s.id, s.on])),
    choices: Object.fromEntries((card?.choices ?? []).map((c) => [c.id, c.chosen])),
  });
  const answer = (button: string): boolean => {
    const resolve = waiting;
    if (!resolve) return false;
    waiting = null;
    countdownEnd = null;
    resolve({ button, ...state() });
    changed();
    return true;
  };
  const guarded = (now: number) => now - guardFrom < CARD.guardMs;
  const setCountdown = (given: number | undefined, now: number) => {
    const n = typeof given === "number" && given > 0 ? given : null;
    if (n === countdownGiven) return;
    countdownGiven = n;
    countdownEnd = n === null ? null : now + n * 1000;
    changed();
  };
  const apply = (part: Partial<CrossingCard>, now: number) => {
    if (!card) return;
    const next = cleanCard({ ...card, ...part, buttons: part.buttons ?? card.buttons, ...(part.lead === undefined && card.lead ? { lead: card.lead } : {}) });
    if (!sameButtons(card.buttons, next.buttons)) guardFrom = now;
    const countdown = "countdown" in part ? part.countdown : countdownGiven ?? undefined;
    card = { ...next, ...(part.onChange ?? card.onChange ? { onChange: part.onChange ?? card.onChange } : {}) };
    if (page && !card.pages?.some((p) => p.id === page)) page = null;
    setCountdown(countdown, now);
    changed();
  };
  return {
    get up() {
      return !!card || stopLabel !== null;
    },
    get version() {
      return version;
    },
    get card() {
      return card;
    },
    get page() {
      return page;
    },
    get stopLabel() {
      return stopLabel;
    },
    ask(c, now) {
      stopLabel = null;
      stopDone = null;
      if (card) apply(c, now);
      else {
        card = cleanCard(c);
        page = null;
        guardFrom = now;
        countdownGiven = null;
        setCountdown(card.countdown, now);
        changed();
      }
      return new Promise<CrossingAnswer>((resolve) => {
        waiting = resolve;
        changed();
      });
    },
    update(part, now) {
      apply(part, now);
    },
    stop(label, now) {
      card = null;
      page = null;
      waiting = null;
      countdownEnd = null;
      countdownGiven = null;
      stopLabel = label?.trim() || "Stop";
      guardFrom = now;
      changed();
      return new Promise<void>((resolve) => (stopDone = resolve));
    },
    openPage(id) {
      if (!card) return;
      const next = id && card.pages?.some((p) => p.id === id) ? id : null;
      if (next) countdownEnd = null;
      if (next !== page) {
        page = next;
        changed();
      }
    },
    press(target, now) {
      if (stopLabel !== null) {
        if (target !== "stop" || guarded(now)) return false;
        const done = stopDone;
        stopDone = null;
        stopLabel = null;
        changed();
        done?.();
        return true;
      }
      if (!card) return false;
      if (target === "back") {
        if (!page) return false;
        page = null;
        changed();
        return true;
      }
      if (target.startsWith("page:")) {
        const id = target.slice(5);
        if (!card.pages?.some((p) => p.id === id)) return false;
        this.openPage(id);
        return true;
      }
      // Everything else answers the ask: nothing, with none waiting.
      if (!waiting) return false;
      if (target === "cancel") {
        if (countdownEnd === null || guarded(now)) return false;
        countdownEnd = null;
        return answer("cancel");
      }
      if (target.startsWith("button:")) {
        const b = card.buttons.find((x) => x.id === target.slice(7));
        if (!b || b.enabled === false || guarded(now)) return false;
        return answer(b.id);
      }
      if (target.startsWith("switch:")) {
        const s = card.switches?.find((x) => x.id === target.slice(7));
        if (!s || s.enabled === false) return false;
        s.on = !s.on;
        changed();
        card.onChange?.(state());
        return true;
      }
      if (target.startsWith("option:")) {
        const [choiceId, optionId] = target.slice(7).split(":") as [string, string | undefined];
        const ch = card.choices?.find((x) => x.id === choiceId);
        const o = ch?.options.find((x) => x.id === optionId);
        if (!ch || !o || o.enabled === false || ch.chosen === o.id) return false;
        ch.chosen = o.id;
        changed();
        card.onChange?.(state());
        return true;
      }
      return false;
    },
    tick(now) {
      if (countdownEnd === null) {
        if (shownSeconds !== null) {
          shownSeconds = null;
          changed();
        }
        return;
      }
      const left = Math.max(0, Math.ceil((countdownEnd - now) / 1000));
      if (left !== shownSeconds) {
        shownSeconds = left;
        changed();
      }
      if (now >= countdownEnd) {
        countdownEnd = null;
        // Only the answer: the move is the caller's.
        if (!answer("timeout")) changed();
      }
    },
    dismiss() {
      card = null;
      page = null;
      waiting = null;
      stopLabel = null;
      stopDone = null;
      countdownEnd = null;
      countdownGiven = null;
      changed();
    },
    read(now) {
      if (stopLabel !== null) return { title: "", address: "", lines: [], switches: [], choices: [], buttons: [], pages: [], page: null, pageLines: [], countdown: null, stop: stopLabel, asking: false, guarded: guarded(now) };
      if (!card) return null;
      return {
        title: card.title,
        address: card.address,
        lines: cleanLines(card.lines),
        switches: (card.switches ?? []).map((s) => ({ id: s.id, label: s.label, on: s.on, enabled: s.enabled !== false })),
        choices: (card.choices ?? []).map((c) => ({ id: c.id, label: c.label, chosen: c.chosen, options: c.options.map((o) => ({ id: o.id, label: o.label, enabled: o.enabled !== false })) })),
        buttons: card.buttons.map((b) => ({ id: b.id, label: b.label, enabled: b.enabled !== false, lead: card!.lead === b.id, careful: b.careful !== false })),
        pages: (card.pages ?? []).map((p) => ({ id: p.id, label: p.label })),
        page,
        pageLines: page ? cleanLines(card.pages?.find((p) => p.id === page)?.lines) : [],
        countdown: countdownEnd === null ? null : Math.max(0, Math.ceil((countdownEnd - now) / 1000)),
        stop: null,
        asking: !!waiting,
        guarded: guarded(now),
      };
    },
  };
}

// ------------------------------------------------------------------ layout

/** A thing on the card, in the card's CSS pixels: from the card's top, or (`scrolls`) from the top of what scrolls. */
export interface CardBox {
  /** What pressing it does (a `CardTarget`), or what it is: "title", "address", "line", "label", "count". */
  id: string;
  kind: "title" | "address" | "line" | "label" | "switch" | "option" | "page" | "back" | "count" | "cancel" | "button" | "stop";
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  warn?: boolean;
  on?: boolean;
  enabled?: boolean;
  lead?: boolean;
  careful?: boolean;
  scrolls: boolean;
}

export interface CardLayout {
  width: number;
  height: number;
  /** Where what scrolls is shown, and how tall it all is. */
  view: { y: number; h: number };
  content: number;
  boxes: CardBox[];
}

const S = LOOK.text.size;
const LH = LOOK.text.line;
/**
 * How much larger the address is than the card's words: the one line a visitor reads letter by letter, where
 * look-alikes in mono at the card's distance are a real risk (about 15 px, 0.64° in a Quest 3S at 1.05 m; the
 * orchestrator, 2026-12-09). One more wrapped line is a small price.
 */
export const ADDRESS = 1.15;
/** The card's fonts, by part. */
export const cardFont = (part: "title" | "address" | "text" | "label" | "button", scale = 1): string =>
  part === "title" ? `600 ${1.3 * S * scale}px ${LOOK.text.family}` : part === "address" ? `400 ${ADDRESS * S * scale}px ${LOOK.text.mono}` : part === "button" ? `600 ${1.05 * S * scale}px ${LOOK.text.family}` : `500 ${S * scale}px ${LOOK.text.family}`;

/**
 * Words wrapped to `width`, never cut: at spaces where they can be, and inside a word that is wider than the line
 * on its own, after a "/", ".", "?", "&" or "=" where there is one, else anywhere. Every letter is kept. Never after
 * a "-": a line ending in one reads as a wrap hyphen, and "the-long-hall-of-" / "pictures" as "ofpictures". Where a
 * break would fall just after one, it moves before it, so the next line starts with the hyphen.
 */
export function wrapWhole(measure: Measure, text: string, f: string, width: number): string[] {
  const out: string[] = [];
  const fits = (s: string) => measure(s, f) <= width + 0.01;
  const breakWord = (word: string): string[] => {
    const parts: string[] = [];
    let rest = word;
    while (rest && !fits(rest)) {
      let n = 1;
      while (n < rest.length && fits(rest.slice(0, n + 1))) n++;
      const soft = Math.max(...["/", ".", "?", "&", "="].map((c) => rest.slice(0, n).lastIndexOf(c)));
      let cut = soft > 0 && soft + 1 < n ? soft + 1 : n;
      // No line ends with a hyphen: the break goes before the hyphens instead (or, all hyphens, as it fell).
      while (cut > 1 && rest[cut - 1] === "-") cut--;
      if (rest[cut - 1] === "-") cut = n;
      parts.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) parts.push(rest);
    return parts;
  };
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      const pieces = breakWord(word);
      line = pieces.pop() ?? "";
      out.push(...pieces);
    }
    out.push(line);
  }
  return out;
}

/** Where everything on the card (or its open page, or Stop) is. */
export function layCard(m: Pick<CardModel, "card" | "page" | "stopLabel">, countdown: number | null, measure: Measure): CardLayout {
  const W = CARD.width;
  const P = CARD.pad;
  const inner = W - 2 * P;
  const boxes: CardBox[] = [];
  const lineH = (f: string) => Number.parseFloat(f.split(" ")[1]!) * LH;
  if (m.stopLabel !== null) {
    const h = CARD.button + 2 * P;
    boxes.push({ id: "stop", kind: "stop", x: P, y: P, w: inner, h: CARD.button, lines: [m.stopLabel], enabled: true, scrolls: false });
    return { width: W, height: h, view: { y: 0, h: 0 }, content: 0, boxes };
  }
  const card = m.card;
  if (!card) return { width: W, height: 0, view: { y: 0, h: 0 }, content: 0, boxes };
  let y = 0;
  const text = (id: string, kind: CardBox["kind"], words: string, f: string, extra: Partial<CardBox> = {}) => {
    const lines = wrapWhole(measure, words, f, inner);
    const h = lines.length * lineH(f);
    boxes.push({ id, kind, x: P, y, w: inner, h, lines, scrolls: true, ...extra });
    y += h;
  };
  const page = m.page ? card.pages?.find((p) => p.id === m.page) : null;
  y = P;
  if (page) {
    boxes.push({ id: "back", kind: "back", x: P, y, w: 120, h: CARD.row, lines: ["Back"], enabled: true, scrolls: true });
    y += CARD.row + CARD.gap;
    text("title", "title", page.label, cardFont("title"));
    y += CARD.gap;
    page.lines.forEach((l, i) => {
      text(`line:${i}`, "line", l.text, cardFont("text"), l.warn ? { warn: true } : {});
      y += CARD.gap / 2;
    });
  } else {
    text("title", "title", card.title, cardFont("title"));
    y += 4;
    text("address", "address", card.address, cardFont("address"));
    y += CARD.gap;
    (card.lines ?? []).forEach((l, i) => {
      text(`line:${i}`, "line", l.text, cardFont("text"), l.warn ? { warn: true } : {});
      y += CARD.gap / 2;
    });
    for (const s of card.switches ?? []) {
      const lines = wrapWhole(measure, s.label, cardFont("label"), inner - 70);
      const h = Math.max(CARD.row, lines.length * lineH(cardFont("label")) + 16);
      boxes.push({ id: `switch:${s.id}`, kind: "switch", x: P, y, w: inner, h, lines, on: s.on, enabled: s.enabled !== false, scrolls: true });
      y += h + CARD.gap / 2;
    }
    for (const c of card.choices ?? []) {
      text(`label:${c.id}`, "label", c.label, cardFont("label"));
      y += 6;
      let x = P;
      for (const o of c.options) {
        const w = Math.min(inner, measure(o.label, cardFont("label")) + 32);
        if (x > P && x + w > P + inner) {
          x = P;
          y += CARD.row + 6;
        }
        boxes.push({ id: `option:${c.id}:${o.id}`, kind: "option", x, y, w, h: CARD.row, lines: [o.label], on: c.chosen === o.id, enabled: o.enabled !== false, scrolls: true });
        x += w + 6;
      }
      y += CARD.row + CARD.gap;
    }
    for (const p of card.pages ?? []) {
      boxes.push({ id: `page:${p.id}`, kind: "page", x: P, y, w: inner, h: CARD.row, lines: [p.label], enabled: true, scrolls: true });
      y += CARD.row + CARD.gap / 2;
    }
  }
  const content = y + P - CARD.gap / 2;
  // The foot stays put while the rest scrolls: the countdown and its Cancel, then the buttons.
  const foot: CardBox[] = [];
  let fy = 0;
  if (!page && countdown !== null) {
    foot.push({ id: "count", kind: "count", x: P, y: fy, w: inner - 130, h: CARD.row, lines: [`Continuing in ${countdown}…`], scrolls: false });
    foot.push({ id: "cancel", kind: "cancel", x: P + inner - 120, y: fy, w: 120, h: CARD.row, lines: ["Cancel"], enabled: true, scrolls: false });
    fy += CARD.row + CARD.gap;
  }
  if (!page && card.buttons.length) {
    const ordered = card.lead ? [...card.buttons.filter((b) => b.id === card.lead), ...card.buttons.filter((b) => b.id !== card.lead)] : card.buttons;
    const w = (inner - (ordered.length - 1) * CARD.gap) / ordered.length;
    ordered.forEach((b, i) => {
      foot.push({ id: `button:${b.id}`, kind: "button", x: P + i * (w + CARD.gap), y: fy, w, h: CARD.button, lines: wrapWhole(measure, b.label, cardFont("button"), w - 16), enabled: b.enabled !== false, lead: card.lead === b.id, careful: b.careful, scrolls: false });
    });
    fy += CARD.button + CARD.gap;
  }
  const footH = foot.length ? fy - CARD.gap + P : 0;
  const viewH = Math.min(content, CARD.most - footH);
  for (const b of foot) b.y += viewH;
  boxes.push(...foot);
  return { width: W, height: viewH + footH, view: { y: 0, h: viewH }, content, boxes };
}

/** Everything on the card that can be pressed as it is scrolled now, where `cardAt` finds it (menu-aim.ts). */
export function cardPresses(L: CardLayout, scroll: number): PressBox[] {
  const out: PressBox[] = [];
  for (const b of L.boxes) {
    if (!["switch", "option", "page", "back", "cancel", "button", "stop"].includes(b.kind)) continue;
    const by = b.scrolls ? b.y - scroll : b.y;
    const y = b.scrolls ? Math.max(by, L.view.y) : by;
    const h = (b.scrolls ? Math.min(by + b.h, L.view.y + L.view.h) : by + b.h) - y;
    if (h <= 0) continue;
    const careful = b.kind === "stop" || (b.kind === "button" && b.careful !== false);
    out.push({ id: b.id, x: b.x, y, w: b.w, h, ...(careful ? { careful } : {}), ...(b.enabled === false ? { off: true } : {}) });
  }
  return out;
}

/** What is at (x, y) on the card, in its CSS pixels, with what scrolls scrolled by `scroll`: a target, "pane", or null. */
export function cardAt(L: CardLayout, x: number, y: number, scroll: number): string | null {
  if (x < 0 || y < 0 || x > L.width || y > L.height) return null;
  for (const b of L.boxes) {
    if (!["switch", "option", "page", "back", "cancel", "button", "stop"].includes(b.kind)) continue;
    const by = b.scrolls ? b.y - scroll : b.y;
    if (b.scrolls && (y < L.view.y || y > L.view.y + L.view.h)) continue;
    if (x >= b.x && x <= b.x + b.w && y >= by && y <= by + b.h) return b.id;
  }
  return "pane";
}

// ------------------------------------------------------------------ drawing

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CardDrawOptions {
  scale: number;
  accent: string;
  ink: string;
  glass: string;
  warn: string;
  hot?: string | null;
  scroll?: number;
}

/** Paint a laid-out card onto `g`, at `o.scale`, in the menu's look. */
export function drawCard(g: G, L: CardLayout, o: CardDrawOptions): void {
  const k = o.scale;
  const A = rgb(o.accent);
  const I = rgb(o.ink);
  const Gl = rgb(o.glass);
  const Wn = rgb(o.warn);
  const acc = (a: number) => `rgba(${A}, ${a})`;
  const ink = (a: number) => `rgba(${I}, ${a})`;
  const R = LOOK.row;
  const scroll = o.scroll ?? 0;
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
  };
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, L.width, L.height);
  box(0, 0, L.width, L.height, LOOK.sheet.corners[0]);
  g.fillStyle = `rgba(${Gl}, 0.96)`;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = acc(LOOK.glass.edge);
  g.stroke();
  g.fillStyle = acc(1);
  g.fillRect(LOOK.sheet.corners[0], 0, L.width - 2 * LOOK.sheet.corners[0], LOOK.sheet.top.line);
  const words = (b: CardBox, f: string, color: string, x: number, y: number, centre = false) => {
    g.font = f;
    g.fillStyle = color;
    g.textBaseline = "top";
    g.textAlign = centre ? "center" : "left";
    const lh = Number.parseFloat(f.split(" ")[1]!) * LH;
    const top = centre ? y - (b.lines.length * lh) / 2 : y;
    b.lines.forEach((l, i) => g.fillText(l, x, top + i * lh + (lh - Number.parseFloat(f.split(" ")[1]!)) / 2));
    g.textAlign = "left";
  };
  const drawBox = (b: CardBox, y: number) => {
    const hot = o.hot === b.id && b.enabled !== false;
    const faint = b.enabled === false ? 0.38 : 1;
    switch (b.kind) {
      case "title":
        return words(b, cardFont("title"), ink(1), b.x, y);
      case "address":
        return words(b, cardFont("address"), acc(1), b.x, y);
      case "line":
        return words(b, cardFont("text"), b.warn ? `rgba(${Wn}, 1)` : ink(0.86), b.x, y);
      case "label":
        return words(b, cardFont("label"), ink(0.7), b.x, y);
      case "count":
        return words(b, cardFont("label"), ink(0.9), b.x, y + b.h / 2 - (LH * S) / 2);
      default: {
        const primary = b.kind === "button" && b.lead;
        const on = b.on === true;
        box(b.x, y, b.w, b.h, R.corners);
        g.fillStyle = acc((primary || on ? R.primaryFill : hot ? R.hoverFill : R.fill) * faint + (hot && (primary || on) ? 0.08 : 0));
        g.fill();
        g.strokeStyle = acc((hot ? R.hoverEdge : primary || on ? R.primaryEdge : R.edge * 2) * faint);
        g.stroke();
        const color = ink(faint * (on || primary || hot ? 1 : 0.88));
        if (b.kind === "switch") {
          words(b, cardFont("label"), color, b.x + R.pad[1], y + b.h / 2 - (b.lines.length * LH * S) / 2);
          // The switch itself: a pill, its knob to the right when on.
          const sw = 44;
          const sh = 24;
          const sx = b.x + b.w - R.pad[1] - sw;
          const sy = y + b.h / 2 - sh / 2;
          box(sx, sy, sw, sh, sh / 2);
          g.fillStyle = on ? acc(0.85 * faint) : ink(0.18 * faint);
          g.fill();
          g.beginPath();
          g.arc(on ? sx + sw - sh / 2 : sx + sh / 2, sy + sh / 2, sh / 2 - 3, 0, Math.PI * 2);
          g.fillStyle = ink(faint);
          g.fill();
          return;
        }
        if (b.kind === "page") {
          words(b, cardFont("label"), color, b.x + R.pad[1], y + b.h / 2 - (LH * S) / 2);
          g.font = cardFont("label");
          g.fillStyle = color;
          g.textAlign = "right";
          g.textBaseline = "middle";
          g.fillText("›", b.x + b.w - R.pad[1], y + b.h / 2);
          g.textAlign = "left";
          return;
        }
        const f = b.kind === "button" || b.kind === "stop" ? cardFont("button") : cardFont("label");
        return words(b, f, b.kind === "back" ? color : color, b.x + b.w / 2, y + b.h / 2, true);
      }
    }
  };
  g.save();
  g.beginPath();
  g.rect(0, L.view.y, L.width, L.view.h);
  g.clip();
  for (const b of L.boxes) if (b.scrolls) drawBox(b, b.y - scroll);
  g.restore();
  for (const b of L.boxes) if (!b.scrolls) drawBox(b, b.y);
  // Where more is below or above, a fade says so.
  if (L.content > L.view.h + 1) {
    const most = L.content - L.view.h;
    if (scroll < most - 1) {
      const fade = g.createLinearGradient(0, L.view.y + L.view.h - 28, 0, L.view.y + L.view.h);
      fade.addColorStop(0, `rgba(${Gl}, 0)`);
      fade.addColorStop(1, `rgba(${Gl}, 0.95)`);
      g.fillStyle = fade;
      g.fillRect(1, L.view.y + L.view.h - 28, L.width - 2, 28);
    }
  }
}
