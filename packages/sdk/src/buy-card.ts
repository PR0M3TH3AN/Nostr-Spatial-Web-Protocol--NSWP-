/**
 * Buying a thing where it stands: one card, from "Buy" to "It's yours" (docs/plans/creators-earn-one-experience.md).
 * The same card on a phone, at a desk and in a headset: it hangs beside the thing, through the page's own panels, so a tap,
 * a mouse, a ray or a pinch presses it the way the page already presses panels.
 *
 * It is told what to show and gives back what was pressed, and that is all it does. It asks nobody, pays nothing, signs
 * nothing and keeps nothing: whoever opens it decides what a press means. The question itself is the sign-in address's,
 * in that address's own words and sums (`pay`).
 *
 * What it promises:
 *  - It stays where it opened, and its lower edge with it, and "Pay" stands where "Buy" was. It never moves by itself.
 *  - Nothing that pays or buys can be pressed for the first 0.9 seconds after it appears, and it is drawn waiting so long:
 *    nobody pays by pressing twice in haste.
 *  - It opens to the side of a hand that holds nothing, clear of the thing and of walls.
 *  - After "Pay" it says only what is true. "We don't know yet" never has a "Buy"; "Not paid" has one, and is said only on
 *    the sign-in address's certain word, never because no answer came in time.
 *  - The question is drawn here only in a headset. On a flat screen it stands on the sign-in address's own page, and the
 *    card says that it is asking there, with the way back to that page and a "Don't buy" that is a no: never a "Pay" of
 *    the world's own.
 *  - In a headset the question is never lost: with no room beside the thing, and for somebody who walks away from it, the
 *    same card stands on the forearm they look at, alone, in the menu's place (`arm`). With no forearm turned up nothing
 *    stands in front of them: the thing's sign says where to look, and that arm buzzes. Walking away pays nothing and
 *    refuses nothing. It is in one place at a time.
 *  - One question at a time. One they leave for another thing's hears "no", once, and never after they answered it.
 *  - A question or a price that changes while it stands there is a new one: its 0.9 seconds and its minute begin again.
 *  - The question lasts a minute, as the sign-in address keeps it. Then "Pay" goes, and the card says that time ran out.
 *  - "It's yours" goes by itself, once it has been in front of them for six seconds. "We don't know yet" never does.
 *  - From the question until "It's yours" has gone, the menu's own lines wait (`hush`).
 *  - While the kit's `SELLING_OPEN` is false it opens only as `pretend`, and says so on every card.
 */
import * as THREE from "three";
import { SELLING_OPEN, shortNpub, type VrConfirm } from "@nswp/core";
import type { Forearm } from "./arm-up.js";
import type { Measure } from "./menu-drawing.js";
import type { Panel, Panels } from "./panels.js";
import { markIcon } from "./price-sign.js";
import { takingMouse } from "./fps.js";
import { SHEET_LOOK } from "./ui/sheet-look.js";
import { addViewCover, type ViewBox } from "./view-covers.js";
import { wrapWhole } from "./wrap-whole.js";

/** What is for sale, in the words its own note gives. */
export interface BuyThing {
  name: string;
  /** Who made it: "Made by Ada". */
  maker?: string;
  /** "900 sats". */
  price: string;
  /** How long it lasts: "Yours to keep", "for 30 days". */
  term?: string;
  /** Its maker's own line about it. */
  words?: string;
  /** A tip, once its sum is chosen: whom it goes to and how much. Nothing of it is bought, so no card of it has a "Buy". */
  tip?: { to: string; sats: number };
}

/**
 * What a sign-in address asks before anything is paid: its words and sums, word for word, and none of them from the thing's
 * sign or its note. Where part is paid already it says both sums, in `total` and `lines`.
 */
export interface BuyQuestion {
  /** Its own id, as the sign-in address made it. One answer each: a question that was answered or ran out is never put again. */
  id?: string;
  /** Who asks: "BitLogin". */
  who: string;
  title: string;
  /** Under the title, whom they pay: "Sold by Ada". */
  about?: string;
  /** What that address warns of: never left out, and never cut. */
  warning?: string;
  /** "You pay 900 sats": what is still to pay. */
  total: string;
  /** "and at most 10 to send it". */
  lines?: readonly string[];
  yes: string;
  no: string;
}

/**
 * A purchase's question as the sign-in address sent it (`confirm`), in the card's words. Whom they pay is its `seller`, or
 * the start and end of the key it is sold by where they have no name; never what the thing's sign says, also when the two
 * differ. Null for what this card can't say whole: the menu draws that (ui/vr-way.ts).
 */
export function buyQuestion(c: VrConfirm, who = "BitLogin"): BuyQuestion | null {
  if (c.what !== "buy" || c.sats === undefined || c.words?.length || (c.warning?.length ?? 0) > 160) return null;
  const seller = c.seller?.trim() || (c.sellerKey ? shortNpub(c.sellerKey) : "");
  const days = c.lasts ? Math.max(1, Math.round(c.lasts / 86400)) : 0;
  const lines = [
    ...(c.total !== undefined && c.total > c.sats ? [`${buySats(c.total)} in all, ${(c.total - c.sats).toLocaleString("en-US")} paid already`] : []),
    ...(c.fee ? [`and at most ${c.fee.toLocaleString("en-US")} to send it`] : []),
    ...(days ? [`for ${days} ${days === 1 ? "day" : "days"}`] : []),
    ...(c.service ? [`through ${c.service}`] : []),
  ];
  return { id: c.confirm, who, title: c.title ?? "Buy this", ...(seller ? { about: `Sold by ${seller}` } : {}), ...(c.warning ? { warning: c.warning } : {}), total: `You pay ${buySats(c.sats)}`, lines, yes: `Pay ${buySats(c.sats)}`, no: "Don't buy" };
}

export type BuyShow =
  /** Come near it: the price, "Buy", and "Try it" where it can be tried. */
  | {
      is: "sale";
      tries?: boolean;
      /** Back at the price from a question that ended without an answer (its window closed): "Nothing was paid." Only once the sign-in address has said so. */
      unpaid?: true;
    }
  /** In the hand for a minute, seen by nobody else. `safe`: what they held before, by its name or `true` where it has none: they get it back. */
  | { is: "trying"; left: number; of: number; safe?: string | true }
  | { is: "tried"; more: number }
  /** The question, in a headset. Shown on a flat screen it becomes `asking`. */
  | { is: "pay"; asks: BuyQuestion }
  /** The sign-in address asks on its own page, and `who` is its name: "BitLogin". `out`: in a headset, with a way there. */
  | { is: "asking"; who: string; out?: true }
  /** Its minute is over and nobody answered: nothing was paid. The card says it by itself. */
  | { is: "ran-out" }
  /** `late`: with a way to walk on. The card says it by itself after `BUY_CARD.late`, should no answer come. */
  | { is: "paying"; late?: boolean }
  /** The sats have certainly gone, and the receipt is on its way. */
  | { is: "paid" }
  /**
   * Said only once its receipt was checked. `where`: where it is now, by the name its button has today ("In your Bag.").
   * `shows`: with "Show me", which opens that place. It goes by itself after `BUY_CARD.stays`, or as they step away.
   */
  | { is: "yours"; where: string; does?: string; shows?: true }
  /** Theirs from before. */
  | { is: "owned"; keeps: string; does?: string }
  /**
   * A yes was given, and nobody knows whether it was paid. This stands at the thing until it is known, also when they
   * closed it or walked on and come back: never "sale" meanwhile, whose "Buy" could make a second order. `sent`: what they
   * pressed Pay for, where that isn't the whole price. `looks`: only where the page goes on looking by itself. `said`: what
   * the sign-in address said of it, shown whole; for the person to read, never for a program. A tip can't be looked for.
   */
  | { is: "no-answer"; sent?: string; looks?: true; said?: { who: string; words: string } }
  | { is: "looking" }
  /** Certainly not paid: the sign-in address answered `declined`. Never after a yes, or a time that ran out. */
  | { is: "not-paid" }
  | { is: "paused" }
  /** Dearer than they let themselves pay in VR. */
  | { is: "over"; most: string }
  /** A tip: one of these sums, all of it for `to`. */
  | { is: "tip"; to: string; sums: readonly number[]; unpaid?: true }
  | { is: "tipped"; to: string; sats: number };

