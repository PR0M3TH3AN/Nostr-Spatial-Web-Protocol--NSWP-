/**
 * A world shown inside its visitor's client (protocol/02-doors.md, "A client that keeps the screen").
 *
 * A client can keep one page on the screen and show each world in a frame inside it, so a filled screen isn't
 * given up at every door. The world in the frame is then not given the screen to fill (a frame that filled it
 * would take the client's with it when it left): the client holds it. So the world asks the client, in a few
 * words passed between the two pages, and the visitor's own control for it works as it does anywhere.
 *
 * What is said, and all that is said:
 *
 * - the world, as it loads: `{ nswp: "here", at }`, where `at` is its own path. So the client knows the place in
 *   its frame came up (and can go to it the ordinary way if it didn't), and where to come back to.
 * - the client, in answer and whenever it changes: `{ nswp: "screen", holds: true, filled }`, with `mouse: "free"`
 *   for as long as a window of the client's own lies over the world (mouse-free.ts).
 * - the world, at the visitor's press: `{ nswp: "screen", fill }`. A browser fills a screen only on a press, and a
 *   press in a frame counts for the page that holds it.
 *
 * And, where the client can show the sign-in address's own panel over the world, so that signing in doesn't take a
 * window either (which would give up the screen):
 *
 * - the client says so in the same answer: `signIn`, the sign-in address the panel is for.
 * - the world, at the visitor's press: `{ nswp: "sign-in", mode, menu? }`. `mode` is what the panel is for ("ask":
 *   let this world sign; "switch": another account; "account": the account's own pages; "files": their own
 *   files; "wallet": their own wallet; "library": what they have bought). `menu` is where the
 *   world's menu is on the screen, so the panel can be drawn in its place.
 * - the client, as the panel comes and goes: `{ nswp: "sign-in", open }`, with `failed` if it never came up, and
 *   `allowed` as it goes if the sign-in address said the visitor allowed this world.
 *
 * The panel is the sign-in address's page, drawn by the client above the world: this page can't see into it or
 * touch it. Whether the visitor said yes is learned from the world's own signer, as it always was.
 *
 * And the world's colours, so a client that draws its own bar over the world draws it in them (`sayWorldLook`):
 *
 * - the world, after its `here` and again whenever they change: `{ nswp: "look", accent, ink, glass, warn }`, the
 *   colours the world asks of the kit (`UiTheme`'s four), each six-digit hex. The world's own ask, never the
 *   visitor's choice of colours.
 *
 * And as the world leaves, so a client can keep the crossing on the screen until the next place is there (`sayLeaving`):
 *
 * - the world, just before it changes its address by one of the kit's ways out: `{ nswp: "leaving", going: true }`; and
 *   `going: false` if the visitor is still here after all. Never where to.
 *
 * Nothing about the visitor is in any of it. Words are taken only from the page directly above this one, which a
 * world's own rules have already said may frame it (`frame-ancestors`).
 */
import type { MenuLogPart, MenuMicAnswer, UiSpec } from "@nswp/core";

/** Whether this page is inside another. */
export const framed = (): boolean => {
  try {
    return typeof window !== "undefined" && window.parent !== window;
  } catch {
    return false;
  }
};

/**
 * The words for a row that reads what the visitor copied, when the browser refused the read. `copy` says what to
 * copy ("Copy an item's address").
 *
 * A world shown inside another site's page is not let read it whatever the visitor presses or allows: the page
 * above doesn't hand that down, and must not (docs/plans/the-clients-menu-presses.md). So there the words say why,
 * and what does work, where "allow this site" would send them looking for a switch that isn't there.
 */
export const copiedRefused = (copy: string, inFrame: boolean = framed()): string =>
  inFrame
    ? `What you copied can't be read in a world shown inside another page. Open this world by its own address, ${copy.charAt(0).toLowerCase()}${copy.slice(1)}, and press again.`
    : `What you copied couldn't be read here. ${copy}, allow this site to read what you copy, and press again.`;

