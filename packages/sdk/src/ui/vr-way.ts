/**
 * BitLogin inside VR, "the VR way" (BitLogin's docs/vr-way.md; NSWP docs/backlog/everything-in-vr.md). Where the
 * visitor chose it at the pairing, on their phone, BitLogin hands this world careful questions to draw (a payment, a
 * purchase, a file, a post, a world's list) in its own words and amounts. The kit draws them in the menu, the same
 * on a flat screen and in a headset, and sends the visitor's press back: never sooner than 0.9 s after the question
 * came up, and within a minute.
 *
 *   controls.addSection(vrWaySection());
 *   controls.add(...vrWayActions(controls, { presenting }));
 *
 * Every word of a question is BitLogin's, drawn as it came. What the visitor was told when they chose it still holds:
 * a world they let in could show them anything here.
 */
import { VR_CONFIRM, type VrConfirm, type VrPart } from "@nswp/core";
import type { Controls, UiAction, UiCard, UiSection } from "./model.js";
import { paymentIsOpen, worldSigner } from "./identity.js";
import { NOT_PAID } from "../pay-answer.js";
import { PAYMENT_FIRST } from "../refused.js";
import { vrMoney } from "../signer.js";
import { ROW_GUARD_MS, VR_ASKS_TAB } from "./row-now.js";
import { outOfVr, whenScreenGone, windowsShownInVr, type Opened, type VrAsideWhy } from "./vr-aside.js";

export { VR_ASKS_TAB } from "./row-now.js";
/** What BitLogin says where something is done only on its own page. */
export const OWN_PAGE_WORDS = "Do this on BitLogin's own page.";

/** Whether this world may draw that part of BitLogin in VR, as the visitor chose. */
export function vrHas(part: VrPart): boolean {
  return worldSigner().vr.includes(part);
}

/**
 * Open BitLogin's screen for something, from the visitor's press: drawn here where the visitor chose BitLogin inside
 * VR for that part (it comes back as a question, `vrWaySection`), and otherwise out of VR for a moment (`outOfVr`).
 */
export function vrOrAside(controls: Controls, part: VrPart, open: () => Opened, why: VrAsideWhy): Opened {
  return vrHas(part) ? open() : outOfVr(controls, open, why);
}

const satsWords = (n: number | undefined): string => `${(n ?? 0).toLocaleString("en")} ${n === 1 ? "sat" : "sats"}`;
const sizeWords = (n: number | undefined): string => {
  const v = n ?? 0;
  return v < 1024 ? `${v} bytes` : v < 1024 * 1024 ? `${Math.round(v / 1024)} KB` : `${(v / 1024 / 1024).toFixed(1)} MB`;
};

/** The question's heading: BitLogin's title where it gave one, else what is asked, with its amount. */
export function vrQuestionTitle(c: VrConfirm): string {
  if (c.title) return c.title;
  if (c.what === "allow") return `Allow ${c.siteName ?? c.site ?? "this site"}?`;
  if (c.what === "pay") return `Pay ${satsWords(c.sats)}`;
  if (c.what === "take") return `Take ${satsWords(c.sats)}`;
  if (c.what === "save") return `Save ${c.name ?? "this file"} to your files`;
  if (c.what === "pick") return "Choose a file for this world";
  if (c.what === "buy" || c.what === "have") return "Buy this";
  if (c.what === "list") return c.starting ? "Start this world's list" : "Change this world's list";
  return "Sign this";
}

/** The amounts, in one line, as BitLogin read them. */
export function vrQuestionAmounts(c: VrConfirm): string {
  const parts: string[] = [];
  if (c.what === "buy") {
    if (c.sats !== undefined) parts.push(c.total !== undefined && c.total !== c.sats ? `${satsWords(c.sats)} to pay, of ${satsWords(c.total)}` : satsWords(c.sats));
    if (c.fee) parts.push(`at most ${satsWords(c.fee)} for routing`);
    if (c.seller) parts.push(`from ${c.seller}`);
    if (c.service) parts.push(`through ${c.service}`);
    if (c.lasts) parts.push(`lasts ${Math.max(1, Math.round(c.lasts / 86400))} ${Math.round(c.lasts / 86400) === 1 ? "day" : "days"}`);
  } else if (c.what === "pay") {
    parts.push(satsWords(c.sats));
    if (c.fee !== undefined) parts.push(`at most ${satsWords(c.fee)} for routing`);
  } else if (c.what === "take") {
    parts.push(satsWords(c.sats));
    if (c.mint) parts.push(`from ${c.mint}`);
  } else if (c.what === "save") {
    if (c.size !== undefined) parts.push(sizeWords(c.size));
    if (c.private !== undefined) parts.push(c.private ? "kept private" : "public: anyone with its address can fetch it");
  } else if (c.what === "allow") {
    if (c.site) parts.push(c.site);
    if (c.family) parts.push(c.family);
    if (c.lasts) parts.push(`for ${lastsWords(c.lasts)}`);
  }
  return parts.join(" · ");
}