/**
 * What was pressed. "buy": look for an order they began before, then have the sign-in address ask. "buy-again", after
 * "Not paid": go on with the order there is, never a new one. "pay" comes only from that address's own question. "no" is
 * a no to it, also from the card that says it is asking on a page of its own; "reopen" is the way back to that page.
 * "look": first whether they have it, and only then go on with the order there is. "again": a tip nobody knows of, and they
 * want to send one again: the sums. "where": open the place it is in. "ran-out" and, after "It's yours", "close" also come by themselves.
 */
export type BuyPress = "ran-out" | "try" | "buy" | "buy-again" | "stop" | "pay" | "no" | "close" | "use" | "where" | "look" | "again" | "flat" | "reopen" | "walk-on" | `sum-${number}`;

type BuyTone = "accent" | "good" | "wait" | "calm" | "asks";
export interface BuyButton {
  id: BuyPress;
  label: string;
  main?: true;
  /** It buys or pays: it can't be pressed for the card's first moment, nor by a press beside it. */
  spends?: true;
}
type BuyPart =
  | { is: "text"; words: string; size: "title" | "total" | "text" | "small"; soft?: true; tone?: true; clock?: string; whole?: true }
  | { is: "price"; words: string }
  | { is: "bar"; share: number }
  | { is: "buttons"; buttons: readonly BuyButton[] };
export interface BuyCardSpec {
  tone: BuyTone;
  /** Its way to close is a cross in the corner: its buttons are for something else. */
  cross?: true;
  parts: BuyPart[];
}

/** Said at the foot of every card while nothing is sold: the money in it isn't money. */
export const BUY_PRETEND = "Pretend sats. None of yours are used.";

const buySats = (n: number) => `${n.toLocaleString("en-US")} sat${n === 1 ? "" : "s"}`;
/** "Paper lantern" within a sentence: "paper lantern". A name with other capitals stays as it is. */
const buyLower = (name: string) => (name.slice(1) === name.slice(1).toLowerCase() ? name.charAt(0).toLowerCase() + name.slice(1) : name);
const buyClock = (s: number) => `${Math.floor(Math.max(0, Math.ceil(s)) / 60)}:${String(Math.max(0, Math.ceil(s)) % 60).padStart(2, "0")} left`;

/** What the card says and offers, for what is going on: words and buttons, nothing drawn. */
export function buyCardSpec(t: BuyThing, show: BuyShow, pretend = false): BuyCardSpec {
  const title = (words: string, tone = false, clock?: string): BuyPart => ({ is: "text", words, size: "title", ...(tone ? { tone: true } : {}), ...(clock ? { clock } : {}) });
  const text = (words: string): BuyPart => ({ is: "text", words, size: "text" });
  const soft = (words: string): BuyPart => ({ is: "text", words, size: "small", soft: true });
  const row = (...buttons: BuyButton[]): BuyPart => ({ is: "buttons", buttons });
  const b = (id: BuyPress, label: string, more: { main?: true; spends?: true } = {}): BuyButton => ({ id, label, ...more });
  const buy = (label: string) => b("buy", label, { main: true, spends: true });
  const priced = t.tip ? `A tip for ${t.tip.to} · ${buySats(t.tip.sats)}` : t.price ? `${t.name} · ${t.price}` : t.name;
  const sells = !!t.price && !t.tip;
  const no = t.tip ? "Don't send" : "Don't buy";
  const made = t.maker ? [soft(`Made by ${t.maker}`)] : [];
  const card = (tone: BuyTone, ...parts: BuyPart[]): BuyCardSpec => ({ tone, parts: [...parts, ...(pretend ? [soft(BUY_PRETEND)] : [])] });
  switch (show.is) {
    case "sale":
      return { ...card("accent", title(t.name), ...made, ...(show.unpaid ? [text("Nothing was paid.")] : t.words ? [text(t.words)] : []), { is: "price", words: t.price }, ...(t.term ? [soft(t.term)] : []), row(show.tries ? b("try", "Try it") : b("close", "Close"), buy("Buy"))), ...(show.tries ? { cross: true as const } : {}) };
    case "trying":
      return card("calm", title("Trying it", true, buyClock(show.left)), { is: "bar", share: Math.min(1, Math.max(0, show.left / Math.max(1, show.of))) }, text(`${t.name}. Only you see it.`), ...(show.safe ? [soft(`${show.safe === true ? "What you held" : `Your ${buyLower(show.safe)}`} is safe. You get it back after.`)] : []), row(b("stop", "Stop"), buy(`Buy ${t.price}`)));
    case "tried":
      return card("calm", title(show.more ? "That was your try" : "Tried three times today", true), soft(priced), text(show.more ? `You can try it ${show.more === 1 ? "once" : show.more === 2 ? "twice" : `${show.more} times`} more today.` : "Buy it to keep it."), row(b("close", "Close"), buy("Buy")));
    case "pay": {
      const q = show.asks;
      return card("asks", soft(`${q.who} asks`), title(q.title), ...(q.about ? [soft(q.about)] : []), ...(q.warning ? [{ ...text(q.warning), whole: true } as BuyPart] : []), { is: "text", words: q.total, size: "total" }, ...(q.lines ?? []).map(soft), row(b("no", q.no), b("pay", q.yes, { main: true, spends: true })));
    }
    case "asking":
      return card("asks", title(`${show.who} is asking`), soft(priced), text(`Answer on ${show.who}'s own page. Nothing is paid before you say yes there.`), row(b("no", no), show.out ? b("flat", "Go to the flat screen", { main: true }) : b("reopen", `Open ${show.who} again`, { main: true })));
    case "ran-out":
      return card("calm", title("Time ran out", true), soft(priced), text("Nothing was paid."), row(b("close", "Close"), ...(sells ? [buy("Buy")] : [])));
    case "paying":
      return card("wait", title("Paying…", true), soft(priced), text(show.late ? "Nothing more to press. You can walk on." : "Nothing more to press."), ...(show.late ? [row(b("walk-on", "Walk on"))] : []));
    case "paid":
      return card("wait", title("Paid", true), soft(priced), text("Getting your receipt…"), soft("Nothing more to press. You can walk on."), row(b("walk-on", "Walk on")));
    case "yours":
      return card("good", title("It's yours", true), text(t.term ? `${t.name} · ${t.term.charAt(0).toLowerCase()}${t.term.slice(1)}` : t.name), soft(show.where), row(b("close", "Close"), ...(show.shows ? [b("where", "Show me", show.does ? {} : { main: true })] : []), ...(show.does ? [b("use", show.does, { main: true })] : [])));
    case "owned":
      return card("good", title(t.name), ...made, text(show.keeps), row(b("close", "Close"), ...(show.does ? [b("use", show.does, { main: true })] : [])));
    case "no-answer":
      return card(
        "calm",
        title("We don't know yet", true),
        soft(priced),
        text(t.tip ? `We can't see whether your ${buySats(t.tip.sats)} went to ${t.tip.to}. Check your wallet before you send them again.` : `You pressed Pay, but we can't see yet whether your ${show.sent ?? t.price} went. Don't pay again. If they went, it's yours.`),
        ...(show.said ? [{ ...soft(`${show.said.who} says: ${show.said.words}`), whole: true } as BuyPart] : []),
        ...(show.looks && !t.tip ? [soft("We keep looking. You can walk on.")] : []),
        t.tip ? row(b("again", "Send again"), b("close", "Close", { main: true })) : row(b("close", "Close"), b("look", "Look again", { main: true })),
      );
    case "looking":
      return card("calm", title("Looking…", true), soft(priced), text("One moment."), row(b("close", "Close")));
    case "not-paid":
      return card("calm", title("Not paid", true), soft(priced), text("Your sats are still yours."), row(b("close", "Close"), ...(sells ? [b("buy-again", "Buy", { main: true, spends: true })] : [])));
    case "paused":
      return card("calm", title("Not on sale right now", true), soft(t.name), text("It may be back later."), row(b("close", "Close")));
    case "over":
      return card("wait", title("Over your limit", true), soft(priced), text(`In VR your limit is ${show.most} at a time. On the flat screen you can pay this, and one press brings you back here.`), row(b("no", "Don't buy"), b("flat", "Pay on the flat screen", { main: true })));
    case "tip":
      return { ...card("accent", title(`Send ${show.to} a tip`), text(show.unpaid ? "Nothing was sent." : `All of it goes to ${show.to}.`), row(...show.sums.map((n) => b(`sum-${n}`, buySats(n))))), cross: true };
    case "tipped":
      return card("good", title(`${buySats(show.sats)} went to ${show.to}`, true), row(b("close", "Close")));
  }
}

