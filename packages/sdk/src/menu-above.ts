/**
 * The world's end of the menu's port, where a client above has the menu (protocol/02-doors.md, "The client has the
 * menu"; docs/plans/the-clients-menu.md).
 *
 * A world shown in its client's frame says in its `here` that it speaks the menu's words. If the client answers that
 * it has the menu, this page draws no console: it says upward what it is called, the tabs it fills and the state of
 * the things only it can run, and takes back the visitor's presses, their settings, and that the menu came up or
 * went. If nothing is said in time, the world draws its own menu as it always has (ui/hud.ts).
 *
 * **Loading this file is saying so.** It tells the page's `here` to carry `menu`, as it loads, so it must be
 * imported with the page's first files (a plain `import`, never `await import()`), and by a world that will keep
 * its word: once `portAbove` reports that the client has the menu, the world mounts none.
 *
 * This file is not the menu and doesn't load it. It is small, and is what lets a framed world never fetch the menu.
 */
import { LEAVE_MS, MENU_CARD_PICTURE, MENU_KEYS, MENU_TURNING_HZ, reportedSettings, MENU_LIMITS, MENU_MAKING_MS, MENU_SAVE_MS, menuSaveType, MENU_VERSION, MENU_VISITOR_TABS, MENU_WAIT_MS, readMenuWordDown, type MenuCovers, type MenuKey, type MenuState } from "@nswp/core";
import { framed, hearClientAsk, hearClientMenu, heardClientHas, heardClientLog, heardClientMic, sayToClient, setSaver, sinceHere, speakMenu } from "./client-frame.js";
import { barWheel, overWorld } from "./ui/bar-wheel.js";
import { startingForm } from "./form.js";
import { plainPress } from "./means.js";
import { loadPicture } from "./picture.js";
import { changeSettings, currentSettings } from "./settings.js";
import { KIT_QUESTION_TABS, type Controls, type UiCard, type UiItemView, type UiView } from "./ui/model.js";
import { visitorsOwnRow } from "./visitor-switches.js";
import { OFFER_ROW } from "./offer.js";

export { helpWords } from "./ui/help.js";
export { keepMenu, type KeptMenu } from "./menu-keeper.js";
import { isSummons } from "./ui/summon.js";
import { pageHoldsMouse } from "./ui/menu-key.js";
import { coverMayHaveChanged } from "./ui/bar-cover.js";
import { addViewCover, viewCovers } from "./view-covers.js";
import { createLentTab, LENT } from "./ui/lent-tab.js";

speakMenu(MENU_VERSION);

export interface MenuAbove {
  /** Whether a client above has the menu, once that is known: at its answer, or with none in `MENU_WAIT_MS`. */
  readonly ready: Promise<boolean>;
  /** Whether it has the menu now. */
  readonly has: boolean;
  /** Be told when that changes: a client that answered late, or stopped. Returns how to stop. */
  onChange(fn: (has: boolean) => void): () => void;
  /**
   * The client's menu, as far as a world's own parts need it: whether it is up, and a way to ask for it to come up
   * or go, as the visitor's own summons does. For the part that looks round with the mouse: when the browser takes
   * the pointer back at Escape the world hears no key, and asks for the menu here.
   */
  readonly menu: {
    readonly open: boolean;
    /**
     * Ask for the client's menu to come up or go. With a tab named (`at`), ask for it to come up on that tab
     * (`show`): it comes up there, or goes to that tab if it is up, and is never put away by it.
     */
    setOpen(open: boolean, at?: string): void;
    /**
     * How much of this world's view the client's menu covers at each edge, for what is always there (its bar, its
     * marks): as the client last said (`covers`), in pixels of this page. Nothing where the client has no menu
     * or has said nothing. Never more of a side than the view has.
     */
    cover(): { top: number; bottom: number; left: number; right: number };
    /** The box of each part of the client's menu over this world's view: what is at each edge, and the sheet while it is up. */
    bounds(): { x: number; y: number; width: number; height: number }[];
  };
  /** Stop: nothing more is said upward or taken from above. */
  dispose(): void;
}