/**
 * Whether this page may ask the browser to share the visitor's screen: true or false where the browser says, null
 * where it doesn't say. A page in another site's frame may only where that frame hands it down
 * (`display-capture`), and a client's frame does not and must not: the browser's own "choose what to share" names
 * the page above, not the world asking, and comes up with no press at all
 * (docs/plans/the-clients-menu-handed-over.md). Outside a frame it always may.
 */
export const mayShareScreen = (inFrame: boolean = framed()): boolean | null => {
  if (!inFrame) return true;
  try {
    const policy = (document as unknown as { permissionsPolicy?: { allowsFeature?(name: string): boolean }; featurePolicy?: { allowsFeature?(name: string): boolean } });
    const says = policy.permissionsPolicy?.allowsFeature ?? policy.featurePolicy?.allowsFeature;
    return typeof says === "function" ? says.call(policy.permissionsPolicy ?? policy.featurePolicy, "display-capture") === true : null;
  } catch {
    return null;
  }
};

/** The origin of the page above, as the browser gave it with its last word: "" before any. */
let parentOrigin = "";

/**
 * How long a world waits for its client's first word before going on without it, in milliseconds: a client answers
 * a world's `here` at once, so this is the longest a busy machine takes to carry it. What waits is only what the word
 * decides (the microphone's carry, the look): the world draws and the visitor moves meanwhile, and a word that comes
 * later still counts where it can.
 */
export const CLIENT_WORD_MS = 1500;
/** What a client's first `has` says of how the visitor is seen: `said` false where it said nothing of it. */
export interface ClientLookWord {
  said: boolean;
  look: string | null;
  avatar: string | null;
}
/** The client's first `has`, once heard: its word about the room and the look, and the origin it came from. */
let firstHas: { room: { joined: true; mic: true } | null; look: ClientLookWord; origin: string } | null = null;
const hasWatchers = new Set<() => void>();
const hasWaiters = new Set<() => void>();

/**
 * Told by the page's menu (menu-above.ts) that the client said it has the menu, with its word about the room. Only the
 * first is kept, with the page above's origin as the browser gave it: a client says its own record once, as it brings
 * a visitor in.
 */
export function heardClientHas(room: { joined: true; mic: true } | null | undefined, origin: string = parentOrigin, seen: { look?: string | null; avatar?: string | null } = {}): void {
  if (firstHas) return;
  // The look is said only where the client said it (an older client says nothing, and nothing changes); its note goes
  // with it, and is cleared with it.
  const said = seen.look !== undefined;
  const look: ClientLookWord = { said, look: said ? (seen.look ?? null) : null, avatar: said && seen.look !== null ? (seen.avatar ?? null) : null };
  firstHas = { room: room?.joined === true && room.mic === true ? { joined: true, mic: true } : null, look, origin };
  for (const fn of [...hasWaiters]) fn();
  for (const fn of [...hasWatchers]) fn();
}

/**
 * Be told once the client's first word has come (or at once, if it has), with what it said of the look and the origin
 * it came from: a world takes it only from a client it believes (index.ts, `clientBelieved`). Returns how to stop.
 */
export function onClientHas(fn: (look: ClientLookWord, origin: string) => void): () => void {
  if (firstHas) {
    fn(firstHas.look, firstHas.origin);
    return () => {};
  }
  const once = () => {
    hasWatchers.delete(once);
    if (firstHas) fn(firstHas.look, firstHas.origin);
  };
  hasWatchers.add(once);
  return () => void hasWatchers.delete(once);
}

/**
 * The client's word about the room this visitor came from: `{ joined, mic }` where the page above said, in its first
 * word, that their microphone was on there, and `named` takes its origin (a world believes it only from a client it
 * names or on its own site: index.ts, `clientBelieved`; never from an arrival, which a link writes). Null where it said nothing, isn't
 * named, or hasn't spoken within `waitMs`. Null at once outside a frame.
 */