/** The card's measures, in the menu's CSS pixels: 420 of them are 0.6 m in a headset, so a button is 7 cm high. */
export const BUY_CARD = {
  width: 420,
  pad: 20,
  gap: 8,
  /** Between a card's words and its buttons, between two rows of buttons, and between two buttons (2.3 cm). */
  buttonsGap: 16,
  button: 49,
  corners: 18,
  /** Canvas pixels to one of these. */
  scale: 2.5,
  /** The most it can be high: its canvas. */
  tallest: 600,
  /** The most lines a name, a text and a small line may take: a longer one ends with "…". A sum to pay is never cut. */
  lines: { title: 2, text: 4, small: 2, total: Infinity },
  size: { title: 27, total: 25, text: 19, small: 17, price: 24, button: 19 },
  /** Metres: how wide in a headset, how far ahead, how far under the eyes its middle is, and how far to the side of the thing. */
  metres: 0.6,
  /** The same on a forearm, half as far from the eyes: its words are at least as large to them there. */
  worn: 0.27,
  ahead: 1.1,
  under: 0.12,
  aside: 0.47,
  /** Where a wall is in the way so far ahead: nearer, before it gives up a place beside the thing. */
  nearer: 0.8,
  /** Metres: a visitor further than this from the question has walked away from it, and it goes to the wrist. */
  leaves: 3,
  /** Degrees from the middle of the view: a card within this is in view, and what pays begins its wait. */
  view: 40,
  /** The same for the menu on the arm: so near the eyes, its middle is far to the side of where the head points. */
  viewWorn: 50,
  /**
   * How long the question can be answered, and how long "It's yours" stays once seen, in milliseconds. The sign-in address
   * waits sixty seconds: the card is over before it, so that no yes comes too late to be sure of.
   */
  lasts: 55_000,
  stays: 6000,
  /** Metres: further than this from where they stood as it became theirs, they have gone on. */
  steps: 1,
  /** How long "Paying…" stands before it has a way to walk on, in milliseconds. */
  late: 5000,
  /** How long what buys or pays waits after its card appears, and any other button of a new card, in milliseconds. */
  waits: 900,
  settles: 300,
  /** The buzz of "It's yours" (strength, ms). */
  buzz: [0.7, 120] as readonly [number, number],
  /** The buzz in the arm to look at, and for a line about their purchase or their try. */
  calls: [0.5, 80] as readonly [number, number],
  colours: {
    accent: "#58c7f0", good: "#3ddc91", wait: "#f3b04c", calm: "#8cc4ff", asks: "#6a55b8",
    glass: "rgba(9, 16, 22, 0.96)", asksGlass: "rgba(24, 18, 38, 0.97)", ink: "#eaf2f4", soft: "#a9babf", asksSoft: "#c7bdf0",
    main: "#3ddc91", onMain: "#05160d", asksMain: "#8b6cf0", onAsksMain: "#ffffff", button: "#0e1a21", asksButton: "#14101f", edge: "#3a5563", asksEdge: "#5a4d80",
  },
} as const;

const buyFont = (what: "title" | "total" | "text" | "small" | "price" | "button") =>
  `${what === "text" || what === "small" ? 400 : what === "button" ? 600 : 700} ${BUY_CARD.size[what]}px ${SHEET_LOOK.text.family}`;
const buyLine = (what: keyof typeof BUY_CARD.size) => BUY_CARD.size[what] * 1.3;

/** `words` over as many lines as they may take. */
function buyLines(measure: Measure, words: string, size: "title" | "total" | "text" | "small", width: number, whole = false): string[] {
  const all = wrapWhole(measure, words, buyFont(size), width);
  const most = BUY_CARD.lines[size];
  if (whole || all.length <= most) return all;
  const kept = all.slice(0, most);
  let last = [...kept[most - 1]!];
  while (last.length > 1 && measure(`${last.join("").trimEnd()}…`, buyFont(size)) > width) last = last.slice(0, -1);
  kept[most - 1] = `${last.join("").trimEnd()}…`;
  return kept;
}