const lastsWords = (s: number): string => {
  const [n, unit] = s >= 86400 ? [Math.round(s / 86400), "day"] : s >= 3600 ? [Math.round(s / 3600), "hour"] : [Math.max(1, Math.round(s / 60)), "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
};

/** One row of an Allow, as drawn: BitLogin's heading where its group changes, or one thing it would allow. */
export interface VrAllowRow {
  heading: boolean;
  words: string;
  sensitive: boolean;
}

/**
 * An Allow's rows: the sensitive ones first, so that they are in sight before anything is scrolled, and the rest in
 * BitLogin's order. A heading wherever the group changes, and each line, a sensitive one marked as such in its words, so
 * every menu shows it.
 */
export function vrAllowRows(c: VrConfirm): VrAllowRow[] {
  const rows: VrAllowRow[] = [];
  let group: string | null = null;
  const all = c.allows ?? [];
  for (const l of [...all.filter((x) => x.sensitive), ...all.filter((x) => !x.sensitive)]) {
    if (l.group !== group && l.group) rows.push({ heading: true, words: l.group, sensitive: l.sensitive });
    group = l.group;
    rows.push({ heading: false, words: l.sensitive ? `Sensitive: ${l.words}` : l.words, sensitive: l.sensitive });
  }
  return rows;
}

/** The lines under it: BitLogin's warning, its words, and each part of a price. */
export function vrQuestionLines(c: VrConfirm): string[] {
  return [
    ...(c.warning ? [c.warning] : []),
    ...(c.words ?? []),
    ...(c.lines ?? []).map((l) => `${l.label ?? l.role}: ${satsWords(l.sats)}${l.paid ? ", paid already" : ""}`),
  ];
}

/** The press that says yes, in words that say what it does. */
export function vrYesWords(c: VrConfirm): string {
  if (c.what === "allow") return "Allow";
  if (c.what === "pay") return `Pay ${satsWords(c.sats)}`;
  if (c.what === "take") return `Take ${satsWords(c.sats)}`;
  if (c.what === "save") return "Save it";
  if (c.what === "buy") return c.sats ? `Buy for ${satsWords(c.sats)}` : "Get it";
  if (c.what === "have") return "Show it to this world";
  if (c.what === "list") return c.starting ? "Start the list" : "Change the list";
  return "Sign it";
}

/** And the one that says no. */
export const vrNoWords = (c: VrConfirm): string => (c.what === "pay" || c.what === "buy" ? "Don't pay" : c.what === "allow" ? "Not now" : "No");

/** The account an Allow is answered as, by its number: the one BitLogin chose first, until the visitor presses another. */
let allowAs: { confirm: string; n: number } | null = null;
const allowingAs = (c: VrConfirm): number | undefined => (allowAs?.confirm === c.confirm ? allowAs.n : c.chosen);

/**
 * An account's picture, decoded here from what BitLogin sent (never fetched), and drawn only where it is within
 * `VR_CONFIRM.picturePx` on a side. Undefined while it decodes, null where it is not drawn.
 */
const faces = new Map<string, HTMLImageElement | null>();
const decoding = new Set<string>();
function vrFace(picture: string | undefined, decoded?: () => void): HTMLImageElement | null | undefined {
  if (!picture || typeof Image === "undefined") return null;
  if (faces.has(picture)) return faces.get(picture);
  if (decoding.has(picture)) return undefined;
  if (faces.size > 24) faces.clear();
  decoding.add(picture);
  const img = new Image();
  const done = (ok: boolean) => {
    decoding.delete(picture);
    faces.set(picture, ok && img.naturalWidth > 0 && img.naturalWidth <= VR_CONFIRM.picturePx && img.naturalHeight <= VR_CONFIRM.picturePx ? img : null);
    decoded?.();
  };
  img.onload = () => done(true);
  img.onerror = () => done(false);
  img.src = picture;
  return undefined;
}

/** Which way out of VR a question's part would take, where BitLogin says it is done on its own page. */
const vrAsideFor = (what: VrConfirm["what"] | null): VrAsideWhy => (what === "pay" || what === "take" ? "wallet" : what === "save" || what === "pick" ? "files" : what === "buy" || what === "have" ? "buy" : "allow");

/**
 * What stands in the question's place once it was answered (docs/controls-kit.md, "A row that waits"): it is being done,
 * it is done, it failed, nobody knows, or BitLogin's own words for not doing it (`said`).
 */
interface VrStands {
  c: VrConfirm;
  is: "working" | "done" | "failed" | "unknown" | "said";
  words: string;
  at: number;
  /** Press what they pressed once more, where that is known. */
  again: (() => void) | null;
}
let vrStands: VrStands | null = null;
/** The question drawn last, until its place is given back (`leave`): a menu's tab is there as long as it is on it. */
let vrAsked: (VrConfirm & { shown: number }) | null = null;
/** When the question last came into sight: a press sooner than 0.9 s after that isn't taken. */
let vrSeenAt = 0;
/** So many of the plain lines of an Allow are in sight at first. */
const VR_PLAIN_LINES = 2;
/** A done one goes by itself after this long; a payment's a little later. */
const VR_DONE_MS = [2000, 3000] as const;
/** Anything but money that BitLogin says nothing of for this long after the yes has failed; it still counts if it comes. */
const VR_SILENT_MS = 20_000;
const VR_DOING: Record<VrConfirm["what"], [doing: string, done: string, not: string]> = {
  allow: ["Allowing…", "Allowed", "Nothing was allowed."],
  pay: ["Paying…", "Paid", ""],
  buy: ["Paying…", "Paid", ""],
  take: ["Taking it…", "Taken", ""],
  save: ["Saving…", "Saved", "Nothing was saved."],
  pick: ["Fetching it…", "Chosen", "Nothing was given to this world."],
  have: ["Showing it…", "Shown", "Nothing was shown."],
  list: ["Changing it…", "Changed", "Nothing was changed."],
  sign: ["Signing…", "Signed", "Nothing was signed."],
} as Record<VrConfirm["what"], [string, string, string]>;

/** The card in the question's place. `told`: what the row they pressed says of the same thing. */
function vrStandsCard(s: VrStands, told: { is: string; words: string; small: string; at: number } | null): UiCard {
  const { c } = s;
  const [doing, done, not] = VR_DOING[c.what] ?? VR_DOING.sign;
  const money = vrMoney(c);
  const about = told?.small || (money ? satsWords(c.sats) : "");
  const card = (title: string, sub: string, text = ""): UiCard => ({ title, tag: "BitLogin", proven: false, sub, copy: "", text, picture: "", color: "", now: [], sign: s.is === "said" ? "failed" : s.is, acts: ["bitlogin-asks-close", "bitlogin-asks-again"] });
  if (s.is === "working") return card(doing, about);
  if (s.is === "done") return card(done, told?.is === "done" && told.at >= s.at ? told.words : about);
  if (s.is === "said") return card("BitLogin's answer", "", s.words);
  if (s.is === "failed") return card("That didn't work", "", s.words || `BitLogin didn't answer. ${not}`);
  return card("We don't know yet", about, money ? `Your ${satsWords(c.sats)} may have gone. Look before you try again.` : "It may have been saved. Look in your files before you try again.");
}

/**
 * The tab BitLogin's question is drawn in: its heading and amounts on a card, with the two presses. For an Allow the
 * card is the account it would be allowed as: its picture where BitLogin sent one that fits, else its colour.
 * `redraw` is called when such a picture has been decoded.
 */
export const vrWaySection = (redraw?: () => void, told?: () => ReturnType<NonNullable<Controls["rowsNow"]>["told"]>): UiSection => ({
  id: VR_ASKS_TAB,
  label: "BitLogin asks",
  icon: "key",
  card: (): UiCard | null => {
    const up = worldSigner().confirming;
    if (!up && vrStands) return vrStandsCard(vrStands, told?.() ?? null);
    const c = up ?? vrAsked;
    if (!c) return null;
    const as = c.what === "allow" ? c.accounts?.find((a) => a.n === allowingAs(c)) : undefined;
    const face = as ? vrFace(as.picture, redraw) : null;
    return {
      title: vrQuestionTitle(c),
      tag: "BitLogin asks",
      proven: false,
      sub: vrQuestionAmounts(c),
      copy: "",
      text: as ? `As ${as.name}${as.short && as.short !== as.name ? ` · ${as.short}` : ""}` : "",
      picture: "",
      ...(face ? { face } : {}),
      color: as?.color ?? "#f2a33a",
      now: [],
      ...(as ? {} : { sign: "ask" as const }),
      acts: ["bitlogin-asks-no", "bitlogin-asks-yes"],
    };
  },
  note: () => {
    const signer = worldSigner();
    const what = signer.confirming?.what ?? vrStands?.c.what;
    if (!what) return "";
    // An Allow asked in VR because BitLogin lets every world ask one so, where the visitor never chose the VR way.
    if (what === "allow" && !signer.vr.length) return "In BitLogin's own words, asked inside VR, where BitLogin's own page can't be seen: a world could show you anything here.";
    return "In BitLogin's own words. You chose to answer BitLogin inside VR in this world: a world you let in could show you anything here.";
  },
});

/**
 * The presses: yes and no on a question, a row for each of its lines and each file of a pick, "Use BitLogin inside
 * VR: on" (which turns it off). Signing in from a phone, and a guest made an account, are the You tab's own rows, in every
 * mode (ui/identity.ts; docs/backlog/you-menu-overhaul.md).
 */
export function vrWayActions(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction[] {
  const signer = worldSigner();
  let shown: string | null = null;
  let rows: string[] = [];
  let lastWhat: VrConfirm["what"] | null = null;
  let ownPageUntil = 0;
  const up = () => signer.confirming;
  const moment = () => controls.say("A moment: press again.");
  /** The rest of what an Allow would allow is in sight. */
  let moreOpen = false;
  /** What they pressed that this came of. */
  let again: (() => void) | null = null;
  const redraw = () => controls.signal("signer");
  /** Whether what stands there now, a question or what came of it, takes a press. */
  const takes = (): boolean => Date.now() - Math.max(vrSeenAt, up()?.shown ?? 0, vrStands?.at ?? 0) >= ROW_GUARD_MS;
  /** Drawn again as its buttons begin to count. */
  const drawnReady = () => void setTimeout(redraw, ROW_GUARD_MS + 20);
  const stand = (is: VrStands["is"], c: VrConfirm, words = ""): void => {
    const mine: VrStands = { c, is, words, at: Date.now(), again };
    vrStands = mine;
    redraw();
    if (is !== "done") drawnReady();
    if (is === "done") setTimeout(() => vrStands === mine && leave(), VR_DONE_MS[vrMoney(c) ? 1 : 0]);
    if (is === "working" && !vrMoney(c) && c.what !== "save") setTimeout(() => vrStands === mine && stand("failed", c), VR_SILENT_MS);
  };
  /** Back to where they were: the tab and the row they pressed, or no menu where there was none. */
  const leave = (): void => {
    controls.signal(`away:${VR_ASKS_TAB}`);
    vrStands = vrAsked = null;
    redraw();
  };
  /** Their yes, at once in sight as it is pressed, with BitLogin's answer to come. */
  const yes = (file?: string): void => {
    const c = up();
    if (!c || !takes()) return moment();
    // Where the signer never says how it ended, the question goes as it is answered.
    if (signer.onAnswered) stand("working", c);
    if (signer.confirm(true, file, c.what === "allow" ? allowingAs(c) : undefined)) return signer.onAnswered ? undefined : leave();
    vrStands = null;
    redraw();
    moment();
  };
  const no = (): void => {
    const c = up();
    if (!c) return;
    const allowing = c.what === "allow";
    signer.confirm(false, undefined, allowing ? allowingAs(c) : undefined);
    // Of a payment the row they pressed says so.
    if (!vrMoney(c)) controls.say(allowing ? "Nothing was allowed." : "Nothing was done.");
    else if (!again) controls.say(NOT_PAID);
    leave();
  };
  signer.onAnswered?.((how) => {
    const s = vrStands;
    // Put away meanwhile, or another question is up: the row they pressed says how it ended.
    if (!s || s.c.confirm !== how.confirm || up()) return;
    if (how.is === "done") return stand("done", s.c);
    if (how.is === "unheard") return stand(vrMoney(s.c) || s.c.what === "save" ? "unknown" : "failed", s.c);
    // What it does only on its own page is a row of the You tab (below).
    if (how.words === OWN_PAGE_WORDS) return leave();
    if (vrMoney(s.c) || how.words) return stand("said", s.c, how.words || NOT_PAID);
    stand("failed", s.c, `BitLogin said no. ${(VR_DOING[s.c.what] ?? VR_DOING.sign)[2]}`);
  });
  controls.onSignal((name) => {
    // In sight again, such as at a wrist that was turned up for it: its moment begins again.
    if (name === "menuOpen" && up()) {
      vrSeenAt = Date.now();
      redraw();
      drawnReady();
    }
    if (name !== `closed:${VR_ASKS_TAB}`) return;
    // The menu closed on a question is a no. Once they have said yes, it only puts away what stands there.
    if (up()) no();
    else if (vrStands) leave();
  });
  // What the row they pressed would say is said by the card in its place.
  controls.rowsNow?.seenBy(() => !!vrStands);
  /** The rows that change with each question: its lines, and a pick's files. */
  const lay = (): void => {
    const c = up();
    const now = c ? c.confirm : null;
    if (now === shown) return;
    shown = now;
    for (const id of rows) controls.remove(id);
    rows = [];
    if (!c) {
      // It went with no press on it: its minute was over, or it was asked no more.
      if (vrAsked && !vrStands) {
        if (!vrMoney(vrAsked) && Date.now() - vrAsked.shown >= VR_CONFIRM.withinMs - 1000) controls.say(`BitLogin stopped asking. ${(VR_DOING[vrAsked.what] ?? VR_DOING.sign)[2]}`);
        leave();
      }
      return;
    }
    vrAsked = c;
    vrStands = null;
    moreOpen = false;
    vrSeenAt = Date.now();
    again = controls.rowsNow?.again() ?? null;
    drawnReady();
    lastWhat = c.what;
    const lines = c.what === "allow" ? [] : vrQuestionLines(c);
    lines.forEach((words, i) => {
      const id = `bitlogin-asks-line-${i}`;
      rows.push(id);
      controls.add({ id, section: VR_ASKS_TAB, kind: "line", label: words, act: () => {} });
    });
    if (c.what === "allow") {
      allowAs = null;
      // Which account: a row for each where there is a choice, the one it would be allowed as on.
      const accounts = c.accounts ?? [];
      if (accounts.length > 1) {
        accounts.forEach((a, i) => {
          const id = `bitlogin-asks-as-${i}`;
          rows.push(id);
          controls.add({
            id,
            section: VR_ASKS_TAB,
            icon: "you",
            label: `As ${a.name}${a.short && a.short !== a.name ? ` · ${a.short}` : ""}`,
            on: () => (up() ? allowingAs(up()!) === a.n : false),
            act: () => {
              const now = up();
              if (now?.confirm !== c.confirm) return;
              allowAs = { confirm: c.confirm, n: a.n };
              controls.signal("signer");
            },
          });
        });
      }
      const all = vrAllowRows(c);
      const plain = all.filter((r) => !r.heading && !r.sensitive);
      // A long list is shown in part, with the rest a press away. What is sensitive is always in sight, and said to be.
      // Its headings come with the rest: in a headset's menu five lines are in sight, and "More info" is to be one of them.
      const folded = new Set<VrAllowRow>(plain.length > VR_PLAIN_LINES + 1 ? [...all.filter((r) => r.heading), ...plain.slice(VR_PLAIN_LINES)] : []);
      const allow = [...(c.warning ? [{ heading: false, words: c.warning, sensitive: true }] : []), ...all, ...(c.more ? [{ heading: false, words: c.more, sensitive: false }] : [])];
      allow.forEach((r, i) => {
        const id = `bitlogin-asks-allow-${i}`;
        rows.push(id);
        controls.add({ id, section: VR_ASKS_TAB, kind: "line", icon: r.heading ? "list" : r.sensitive ? "key" : "check", ...(r.sensitive ? { tone: "warn" as const } : {}), label: r.words, ...(folded.has(r) ? { hidden: () => !moreOpen } : {}), act: () => {} });
      });
      if (folded.size) {
        rows.push("bitlogin-asks-more");
        controls.add({
          id: "bitlogin-asks-more",
          section: VR_ASKS_TAB,
          icon: "list",
          label: () => (moreOpen ? "Less" : "More info"),
          detail: () => (moreOpen ? "" : `And ${plain.length - VR_PLAIN_LINES} more it could do`),
          act: () => {
            moreOpen = !moreOpen;
            redraw();
          },
        });
      }
    }
    (c.files ?? []).forEach((file, i) => {
      const id = `bitlogin-asks-file-${i}`;
      rows.push(id);
      controls.add({
        id,
        section: VR_ASKS_TAB,
        icon: "list",
        label: `${file.name} · ${sizeWords(file.size)}${file.folder ? ` · ${file.folder}` : ""}${file.private ? "" : " · public"}`,
        // A press sooner than 0.9 s after the question came up isn't taken: it may have been meant for what was there.
        waits: () => !takes(),
        act: () => yes(file.id),
      });
    });
    controls.signal(`show:${VR_ASKS_TAB}`);
  };
  signer.onChange(() => {
    lay();
    controls.signal("signer");
  });
  signer.onRefusedWords((words) => {
    controls.say(words);
    // The payment to finish first is drawn here: its question comes back up, with its own two presses.
    if (words === PAYMENT_FIRST && up()) controls.signal(`show:${VR_ASKS_TAB}`);
    if (words === OWN_PAGE_WORDS) {
      ownPageUntil = Date.now() + VR_CONFIRM.withinMs;
      controls.signal("signer");
    }
  });
  return [
    // Both there from the first, each in its own place, so that neither answer moves: one coming in later would stand where the
    // other had been, under a press meant for that. The yes isn't taken sooner than 0.9 s after the question came up.
    {
      id: "bitlogin-asks-no",
      section: VR_ASKS_TAB,
      icon: "close",
      label: () => {
        const c = up();
        return c ? vrNoWords(c) : "";
      },
      hidden: () => !up(),
      act: no,
    },
    {
      id: "bitlogin-asks-yes",
      section: VR_ASKS_TAB,
      // Allow and Not now are drawn alike: neither is the one to press.
      get tone() {
        return up()?.what === "allow" ? ("normal" as const) : ("primary" as const);
      },
      icon: "check",
      label: () => {
        const c = up();
        return c ? vrYesWords(c) : "";
      },
      hidden: () => !up() || up()!.what === "pick",
      waits: () => !takes(),
      act: () => yes(),
    },
    {
      id: "bitlogin-asks-close",
      section: VR_ASKS_TAB,
      icon: "close",
      label: "Close",
      hidden: () => !!up() || !vrStands || vrStands.is === "done",
      waits: () => !takes(),
      act: () => (takes() ? leave() : moment()),
    },
    {
      id: "bitlogin-asks-again",
      section: VR_ASKS_TAB,
      tone: "primary",
      icon: () => (vrStands?.is === "unknown" ? "receipt" : "forward"),
      label: () => (vrStands?.is === "unknown" ? "Look again" : "Try again"),
      // Never to pay once more: only to look. And only where what they pressed is known.
      hidden: () => !!up() || !vrStands || !(vrStands.is === "unknown" ? vrMoney(vrStands.c) : vrStands.is === "failed" && vrStands.again),
      waits: () => !takes(),
      act: () => {
        if (!takes() || !vrStands) return moment();
        const { is, again: press } = vrStands;
        leave();
        if (is === "unknown") controls.rowsNow?.lookAgain();
        else press?.();
      },
    },
    {
      id: "bitlogin-own-page",
      section: "you",
      icon: "key",
      label: () => `Open ${signer.host ?? "BitLogin"}'s own page`,
      short: "BitLogin",
      // For a minute after BitLogin said that is where it is done.
      hidden: () => Date.now() > ownPageUntil,
      act: () => {
        if (paymentIsOpen(signer)) return;
        ownPageUntil = 0;
        outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(signer.panel) }), vrAsideFor(lastWhat));
      },
    },
    {
      id: "vr-way",
      section: "you",
      icon: "vr",
      label: "Use BitLogin inside VR: on",
      short: "In VR",
      on: () => signer.vr.length > 0,
      hidden: () => signer.vr.length === 0,
      act: () => {
        signer.vrOff();
        controls.say(`BitLogin inside VR is off for this world: what it asks is on its own page again. Turning it back on is done on your phone, at a pairing.`);
      },
    },
  ];
}