export function clientRoomWord(named: (origin: string) => boolean, waitMs: number = CLIENT_WORD_MS): Promise<{ joined: true; mic: true } | null> {
  const answer = () => (firstHas?.room && firstHas.origin && firstHas.origin !== "null" && named(firstHas.origin) ? firstHas.room : null);
  if (firstHas || !framed()) return Promise.resolve(answer());
  return new Promise((ok) => {
    const done = () => {
      clearTimeout(late);
      hasWaiters.delete(done);
      ok(answer());
    };
    const late = setTimeout(done, waitMs);
    hasWaiters.add(done);
  });
}

/** Whether a client above has said it has the menu (its first `has`): the page that may lend this one the microphone. */
export const clientSpokeMenu = (): boolean => firstHas !== null;

/**
 * Whether this page may use the microphone, as the browser says (the frame's `allow` and the site's own rules): true or
 * false where the browser says (Chrome, and so the Quest's browser), null where it has no way to say.
 */
export function micLentHere(): boolean | null {
  try {
    const doc = globalThis.document as unknown as { featurePolicy?: { allowsFeature(f: string): boolean }; permissionsPolicy?: { allowsFeature(f: string): boolean } } | undefined;
    const policy = doc?.permissionsPolicy ?? doc?.featurePolicy;
    return policy ? policy.allowsFeature("microphone") === true : null;
  } catch {
    return null;
  }
}

let micAnswer: ((answer: MenuMicAnswer) => void) | null = null;
/**
 * Ask the client above for the microphone (`mic: "wanted"`), at the visitor's press of this page's microphone row, where
 * the frame may not have it (protocol/02-doors.md, "The client has the menu"). Resolves with the client's answer, or null
 * where none came within `waitMs` or there is no frame. Whether the visitor pressed, the client tells for itself.
 */
export function askClientForMic(waitMs: number = CLIENT_WORD_MS): Promise<MenuMicAnswer | null> {
  if (!framed()) return Promise.resolve(null);
  micAnswer?.("no");
  return new Promise((ok) => {
    const late = setTimeout(() => {
      micAnswer = null;
      ok(null);
    }, waitMs);
    micAnswer = (answer) => {
      clearTimeout(late);
      micAnswer = null;
      ok(answer);
    };
    sayToClient({ mic: "wanted" });
  });
}
/** Told by the page's menu (menu-above.ts) that the client answered. Only an answer that was asked for is taken. */
export function heardClientMic(answer: MenuMicAnswer): void {
  micAnswer?.(answer);
}

let logAnswer: ((said: { parts: MenuLogPart[]; origin: string } | null) => void) | null = null;
const logClears = new Set<(origin: string) => void>();
/**
 * Ask the client above for its part of the fault log (`log: "wanted"`), where this page draws the menu for both: a
 * headset (protocol/02-doors.md, "The fault log"). Resolves with what it said, unchecked, and its origin as the browser
 * gave it; null where it said nothing within `waitMs`, or no client has the menu.
 */
export function askClientForLog(waitMs: number = CLIENT_WORD_MS): Promise<{ parts: MenuLogPart[]; origin: string } | null> {
  if (!framed() || !clientSpokeMenu()) return Promise.resolve(null);
  logAnswer?.(null);
  return new Promise((ok) => {
    const done = (said: { parts: MenuLogPart[]; origin: string } | null) => {
      clearTimeout(late);
      logAnswer = null;
      ok(said);
    };
    const late = setTimeout(() => done(null), waitMs);
    logAnswer = done;
    sayToClient({ log: "wanted" });
  });
}
/** Told by the page's menu (menu-above.ts) of the client's word on the fault log. An answer is taken only where asked for. */
export function heardClientLog(log: "clear" | MenuLogPart[]): void {
  if (log === "clear") for (const fn of [...logClears]) fn(parentOrigin);
  else logAnswer?.({ parts: log, origin: parentOrigin });
}
/** Be told that the visitor cleared the fault log in their client's menu, and by whom. Returns how to stop. */
export function onClientLogClear(fn: (origin: string) => void): () => void {
  logClears.add(fn);
  return () => void logClears.delete(fn);
}