export interface BuyPlaced {
  part: BuyPart;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
}
export interface BuyButtonPlaced extends BuyButton {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface BuyCardLayout {
  width: number;
  height: number;
  tone: BuyTone;
  parts: BuyPlaced[];
  buttons: BuyButtonPlaced[];
}

/** Where everything of a card is, from its top left. */
export function layBuyCard(spec: BuyCardSpec, measure: Measure): BuyCardLayout {
  const { width: W, pad: P, gap: G, buttonsGap: BG } = BUY_CARD;
  const inner = W - 2 * P;
  const parts: BuyPlaced[] = [];
  const buttons: BuyButtonPlaced[] = [];
  // The cross is as large to press as a button, and stands in the corner's own room.
  const cross = spec.cross ? BUY_CARD.button : 0;
  if (cross) buttons.push({ id: "close", label: "×", x: W - cross - 6, y: 6, w: cross, h: cross });
  let y = P;
  let after: BuyPart["is"] | null = null;
  for (const part of spec.parts) {
    if (after) y += part.is === "buttons" ? BG : after === "buttons" ? 12 : part.is === "text" && part.soft ? 4 : G;
    after = part.is;
    if (part.is === "buttons") {
      // A lead button is half as wide again; one alone is no wider than half the card, at the right.
      const n = part.buttons.length;
      const lead = part.buttons.find((b) => b.main);
      // A word too long for its share of the row has a row of its own, the lead button's lowest: where it always is.
      const share = (b: BuyButton) => (inner - BG) * (b.main ? 0.6 : 0.4);
      if (n === 2 && lead && part.buttons.some((b) => measure(b.label, buyFont("button")) > share(b) - 28)) {
        const from = y;
        for (const b of [...part.buttons.filter((b) => b !== lead), lead]) {
          buttons.push({ ...b, x: P, y, w: inner, h: BUY_CARD.button });
          y += BUY_CARD.button + (b === lead ? 0 : 12);
        }
        parts.push({ part, x: P, y: from, w: inner, h: y - from, lines: [] });
        continue;
      }
      const total = part.buttons.reduce((s, b) => s + (b.main ? 1.5 : 1), 0);
      const room = inner - BG * (n - 1);
      let x = n === 1 ? P + inner / 2 : P;
      for (const b of part.buttons) {
        const w = n === 1 ? inner / 2 : (room * (b.main ? 1.5 : 1)) / total;
        buttons.push({ ...b, x, y, w, h: BUY_CARD.button });
        x += w + BG;
      }
      parts.push({ part, x: P, y, w: inner, h: BUY_CARD.button, lines: [] });
      y += BUY_CARD.button;
      continue;
    }
    const size = part.is === "text" ? part.size : part.is === "price" ? "price" : "text";
    const lh = buyLine(size);
    const clockW = part.is === "text" && part.clock ? measure(part.clock, buyFont("small")) + 12 : 0;
    const lines = part.is === "text" ? buyLines(measure, part.words, part.size, inner - clockW - (y < P + cross - 6 ? cross - 6 : 0), part.whole) : part.is === "price" ? [part.words] : [];
    const h = part.is === "bar" ? 10 : lines.length * lh;
    parts.push({ part, x: P, y, w: inner, h, lines });
    y += h;
  }
  return { width: W, height: Math.min(BUY_CARD.tallest, Math.ceil(y + P)), tone: spec.tone, parts, buttons };
}

type BuyPen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Paint a laid-out card from the canvas's top left. `waiting`: which of its buttons can't be pressed yet. `lit`: the one pointed at. */
export function drawBuyCard(g: BuyPen, L: BuyCardLayout, waiting: (b: BuyButton) => boolean, lit: BuyPress | null = null): void {
  const C = BUY_CARD.colours;
  const asks = L.tone === "asks";
  const tone = C[L.tone];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(BUY_CARD.scale, 0, 0, BUY_CARD.scale, 0, 0);
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, edge?: string, line = 1.5) => {
    g.beginPath();
    g.roundRect(x + line / 2, y + line / 2, w - line, h - line, r);
    g.fillStyle = fill;
    g.fill();
    if (!edge) return;
    g.lineWidth = line;
    g.strokeStyle = edge;
    g.stroke();
  };
  box(0, 0, L.width, L.height, BUY_CARD.corners, asks ? C.asksGlass : C.glass, tone, 2.5);
  g.textBaseline = "middle";
  const softInk = asks ? C.asksSoft : C.soft;
  for (const p of L.parts) {
    const { part } = p;
    if (part.is === "text") {
      const lh = buyLine(part.size);
      g.font = buyFont(part.size);
      g.fillStyle = part.tone ? tone : part.soft ? softInk : C.ink;
      p.lines.forEach((l, i) => g.fillText(l, p.x, p.y + (i + 0.5) * lh));
      if (part.clock) {
        g.font = buyFont("small");
        g.fillStyle = C.ink;
        g.textAlign = "right";
        g.fillText(part.clock, p.x + p.w, p.y + lh / 2);
        g.textAlign = "left";
      }
    } else if (part.is === "price") {
      g.font = buyFont("price");
      g.fillStyle = g.strokeStyle = C.good;
      const s = BUY_CARD.size.price;
      markIcon(g, "coin", p.x, p.y + p.h / 2 - s / 2, s);
      g.fillText(part.words, p.x + s + 8, p.y + p.h / 2 + 1);
    } else if (part.is === "bar") {
      box(p.x, p.y, p.w, p.h, p.h / 2, C.button, undefined, 0);
      if (part.share > 0.03) box(p.x, p.y, p.w * part.share, p.h, p.h / 2, tone, undefined, 0);
    }
  }
  for (const b of L.buttons) {
    g.globalAlpha = waiting(b) ? 0.45 : 1;
    if (b.main) box(b.x, b.y, b.w, b.h, 12, asks ? C.asksMain : C.main);
    else if (b.label !== "×") box(b.x, b.y, b.w, b.h, 12, asks ? C.asksButton : C.button, asks ? C.asksEdge : C.edge);
    // Pointed at: a white ring just inside its own shape. Its word stays as clear as it was.
    if (b.id === lit && !waiting(b)) box(b.x, b.y, b.w, b.h, 12, "rgba(255, 255, 255, 0.12)", "#ffffff", 3);
    g.font = buyFont(b.label === "×" ? "title" : "button");
    g.fillStyle = b.main ? (asks ? C.onAsksMain : C.onMain) : C.ink;
    g.textAlign = "center";
    // A sum in many figures, or a long word in a narrow button, is drawn smaller, never cut.
    const wide = g.measureText(b.label).width;
    const fits = Math.min(1, (b.w - 14) / Math.max(1, wide));
    g.save();
    g.translate(b.x + b.w / 2, b.y + b.h / 2 + 1);
    g.scale(fits, fits);
    g.fillText(b.label, 0, 0);
    g.restore();
    g.textAlign = "left";
    g.globalAlpha = 1;
  }
}

export interface BuyCardPlace {
  position: [number, number, number];
  yaw: number;
  pitch: number;
  width: number;
  /** False where there was no free place beside the thing: it hangs over the thing then. */
  beside: boolean;
}
export interface BuyCardAt {
  /** The thing, in the world. */
  thing: THREE.Vector3;
  /** Which hand holds nothing: the card goes to its side. Left out, to the right of the thing. */
  free?: "left" | "right";
  flat: boolean;
  /** The page's own height in CSS pixels, on a flat screen: the card is as large as it would be on the page. */
  screen?: number;
  /** What the menu's bars cover of the page, in CSS pixels (`controls.cover()`): the card stays clear of them. */
  cover?: { top: number; bottom: number };
  /** Its height to its width, so that its middle is meant and not its foot. */
  shape: number;
  /** In a headset: whether a spot of the world is free, no wall there. Left out, everything is. */
  clear?: (at: THREE.Vector3) => boolean;
}