export interface MenuAboveOptions {
  /** The things every place has and only the world can run, as they are now. What is left out is not so. */
  state?: () => Partial<MenuState>;
  /**
   * What the world says of itself in Help: a sentence or two on what the place is for. The client's own help (how
   * to move, how to bring the controls up) comes first there, and this is a note after it, under the world's name.
   * Left out, or over the limit on a note, a world says nothing in Help.
   */
  help?: () => string;
  /**
   * Sign the visitor out of this world: lock whatever signs for them here and forget their name. Their client's own
   * row was pressed. It is done without asking, and it can only take away: there is no word for signing in.
   * Give it wherever `state` says `named`. Without it the client is told so, and offers no "Sign out".
   */
  signOut?: () => void;
  /** Leave for home, carrying what the visitor carries: the client's Home was pressed. */
  home?: () => void;
  /**
   * This page is of its client's own origin (a client's own room, in the client's frame), and fills the visitor's
   * own tabs itself: it describes those too, and its own rows under Travel. It only changes what this page says. A
   * client takes the visitor's tabs only from a page whose origin is exactly its own, whatever the page says of
   * itself, so any other page gains nothing by setting this.
   */
  own?: boolean;
  /**
   * The visitor's own music began or stopped in the client's page, which is where it plays while the client has the
   * menu. A world steps its own music back while it does (`sounds.stepBack`). Told `false` too when the client no
   * longer has the menu, and when this is put away, if it was last told `true`.
   */
  playing?: (on: boolean) => void;
  /** For tests and other carriers: the page above. By default the one this page is framed by (client-frame.ts). */
  above?: { framed(): boolean; sinceHere(): number | null; say(word: Record<string, unknown>): void; hear(fn: ((word: unknown) => void) | null): void; asked?(fn: (() => void) | null): void };
  /** For tests: the size of this page's view, in pixels. By default the window's own. */
  view?: () => { w: number; h: number };
  /** For tests: where the visitor's keys are heard. By default this page's window. */
  keys?: Pick<Window, "addEventListener" | "removeEventListener">;
  /**
   * For tests: how a picture is made ready to cross to the page above, from what the world's own menu would have
   * drawn (a canvas, an image) or from the address of someone's picture. By default a bitmap of at most
   * `MENU_LIMITS.picture` a side; the address is fetched by the kit's own `loadPicture`, in this page.
   */
  picture?: (from: CanvasImageSource | string) => Promise<unknown>;
}


/** A bitmap of at most the limit a side, keeping its shape. Null where the browser can't make one. */
async function bitmapOf(from: CanvasImageSource | string): Promise<unknown> {
  if (typeof createImageBitmap !== "function") return null;
  const source = typeof from === "string" ? await loadPicture(from) : from;
  if (!source) return null;
  const size = source as { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number | { baseVal: { value: number } }; height?: number | { baseVal: { value: number } } };
  const w = size.videoWidth || size.naturalWidth || (typeof size.width === "number" ? size.width : 0);
  const h = size.videoHeight || size.naturalHeight || (typeof size.height === "number" ? size.height : 0);
  if (!w || !h) return null;
  const k = Math.min(1, MENU_LIMITS.picture / Math.max(w, h));
  try {
    return await createImageBitmap(source as ImageBitmapSource, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: "medium" });
  } catch {
    return null;
  }
}

/**
 * The tabs a world doesn't describe, since the client runs them itself. Following and Messages are the visitor's
 * own too, and are still described: until a client runs them, it takes them from the world.
 */
const CLIENTS: readonly string[] = [
  ...MENU_VISITOR_TABS.filter((t) => t !== "following" && t !== "messages"),
  // The kit's one-time questions on how a visitor moves. At a desk each is asked by whoever draws the console,
  // which above a world is the client; in a headset the world draws the console, and asks there.
  ...KIT_QUESTION_TABS,
  // The VR way's Wallet and Files (ui/vr-wallet.ts, `VR_WALLET_TAB`, `VR_FILES_TAB`): the visitor's own, as the
  // client's own Wallet and Files are, and never a world's to send up, from a world or from a page of the client's.
  // In a headset the world draws its own menu, and they are in it there.
  "bl-wallet",
  "bl-files",
];
/**
 * BitLogin's question in the VR way (ui/vr-way.ts, `VR_ASKS_TAB`): said first of all a world's tabs, so that a
 * client's limits (its sixteen tabs, a world's two of its own) always keep it and a question is never put where it
 * can't be answered. While one is up, a world's last tab of its own gives way to it.
 */
const ASKS_FIRST = "bl-asks";
/**
 * Rows that are the visitor's in a tab the world otherwise fills: the main place, the way home and their own doors,
 * under Travel. A world under a client that has the menu leaves them out, and the client's own stand in their place,
 * once, in the client's own order (`STANDARD_ORDER`: the main place, then Home). Said by the world as well, "Go to
 * Cyberspace" stood after the client's Home under the world's name, or twice (BitPortal, 0.124.0).
 * Their agents have a tab of their own, which no world says (`CLIENTS`): a client that has the menu has its own.
 */
const VISITORS_ROWS: readonly string[] = ["back", "main", "home", "go-home", "doors", "list"];
const COLOR = /^#[0-9a-f]{6}$/;
/** No oftener than eight times a second. */
const EVERY_MS = 125;

const rowOf = (item: UiItemView, onBar: boolean): Record<string, unknown> => ({
  id: item.id,
  label: item.label,
  ...(item.short && item.short !== item.label ? { short: item.short } : {}),
  ...(item.icon ? { icon: item.icon } : {}),
  kind: item.kind,
  ...(item.on === null ? {} : { on: item.on }),
  ...(item.tone === "normal" ? {} : { tone: item.tone }),
  ...(COLOR.test(item.color) ? { color: item.color } : {}),
  ...(item.mark ? { mark: item.mark } : {}),
  ...(item.faint ? { faint: true } : {}),
  ...(onBar ? { bar: true } : {}),
  ...(item.kind === "copy" ? { copy: item.copy ?? "" } : {}),
  ...(item.kind === "file" ? { accept: [...(item.accept ?? [])] } : {}),
  ...(item.kind === "line" && item.progress !== undefined ? { progress: item.progress } : {}),
});