/** For tests: forget the client's first word and its origin. */
export function forgetClientWord(): void {
  micAnswer = null;
  logAnswer = null;
  firstHas = null;
  parentOrigin = "";
  hasWatchers.clear();
}

/** The address of the page this one is shown inside, where the browser says; "" where it doesn't, or outside a frame. */
export const framedBy = (): string => {
  try {
    const above = framed() ? (location as unknown as { ancestorOrigins?: ArrayLike<string> }).ancestorOrigins?.[0] : undefined;
    return above ? new URL(above).host : "";
  } catch {
    return "";
  }
};

/**
 * What a world says where it can't share the visitor's screen because of the page it is shown inside: two lines,
 * each short enough for a row. The page above is named by its address where that is known and fits.
 */
export const screenNotHere = (by: string = framedBy()): [string, string] => {
  const named = `Sharing your screen isn't available in a world shown inside ${by}.`;
  return [by && named.length <= 120 ? named : "Sharing your screen isn't available in a world shown inside another page.", "Open this world by its own address."];
};

let holds = false;
let filled = false;
/** The page above has said anything of the screen yet. */
let screenSpoken = false;
/** When this page began to listen to the page above, by its own clock, or null before it has. */
let metAt: number | null = null;
/** The version of the menu's words this page speaks, said in its `here` (protocol/02-doors.md, "The client has the menu"), or 0. */
let menuSpoken = 0;
/** When this page said `here`, by its own clock, or null before it has. */
let saidHereAt: number | null = null;
/** The menu's words from the page above, for the world's end of the menu's port (menu-above.ts). */
let menuHearer: ((word: unknown) => void) | null = null;
/** Those that came before anything listened: a client answers a `here` at once, and a world is still starting. */
let menuUnheard: unknown[] = [];
/** Told as the page above asks whether this page is still there: it has forgotten all this page described. */
let askHearer: (() => void) | null = null;
/** This page has answered that question: a page loads once, so it is asked for once. */
let answeredAsk = false;
let met = false;
const watchers = new Set<() => void>();
/** Whether the page above asked, in its last word about the screen, for the mouse to be left free (mouse-free.ts). */
let mouseWord = false;
const mouseWatchers = new Set<() => void>();
/** The sign-in address the client shows a panel for, by its origin, or null. */
let signInAt: string | null = null;
let panelOpen = false;
/** The panel was asked for and never came up: on this page signing in takes a window from now on. */
let panelFailed = false;
const panelWatchers = new Set<(open: boolean, failed: boolean, allowed: boolean) => void>();

/** What a panel can be asked for. */
export type ClientPanelMode = "ask" | "switch" | "account" | "files" | "wallet" | "library" | "secure";
/** Where the world's menu is on the screen, in CSS pixels: its left edge, its width, and how far its foot is from the bottom. */
export interface MenuPlace {
  left: number;
  width: number;
  bottom: number;
}
let menuPlace: (() => MenuPlace | null) | null = null;
/** For the menu: say where it is, when asked, so a panel can be drawn in its place. */
export function setMenuPlace(fn: (() => MenuPlace | null) | null): void {
  menuPlace = fn;
}

/** Whether the page above this one has said it holds the screen. False for a world opened as a page of its own. */
export const clientHoldsScreen = (): boolean => holds;
/** How long a framed page waits for the page above to say anything of the screen before taking it to say nothing. */
export const SCREEN_WAIT_MS = 2000;
/**
 * Whether the page above has had its say about the screen: it has spoken, or it has stayed silent for
 * `SCREEN_WAIT_MS` since this page began to listen (a page above that isn't a client). False before, and for a world
 * opened as a page of its own (there is no page above).
 */