/**
 * Where a card opens. In a headset 1.1 m ahead, on the way to the thing and a little to the free hand's side, turned to
 * the eyes; on the other side where a wall is in the way, or nearer; and over the thing where neither side is free. On a flat screen a metre ahead, beside the thing's own place on the screen, and all of it on the screen.
 */
export function buyCardPlace(camera: THREE.PerspectiveCamera, at: BuyCardAt): BuyCardPlace {
  camera.updateWorldMatrix(true, false);
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const side = at.free === "left" ? -1 : 1;
  const deg = THREE.MathUtils.radToDeg;
  const facingEye = (p: THREE.Vector3) => {
    const d = eye.clone().sub(p);
    return { yaw: deg(Math.atan2(d.x, d.z)) || 0, pitch: -deg(Math.atan2(d.y, Math.sqrt(d.x * d.x + d.z * d.z))) || 0 };
  };
  if (!at.flat) {
    const to = at.thing.clone().sub(eye).setY(0);
    if (to.lengthSq() < 1e-6) to.set(0, 0, -1).transformDirection(camera.matrixWorld).setY(0);
    to.normalize();
    const right = new THREE.Vector3(-to.z, 0, to.x);
    const half = (BUY_CARD.metres * at.shape) / 2;
    const placed = (p: THREE.Vector3, beside: boolean): BuyCardPlace => ({ position: p.toArray() as [number, number, number], ...facingEye(p), width: BUY_CARD.metres, beside });
    /** No wall in it, nor between it and the eyes: looked at every 10 cm. */
    const free = (p: THREE.Vector3) => {
      if (!at.clear) return true;
      const along = new THREE.Vector3(eye.z - p.z, 0, p.x - eye.x).normalize();
      const spot = new THREE.Vector3();
      for (const x of [-0.5, -0.25, 0, 0.25, 0.5])
        for (const y of [-half, half]) {
          const to = p.clone().addScaledVector(along, x * BUY_CARD.metres).setY(p.y + y);
          const steps = Math.ceil(eye.distanceTo(to) / 0.1);
          // From an arm's width off: where they stand themselves is theirs.
          for (let i = Math.min(4, steps); i <= steps; i++) if (!at.clear(spot.lerpVectors(eye, to, i / steps))) return false;
        }
      return true;
    };
    for (const ahead of [BUY_CARD.ahead, BUY_CARD.nearer])
      for (const s of [side, -side]) {
        const p = eye.clone().addScaledVector(to, ahead).addScaledVector(right, s * BUY_CARD.aside);
        p.y = eye.y - BUY_CARD.under;
        if (free(p)) return placed(p, true);
      }
    // Its foot above the line to the thing, which stays in sight.
    const p = eye.clone().addScaledVector(to, BUY_CARD.nearer);
    const far = Math.max(BUY_CARD.nearer, Math.hypot(at.thing.x - eye.x, at.thing.z - eye.z));
    p.y = Math.max(eye.y - BUY_CARD.under, eye.y + ((at.thing.y - eye.y) * BUY_CARD.nearer) / far + 0.15 + half);
    return placed(p, false);
  }
  const v = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const h = v * camera.aspect;
  const px = (2 * v) / Math.max(200, at.screen ?? 800);
  // As wide as on a page, or as the screen lets it be: its middle in units of the view, one metre ahead.
  // The lowest and the highest it may reach: clear of the page's edge, and of the menu's bars.
  const low = Math.max(-v * 0.92, -v + ((at.cover?.bottom ?? 0) + BUY_CARD.gap) * px);
  const high = Math.min(v * 0.92, v - ((at.cover?.top ?? 0) + BUY_CARD.gap) * px);
  const width = Math.min(BUY_CARD.width * 0.9 * px, 2 * h * 0.94, Math.min(2 * v * 0.62, Math.max(v * 0.5, high - low)) / at.shape);
  const seen = at.thing.clone().applyMatrix4(camera.matrixWorld.clone().invert());
  const tx = seen.z < -0.05 ? THREE.MathUtils.clamp(seen.x / -seen.z, -h, h) : 0;
  const ty = seen.z < -0.05 ? seen.y / -seen.z : 0;
  const mostX = Math.max(0, h * 0.97 - width / 2);
  const gap = width * 0.72;
  // To the side with room; on a screen too narrow for a side, over the thing.
  const wants = tx + side * gap;
  const x = Math.abs(wants) <= mostX ? wants : Math.abs(tx - side * gap) <= mostX ? tx - side * gap : THREE.MathUtils.clamp(tx, -mostX, mostX);
  const beside = Math.abs(x - tx) > width / 2;
  const half = (width * at.shape) / 2;
  const y = Math.max(low + half, Math.min(high - half, beside ? ty : ty + half + 0.12 * v));
  const p = new THREE.Vector3(x, y, -1).applyMatrix4(camera.matrixWorld);
  const e = new THREE.Euler().setFromRotationMatrix(camera.matrixWorld, "YXZ");
  return { position: p.toArray() as [number, number, number], yaw: deg(e.y) || 0, pitch: deg(e.x) || 0, width, beside };
}

/**
 * Where a card stands on a flat screen, in the page's CSS pixels: nothing where it is out of sight, or so high in the view
 * that the lines the menu says, at the view's foot, are clear of it.
 */
export function buyCardBox(camera: THREE.PerspectiveCamera, group: THREE.Object3D, shape: number, view: { w: number; h: number }): ViewBox[] {
  camera.updateWorldMatrix(true, false);
  group.updateWorldMatrix(true, false);
  const inverse = camera.matrixWorld.clone().invert();
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
    const p = group.localToWorld(new THREE.Vector3(x, y * shape, 0)).applyMatrix4(inverse);
    if (p.z > -0.05) return [];
    p.applyMatrix4(camera.projectionMatrix);
    xs.push(((p.x + 1) / 2) * view.w);
    ys.push(((1 - p.y) / 2) * view.h);
  }
  const [left, right, top, foot] = [Math.max(0, Math.min(...xs)), Math.min(view.w, Math.max(...xs)), Math.max(0, Math.min(...ys)), Math.min(view.h, Math.max(...ys))];
  return right > left && foot > top && foot > (view.h * 2) / 3 ? [{ x: left, y: top, width: right - left, height: foot - top }] : [];
}

export interface BuyCardOptions {
  panels: Panels;
  camera: THREE.PerspectiveCamera;
  /** Whether the visitor is on a flat screen now, not in a headset. */
  flat: () => boolean;
  /** Which hand holds nothing now. */
  free?: () => "left" | "right" | undefined;
  /** In a headset: whether a spot of the world is free of walls. The card opens where it is. */
  clear?: (at: THREE.Vector3) => boolean;
  /**
   * The question's second place in a headset, their forearm: `() => xrConsole.forearm`. It stands there where there is no
   * free place beside the thing, once they have walked away from it, and for what they began in the menu there. Left out,
   * or for somebody with no hands to see, the question stays at the thing.
   */
  arm?: () => Forearm | null | undefined;
  /** What the menu's bars cover of a flat page: `() => controls.cover()`. */
  cover?: () => { top: number; bottom: number };
  /** Keep the menu's own lines back while a purchase is up: `() => controls.holdSays()`. It returns how to let go. */
  hush?: () => () => void;
  /** Say a line about the purchase, for `tell`: `(words) => controls.say(words, undefined, { now: true, large: true })`. */
  say?: (words: string) => void;
  /**
   * On a flat screen: whether this page is in front of them, not behind the sign-in address's own. "It's yours" goes
   * after its six seconds there only. Left out, the page is in sight and has the focus.
   */
  inFront?: () => boolean;
  /** The page's sounds: "It's yours" is heard. */
  sounds?: { play(cue: "notice"): void };
  /** A buzz in that hand, or in both. */
  buzz?: (strength: number, ms: number, hand?: "left" | "right") => void;
  /** A trial of the cards themselves: they open while selling is shut, and each says that its sats are pretend. */
  pretend?: boolean;
  /** Milliseconds, for a test. */
  now?: () => number;
  measure?: Measure;
}