const cardOf = (card: UiCard): Record<string, unknown> => ({
  title: card.title,
  ...(card.tag ? { tag: card.tag } : {}),
  ...(card.proven ? { proven: true } : {}),
  ...(card.sub ? { sub: card.sub } : {}),
  ...(card.copy ? { copy: card.copy } : {}),
  ...(card.text ? { text: card.text.slice(0, MENU_LIMITS.note) } : {}),
  ...(COLOR.test(card.color) ? { color: card.color } : {}),
  ...(card.now.length ? { now: card.now } : {}),
  ...(card.acts?.length ? { acts: card.acts } : {}),
  // A card the world's own menu draws again and again ("Your look"'s preview): its pictures follow alone, several a
  // second, while its tab is the one shown above (`MENU_TURNING_HZ`).
  ...(card.draw ? { turning: true } : {}),
});

/**
 * The tabs a page never says upward, in words or pictures: the client's own. A page of its client's own origin
 * (`own`) says the visitor's own tabs as well. One rule for both, so that a tab said in words has its pictures said
 * too (the live portal, 0.103.0: the room's Bag was said up and its pictures never were, so every tile was a letter).
 */
export function leftOutAbove(own: boolean): readonly string[] {
  return own ? CLIENTS.filter((id) => !(MENU_VISITOR_TABS as readonly string[]).includes(id)) : CLIENTS;
}

/**
 * What a world says of itself, from what its own menu would have drawn. Only the tabs that are the world's to fill
 * are in it: nothing of the visitor's own tabs is ever said upward.
 */
export function describeWorld(view: UiView, state: Partial<MenuState> = {}, help = "", own = false): Record<string, unknown> {
  const onBar = new Set(view.hotbar.map((i) => i.id));
  // A page of its client's own origin says the visitor's own tabs as well, and its own rows under Travel. Still not
  // said, by any page: what the client's page makes for itself from the same kit and so already has (the switches
  // that change a setting, Display's own rows, the one-time questions on moving), which would be there twice.
  const leftOut = leftOutAbove(own);
  const kits = (id: string) => visitorsOwnRow(id) || (own && id.startsWith("look-"));
  // In Help the world's own menu has the kit's words on how to move, after the world's sentence about itself. Above
  // a world the first of those is the client's own to say, so only the world's sentence is said, and only if it fits.
  const about = help.trim().length <= MENU_LIMITS.note ? help.trim() : "";
  return {
    title: view.title.slice(0, MENU_LIMITS.title),
    level: view.level,
    ...(view.playing ? { playing: true as const } : {}),
    corner: view.corner,
    // A world that has taken every key says so, and the client leaves the digits alone.
    keys: view.keys.hotbar || view.keys.menu !== null,
    // The hand what is held is drawn in, from the controls (`setHeldSide`), said only where it is the left.
    state: view.heldSide === "left" ? { ...state, heldSide: "left" } : state,
    target: view.target ? [view.target, ...view.detail].slice(0, 6) : [],
    loading: view.loading,
    sections: [...view.sections]
      .sort((a, b) => Number(b.id === ASKS_FIRST) - Number(a.id === ASKS_FIRST))
      // Nor a tab the client lent (ui/lent-tab.ts): it is the client's own, and has it already.
      .filter((s) => !leftOut.includes(s.id) && !s.id.startsWith(LENT))
      .map((s) => ({
        id: s.id,
        label: s.label,
        ...(s.icon ? { icon: s.icon } : {}),
        ...(s.id === "help" ? (about ? { note: about } : {}) : s.note ? { note: s.note } : {}),
        ...(s.card ? { card: cardOf(s.card) } : {}),
        // Not the way home, and not a switch that changes one of the visitor's travelling settings: those are the
        // client's own rows, which it draws itself inside this tab.
        // Not the visitor's own rows, and not a bar that is moved along: no word of these carries one.
        rows: s.items.filter((i) => !(s.id === "travel" && !own && VISITORS_ROWS.includes(i.id)) && !kits(i.id) && i.kind !== "slider").map((i) => rowOf(i, onBar.has(i.id) && !i.id.startsWith(OFFER_ROW))),
      }))
      .filter((s) => s.rows.length > 0 || s.card || (s.id === "help" && about)),
    // That there is a fault log here the client can work, and whether it is open (world-log.ts, `addLogControls`).
    ...(() => {
      const help = view.sections.find((s) => s.id === "help")?.items ?? [];
      return help.some((i) => i.id === "log-on") ? { log: { open: help.some((i) => i.id === "log-copy") } } : {};
    })(),
    // The world's own tile beside the client's arch (core `MenuTile`): its name and icon, and its tabs or its press.
    ...(view.world ? { tile: { name: view.world.name, ...(view.world.icon ? { icon: view.world.icon } : {}), ...(view.world.press ? { press: true as const, ...(view.world.toggle ? { toggle: true as const } : {}) } : { tabs: view.world.tabs }) } } : {}),
    // What is in the visitor's hand does on a press ("Fire", "Reload"): the keys that lead the world's own bar. They
    // stand in the Bag, the visitor's own tab, which is never said upward: so they go up as rows of no tab, and lead
    // the client's bar as they lead the world's (core `MenuWorld.hand`). None on a touch screen, where the world
    // draws them under the thumb.
    ...(() => {
      // A place's offer leads the bar only in the kit's own menu: above a world it is a row in Moving and nothing more.
      const hand = view.hotbar.filter((i) => i.lead && i.kind === "button" && !i.id.startsWith(OFFER_ROW)).slice(0, MENU_LIMITS.hand);
      return hand.length ? { hand: hand.map((i) => rowOf(i, false)) } : {};
    })(),
  };
}