export const clientScreenSettled = (): boolean => screenSpoken || (metAt !== null && screenClock() - metAt >= SCREEN_WAIT_MS);
const screenClock = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());
/** Whether it has the screen filled just now. */
export const clientScreenFilled = (): boolean => holds && filled;
/** Be told when either changes. */
export function onClientScreen(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** What the page above last said of the mouse, and who it is: read through mouse-free.ts, which asks if it is believed. */
export const clientMouse = (): { free: boolean; origin: string } => ({ free: mouseWord, origin: parentOrigin });
/** Be told when that word changes. */
export function onClientMouseWord(fn: () => void): () => void {
  mouseWatchers.add(fn);
  return () => void mouseWatchers.delete(fn);
}

const say = (words: Record<string, unknown>): void => {
  try {
    // To whoever is above: there is nothing in these words that matters who reads them.
    window.parent.postMessage({ nswp: words.nswp, ...words }, "*");
  } catch {
    /* nobody to tell */
  }
};

/**
 * Say, before this page's `here` goes, that it speaks the menu's words: once a client above says it has the menu,
 * this page draws no console of its own. Only the world's end of the menu's port calls it (menu-above.ts), as that
 * file is loaded: a page that said so and then drew its own console would leave the visitor with two.
 */
export function speakMenu(version: number): void {
  if (saidHereAt === null) menuSpoken = version;
}
/** How long ago this page said `here`, in milliseconds, or null if it hasn't (it isn't in a frame). */
export const sinceHere = (): number | null => (saidHereAt === null ? null : performance.now() - saidHereAt);
/**
 * Hear the menu's words from the page above, as they were sent: whoever listens reads them (`readMenuWordDown`).
 * One listener, the world's end of the port. It is given at once whatever came before it listened.
 */
export function hearClientMenu(fn: ((word: unknown) => void) | null): void {
  menuHearer = fn;
  if (!fn) return;
  const waiting = menuUnheard;
  menuUnheard = [];
  for (const word of waiting) fn(word);
}
/** Be told, after this page's `here` has gone again, that the page above asked for it: one listener, as above. */
export function hearClientAsk(fn: (() => void) | null): void {
  askHearer = fn;
}
/** Say one of the menu's words to the page above. Nothing about the visitor is ever in one. */
export function sayToClient(word: Record<string, unknown>): void {
  if (framed()) say({ ...word, nswp: "menu" });
}

/** Say that this page is about to be left by one of the kit's ways out, or that the visitor is still here after all. */
export function sayLeaving(going: boolean): void {
  if (framed()) say({ nswp: "leaving", going });
}

/** Ask the client to fill the screen, or to give it back. Call it from the visitor's own press. */
export function askClientForScreen(fill: boolean): void {
  if (framed()) say({ nswp: "screen", fill });
}

/** The sign-in address the client above shows a panel for (its origin), or null: then signing in takes a window. */
export const clientSignsInAt = (): string | null => signInAt;
/** Whether that panel is up just now. */
export const clientPanelOpen = (): boolean => panelOpen;
/**
 * Be told when the panel comes and goes; whether it failed to come up at all; and, as it goes, whether the sign-in
 * address said the visitor allowed this world. That last is a hint for not waiting on a "no": what is really so
 * is asked of the world's own signer.
 */
export function onClientSignIn(fn: (open: boolean, failed: boolean, allowed: boolean) => void): () => void {
  panelWatchers.add(fn);
  return () => void panelWatchers.delete(fn);
}
/**
 * Ask the client to show the sign-in address's panel. Call it from the visitor's own press: a client shows it for
 * nothing else. False where the client has no panel to show.
 */
export function askClientForSignIn(mode: ClientPanelMode = "ask"): boolean {
  if (!framed() || !signInAt) return false;
  let menu: MenuPlace | null = null;
  try {
    menu = menuPlace?.() ?? null;
  } catch {
    /* drawn where the client thinks best, then */
  }
  say({ nswp: "sign-in", mode, ...(menu ? { menu } : {}) });
  return true;
}

/** An address as the origin of a secure site, or null. */
const secureOrigin = (address: unknown): string | null => {
  if (typeof address !== "string" || address.length > 200) return null;
  try {
    const u = new URL(address);
    return u.protocol === "https:" && u.origin === address.replace(/\/$/, "") ? u.origin : null;
  } catch {
    return null;
  }
};

/** Where this page is, and the menu's words it speaks. `again` as the answer to a client that asked for it. */
const sayHere = (again = false): void => {
  let at = "/";
  try {
    at = `${location.pathname}${location.search}`.slice(0, 300);
  } catch {
    /* the root, then */
  }
  say({ nswp: "here", at, ...(menuSpoken ? { menu: menuSpoken } : {}), ...(again ? { again: true } : {}) });
};

/**
 * Say this place has come up, and listen for what the client says of the screen. Once a page; does nothing for a
 * world opened as a page of its own.
 */
export function meetClient(): void {
  if (met || !framed()) return;
  met = true;
  metAt = screenClock();
  addEventListener("message", (e: MessageEvent) => {
    if (e.source !== window.parent) return;
    // Who the page above is, by the browser's own word: what a client says that opens anything is believed only from
    // a client believed here (index.ts, `clientBelieved`).
    parentOrigin = typeof e.origin === "string" ? e.origin : "";
    const said = e.data as { nswp?: unknown; holds?: unknown; filled?: unknown; signIn?: unknown; open?: unknown; failed?: unknown; allowed?: unknown; mouse?: unknown } | null;
    if (!said || typeof said !== "object") return;
    if (said.nswp === "menu") {
      if (menuHearer) menuHearer(said);
      // Kept only for a page that speaks these words, and only a few: a client says little before a world listens.
      else if (menuSpoken && menuUnheard.length < 32) menuUnheard.push(said);
      return;
    }
    if (said.nswp === "sign-in" && typeof said.open === "boolean") {
      const failed = !said.open && said.failed === true;
      // A panel that never came up isn't asked for again on this page: the next press opens a window, as before.
      if (failed) {
        panelFailed = true;
        signInAt = null;
      }
      if (panelOpen === said.open && !failed) return;
      panelOpen = said.open;
      for (const fn of panelWatchers) fn(panelOpen, failed, !said.open && said.allowed === true);
      if (failed) for (const fn of watchers) fn();
      return;
    }
    // The page above let go of what it had of this frame at a load, and can't tell whether this page is the one it had.
    // Answered once in this page's life, and only once it has loaded: that load is the only one of the frame's it can be
    // asked for, so nothing asked before it or again after makes it say anything. Nor before its own `here` has gone.
    if (said.nswp === "here" && (said as { ask?: unknown }).ask === true) {
      if (saidHereAt === null || answeredAsk || (typeof document !== "undefined" && document.readyState !== "complete")) return;
      answeredAsk = true;
      sayHere(true);
      if (lookSaid) say(JSON.parse(lookSaid) as Record<string, unknown>);
      askHearer?.();
      return;
    }
    if (said.nswp !== "screen" || typeof said.holds !== "boolean") return;
    const was = `${holds}${filled}${signInAt}`;
    screenSpoken = true;
    holds = said.holds;
    filled = said.filled === true;
    // Said once, with the first answer; a client that stops saying it hasn't taken it back.
    if (said.signIn !== undefined && !panelFailed) signInAt = secureOrigin(said.signIn);
    if (was !== `${holds}${filled}${signInAt}`) for (const fn of watchers) fn();
    // Said in every word for as long as it lasts: one without it has ended it.
    const free = said.mouse === "free";
    if (free === mouseWord) return;
    mouseWord = free;
    for (const fn of mouseWatchers) fn();
  });
  // Said once the files loaded with this one have all run, and not a moment later: one of them may be the world's
  // end of the menu's port, which says as it loads that this page speaks the menu's words (`speakMenu`). `here` is
  // said once only, unless the client asks: it takes a second as the next page's.
  const hello = () => {
    saidHereAt = performance.now();
    sayHere();
    // The world's colours, if its controls said them before `here` could go.
    if (lookWaiting) {
      const waiting = lookWaiting;
      lookWaiting = null;
      sayWorldLook(waiting as unknown as { accent: string; ink: string; glass: string; warn: string });
    }
  };
  if (typeof queueMicrotask === "function") queueMicrotask(hello);
  else hello();
}

// Said as early as this is loaded: a client waits to hear that the place in its frame came up at all.
meetClient();

/**
 * Where what this world would save goes, while its client has the menu. A press on the client's menu is not a
 * press in this page, and a browser may refuse a page a save it wasn't pressed for. So a picture or a clip is
 * handed up, as the answer to the visitor's press on a row that saves, and the client's page saves it. Set by the
 * world's end of the menu's words (`menu-above.ts`); nothing, where no client has the menu.
 */
let saver: { handUp(file: Blob): boolean; waits(): boolean; making?(): boolean } | null = null;
export function setSaver(next: { handUp(file: Blob): boolean; waits(): boolean; making?(): boolean } | null): void {
  saver = next;
}
/**
 * This page has begun making what a press asked it to save, and it may take a while: a picture drawn afresh at its
 * full size, on a slow device. Said once to the client, as the answer to that press, so that the press is held open
 * for longer (`MENU_MAKING_MS`) and the visitor is told. Call it as the making starts, before anything is waited
 * for. Nothing, where no press on the client's menu is waiting for something to save.
 *
 * True where the word was said. **It has then only been said, not sent:** a page's word to the page above leaves
 * once the script that said it has finished. A world that goes straight on to something long (drawing a picture is
 * one long piece of script) is heard only when that is done. So where this is true, let the script end first
 * (`await sent()`), and then begin.
 */
export const making = (): boolean => saver?.making?.() ?? false;
/** A turn of the page's own, after which a word just said to the page above has gone. */
export const sent = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
/** Hand something to save up to the client. False where it isn't the client's to save just now: this page saves it. */
export const handUp = (file: Blob): boolean => saver?.handUp(file) ?? false;
/**
 * Whether something to save should be kept for a press: a client has the menu, and no press on a row that saves
 * is waiting for it. Saving it from this page would be a save nobody pressed for.
 */
export const savesWait = (): boolean => saver?.waits() ?? false;

/** The world's colours as last said to the client, and those waiting for `here` to go first. */
let lookSaid = "";
let lookWaiting: Record<string, unknown> | null = null;
const SIX_HEX = /^#[0-9a-f]{6}$/;

/**
 * Tell the client above the world's own colours (protocol/02-doors.md, "A client that keeps the screen"): `accent`,
 * `ink`, `glass` and `warn`, the world's ask of the kit and never the visitor's choice, so a client drawing its own
 * bar over this world draws it in them. Said after this page's `here`, and again only when they change. Nothing
 * where this page isn't in a frame, and nothing for a colour that isn't six-digit hex: the word goes whole or not
 * at all. The kit's controls say it (ui/model.ts); a world never needs to.
 *
 * With the world's skin, where it has one (protocol/11-the-visitors-console.md, "A world's skin"), the word carries it
 * whole as `ui`, with `hud` as it is drawn now; a client cleans it field by field (core `cleanUi`).
 */
export function sayWorldLook(look: { accent: string; ink: string; glass: string; warn: string }, ui?: UiSpec): void {
  if (!framed()) return;
  const word: Record<string, unknown> = { nswp: "look" };
  for (const k of ["accent", "ink", "glass", "warn"] as const) {
    const v = typeof look[k] === "string" ? look[k].toLowerCase() : "";
    if (!SIX_HEX.test(v)) return;
    word[k] = v;
  }
  if (ui) word.ui = ui;
  const key = JSON.stringify(word);
  if (key === lookSaid) return;
  if (saidHereAt === null) {
    lookWaiting = word;
    return;
  }
  lookSaid = key;
  lookWaiting = null;
  say(word);
}

/** For tests: forget who was met. */
export function resetClientFrame(): void {
  lookSaid = "";
  lookWaiting = null;
  saver = null;
  holds = false;
  filled = false;
  signInAt = null;
  panelOpen = false;
  panelFailed = false;
  menuPlace = null;
  menuHearer = null;
  askHearer = null;
  answeredAsk = false;
  menuUnheard = [];
  watchers.clear();
  panelWatchers.clear();
}