export interface BuyCardOver {
  /** The question straight to the forearm: the purchase was begun in the menu there. */
  wrist?: true;
  /**
   * The thing's own price sign (`createPriceSign`): away while the card says the same beside it, and back when the card
   * goes. While the question is on their arm it says so in place of the price.
   */
  sign?: { readonly object: THREE.Object3D; tells?(words: string | null): void };
}

export interface BuyCard {
  /**
   * Open it at a thing, or go on where it is open: at the same thing it stays where it stands. A question still
   * unanswered on another thing's card hears "no" first. One on the arm hears it as another thing's question comes, or as
   * they press what buys that other thing.
   */
  open(thing: BuyThing, at: THREE.Vector3, show: BuyShow, onPress: (press: BuyPress) => void, more?: BuyCardOver): boolean;
  /** What to show now. Nothing where it isn't open. */
  show(show: BuyShow): void;
  /**
   * A line about their purchase or their try, for somebody who has walked on from the card: in large letters, and never
   * kept back. `good`: heard and felt as the card's "It's yours" is. `buzz`: only felt, for "10 seconds left".
   */
  tell(words: string, how?: { good?: true; buzz?: true }): void;
  close(): void;
  /** Each frame. */
  update(): void;
  readonly showing: BuyShow["is"] | null;
  readonly panel: Panel | null;
  /** What is drawn, for a test to read. */
  readonly layout: BuyCardLayout | null;
  /** The question while it is on their arm, whether or not that arm is turned up now; else null. */
  readonly onArm: { readonly panel: Panel; readonly layout: BuyCardLayout; readonly seen: boolean } | null;
  dispose(): void;
}

/** Something about sats is under way while one of these is up: the menu's own lines wait. */
const BUY_UNDER_WAY: ReadonlySet<BuyShow["is"]> = new Set<BuyShow["is"]>(["pay", "asking", "looking", "paying", "paid", "yours", "tipped", "over"]);

/** A canvas the tallest card fits on, and its picture. */
function buyFace(): { g: BuyPen | null; texture: THREE.CanvasTexture } {
  const [cw, ch] = [BUY_CARD.width * BUY_CARD.scale, BUY_CARD.tallest * BUY_CARD.scale];
  const canvas: HTMLCanvasElement | OffscreenCanvas | null =
    typeof OffscreenCanvas === "function" ? new OffscreenCanvas(cw, ch) : typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: cw, height: ch }) : null;
  const texture = new THREE.CanvasTexture(canvas as never);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { g: (canvas?.getContext("2d") ?? null) as BuyPen | null, texture };
}

/** Paint a card on its face, which shows as much of the canvas as this one is high. */
function paintBuyFace(face: ReturnType<typeof buyFace>, layout: BuyCardLayout, waiting: (b: BuyButton) => boolean, lit: BuyPress | null): void {
  if (face.g) drawBuyCard(face.g, layout, waiting, lit);
  const share = layout.height / BUY_CARD.tallest;
  face.texture.repeat.set(1, share);
  face.texture.offset.set(0, 1 - share);
  face.texture.needsUpdate = true;
}

/** A card's buttons as its panel is told of them. */
const buyBoxes = (L: BuyCardLayout, waits: (b: BuyButton) => boolean) =>
  L.buttons.map((b) => ({ id: b.id, x: b.x / L.width, y: b.y / L.height, w: b.w / L.width, h: b.h / L.height, careful: !!b.spends, ...(b.spends && waits(b) ? { off: true } : {}) }));
const buyButtonAt = (L: BuyCardLayout, x: number, y: number) => L.buttons.find((q) => x * L.width >= q.x && x * L.width <= q.x + q.w && y * L.height >= q.y && y * L.height <= q.y + q.h);