/** A file whose name may not go with it (a path, too long, something unseen in it) is given without one. */
const nameless = (file: Blob): Blob => (typeof (file as { name?: unknown }).name === "string" ? file.slice(0, file.size, file.type) : file);

/** The rows a description names, by id: the only ones a press from above may be for, and what kind each is. */
type Named = Map<string, { kind: string; accept: readonly string[] }>;
const rowsOf = (world: Record<string, unknown>): Named =>
  new Map(
    [...(world.sections as { rows: { id: string; kind: string; accept?: string[] }[] }[]).flatMap((s) => s.rows), ...((world.hand as { id: string; kind: string }[] | undefined) ?? [])].map((r) => [r.id, { kind: r.kind, accept: (r as { accept?: string[] }).accept ?? [] }] as const),
  );

/**
 * Meet the client above, for a world's controls. Call it once, as the world starts and before any menu is mounted;
 * then mount the world's own menu only if `ready` says no client has it, and put it away if `onChange` says one
 * now does.
 */
export function portAbove(controls: Controls, opts: MenuAboveOptions = {}): MenuAbove {
  const above = opts.above ?? { framed, sinceHere, say: sayToClient, hear: hearClientMenu, asked: hearClientAsk };
  const keys = opts.keys ?? (typeof window === "undefined" ? null : window);
  const watchers = new Set<(has: boolean) => void>();
  let has = false;
  let known = false;
  let settle: (has: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => (settle = resolve));
  const know = () => {
    if (known) return;
    known = true;
    settle(has);
  };
  if (!above.framed()) {
    know();
    return { ready, has: false, onChange: () => () => {}, menu: { open: false, setOpen: (_open: boolean, _at?: string) => {}, cover: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), bounds: () => [] }, dispose: () => {} };
  }

  // Pictures. A description is text and is said again whenever a word of it changes; a picture is neither, so each
  // goes up alone as it is made ready: `{ picture, id }`, for a row by its id and for a tab's card by `card:<tab>`.
  // One is made for each thing that has a picture, from what the world's own menu would have drawn (a tile's
  // canvas) or from the address of someone's picture, fetched here: the page above is never given an address.
  // They are made only while the menu is up (nobody sees one otherwise), and afresh each time it comes up.
  // A picture counts as said only once it has gone up. One that couldn't be made, or was ready while the menu was
  // down, is made again the next time its row is described; and one whose row the page above stopped hearing of
  // (it forgets a picture with its row) is said again when the row comes back (the live portal, 0.103.1: one tile
  // of six stayed a letter for good).
  let named: Named = new Map();
  const makePicture = opts.picture ?? bitmapOf;
  /** What has gone up, by key: what each was made from. */
  const said = new Map<string, unknown>();
  /** What is being made, by key. */
  const making = new Map<string, unknown>();
  const want = (key: string, from: CanvasImageSource | string | null | undefined) => {
    if (!from || said.get(key) === from || making.get(key) === from) return;
    making.set(key, from);
    const done = () => void (making.get(key) === from && making.delete(key));
    void makePicture(from).then(
      (picture) => {
        done();
        // A newer one for it is on its way, or the menu went down meanwhile: not said, and made again when wanted.
        if (!picture || !has || !open || making.has(key)) return;
        above.say({ picture, id: key });
        said.set(key, from);
      },
      done,
    );
  };
  const picturesOf = (view: UiView) => {
    if (!open) return;
    const leftOut = leftOutAbove(opts.own === true);
    for (const s of view.sections) {
      if (leftOut.includes(s.id)) continue;
      // A row's picture goes by the row's own id, and a card's by its tab: a card has no id of its own.
      if (s.card?.picture) want(`${MENU_CARD_PICTURE}${s.id}`, s.card.picture);
      for (const i of s.items) if (i.picture && named.has(i.id)) want(i.id, i.picture());
    }
  };
  // The buttons this page draws over its own view (an item's Fire and Reload, the touch pad): said with the rest, so
  // that the lines the client says over the view keep clear of them, and of what is held under them, as the kit's own
  // menu's lines do (core `MenuWorld.buttons`). Looked at on the same slow tick as the rest, and said only as they change.
  const buttonsOnView = (): { buttons?: { x: number; y: number; width: number; height: number }[] } => {
    const px = (n: number) => Math.min(MENU_LIMITS.covers, Math.max(0, Math.round(n)));
    const boxes = viewCovers(["buttons", "card"])
      .map((b) => ({ x: px(b.x), y: px(b.y), width: px(b.w), height: px(b.h) }))
      .filter((b) => b.width > 0 && b.height > 0)
      .slice(0, MENU_LIMITS.buttons);
    return boxes.length ? { buttons: boxes } : {};
  };
  /** What `state` says, and whether this page can sign the visitor out, which only this port knows. */
  let toldNoSignOut = false;
  const stateNow = (): Partial<MenuState> => {
    const state = opts.state?.() ?? {};
    // A guest is never offered it, so nothing is missing there.
    if (state.named && !state.guest && !opts.signOut && !toldNoSignOut) {
      toldNoSignOut = true;
      globalThis.console?.warn?.("nswp: this page says who the visitor is (`named`) and gives portAbove no `signOut`, so the menu above offers no \"Sign out\" here. Give it one that forgets them on this page.");
    }
    return { ...state, signOut: !!opts.signOut };
  };
  let last = "";
  let lastAt = -Infinity;
  let waiting: ReturnType<typeof setTimeout> | null = null;
  const describe = () => {
    waiting = null;
    if (!has) return;
    const view = controls.view();
    const world: Record<string, unknown> = { ...describeWorld(view, stateNow(), opts.help?.() ?? "", opts.own === true), ...buttonsOnView(), ...(pageHoldsMouse() ? { mouse: true } : {}) };
    const text = JSON.stringify(world);
    if (text !== last) {
      last = text;
      lastAt = performance.now();
      named = rowsOf(world);
      above.say({ world });
      // A row or a card no longer described: the page above has let its picture go, so it is said again if it comes back.
      const cards = new Set((world.sections as { id: string; card?: unknown }[]).filter((s) => s.card).map((s) => `${MENU_CARD_PICTURE}${s.id}`));
      for (const key of [...said.keys()]) if (!named.has(key) && !cards.has(key)) said.delete(key);
    }
    // After the words, so that a picture is never for a row the page above hasn't heard of.
    picturesOf(view);
    reportBack();
  };
  const changed = () => {
    if (!has || waiting) return;
    // Never in the middle of a change: a tab draws its rows again by taking them all away and putting them back, and
    // each step says it changed. Described then, the page above was told of rows half gone and let their pictures go
    // (the live portal, 0.103.1: a Bag tile's picture lost, between a tile taken away and put back 1.4 s later while
    // the next tile's still was drawn). So at the soonest once what is changing now has finished.
    waiting = setTimeout(describe, Math.max(0, EVERY_MS - (performance.now() - lastAt)));
  };
  // What the visitor changes in a headset goes back up. Inside a headset only this page can draw the console, so
  // it is here that they change how they move and turn, the volumes, the size of text. While the session runs, a
  // change to one of those is said upward, so that it is theirs on the flat screen afterwards and in the next
  // world. Only comfort and layout, by name (the core's `MENU_REPORTED`): never a switch that guards their privacy,
  // who they are, or what they hold. And only a change: what they had as the session began, and what the page
  // above said down, are not said back.
  let presenting = false;
  let reported = "";
  let taking = false;
  const comfortNow = () => JSON.stringify(reportedSettings(currentSettings()));
  const reportBack = () => {
    // Asked in the middle of taking settings from above (each part that takes one says it has changed): not now.
    if (taking) return;
    const now = opts.state?.().headset?.presenting === true;
    if (now !== presenting) {
      presenting = now;
      reported = comfortNow();
      return;
    }
    if (!has || !presenting) return;
    const comfort = comfortNow();
    if (comfort === reported) return;
    reported = comfort;
    above.say({ settings: JSON.parse(comfort) as Record<string, unknown> });
  };
  /** Settings taken from the page above are the page above's already: not to be said back as a change made here. */
  const takeSettings = (settings: unknown) => {
    taking = true;
    try {
      changeSettings(settings);
    } finally {
      taking = false;
    }
    reported = comfortNow();
  };
  const stopView = controls.subscribe(changed);
  // The page above hears nothing of a mouse held here: its button names its key by this word (ui/menu-key.ts).
  if (typeof document !== "undefined") document.addEventListener?.("pointerlockchange", changed);
  // Something in the world asks for the controls on one of their tabs (`show:<tab>`: a row of the world's own,
  // someone's picture pressed). In a world's own page its menu comes up there. Where the client has the menu, the
  // asking goes up as a word of its own, with the tab's id and nothing else. It is not the summons: the summons is
  // the visitor's own key and toggles, and this must never put a menu away.
  const stopAsking = controls.onSignal((name) => {
    if (has && name.startsWith("show:")) above.say({ show: name.slice(5) });
  });
  // Some of what is said is worked out afresh each time it is asked for, and nothing says when it changed: a row's
  // words that follow a headset session or a room, the state of the things only the world runs. So it is looked at
  // again on a slow tick, as the world's own menu does, and said only if it differs.
  const tick = setInterval(changed, 400);
  // What the world says for a moment goes up, to be shown under its name.
  const stopSay = controls.onSay((text, more) => {
    if (has && text) above.say({ say: text.slice(0, MENU_LIMITS.say), ...(more ? { more: more.slice(0, MENU_LIMITS.sayMore) } : {}) });
  });
  const stopUnsay = controls.onUnsay?.((text) => {
    if (has) above.say({ unsay: text.slice(0, MENU_LIMITS.say) });
  });

  const setHas = (next: boolean) => {
    if (next === has) return know();
    has = next;
    last = "";
    open = false;
    tabAbove = null;
    turnStop();
    covers = null;
    if (has) describe();
    else {
      // What the client lent is the client's: gone with it.
      lent.take(null);
      if (waiting) clearTimeout(waiting);
      waiting = null;
      named = new Map();
      saving = null;
      hearPlaying(false);
    }
    know();
    for (const fn of [...watchers]) fn(has);
  };

  // Saving. A press from above on a row that saves is not a press in this page, so what this page would then save
  // (a picture, a clip) is handed up as that press's answer, and the page above saves it: for a while after the
  // press, and only so many. With no such press waiting, what there is to save is kept for one (`savesWait`).
  let saving: { id: string; at: number; until: number; left: number; told: boolean } | null = null;
  const awaited = () => !!saving && saving.left > 0 && performance.now() < saving.until;
  // The visitor's own music, in the page above: the world is told only a change.
  let playing = false;
  const hearPlaying = (on: boolean) => {
    if (on === playing) return;
    playing = on;
    opts.playing?.(on);
  };
  setSaver({
    handUp(file) {
      if (!has || !awaited() || !menuSaveType(file.type) || file.size < 1 || file.size > MENU_LIMITS.save) return false;
      saving!.left--;
      above.say({ save: file, id: saving!.id });
      return true;
    },
    waits: () => has && !awaited(),
    // What the press asked for is being made, and may take a while: said once for a press, at once, and the press
    // is then held open for longer, counted from the press itself. Nothing is said for a press that isn't waiting.
    making() {
      if (!has || !awaited() || saving!.told || saving!.left < MENU_LIMITS.saves) return false;
      saving!.told = true;
      saving!.until = saving!.at + MENU_MAKING_MS;
      above.say({ making: saving!.id });
      return true;
    },
  });

  // A turning card ("Your look"'s preview: a card the world's own menu draws again many times a second): above, its
  // picture goes up alone as `card:<tab>`, `MENU_TURNING_HZ` times a second, and only while the client says that
  // tab is the one it shows. Never with the menu down, on another tab, or with a picture of the last still on its
  // way. In a headset the card draws no small view (look-editor.ts, `beside`), so there is nothing to send.
  let tabAbove: string | null = null;
  let turning: ReturnType<typeof setInterval> | null = null;
  let turnMaking = false;
  const turnStop = () => {
    if (turning) clearInterval(turning);
    turning = null;
  };
  const turnOnce = () => {
    if (!has || !open || !tabAbove || turnMaking) return;
    if (leftOutAbove(opts.own === true).includes(tabAbove)) return;
    const card = controls.view().sections.find((s) => s.id === tabAbove)?.card;
    const now = card?.draw?.();
    if (!now) return;
    const tab = tabAbove;
    turnMaking = true;
    void makePicture(now).then(
      (picture) => {
        turnMaking = false;
        // The tab changed, or the menu went, while it was made: not said.
        if (!picture || !has || !open || tabAbove !== tab) return;
        above.say({ picture, id: `${MENU_CARD_PICTURE}${tab}` });
        // The page above has its own copy now: this one is let go at once, not left for the collector, five a second.
        (picture as { close?: () => void }).close?.();
      },
      () => (turnMaking = false),
    );
  };
  /** Turning while the menu is up on a tab, and not otherwise: a tab with no turning card costs a look at the view. */
  const turnFor = () => {
    if (!has || !open || !tabAbove) return turnStop();
    if (!turning) turning = setInterval(turnOnce, Math.round(1000 / MENU_TURNING_HZ));
    turnOnce();
  };

  let leaving: ReturnType<typeof setTimeout> | null = null;
  let open = false;
  // A tab the client lends this world, drawn in its own menu (ui/lent-tab.ts): presses go up by the client's ids.
  const lent = createLentTab(controls, (word) => has && above.say(word));
  // What the client last said its menu covers of this page. Forgotten whenever who has the menu changes.
  let covers: MenuCovers | null = null;
  /** The menu this makes, once it is made: whoever keeps it hears of each such word (`onCoverChange`). */
  let coversOf: object | null = null;
  const viewSize = (): { w: number; h: number } => opts.view?.() ?? { w: typeof innerWidth === "number" ? innerWidth : 0, h: typeof innerHeight === "number" ? innerHeight : 0 };
  above.hear((data) => {
    const word = readMenuWordDown(data);
    if (!word) return;
    if (word.what === "has") {
      if (word.has) {
        takeSettings(word.settings);
        // The client's own word about the room they came from: kept for the room's controls, which believe it only
        // from a client this page names or on its own site (client-frame.ts, `clientRoomWord`).
        heardClientHas(word.room ?? null, undefined, { ...(word.look !== undefined ? { look: word.look } : {}), ...(word.avatar !== undefined ? { avatar: word.avatar } : {}) });
      }
      return setHas(word.has);
    }
    // Nothing else is taken from a page that hasn't said it has the menu.
    if (!has) return;
    if (word.what === "settings") return void takeSettings(word.settings);
    if (word.what === "playing") return void hearPlaying(word.playing);
    // What of this page the client's menu covers. Kept, and answered when the world asks (`menu.cover`, `menu.bounds`).
    if (word.what === "covers") {
      covers = word.covers;
      return coverMayHaveChanged(coversOf);
    }
    // The client's answer to this page's asking for the microphone (client-frame.ts, `askClientForMic`).
    if (word.what === "mic") return void heardClientMic(word.mic);
    // The fault log: the client's part of it, where this page asked, or that the visitor cleared it (world-log.ts).
    if (word.what === "log") return void heardClientLog(word.log);
    if (word.what === "clientTab") return void lent.take(word.tab);
    // Only for something this world last described: a press is by id, and nothing else can be pressed from above.
    // The world's tile pressed above, where it is a press of the world's own: only while it says it is one.
    if (word.what === "tile") return void (controls.view().world?.press && controls.worldTile?.press?.());
    if (word.what === "press") {
      const row = named.get(word.press);
      if (!row) return;
      // A file only for a row that takes one, and only of a kind that row asked for.
      if (word.file) return void (row.kind === "file" && row.accept.includes(word.kind) && controls.run(word.press, undefined, word.name ? word.file : nameless(word.file)));
      // A row that saves: what this page would save, for a while after this press, goes up as its answer.
      if (row.kind === "save") {
        const at = performance.now();
        saving = { id: word.press, at, until: at + MENU_SAVE_MS, left: MENU_LIMITS.saves, told: false };
      }
      return void controls.run(word.press, word.field);
    }
    if (word.what === "open") {
      // Which tab the client shows: said as it comes up, and again whenever the visitor changes tab.
      tabAbove = word.open ? (word.tab ?? null) : null;
      if (word.open === open) return void turnFor();
      open = word.open;
      said.clear();
      making.clear();
      controls.signal(open ? "menuOpen" : "menuClose");
      // After the signal: what draws a turning card draws only while it knows the menu is up.
      turnFor();
      // With the menu up, the pictures in it are wanted: said again, with them, as each is ready.
      if (open) changed();
      return;
    }
    if (word.what === "sign") return void opts.signOut?.();
    if (word.what === "go" && !leaving) {
      opts.home?.();
      // Asked once. The client takes them home itself within `LEAVE_MS` if this page hasn't gone.
      leaving = setTimeout(() => (leaving = null), LEAVE_MS);
    }
  });

  // The page above lost what it had of this page at a load, and asked who is here: all of it is said again, the
  // pictures too. Nothing changes in this page, where the client has had the menu all along.
  above.asked?.(() => {
    if (!has) return;
    if (waiting) clearTimeout(waiting);
    last = "";
    said.clear();
    describe();
  });

  // The few keys that are the visitor's, heard before the world's own code hears anything, and said upward:
  // while the world has the keyboard the page above hears none. Never any other key, and never what was typed.
  const tell = (key: MenuKey) => above.say({ key });
  const typing = (e: KeyboardEvent): boolean => {
    const at = e.composedPath?.()[0] as HTMLElement | undefined;
    return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.tagName === "SELECT" || at.isContentEditable === true);
  };
  // Bubble only. The world can consume the wheel first for zoom, a brush or a panel.
  const notch = barWheel();
  let browsingUntil = 0;
  const canBrowse = () => {
    if (!has || open || startingForm() !== "desk" || controls.hud === "own" || controls.presence !== "full") return false;
    return controls.view().keys.hotbar;
  };
  const wheel = (e: WheelEvent) => {
    if (!has || open || !overWorld(e)) return;
    const dir = notch(e);
    if (!dir || !canBrowse()) return;
    e.preventDefault();
    browsingUntil = performance.now() + 2400;
    tell(dir > 0 ? "bar-next" : "bar-prev");
  };
  const cancelBrowse = () => { browsingUntil = 0; };
  const onKey = (e: KeyboardEvent) => {
    if (!has || !plainPress(e) || typing(e)) return;
    const choose = e.key === "Enter" && !e.repeat && !e.shiftKey && !e.ctrlKey && performance.now() < browsingUntil;
    cancelBrowse();
    if (choose && canBrowse()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return tell("bar-choose");
    }
    if (isSummons(e, plainPress)) {
      // The summons is the visitor's whatever the world has done with its keys, and the world never hears it.
      e.preventDefault();
      e.stopImmediatePropagation();
      // Ask the enclosing client for its own View tab, never the editor tabs.
      if (!e.repeat && !open && controls.worldTile?.deskArch) above.say({ show: "view" });
      else if (!e.repeat) tell("summon");
      return;
    }
    if (e.repeat) return;
    if (e.key === "Escape") return tell("escape");
    const view = controls.view();
    if (view.presence !== "hidden" && view.keys.menu && e.key.toLowerCase() === view.keys.menu) return tell("menu");
    if (view.keys.hotbar && view.presence === "full" && (MENU_KEYS as readonly string[]).includes(e.key) && /^[1-9]$/.test(e.key)) tell(e.key as MenuKey);
  };
  // A button of the world's own for the console (`controls.openMenu`): where the client draws it, it is asked to,
  // as the menu's key would.
  const stopOpening = controls.onSignal((name) => {
    if (name === "openMenu" && has) tell("menu");
    // Something pressed in it that needs the view clear (comment-tool.ts): the summons puts it away while it is up.
    if (name === "closeMenu" && has && open) tell("summon");
  });
  const swallow = (e: KeyboardEvent) => {
    if (has && isSummons(e, plainPress)) e.stopImmediatePropagation();
  };
  const listening = { capture: true } as const;
  keys?.addEventListener("wheel", wheel as EventListener, { passive: false });
  keys?.addEventListener("pointerdown", cancelBrowse, listening);
  keys?.addEventListener("blur", cancelBrowse);
  keys?.addEventListener("keydown", onKey as EventListener, listening);
  keys?.addEventListener("keyup", swallow as EventListener, listening);

  // A client answers a `here` at once. With no answer in `MENU_WAIT_MS` of it, the world draws its own menu; an
  // answer that comes later still stands, and the world's own is put away (`onChange`).
  const since = above.sinceHere();
  const left = since === null ? MENU_WAIT_MS : MENU_WAIT_MS - since;
  const giveUp = left <= 0 ? (know(), null) : setTimeout(know, left);

  const made: MenuAbove = {
    ready,
    get has() {
      return has;
    },
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    menu: {
      get open() {
        return has && open;
      },
      setOpen(next, at) {
        if (!has) return;
        // On a tab: asked for by its id, which is not the visitor's summons and never puts the menu away.
        if (next && at) return void above.say({ show: at });
        if (next !== open) tell("summon");
      },
      cover() {
        const { w, h } = viewSize();
        if (!has || !covers) return { top: 0, bottom: 0, left: 0, right: 0 };
        // A word that says more of a side than the view has is read as the whole side.
        return { top: Math.min(covers.top, h), bottom: Math.min(covers.bottom, h), left: Math.min(covers.left, w), right: Math.min(covers.right, w) };
      },
      bounds() {
        if (!has || !covers) return [];
        const { w, h } = viewSize();
        const c = this.cover();
        const boxes = [
          { x: 0, y: 0, width: w, height: c.top },
          { x: 0, y: h - c.bottom, width: w, height: c.bottom },
          { x: 0, y: 0, width: c.left, height: h },
          { x: w - c.right, y: 0, width: c.right, height: h },
        ];
        if (covers.sheet) {
          // The sheet, as much of it as is over this view.
          const x = Math.min(covers.sheet.x, w);
          const y = Math.min(covers.sheet.y, h);
          boxes.push({ x, y, width: Math.min(covers.sheet.width, w - x), height: Math.min(covers.sheet.height, h - y) });
        }
        return boxes.filter((b) => b.width > 0 && b.height > 0);
      },
    },
    dispose() {
      if (giveUp) clearTimeout(giveUp);
      if (waiting) clearTimeout(waiting);
      clearInterval(tick);
      turnStop();
      if (leaving) clearTimeout(leaving);
      stopView();
      if (typeof document !== "undefined") document.removeEventListener?.("pointerlockchange", changed);
      stopAsking();
      stopSay();
      stopUnsay?.();
      above.hear(null);
      above.asked?.(null);
      setSaver(null);
      hearPlaying(false);
      keys?.removeEventListener("wheel", wheel as EventListener);
      keys?.removeEventListener("pointerdown", cancelBrowse, listening);
      keys?.removeEventListener("blur", cancelBrowse);
      keys?.removeEventListener("keydown", onKey as EventListener, listening);
      keys?.removeEventListener("keyup", swallow as EventListener, listening);
      stopOpening();
      lent.take(null);
      watchers.clear();
      know();
      stopCover();
    },
  };
  // What the client's menu covers of this view (its bar, its marks, an open sheet), as the client last said it: the
  // kit's own, so what the visitor holds keeps clear of it with nothing for the page to pass (view-covers.ts). Read
  // afresh each time, so the bar growing (Fire and Reload joining it) is there at once.
  const stopCover = addViewCover(() => made.menu.bounds(), "bar");
  coversOf = made.menu;
  return made;
}