export function createBuyCard(o: BuyCardOptions): BuyCard {
  const now = o.now ?? (() => performance.now());
  const face = buyFace();
  const { g } = face;
  const measure: Measure = o.measure ?? ((t, f) => (g ? ((g.font = f), g.measureText(t).width) : t.length * Number.parseFloat(f.split(" ")[1]!) * 0.5));
  let up: { panel: Panel; thing: BuyThing; at: THREE.Vector3; show: BuyShow; layout: BuyCardLayout; said: string; stake: string; since: number; waited: boolean; seen: boolean; beside: boolean; until: number; from: THREE.Vector3; lit: BuyPress | null; answered: boolean; bought: boolean; sign?: BuyCardOver["sign"]; onPress: (press: BuyPress) => void } | null = null;
  const waits = (b: BuyButton) => !!up && ((!!b.spends && !up.seen) || now() - up.since < (b.spends ? BUY_CARD.waits : BUY_CARD.settles));
  /** Whether the card is in front of the eyes. On a flat screen it opens on the screen. */
  const inView = (at: THREE.Object3D, within: number = BUY_CARD.view) => {
    if (o.flat()) return true;
    o.camera.updateWorldMatrix(true, false);
    const to = at.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3().setFromMatrixPosition(o.camera.matrixWorld));
    return to.angleTo(new THREE.Vector3(0, 0, -1).transformDirection(o.camera.matrixWorld)) < THREE.MathUtils.degToRad(within);
  };
  const inFront = o.inFront ?? (() => typeof document === "undefined" || (document.visibilityState !== "hidden" && (typeof document.hasFocus !== "function" || document.hasFocus())));
  const isAt = (one: { thing: BuyThing; at: THREE.Vector3 }, thing: BuyThing, at: THREE.Vector3) => one.thing.name === thing.name && one.at.distanceTo(at) < 0.01;

  // ---- the menu's lines, kept back while something about sats is up
  let letGo: (() => void) | null = null;
  const hush = () => {
    const wants = !!worn || (!!up && (up.bought || BUY_UNDER_WAY.has(up.show.is)));
    if (wants && !letGo) letGo = o.hush?.() ?? null;
    else if (!wants && letGo) {
      const go = letGo;
      letGo = null;
      go();
    }
  };

  // ---- one answer to each question, and one time for it, wherever it stands
  const put = new Map<string, { until: number; over: boolean }>();
  /** Until when it can be answered: from when it first came, also as it is shown again. */
  const untilOf = (q: BuyQuestion): number => {
    const until = now() + BUY_CARD.lasts;
    if (q.id === undefined) return until;
    const one = put.get(q.id);
    if (one) return one.until;
    put.set(q.id, { until, over: false });
    if (put.size > 40) put.delete(put.keys().next().value!);
    return until;
  };
  /** Answered, given up or run out: whatever is shown later, no yes goes out for it. */
  const settle = (show: BuyShow) => {
    const one = show.is === "pay" && show.asks.id !== undefined ? put.get(show.asks.id) : undefined;
    if (one) one.over = true;
  };
  const isOver = (show: BuyShow) => show.is === "pay" && show.asks.id !== undefined && !!put.get(show.asks.id)?.over;

  // ---- the question on their arm
  /** `since`: since when it can be read there, and null while it can't. `until`: until when it is asked at all. */
  let worn: { asks: BuyQuestion; thing: BuyThing; at: THREE.Vector3; layout: BuyCardLayout; panel: Panel; since: number | null; until: number; waited: boolean; lit: BuyPress | null; moved: number; sign?: BuyCardOver["sign"]; onPress: (press: BuyPress) => void } | null = null;
  let armFace: ReturnType<typeof buyFace> | null = null;
  const wornWaits = (b: BuyButton) => !worn || worn.since === null || now() - worn.since < (b.spends ? BUY_CARD.waits : BUY_CARD.settles);
  const paintWorn = () => {
    if (!worn || !armFace) return;
    paintBuyFace(armFace, worn.layout, (b) => !!b.spends && wornWaits(b), worn.lit);
    worn.waited = worn.layout.buttons.some((b) => b.spends && wornWaits(b));
  };
  /** Off the arm, which is the menu's again. */
  const takeOff = () => {
    const old = worn;
    if (!old) return null;
    worn = null;
    old.panel.close();
    old.sign?.tells?.(null);
    o.arm?.()?.lend(null);
    return old;
  };
  const canWear = () => !o.flat() && !!o.arm?.()?.has;
  let refusing = false;
  /**
   * A question they left for another thing: nothing was paid, and whoever asked stops asking. What its page does with the
   * card as it hears so was meant for one that is gone, and never touches the next.
   */
  const refuse = (onPress: (press: BuyPress) => void) => {
    refusing = true;
    try {
      onPress("no");
    } finally {
      refusing = false;
    }
  };
  /** Another question comes: the one on the arm is over. The same thing's goes on in the new one. */
  const leaveWorn = (thing: BuyThing, at: THREE.Vector3) => {
    const old = takeOff();
    if (old && !isAt(old, thing, at)) settle({ is: "pay", asks: old.asks }), refuse(old.onPress);
  };
  const pressWorn = (x: number, y: number) => {
    const b = worn && buyButtonAt(worn.layout, x, y);
    if (!b || wornWaits(b) || now() >= worn!.until) return;
    const { onPress, asks } = takeOff()!;
    settle({ is: "pay", asks });
    onPress(b.id);
    hush();
  };
  /** Where it lies on the forearm that is turned up, moving with it, eased, so that a shaky hand doesn't shake it; and out of sight while none is. */
  const wornFrame = () => {
    if (!worn) return;
    const spot = o.arm?.()?.at ?? null;
    const { group } = worn.panel;
    const t = now();
    const step = Math.min(1, ((t - worn.moved) / 1000) * 14);
    worn.moved = t;
    if (!spot) {
      group.visible = false;
      worn.since = null;
    } else {
      const upward = new THREE.Vector3(...spot.up);
      const half = (BUY_CARD.worn * worn.layout.height) / worn.layout.width / 2;
      const want = new THREE.Vector3(...spot.foot).addScaledVector(upward, half);
      const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...spot.right), upward, new THREE.Vector3(...spot.face)));
      group.position.lerp(want, group.visible ? step : 1);
      group.quaternion.slerp(turn, group.visible ? step : 1);
      group.visible = true;
      worn.panel.wear(o.arm!()!.side);
      if (worn.since === null && inView(group, BUY_CARD.viewWorn)) {
        worn.since = t;
        paintWorn();
      }
    }
    if (worn.waited !== worn.layout.buttons.some((b) => b.spends && wornWaits(b))) paintWorn();
  };
  /** The question away from the card and onto their arm, with what is left of its minute. */
  const toArm = (asks: BuyQuestion, until: number, onPress: (press: BuyPress) => void, thing: BuyThing, at: THREE.Vector3, sign?: BuyCardOver["sign"]) => {
    up?.panel.close();
    takeOff();
    armFace ??= buyFace();
    const layout = lay(thing, { is: "pay", asks });
    const panel = o.panels.open(
      {
        kind: "custom",
        title: "Buying",
        texture: armFace.texture,
        aspect: layout.width / layout.height,
        bare: true,
        onPress: pressWorn,
        buttons: () => (worn ? buyBoxes(worn.layout, wornWaits) : []),
        onAim(button) {
          if (!worn || worn.lit === button) return;
          worn.lit = button as BuyPress | null;
          paintWorn();
        },
      },
      { keep: false, place: { position: at.toArray() as [number, number, number], width: BUY_CARD.worn } },
    );
    panel.group.visible = false;
    worn = { asks, thing, at: at.clone(), layout, panel, since: null, until, waited: false, lit: null, moved: now(), ...(sign ? { sign } : {}), onPress };
    const arm = o.arm!()!;
    arm.lend(BUY_CARD.worn);
    paintWorn();
    sign?.tells?.(`${asks.who} asks. Look at your wrist.`);
    o.buzz?.(...BUY_CARD.calls, arm.side);
    wornFrame();
    hush();
  };

  // ---- the card at the thing
  /** What a button that buys or pays stands for: with another price or another question it waits anew. */
  const stakes = (thing: BuyThing, show: BuyShow) => JSON.stringify(show.is === "pay" ? show.asks : [thing.price, thing.term]);
  const head = () => {
    o.camera.updateWorldMatrix(true, false);
    return new THREE.Vector3().setFromMatrixPosition(o.camera.matrixWorld);
  };
  /** Never the question itself on a flat screen: a world's own "Pay" there would teach people to press one. */
  const drawn = (show: BuyShow): BuyShow => (show.is === "pay" && o.flat() ? { is: "asking", who: show.asks.who } : show);
  /** Only what spends is drawn waiting: the others' moment is over before anyone sees it. */
  const paint = () => {
    if (!up) return;
    paintBuyFace(face, up.layout, (b) => !!b.spends && waits(b), up.lit);
    up.waited = up.layout.buttons.some((b) => b.spends && waits(b));
  };
  const lay = (thing: BuyThing, show: BuyShow) => layBuyCard(buyCardSpec(thing, show, o.pretend), measure);
  const good = () => {
    o.sounds?.play("notice");
    o.buzz?.(...BUY_CARD.buzz);
  };
  const felt = (was: BuyShow["is"] | null, is: BuyShow["is"]) => {
    if (was !== is && (is === "yours" || is === "tipped")) good();
  };
  const press = (x: number, y: number) => {
    if (!up) return;
    const b = buyButtonAt(up.layout, x, y);
    // Never the click that only brought the mouse back (fps.ts), and never a second press in haste.
    if (!b || waits(b) || (b.spends && takingMouse())) return;
    // One answer to a question, here or as the no to the one on the sign-in address's own page.
    if (up.show.is === "pay" || up.show.is === "asking") {
      if (up.answered) return;
      up.answered = up.show.is === "pay" || b.id === "no";
      settle(up.show);
    }
    // Buying this one: a question for another thing, still on their arm, is given up for it.
    if ((b.spends || b.id.startsWith("sum-")) && worn && !isAt(worn, up.thing, up.at)) leaveWorn(up.thing, up.at);
    // From "Buy" on it is under way, also while the question is on its way here.
    if (b.id.startsWith("buy") || b.id.startsWith("sum-")) up.bought = true;
    const on = up.onPress;
    if (b.id === "close") up.panel.close();
    on(b.id);
  };
  // Nothing the menu says lies over a card about sats: its lines stand above the card while it is up.
  const uncover = addViewCover(() => (up && o.flat() && typeof innerWidth === "number" ? buyCardBox(o.camera, up.panel.group, up.layout.height / up.layout.width, { w: innerWidth, h: innerHeight }) : []), "card");
  const api: BuyCard = {
    open(thing, at, show, onPress, more = {}) {
      if ((!SELLING_OPEN && !o.pretend) || refusing || isOver(show)) return false;
      show = drawn(show);
      if (up && !isAt(up, thing, at)) {
        const left = up.show.is === "pay" && !up.answered ? up.onPress : null;
        if (left) settle(up.show);
        up.panel.close();
        if (left) refuse(left);
      }
      if (show.is === "pay") leaveWorn(thing, at);
      if (show.is === "pay" && more.wrist && canWear()) {
        toArm(show.asks, untilOf(show.asks), onPress, thing, at, more.sign);
        return true;
      }
      if (up) {
        up.thing = thing;
        up.onPress = onPress;
        api.show(show);
        return true;
      }
      const layout = lay(thing, show);
      const shape = layout.height / layout.width;
      // On a flat screen what they hold is drawn on the right, unless they changed hands: the card leaves it in sight.
      const free = o.free?.() ?? (o.flat() ? "left" : undefined);
      const place = buyCardPlace(o.camera, { thing: at, flat: o.flat(), shape, ...(free ? { free } : {}), ...(typeof innerHeight === "number" ? { screen: innerHeight } : {}), ...(o.cover ? { cover: o.cover() } : {}), ...(o.clear ? { clear: o.clear } : {}) });
      if (show.is === "pay" && !place.beside && canWear()) {
        toArm(show.asks, untilOf(show.asks), onPress, thing, at, more.sign);
        return true;
      }
      // Only now: a question gone to their arm leaves the sign where it is.
      const sign = more.sign?.object;
      const signWas = sign?.visible ?? true;
      if (sign) sign.visible = false;
      const panel = o.panels.open(
        {
          kind: "custom",
          title: "Buying",
          texture: face.texture,
          aspect: 1 / shape,
          bare: true,
          onPress: press,
          buttons: () => (up ? buyBoxes(up.layout, waits) : []),
          onAim(button) {
            if (!up || up.lit === button) return;
            up.lit = button as BuyPress | null;
            paint();
          },
          onClose() {
            up = null;
            if (sign) sign.visible = signWas;
          },
        },
        { keep: false, place },
      );
      up = { panel, thing, at: at.clone(), show, layout, said: JSON.stringify([thing, show]), stake: stakes(thing, show), since: now(), waited: false, seen: inView(panel.group), beside: place.beside, until: show.is === "pay" ? untilOf(show.asks) : 0, from: head(), lit: null, answered: false, bought: false, ...(more.sign ? { sign: more.sign } : {}), onPress };
      paint();
      felt(null, show.is);
      hush();
      return true;
    },
    show(show) {
      if (!up || refusing || isOver(show)) return;
      show = drawn(show);
      if (show.is === "pay") leaveWorn(up.thing, up.at);
      if (show.is === "pay" && !up.beside && canWear()) return toArm(show.asks, untilOf(show.asks), up.onPress, up.thing, up.at, up.sign);
      // The way to walk on, once there, stays while it is paying.
      if (show.is === "paying" && up.show.is === "paying" && up.show.late) show = up.show;
      const said = JSON.stringify([up.thing, show]);
      if (said === up.said) return;
      const was = up.show.is;
      const stake = stakes(up.thing, show);
      const height = up.layout.height;
      up.said = said;
      up.show = show;
      up.layout = lay(up.thing, show);
      // Another card is a new one, and its buttons wait: so is another question, and another price where it can be bought.
      // The same one with its clock gone on isn't.
      if (was !== show.is || (up.stake !== stake && up.layout.buttons.some((b) => b.spends))) {
        up.answered = up.bought = false;
        up.since = now();
        up.seen = inView(up.panel.group);
        up.until = show.is === "pay" ? untilOf(show.asks) : 0;
        up.from = head();
      }
      up.stake = stake;
      if (up.layout.height !== height) up.panel.reshape(up.layout.width / up.layout.height);
      paint();
      felt(was, show.is);
      hush();
    },
    tell(words, how = {}) {
      o.say?.(words);
      if (how.good) good();
      else if (how.buzz) o.buzz?.(...BUY_CARD.calls);
    },
    close() {
      if (refusing) return;
      takeOff();
      up?.panel.close();
      hush();
    },
    update() {
      if (worn) {
        const over = o.flat() ? "no" : now() >= worn.until ? "ran-out" : null;
        if (over) {
          const { onPress, asks } = takeOff()!;
          settle({ is: "pay", asks });
          onPress(over);
        }
        else wornFrame();
      }
      hush();
      if (!up) return;
      if (up.show.is === "pay" && !up.answered) {
        const { asks } = up.show;
        const on = up.onPress;
        if (now() >= up.until && !o.flat()) {
          settle(up.show);
          api.show({ is: "ran-out" });
          return on("ran-out");
        }
        // Out of VR before they answered: the question isn't drawn on the flat screen, so it is a no.
        if (o.flat()) return void (settle(up.show), api.close(), on("no"));
        const away = head().distanceTo(up.panel.group.getWorldPosition(new THREE.Vector3()));
        if (away > BUY_CARD.leaves && canWear()) return toArm(asks, up.until, on, up.thing, up.at, up.sign);
      }
      if (!up.seen && inView(up.panel.group)) {
        up.seen = true;
        up.since = now();
        paint();
      }
      // What says that all is well needs no press to go. Not from under a ray that is on its button, and not before they
      // are back from the sign-in address's page: its time begins as this page is in front.
      if (up.show.is === "yours" || up.show.is === "tipped") {
        if (o.flat() && !inFront()) up.since = now();
        const h = head();
        if (Math.hypot(h.x - up.from.x, h.z - up.from.z) > BUY_CARD.steps || (up.seen && !up.lit && now() - up.since >= BUY_CARD.stays)) {
          const on = up.onPress;
          up.panel.close();
          hush();
          return on("close");
        }
      }
      if (up.show.is === "paying" && !up.show.late && now() - up.since >= BUY_CARD.late) api.show({ is: "paying", late: true });
      if (up.waited && !up.layout.buttons.some((b) => b.spends && waits(b))) paint();
    },
    dispose() {
      api.close();
      uncover();
      face.texture.dispose();
      armFace?.texture.dispose();
    },
    get showing() {
      return up?.show.is ?? null;
    },
    get panel() {
      return up?.panel ?? null;
    },
    get layout() {
      return up?.layout ?? null;
    },
    get onArm() {
      return worn ? { panel: worn.panel, layout: worn.layout, seen: worn.since !== null } : null;
    },
  };
  return api;
}
