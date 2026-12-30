/**
 * The client's end of the menu's port, where the client has the menu (protocol/02-doors.md, "The client has the
 * menu"; docs/plans/the-clients-menu.md).
 *
 * A client that keeps the screen shows a world in a frame and draws the visitor's menu above it, from its own copy of
 * the kit. This is what the menu is mounted on there: the client's own controls (the visitor's own tabs, the way
 * home), with the tabs the world describes laid in among them, and the words between the two pages carried for it.
 *
 * - A world's `here` that says it speaks the words is answered at once: this page has the menu.
 * - Everything a world says is read by the core's own reader and held to its limits before the menu sees any of it.
 * - A description lasts only as long as the page that sent it: it is dropped at every load of the frame.
 * - A press on something the world described goes down as a word. It is not the visitor's press in the world's
 *   page, so a row that copies is copied here, and a row typed into is typed here.
 * - Words go only to the origin that last said `here`, never to whatever happens to be in the frame.
 *
 * Nothing of the visitor's own tabs is ever said down: only their settings, and their presses on the world's rows.
 */
import { type MenuRoomWord, cleanMenuSettings, cleanUi, UI_SKIN, LEAVE_MS, MENU_CARD_PICTURE, menuFileKind, menuFileName, MENU_LIMITS, MENU_MAKING_MS, MENU_SAVE_MS, menuVersionOf, readMenuWordUp, type MenuCard, type MenuRow, type MenuCovers, type MenuSaveType, type MenuSettings, type MenuWorld, type TravelSettings } from "@nswp/core";
import { download } from "../save-file.js";
import { changeSettings, currentSettings } from "../settings.js";
import { ICONS, type IconName } from "./icons.js";
import { BAR_FIRST, STANDARD_TABS, standardTab, type Controls, type UiAction, type UiCard, type UiItemView, type UiSectionView, type UiView } from "./model.js";
import type { WorldPort } from "./port.js";
import { sheetOf } from "./sheet-box.js";
import { clientLogRows, type ClientLog } from "./client-log.js";
import { helpReadsLog } from "./help.js";
import { createLending, type LendOptions } from "./lend-tab.js";
import { addViewCover } from "../view-covers.js";
import { onCoverChange } from "./bar-cover.js";
import { soundNoteAbove } from "../sound-note.js";
import { coloursFromLook, mixHex, type WorldColours } from "./theme.js";

/** Before the id of everything that is the world's, in what the menu draws: so a world's id can never be one of the client's own. */
export const WORLDS = "world:";

/**
 * Rows a world of an earlier kit describes that are the visitor's own, and so drawn by the client itself in the same
 * tab: left out of the world's where the client has its own, so the tab has one. A world of this kit no longer says
 * them (visitor-switches.ts). "Sound reaches you after" (since 2026-12-10, f97218dc) stood twice under the BitPortal client.
 */
export const KEPT_ABOVE: readonly string[] = ["sound-delay"];

/** How long a world is given to say that what the visitor took up is in their hand, before it is taken not to be. */
const HOLD_MS = 4000;

/**
 * The most keys a place puts on the bar, as a world's own bar has (ui/model.ts): what is in the hand, the client's
 * own keys, then the world's while there is room. The things the visitor keeps there follow, and the bar scrolls.
 */
const BAR_MOST = 6;

const iconOf = (name: string | undefined): IconName | null => (name && Object.prototype.hasOwnProperty.call(ICONS, name) ? (name as IconName) : null);

/**
 * The id of a world's microphone row (the kit's room controls): the one row a press on which may lend the frame the
 * microphone (protocol/02-doors.md, "Staying joined"). Drawn in this client's own words and icon, whatever the world
 * calls it, so that what the visitor pressed is what it says: a world can't dress another row as it, or it as another.
 */
export const MIC_ROW = "room-mic";
/** How long after the visitor pressed the world's microphone row its asking for the microphone is taken as that press. */
export const MIC_PRESS_MS = 3000;

/**
 * A world's row as the menu draws it. `micLent` is whether this client has lent the frame the microphone: a world that
 * wasn't lent it can't have it on, so its microphone row is drawn off whatever it says (`on` is the world's word, and a
 * row reading "Turn microphone off" whose press lends it would turn it on against what the visitor meant).
 */
const itemOf = (row: MenuRow, sent?: unknown, from?: string, micLent = true, world?: string): UiItemView => ({
  ...(from ? { from } : {}),
  ...(world ? { world } : {}),
  id: `${WORLDS}${row.id}`,
  label: row.id === MIC_ROW ? (row.on && micLent ? "Turn microphone off" : "Turn microphone on") : row.label,
  icon: row.id === MIC_ROW ? (row.on && micLent ? "mic" : "micOff") : iconOf(row.icon),
  on: row.id === MIC_ROW ? row.on === true && micLent : (row.on ?? null),
  tone: row.id === MIC_ROW ? "normal" : (row.tone ?? "normal"),
  key: "",
  short: row.id === MIC_ROW ? "Mic" : (row.short ?? row.label),
  kind: row.id === MIC_ROW ? "button" : row.kind,
  ...(row.kind === "copy" ? { copy: row.copy ?? "" } : {}),
  ...(row.kind === "file" ? { accept: row.accept ?? [] } : {}),
  ...(row.kind === "line" && row.progress !== undefined ? { progress: row.progress } : {}),
  color: row.color ?? "",
  mark: iconOf(row.mark),
  faint: row.faint === true,
  ...((sent ?? row.picture) !== undefined ? { picture: () => (sent ?? row.picture) as CanvasImageSource } : {}),
});

const cardOf = (card: MenuCard, sent?: unknown, latest?: () => unknown): UiCard => ({
  title: card.title,
  tag: card.tag ?? "",
  // Only ever so for a page of the client's own: the core's reader drops it from any other world.
  proven: card.proven === true,
  sub: card.sub ?? "",
  copy: card.copy ?? "",
  text: card.text ?? "",
  // An address a world names is never fetched: a world's picture crosses as a bitmap, or not at all.
  picture: "",
  color: card.color ?? "",
  now: card.now ?? [],
  // A turning card is a thing, drawn large and again each frame from the newest picture the world sent of it (several
  // a second, while its tab is shown): nothing in the menu is laid out again for each one.
  ...(card.turning && latest
    ? { draw: () => (latest() as CanvasImageSource | undefined) ?? null }
    : (sent ?? card.picture) !== undefined
      ? { face: (sent ?? card.picture) as CanvasImageSource }
      : {}),
  ...(card.acts ? { acts: card.acts.map((id) => `${WORLDS}${id}`) } : {}),
});

/**
 * What the client's menu draws over a world: the client's own view, with what the world described laid in.
 *
 * - The world's name and address head it; how much room the console takes, and whether the keys are the world's,
 *   are the world's to say.
 * - A tab every place has keeps the client's name and icon for it, and the client's rows come first in it.
 * - A tab of the world's own stands after every other, and carries the world's name.
 * - The bar: what is in the visitor's hand does first (`hand`, "Fire" and "Reload"), since it is what they are
 *   doing; then the client's own keys (Home); then the world's keys while there are fewer than six in all; then the
 *   things the visitor keeps there (`kept`). When it is full, the world's keys are what is left off, last first.
 *   Nothing in the hand, of the client's or kept is left off: the bar scrolls past the screen's edge instead. The
 *   visitor's pinned tabs follow.
 * - The look is the visitor's own. A world's colour doesn't tint the menu.
 */
export function mergeView(base: UiView, world: MenuWorld | null, from: { address: string; pins: readonly string[]; pictures?: ReadonlyMap<string, unknown>; micLent?: boolean; accent?: string }): UiView {
  if (!world) return base;
  const order = (id: string) => {
    const i = STANDARD_TABS.indexOf(id);
    return i === -1 ? STANDARD_TABS.length : i;
  };
  const sections: UiSectionView[] = base.sections.map((s) => ({ ...s, items: [...s.items] }));
  const own: UiSectionView[] = [];
  const onBar: UiItemView[] = [];
  for (const said of world.sections) {
    const standard = standardTab(said.id);
    // In a tab the menu has its own name for, a world's rows carry the world's name, and stand below the menu's own.
    const whose = world.title || from.address;
    const there = sections.find((s) => s.id === said.id);
    // Their agents are shown once. Only a page of this client's own says such a tab (core leaves any other's out), for the
    // headset, where it draws its own menu; under this one the client's own stands, whole and alone.
    if (there && said.id === "agents") continue;
    // A row a world of an older kit still describes that is the visitor's own, and so this client's: it is drawn once,
    // the client's (`KEPT_ABOVE`).
    const rows = there ? said.rows.filter((row) => !(KEPT_ABOVE.includes(row.id) && there.items.some((i) => i.id === row.id))) : said.rows;
    const items = rows.map((row) => itemOf(row, from.pictures?.get(row.id), standard ? whose : undefined, from.micLent !== false, whose));
    for (const [i, row] of rows.entries()) if (row.bar) onBar.push(items[i]!);
    const cardKey = `${MENU_CARD_PICTURE}${said.id}`;
    // A card of the world's says whose it is, as the world's rows do, wherever it stands.
    const card = said.card ? { ...cardOf(said.card, from.pictures?.get(cardKey), () => from.pictures?.get(cardKey)), world: whose } : null;
    if (there) {
      there.items.push(...items);
      there.card ??= card;
      // A world's words are never the menu's own: kept apart, to be shown after them under the world's name.
      if (there.id === "help" && (helpReadsLog(there.items) || helpReadsLog(said.rows))) {
        // The log is open, this client's or the world's: neither's words on the place stand under it.
        there.note = "";
      } else if (said.note && there.id === "sound") {
        // Sound's note is in two parts, each said by the page it is true of (sound-note.ts): what the place plays is
        // the world's, and where the visitor's own music is kept is the client's. Both said it all, and the client's
        // "no music of its own" stood over the world's "plays its own music" (found 2026-12-11, Worlds' triage).
        const split = soundNoteAbove(there.note, said.note);
        there.note = split.clients;
        if (split.worlds) there.said = { from: whose, note: split.worlds };
      } else if (said.note) there.said = { from: whose, note: said.note };
      continue;
    }
    const section: UiSectionView = {
      id: said.id,
      // A tab of the world's own carries the world's name, so that it is never taken for one of the visitor's.
      label: standard ? standard.label : `${said.label ?? said.id} · ${world.title || from.address}`.slice(0, MENU_LIMITS.label),
      icon: standard ? standard.icon : iconOf(said.icon),
      // In a tab of the world's own the name is on the tab, and its note is plainly its own.
      note: standard ? "" : (said.note ?? ""),
      ...(standard && said.note ? { said: { from: whose, note: said.note } } : {}),
      card,
      items,
      pinned: from.pins.includes(said.id),
    };
    if (standard) sections.push(section);
    else own.push(section);
  };
  // What is in the hand does: in the visitor's Bag where this client has one, after the client's own rows, under the
  // world's name. On this client's bar they come after all of its own keys, with the world's, and a world writes their
  // words: so one that could pass for a key of this client's own (its icon, its words, or this client's name) is not
  // taken.
  const ownKeys = base.hotbar.filter((i) => !i.kept);
  const ownIcons = new Set(ownKeys.flatMap((i) => (i.icon ? [i.icon] : [])));
  const ownWords = [base.title, ...ownKeys.flatMap((i) => [i.label, i.short])].map((w) => w.trim()).filter((w) => w.length >= 2);
  const says = (text: string, word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(text);
  const passesForOwn = (row: MenuRow) => (!!row.icon && ownIcons.has(row.icon as IconName)) || [row.label, row.short ?? ""].some((text) => ownWords.some((word) => says(text, word)));
  const hand = (world.hand ?? []).filter((row) => !passesForOwn(row)).map((row) => itemOf(row, from.pictures?.get(row.id), world.title || from.address, true, world.title || from.address));
  // Below the client's own rows in the Bag, as every row of a world's is in a tab both fill: never among or above them.
  sections.find((s) => s.id === "bag")?.items.push(...hand);
  // In the menu's own order, the client's own extra tabs after, and the world's own last of all.
  const shown = [...sections.map((s, i) => ({ s, i })).sort((a, b) => order(a.s.id) - order(b.s.id) || a.i - b.i).map((x) => x.s), ...own];
  // The client's keys and the world's, then the things the visitor keeps on their bar themselves (`kept`), after all
  // of a place's own: their order is theirs, wherever they are.
  const placeKeys = base.hotbar.filter((i) => !i.kept);
  // The client's own keys first, its leading ones in their order (the main place, Home); then the world's, never among
  // or before the client's: its leading one (joining its room), what is in hand, then the rest while there is room. A
  // world's key is drawn as the world's (`world`), so it is never taken for one of the client's whatever it says.
  const bare = (id: string) => (id.startsWith(WORLDS) ? id.slice(WORLDS.length) : id);
  const leadOf = (keys: UiItemView[]) => BAR_FIRST.flatMap((id) => {
    const key = keys.find((i) => bare(i.id) === id);
    return key ? [key] : [];
  });
  const clientLead = leadOf(placeKeys);
  const worldLead = leadOf(onBar);
  const worldRest = onBar.filter((i) => !worldLead.includes(i));
  const room = Math.max(0, BAR_MOST - hand.length - placeKeys.length - worldLead.length);
  const bar = [...clientLead, ...placeKeys.filter((i) => !clientLead.includes(i)), ...worldLead, ...hand, ...worldRest.slice(0, room), ...base.hotbar.filter((i) => i.kept)];
  const keyOf = new Map(bar.map((item, i) => [item.id, String(i + 1)]));
  for (const s of shown) s.items = s.items.map((item) => ({ ...item, key: keyOf.get(item.id) ?? "" }));
  // The world's own tile beside the arch: its tabs leave the client's strip and are opened by it, in the world's colour.
  const tile = world.tile;
  const tileTabs = tile && !tile.press ? (tile.tabs ?? []).filter((id) => own.some((s) => s.id === id)) : [];
  for (const s of shown) if (tileTabs.includes(s.id)) s.world = true;
  return {
    ...base,
    world: tile && (tile.press || tileTabs.length) ? { name: tile.name, icon: iconOf(tile.icon), accent: from.accent ?? base.theme.accent, tabs: tileTabs, press: !!tile.press, toggle: !!tile.press && tile.toggle === true } : null,
    title: world.title || base.title,
    address: from.address,
    target: world.target[0] ?? "",
    detail: world.target.slice(1),
    loading: world.loading,
    // Drawn as every world is (spec §21.3): hidden where it chose that, quiet while a round is played, else full.
    presence: world.level === "hidden" ? "hidden" : world.playing ? "quiet" : "full",
    level: world.level,
    playing: world.playing === true,
    mouse: world.mouse === true,
    // Held in the world's left, drawn low on the left of its view: this page's lines stand on the right (ui/hud.ts).
    heldSide: world.state.heldSide === "left" ? "left" : base.heldSide,
    corner: world.corner ?? base.corner,
    keys: world.keys ? base.keys : { menu: null, hotbar: false, chat: null },
    sections: shown,
    hotbar: bar.map((item) => ({ ...item, key: keyOf.get(item.id) ?? "" })),
    pins: from.pins.flatMap((id, i) => {
      const tab = shown.find((x) => x.id === id);
      const n = bar.length + i + 1;
      return tab ? [{ id, label: tab.label, icon: tab.icon, key: n <= 9 ? String(n) : "" }] : [];
    }),
  };
}

export interface MenuBelowOptions {
  /** The client's own controls: the visitor's own tabs, and the way home. */
  controls: Controls;
  /**
   * Visitor's tabs this client doesn't yet run itself, and so still takes from a world (the core's
   * `MenuReadOptions.also`). None, for a client that runs them all.
   */
  also?: readonly string[];
  /** The visitor's settings as they are now. By default what this page's own parts of the kit say they are. */
  settings?: () => MenuSettings;
  /**
   * Take the visitor home: send the frame there, whatever the world in it does. `left` is true where the world
   * didn't go by itself in time, so what was in the visitor's hand is not carried.
   */
  home?: (left: boolean) => void;
  /**
   * A world reported settings the visitor changed in its headset session: comfort and layout only, already cleaned
   * (the core's `MENU_REPORTED`), and taken only while the world says its session is running. Left out, they become
   * the visitor's settings in this page (`changeSettings`), and so are said to the next world. A client that keeps
   * the visitor's settings somewhere of its own takes them here.
   */
  onReported?: (settings: TravelSettings) => void;
  /** Whether something a world sent as a picture may be kept. By default a bitmap within the limit on its size. */
  picture?: (value: unknown) => boolean;
  /**
   * A world handed up a picture or a clip to be saved, as the answer to the visitor's press on a row that saves:
   * already checked for its kind and size, and named by this page (the world's name, the date and time, an ending
   * from its kind). Left out, this page saves it to the device as a download. A client that keeps the visitor's
   * files somewhere of its own takes it here instead. Either way the visitor is told, for a moment, what was saved
   * and from which world; return words of the client's own to say those instead.
   */
  onSave?: (file: Blob, about: SavedAbout) => string | void;
  /**
   * Whether the visitor's own music is playing in this page. A world is told when that changes, and once as it
   * comes up if it is playing then, so that it steps its own music back and the two aren't heard on top of one
   * another. Nothing of the music itself is said: not its name, not where it is from. It is read whenever the
   * controls say something changed, which the kit's Sound controls do as a song starts and stops. Left out, no
   * world is told anything.
   */
  playing?: () => boolean;
  /**
   * This client's own record that the visitor was in the open room with their microphone on where they came from
   * (protocol/02-doors.md, "Staying joined"), for the place now in the frame (its origin, and the path its `here`
   * said): `{ joined: true, mic: true }`, or null. Asked once for each page that speaks the menu, and said in that
   * page's first word only. Never from a link: a world believes it only from a client it names itself.
   */
  room?: (place: { origin: string; path: string }) => MenuRoomWord | null;
  /**
   * How the visitor is seen, said in each page's first word (protocol/05-looks.md, "Your look goes with you"):
   * `{ look, avatar? }` with their look in its inline form and their look note's naddr, `{ look: null }` where they
   * chose to be seen plain, or undefined to say nothing (the world keeps what it has). Asked once for each page that
   * speaks the menu, with the same `place` as `room`.
   */
  look?: (place: { origin: string; path: string }) => { look: string | null; avatar?: string | null } | undefined;
  /**
   * The microphone, lent to the frame (protocol/02-doors.md, "The client has the menu"). A world asks for it
   * (`mic: "wanted"`) when the visitor presses its microphone row and the frame may not have it. The answer:
   * - `yours` where `lent()` says the frame has it already;
   * - `again` where this page's own user activation shows a real press, and `lend()` has lent it: this page sets the
   *   frame's `allow` (it owns the frame's attributes), turns its own switch on and keeps its own record that the
   *   microphone is on there. The world loads again to take it up, and this page's `room` says so in its first word;
   * - `no` otherwise: no press seen (a world can ask whenever it likes, and only a press of the visitor's lends the
   *   microphone), no way to lend it (this option left out), or `lend()` failed.
   */
  mic?: { lent(): boolean; lend(): void | Promise<void> };
  /**
   * This client's own fault log (`DebugLog`), made one with the world's in Help: `ClientLog`. Its switch is said to
   * every world as a setting (`faultLog`), whatever `settings` says of it. A world's report of it is never handed to
   * `onReported`: it is taken here, and only from a place `ours` names. Left out, Help has the world's log alone.
   */
  log?: ClientLog;
  /**
   * Draw this client's bar, menu and panels in the colours of the world in the frame, as the kit would have drawn
   * them without a frame (protocol/02-doors.md, "A client that keeps the screen"): the world's `{ nswp: "look" }`,
   * kept readable (`coloursFromLook`), handed to `controls` as the world's ask. The visitor's own choice of colours
   * still wins. A page that says none, or none within `LOOK_WAIT_MS` of coming up, has the client's own colours
   * back. The change fades over `LOOK_FADE_MS` where things move. On unless this is false.
   */
  worldColours?: boolean;
  /** For tests: whether this page has the visitor's user activation now. By default `navigator.userActivation.isActive`. */
  activation?: () => boolean;
  /**
   * The frame's first page had already finished loading when this was made. Say so if it may have: a `here` is
   * told apart from the next page's by whether a load is still waiting for one (below).
   */
  loaded?: boolean;
  /** For tests: where words from the frame are heard. By default this page's window. */
  hear?: { addEventListener(type: "message", fn: (e: MessageEvent) => void): void; removeEventListener(type: "message", fn: (e: MessageEvent) => void): void };
  /** For tests: this page's own origin. */
  origin?: string;
  /** For tests: the size of this page's window, in pixels. By default the window's own. */
  view?: () => { w: number; h: number };
  /** For tests: the time, in milliseconds. */
  now?: () => number;
}

/** What a client is told of something a world handed up to be saved. */
export interface SavedAbout {
  /** The name this page gave it. A world never names a file on the visitor's device. */
  name: string;
  /** The world it came from: its title, or its address where it has none. */
  world: string;
  kind: "picture" | "clip";
  type: MenuSaveType;
}

const ENDING: Record<MenuSaveType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/webm": "webm", "video/mp4": "mp4" };
/** A name for a saved file, from the world's name and the time: plain letters, digits and hyphens. */
const savedName = (world: string, kind: "picture" | "clip", type: MenuSaveType, at: Date): string =>
  `${
    world
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "world"
  }-${kind === "clip" ? "clip-" : ""}${at.toISOString().slice(0, 19).replace(/[T:]/g, "-")}.${ENDING[type]}`;

export interface MenuBelow {
  /** What the menu is mounted on: `mountMenu(below.port)`. */
  readonly port: WorldPort;
  /** The origin of the page that last said `here`, or "" before any has since the frame last loaded. */
  readonly origin: string;
  /** Whether that page speaks the menu's words. A client draws no menu over one that doesn't: it draws its own. */
  readonly speaks: boolean;
  /** What the world last described, as it was kept, or null. */
  readonly world: MenuWorld | null;
  /** Be told when any of those change. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * The menu that was mounted, so that the keys a world forwards act on it, and so that the world is told what of
   * its view the menu covers (`covers`): worked out here from the menu's own `cover()`, where its sheet is, and
   * where the frame is in this page. Nothing for a client to say. A menu with no `cover()` says nothing of it.
   */
  attach(menu: { pressKey(key: string): void; setOpen?(open: boolean, at?: string): void; cover?(): { top: number; bottom: number; left?: number; right?: number }; readonly tab?: string } | null): void;
  /** The visitor's own Home was pressed: the world is told, and they are taken home within `LEAVE_MS` whatever it does. */
  leave(): void;
  /**
   * The visitor's own "Sign out here" was pressed: the world is told to sign them out. It can only take away, and
   * the world does it without asking. Whether it did is read from `world.state.named`.
   */
  signOut(): void;
  /**
   * The visitor took something up in this menu's Bag, or put what they held away (`""`): the world is told. It
   * takes a thing in hand only if it is in their own bag as they signed it, and where it lets things be carried,
   * so this waits for the world to say what is in hand (`world.state.holding`) and resolves whether it is this.
   *
   * `script` is the mark of the item's own logic (its SHA-256), said only where the visitor has let that logic run,
   * in this menu: a thing that does things of its own is asked about before it is first held, and that asking is
   * the Bag's own, here. A world lets a thing's logic run unasked only for the very script named.
   */
  hold(item: string, how?: { tints?: Record<string, string>; script?: string }): Promise<boolean>;
  /**
   * Lend a tab of the client's own to the page in the frame, to draw in its own menu where the client's can't be seen
   * (a headset session), or take it back (null): protocol/02-doors.md, "A tab the client lends". Only to the page
   * that said `here`, and only until another comes up: lend again for each page that may have it. Whatever is lent,
   * that page can read and press, so lend only to one trusted as the visitor's own (BitPortal: a world announced by
   * a key they listed as theirs). Its conversation goes with it only where `letters` says it is the tab's.
   */
  lendTab(section: string | null, o?: LendOptions): void;
  dispose(): void;
}

/** How long after a world says it is making something to save the visitor is told so, if it hasn't come. */
const MAKING_SAID_MS = 1500;

const isBitmap = (value: unknown): boolean => typeof ImageBitmap !== "undefined" && value instanceof ImageBitmap && value.width <= MENU_LIMITS.picture && value.height <= MENU_LIMITS.picture;

/** The client's end of the port, for the frame the world is shown in. */
/** How long a page newly up in the frame has to say its colours before the client's own come back. */
export const LOOK_WAIT_MS = 1000;
/** How long a change of the colours takes to fade in, where things move. */
export const LOOK_FADE_MS = 400;
const LOOK_STEPS = 8;

export function portBelow(frame: HTMLIFrameElement, opts: MenuBelowOptions): MenuBelow {
  const { controls } = opts;
  // The world's colours on the client's own bar: the client's own first, and what is drawn now as the world's ask.
  const ownColours: WorldColours = controls.worldColours;
  let drawnColours: WorldColours = ownColours;
  let coloursAre = "";
  let fading: ReturnType<typeof setTimeout> | null = null;
  let coloursBack: ReturnType<typeof setTimeout> | null = null;
  const showColours = (to: WorldColours | null) => {
    if (coloursBack) clearTimeout(coloursBack);
    coloursBack = null;
    const key = to ? JSON.stringify(to) : "";
    if (key === coloursAre) return;
    coloursAre = key;
    if (fading) clearTimeout(fading);
    fading = null;
    const from = drawnColours;
    const goal = to ?? ownColours;
    const land = () => {
      drawnColours = goal;
      controls.setTheme(to ?? {});
      if (!to) showSkin(undefined);
    };
    if (!controls.theme.motion) return land();
    let step = 0;
    const next = () => {
      step += 1;
      if (step >= LOOK_STEPS) {
        fading = null;
        return land();
      }
      const t = step / LOOK_STEPS;
      drawnColours = { accent: mixHex(from.accent, goal.accent, t), ink: mixHex(from.ink, goal.ink, t), glass: mixHex(from.glass, goal.glass, t), warn: mixHex(from.warn, goal.warn, t) };
      controls.setTheme(drawnColours);
      fading = setTimeout(next, LOOK_FADE_MS / LOOK_STEPS);
    };
    next();
  };
  /** The world's skin on the client's own pieces, its four colours left to `showColours`. */
  let skinAre = "";
  const showSkin = (ui: unknown) => {
    const cleaned = ui === undefined ? null : cleanUi(ui);
    if (cleaned) for (const k of UI_SKIN.colours) delete cleaned.skin[k];
    const key = cleaned ? JSON.stringify(cleaned) : "";
    if (key === skinAre) return;
    skinAre = key;
    controls.setSkin(cleaned ?? undefined, { drawnNow: true });
  };
  /** The page in the frame changed: its colours stay until the next says its own, or says none in time. */
  const coloursMayGo = () => {
    if (opts.worldColours === false || coloursBack || !coloursAre) return;
    coloursBack = setTimeout(() => showColours(null), LOOK_WAIT_MS);
  };
  const hear: NonNullable<MenuBelowOptions["hear"]> = opts.hear ?? {
    addEventListener: (type, fn) => window.addEventListener(type, fn),
    removeEventListener: (type, fn) => window.removeEventListener(type, fn),
  };
  const self = opts.origin ?? location.origin;
  // The old "load people's files from anywhere" is never said down: it no longer means anything, and a client that
  // said "off" with everything else would have kept every world it showed to the visitor's hosts. The stricter
  // `filesOwnHosts` is said where the visitor chose it.
  // What is in hand is not said with the rest either: this page knows it only from the world, and saying it back
  // would be the world's own word returned to it. It is said when the visitor takes something up or puts it away
  // in this menu (`hold`, below), and once to the next page, in its first word (`heldAsTheyLeft`).
  const settingsNow = (): MenuSettings => {
    const { filesAnywhere: _notSaid, holding: _saidAtAPress, ...rest } = cleanMenuSettings(opts.settings ? opts.settings() : currentSettings());
    return opts.log ? { ...rest, faultLog: opts.log.on() } : rest;
  };
  /**
   * What was in their hand in the world they were last in, as this page's own settings say it (a Bag here says only
   * a thing in their own bag: bagging.ts): taken each time that world describes itself, and said once, to the next
   * page, so that what they held is in their hand there too (the owner, 2026-11-30: "why dont items stay in my hand
   * when i move from world to world?"). That page takes it up only where it is in their own bag (protocol/17-items.md).
   * A client whose own settings leave `holding` out says nothing here, and that is right too where it carries it on
   * the link its own Airlock builds, as BitPortal's shell does: the world hears it from the link. Not to be mended.
   */
  let heldAsTheyLeft: MenuSettings["holding"] = undefined;
  const watchers = new Set<() => void>();
  const viewers = new Set<() => void>();
  const sayers = new Set<(text: string, more?: string) => void>();
  const unsayers = new Set<(text: string) => void>();
  let origin = "";
  let speaks = false;
  let world: MenuWorld | null = null;
  /** What the world last described, as text: to tell a description said again from one that changed. */
  let worldText = "";
  /** The visitor's last press on a row that saves: what the world may still hand up for it, and until when. */
  let saving: { id: string; at: number; until: number; left: number; making: boolean } | null = null;
  const now = opts.now ?? (() => performance.now());
  /** Told that it is being made, if it hasn't come in a moment; and told once more if it never came. */
  let slow: ReturnType<typeof setTimeout> | null = null;
  let overdue: ReturnType<typeof setTimeout> | null = null;
  const forget = () => {
    saving = null;
    if (slow) clearTimeout(slow);
    if (overdue) clearTimeout(overdue);
    slow = overdue = null;
  };
  /** What the world in the frame was last told of the visitor's own music. A page newly up has been told nothing. */
  let saidPlaying = false;
  const sayPlaying = () => {
    const on = speaks && opts.playing?.() === true;
    if (on === saidPlaying) return;
    saidPlaying = on;
    if (speaks) say({ playing: on });
  };
  /** The pictures a world sent, each alone, by the id of the row it is for, or `card:<tab>` for a tab's card. */
  const pictures = new Map<string, unknown>();
  let menu: { pressKey(key: string): void; setOpen?(open: boolean, at?: string): void; cover?(): { top: number; bottom: number; left?: number; right?: number }; readonly tab?: string } | null = null;
  let open = false;
  /** The tab the menu shows, for `{ open: true, tab }`: nothing while it is down or has said none. */
  const tabNow = (): { tab?: string } => (open && menu?.tab ? { tab: menu.tab } : {});
  let saidSettings = "";
  let leaving: ReturnType<typeof setTimeout> | null = null;

  const changed = () => {
    for (const fn of [...viewers]) fn();
    for (const fn of [...watchers]) fn();
    // What a world says of itself is drawn in this page's menu (its name and address, in the marks), and can change
    // how much of the frame the menu covers. Found by the trial: the marks grew by a line as the name arrived.
    coversMayHaveChanged();
  };
  // What this page's menu covers of the world's view, said to the world so that it can keep what matters clear of
  // it (`covers`). The world's view is the frame. Each edge is how far the menu reaches into the frame from that
  // edge, for what is always there (the marks, the bar); the sheet, while it is up, is said as its box in the frame.
  // In pixels of the world's own page: a frame this page has scaled is measured as the world measures itself.
  // Said with the answer that this page has the menu, and after that only when a number changes, no oftener than
  // eight times a second. A sheet on its way up or down is not said until it has come to rest.
  const COVERS_MS = 125;
  const clock = opts.now ?? (() => performance.now());
  let saidCovers = "";
  let coversAt = -Infinity;
  let coversTimer: ReturnType<typeof setTimeout> | null = null;
  const coversNow = (): MenuCovers | "moving" | null => {
    if (!menu?.cover || typeof frame.getBoundingClientRect !== "function") return null;
    const f = frame.getBoundingClientRect();
    if (!(f.width > 0 && f.height > 0)) return null;
    const win = opts.view?.() ?? { w: innerWidth, h: innerHeight };
    const scale = frame.offsetWidth > 0 ? f.width / frame.offsetWidth : 1;
    const px = (n: number, most: number) => Math.min(MENU_LIMITS.covers, Math.round(Math.max(0, Math.min(n, most)) / scale));
    const c = menu.cover();
    const covers: MenuCovers = {
      top: px(c.top - f.top, f.height),
      bottom: px(f.bottom - (win.h - c.bottom), f.height),
      left: px((c.left ?? 0) - f.left, f.width),
      right: px(f.right - (win.w - (c.right ?? 0)), f.width),
    };
    const sheet = sheetOf(menu);
    if (sheet.moving) return "moving";
    if (sheet.box) {
      // As much of the sheet as is over the frame.
      const x0 = Math.max(sheet.box.x, f.left);
      const y0 = Math.max(sheet.box.y, f.top);
      const x1 = Math.min(sheet.box.x + sheet.box.width, f.right);
      const y1 = Math.min(sheet.box.y + sheet.box.height, f.bottom);
      if (x1 > x0 && y1 > y0) covers.sheet = { x: px(x0 - f.left, f.width), y: px(y0 - f.top, f.height), width: px(x1 - x0, f.width), height: px(y1 - y0, f.height) };
    }
    return covers;
  };
  const sayCovers = () => {
    coversTimer = null;
    if (!speaks) return;
    const covers = coversNow();
    if (covers === "moving") return void (coversTimer = setTimeout(sayCovers, COVERS_MS));
    if (!covers) return;
    const text = JSON.stringify(covers);
    if (text === saidCovers) return;
    saidCovers = text;
    coversAt = clock();
    say({ covers });
  };
  /** Something that may have changed what the menu covers: looked at once the page has drawn it, and not too often. */
  const coversMayHaveChanged = () => {
    if (coversTimer || !speaks) return;
    coversTimer = setTimeout(sayCovers, Math.max(50, coversAt + COVERS_MS - clock()));
  };
  // The buttons the world draws over its view (core `MenuWorld.buttons`: an item's Fire and Reload, the touch pad), where
  // they are in this page: so that the lines this page's menu says over the view keep clear of them, and so of what is
  // held under them, as the world's own menu's lines do (ui/hud.ts, "The lines said over the bar keep clear"). Without
  // it, three lines said by BitPortal's shell lay over Fire, the count and the sight on an upright phone (0.123.0).
  const stopButtons = addViewCover(() => {
    const boxes = speaks ? world?.buttons : undefined;
    if (!boxes?.length || typeof frame.getBoundingClientRect !== "function") return [];
    const f = frame.getBoundingClientRect();
    if (!(f.width > 0 && f.height > 0)) return [];
    const scale = frame.offsetWidth > 0 ? f.width / frame.offsetWidth : 1;
    // Each clipped to the frame's own rectangle in this page: a world speaks only for pixels it draws. One that clips to
    // nothing is dropped.
    return boxes.flatMap((b) => {
      const x0 = Math.max(f.left, f.left + b.x * scale);
      const y0 = Math.max(f.top, f.top + b.y * scale);
      const x1 = Math.min(f.right, f.left + (b.x + b.width) * scale);
      const y1 = Math.min(f.bottom, f.top + (b.y + b.height) * scale);
      return x1 > x0 && y1 > y0 ? [{ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }] : [];
    });
  }, "buttons");
  // The menu's bar laid out, grown or put away: said to the world with no other change to wait for.
  let stopMenuCover = () => {};
  const onResize = () => coversMayHaveChanged();
  if (typeof addEventListener === "function") addEventListener("resize", onResize);
  const watchFrame = typeof ResizeObserver === "function" && typeof frame.getBoundingClientRect === "function" ? new ResizeObserver(onResize) : null;
  watchFrame?.observe(frame);

  // A world asks for the menu to come up on a tab (`show`): one of its own rows was pressed. It is honoured, and
  // a world can never hold the menu up with it against the visitor, or move them about in it:
  //
  // - **It never puts the menu away.** Only the visitor does.
  // - **With the menu up, only in answer to a press.** The one reason to change tab under a visitor is that they
  //   pressed a row of the world's in this menu. So it is honoured only within a second of a press this page sent
  //   that world, and once for each press.
  // - **With the menu down, the visitor's closing wins.** For two seconds after they put the menu away, nothing a
  //   world says brings it back. If what they put away was a menu that `show` had brought up, and they pressed
  //   nothing in it, that rest doubles each time in a row, to a minute at the most; it goes back to two seconds
  //   once they press something in the menu, or put away a menu they brought up themselves.
  // - A tab this menu doesn't have is no tab named: the menu comes up where it last was.
  const SHOW_AFTER_PRESS_MS = 1000;
  const SHOW_REST_MS = 2000;
  const SHOW_REST_MOST_MS = 60_000;
  let pressedAt = -Infinity;
  const micLentNow = (): boolean => {
    try {
      return opts.mic ? opts.mic.lent() : true;
    } catch {
      return false;
    }
  };
  /** When the visitor last pressed the world's microphone row in this page's menu or bar (`MIC_ROW`). */
  let micPressedAt = -Infinity;
  let showRestUntil = -Infinity;
  let showStrikes = 0;
  let broughtByShow = false;
  let usedSinceShow = false;
  const shown = (tab: string | undefined) => {
    if (!menu?.setOpen) return;
    // Handed on as it was asked for, whether or not this menu has that tab just now: a world may ask for a tab of
    // its own before its description of it has arrived. The menu keeps the asking a short while, and a tab it
    // never has is the same as no tab named (hud.ts, `MENU_SHOW_KEEP_MS`).
    const at = tab;
    if (open) {
      if (clock() - pressedAt > SHOW_AFTER_PRESS_MS) return;
      pressedAt = -Infinity;
      if (at) menu.setOpen(true, at);
      return;
    }
    if (clock() < showRestUntil) return;
    broughtByShow = true;
    usedSinceShow = false;
    menu.setOpen(true, at);
  };
  /** A press in this menu went to the world: the visitor is using the menu, and the world may answer with a tab. */
  const pressed = () => {
    pressedAt = clock();
    usedSinceShow = true;
    showStrikes = 0;
  };
  /** The menu came up or went: kept, for what the next `show` may do. */
  const showKnows = (up: boolean) => {
    if (up) return;
    showStrikes = broughtByShow && !usedSinceShow ? Math.min(showStrikes + 1, 8) : 0;
    showRestUntil = clock() + Math.min(SHOW_REST_MOST_MS, SHOW_REST_MS * 2 ** showStrikes);
    broughtByShow = false;
  };

  /**
   * The answer to a world asking for the microphone (`mic` in the options). Lent only for a press this page saw itself:
   * the visitor's own press on the world's microphone row in this page's menu or bar, a moment ago, and this page still
   * active from it. A press anywhere in the frame makes this page active too, so activation alone would let a world ask
   * after any press of the visitor's (a step, a door) and be lent the microphone. A press in the world's own console
   * (in a headset, where the world draws everything) isn't seen here, and is answered `no`. One press lends once.
   */
  const micAnswer = async (): Promise<"yours" | "again" | "no"> => {
    const lender = opts.mic;
    if (!lender) return "no";
    try {
      if (lender.lent()) return "yours";
      const pressedMic = now() - micPressedAt <= MIC_PRESS_MS;
      const active = opts.activation ? opts.activation() : (globalThis.navigator as { userActivation?: { isActive: boolean } } | undefined)?.userActivation?.isActive === true;
      if (!pressedMic || !active) return "no";
      micPressedAt = -Infinity;
      await lender.lend();
      return "again";
    } catch {
      return "no";
    }
  };
  /** Only to the page that said `here`: never to whatever is in the frame now. */
  const say = (word: Record<string, unknown>) => {
    if (!speaks || !origin) return;
    try {
      frame.contentWindow?.postMessage({ ...word, nswp: "menu" }, origin);
    } catch {
      /* the frame has gone */
    }
  };
  // A tab of the client's own, lent to the page in the frame (lend-tab.ts): nothing lent to a page until it is lent to it.
  const lending = createLending(say, controls);
  const logRows = opts.log ? clientLogRows(controls, opts.log, { world: () => (speaks ? world : null), worldsId: WORLDS, say }) : null;
  /** Whether the world in the frame is on a site of this client's own, for its fault log. */
  const logOurs = () => opts.log?.ours?.(origin) === true;
  const drop = () => {
    lending.drop();
    logRows?.close();
    coloursMayGo();
    const had = !!world || speaks || !!origin;
    origin = "";
    speaks = false;
    world = null;
    worldText = "";
    forget();
    saidPlaying = false;
    pictures.clear();
    saidSettings = "";
    saidCovers = "";
    if (had) changed();
  };
  // A page says `here` as its script starts, which is usually before the frame's own load is told, and sometimes
  // after. So a `here` belongs to the load that is waiting for one, if one is; and otherwise to the load about to
  // come, which then keeps it. Every other load drops what was there: one world's name and tabs never stand over the
  // next page, or over a page that says nothing.
  // Which page a `here` came from can't be told where one before it loaded without a word: the next page's `here` is
  // then taken for that load, and its own load drops it. So after a load that drops, whoever is in the frame is asked
  // (NSWP-02): a page that is up says `here` again and describes itself again, and any other says nothing.
  let awaiting = opts.loaded === true;
  let early = false;
  const onLoad = () => {
    if (leaving) clearTimeout(leaving);
    leaving = null;
    if (early) {
      early = false;
      awaiting = false;
      return;
    }
    awaiting = true;
    drop();
    try {
      // To whoever is there, as nobody has said who that is: there is nothing in it but the question.
      frame.contentWindow?.postMessage({ nswp: "here", ask: true }, "*");
    } catch {
      /* nobody to ask */
    }
  };
  frame.addEventListener("load", onLoad);

  const onMessage = (e: MessageEvent) => {
    if (e.source !== frame.contentWindow || !e.data || typeof e.data !== "object") return;
    const data = e.data as { nswp?: unknown };
    if (data.nswp === "look") {
      // The world's colours, from the page that said `here` last and speaks the menu: the client's bar is drawn in them.
      if (opts.worldColours === false || !speaks || e.origin !== origin) return;
      const colours = coloursFromLook(data);
      if (colours) {
        // The world's own colour, for its tile beside the arch: whatever the client's bar is drawn in.
        worldAccent = colours.accent;
        showColours(colours);
        // Its skin, where it has one (protocol/11-the-visitors-console.md, "A world's skin"): the client's bar, menu
        // and panels drawn in it, with `hud` as the world draws it now. Its four colours are drawn above, fading.
        showSkin((data as { ui?: unknown }).ui);
      }
      return;
    }
    if (data.nswp === "here") {
      // The page that is up already, at another address of its own without a load (`again`): what it described stands
      // until it describes something else, so nothing on the bar goes or moves. Only from the page this menu is drawn
      // for, with no load since: after one it is another page, whatever it says.
      const again = (data as { again?: unknown }).again === true && speaks && !awaiting && e.origin === origin && menuVersionOf(data) > 0;
      if (!again) {
        coloursMayGo();
        // Another page: its tile and colour are its own to say.
        menuOf = "kit";
        worldAccent = undefined;
        // A new page is up in the frame. Said after its load, it is that load's; said before, it is the next one's.
        if (awaiting) awaiting = false;
        else early = true;
        world = null;
        worldText = "";
        forget();
        saidPlaying = false;
        pictures.clear();
        // What was lent was lent to the page before: this one has none until the client lends it again.
        lending.drop();
        logRows?.close();
        origin = typeof e.origin === "string" ? e.origin : "";
        speaks = menuVersionOf(data) > 0 && !!origin && origin !== "null";
      }
      if (speaks) {
        const settings = settingsNow();
        saidSettings = JSON.stringify(settings);
        // What they held where they were: said in this first word only, and then forgotten.
        // The same page still holds it, and nothing was left.
        const held = again ? undefined : heldAsTheyLeft;
        if (!again) heldAsTheyLeft = undefined;
        // And the client's own record of the room they came from: in this first word only.
        const place = { origin, path: typeof (data as { at?: unknown }).at === "string" ? ((data as { at?: string }).at ?? "") : "" };
        let room: MenuRoomWord | null = null;
        try {
          room = opts.room?.(place) ?? null;
        } catch {
          room = null;
        }
        // And how they are seen: a look and its note, or plain (null), or nothing said.
        let seen: { look: string | null; avatar?: string | null } | undefined;
        try {
          seen = opts.look?.(place);
        } catch {
          seen = undefined;
        }
        const looks = seen && (seen.look === null || typeof seen.look === "string") ? (seen.look === null ? { look: null, avatar: null } : { look: seen.look, ...(typeof seen.avatar === "string" ? { avatar: seen.avatar } : {}) }) : {};
        say({ has: true, v: menuVersionOf(data), settings: held === undefined ? settings : { ...settings, holding: held }, ...(room?.joined === true && room.mic === true ? { room: { joined: true, mic: true } } : {}), ...looks });
        // What the menu covers of this world's view, with the answer: a new page has been told nothing of it.
        saidCovers = "";
        if (coversTimer) clearTimeout(coversTimer);
        sayCovers();
        if (open) say({ open: true, ...tabNow() });
        // Their own music, if it is playing as this world comes up: said once, after the rest.
        sayPlaying();
      }
      return changed();
    }
    if (data.nswp !== "menu" || !speaks || e.origin !== origin) return;
    const word = readMenuWordUp(data, { own: origin === self, ...(opts.also ? { also: opts.also } : {}), picture: opts.picture ?? isBitmap });
    if (!word) return;
    if (word.what === "world") {
      // A world that says again what it said before has changed nothing, and nothing here is drawn again for it. A
      // menu drawn again is every row made anew: for a world speaking several times a second that was the whole menu
      // replaced each time, whatever it said (found by BitPortal, 2026-11-24, whose trial measured a row and found
      // an identical one in its place a step later). The kit's own world never repeats itself; any other may.
      // A description with a picture inside it (a row's or a card's: the protocol lets them carry a small one) is
      // always taken as changed: a picture that crossed between pages is never the same object twice and reads as
      // `{}` as text, so there is nothing to compare. Such a world is drawn again each time it speaks, as before.
      // The kit's own world never puts one inside: it sends each picture alone, by id.
      const pictured = word.world.sections.some((s) => s.card?.picture !== undefined || s.rows.some((r) => r.picture !== undefined));
      const text = pictured ? "" : JSON.stringify(word.world);
      if (world && text && text === worldText) return;
      worldText = text;
      // As a headset session begins or ends the other page draws the menu, and the fault log is read again there.
      if (world && world.state.headset.presenting !== word.world.state.headset.presenting) logRows?.close();
      world = word.world;
      heldAsTheyLeft = cleanMenuSettings(opts.settings ? opts.settings() : currentSettings()).holding;
      // A picture lasts as long as the thing it is of: gone with a row or a card the world no longer describes.
      const still = new Set(world.sections.flatMap((s) => [...s.rows.map((r) => r.id), ...(s.card ? [`${MENU_CARD_PICTURE}${s.id}`] : [])]));
      for (const key of [...pictures.keys()]) if (!still.has(key)) pictures.delete(key);
      return changed();
    }
    if (word.what === "key") return void menu?.pressKey(word.key);
    // A press on the tab this client lent the page: acted on only for an id it last lent, as that row's kind allows.
    if (word.what === "tabPress") return void lending.press(word.id, word.typed);
    if (word.what === "show") return void shown(word.show);
    if (word.what === "mic") {
      // Read now, as the word comes: the visitor's press in the frame is this page's activation too, for a moment.
      const asked = origin;
      void micAnswer().then((answer) => {
        if (origin === asked) say({ mic: answer });
      });
      return;
    }
    // Shown under the world's name: a world's words are never put in the client's mouth.
    const under = (words: string) => `${world?.title || new URL(origin!).host}: ${words}`;
    if (word.what === "say") {
      const text = under(word.say);
      for (const fn of [...sayers]) fn(text, word.more);
      return;
    }
    if (word.what === "unsay") {
      const text = under(word.unsay);
      for (const fn of [...unsayers]) fn(text);
      return;
    }
    // Only while its headset session runs, where only the world can draw the console.
    // Taken as the visitor's own, in this page, unless the client says what to do with them: each part here that
    // holds one takes it, and it is said to the next world with the rest.
    if (word.what === "settings") {
      if (!world?.state.headset.presenting) return;
      // The fault log's switch covers this client's own log: taken only from a place of its own, and by the log itself.
      const { faultLog, ...rest } = word.settings;
      if (faultLog !== undefined && opts.log && logOurs() && faultLog !== opts.log.on()) logRows!.setOn(faultLog);
      return void (opts.onReported ?? changeSettings)(rest);
    }
    // In a headset the world draws the one fault log, and asks for this client's part of it, or clears it.
    if (word.what === "log") {
      if (!world?.state.headset.presenting || !logOurs()) return;
      if (word.log === "clear") return void opts.log!.clear();
      return say({ log: opts.log!.on() ? opts.log!.parts(true) : [] });
    }
    // Something to save. Only as the answer to a press this page sent on a row that saves, for that row, in time,
    // and only so many: a world can't put a file on the visitor's device unasked. The name is this page's own.
    // The world is making what the press asked for, and it may take a while (a slow device). Only for the press
    // that is waiting, only in its first while, and only once: the press is then held open for longer, counted from
    // the press itself, so no world can hold one open by saying this again. The visitor is told, in this page's
    // words, and told again if nothing came of it.
    if (word.what === "making") {
      if (!saving || saving.id !== word.id || saving.making || saving.left < MENU_LIMITS.saves || now() > saving.until) return;
      const held = saving;
      held.making = true;
      held.until = held.at + MENU_MAKING_MS;
      const from = world?.title || host();
      const waiting = () => saving === held && held.left === MENU_LIMITS.saves;
      // Most pictures come at once, and then only the saving is said. One that hasn't come in a moment is said to
      // be on its way, so that a press is never met with nothing.
      slow = setTimeout(() => {
        slow = null;
        if (waiting()) controls.say(`${from} is making it. It will be saved when it is ready.`);
      }, MAKING_SAID_MS);
      overdue = setTimeout(() => {
        overdue = null;
        if (!waiting()) return;
        saving = null;
        controls.say(`Nothing came from ${from} to save. Press again to try once more.`);
      }, Math.max(0, held.until - now()));
      return;
    }
    if (word.what === "save") {
      if (!saving || saving.id !== word.id || now() > saving.until || saving.left < 1) return;
      saving.left--;
      const kind = word.type.startsWith("video/") ? "clip" : "picture";
      const from = world?.title || host();
      const name = savedName(from, kind, word.type, new Date());
      const own = opts.onSave ? opts.onSave(word.save, { name, world: from, kind, type: word.type }) : download(word.save, name);
      // Never silent: what was saved, and from which world, in this page's own words.
      controls.say(typeof own === "string" && own ? own.slice(0, MENU_LIMITS.say) : `${kind === "clip" ? "A clip" : "A picture"} from ${from} was saved${opts.onSave ? "" : " to this device"}.`);
      return;
    }
    // Only for a row or a card of the last description: a picture is never kept for something that isn't there.
    if (word.what === "picture" && world) {
      const there = world.sections.some((s) => (s.card && `${MENU_CARD_PICTURE}${s.id}` === word.id) || s.rows.some((r) => r.id === word.id));
      if (!there) return;
      const before = pictures.get(word.id);
      pictures.set(word.id, word.picture);
      // A turning card's picture is drawn from where it is kept, each frame (`cardOf`): the menu isn't laid out again
      // five times a second for it. The one it replaces is let go at once.
      const turning = world.sections.some((s) => s.card?.turning && `${MENU_CARD_PICTURE}${s.id}` === word.id);
      if (turning) {
        if (before && before !== word.picture) (before as { close?: () => void }).close?.();
        return;
      }
      changed();
    }
  };
  hear.addEventListener("message", onMessage);

  // The visitor changed a setting in this menu: the world hears, and applies what is its to apply.
  const stopControls = controls.subscribe(() => {
    sayPlaying();
    if (speaks) {
      const settings = settingsNow();
      const text = JSON.stringify(settings);
      if (text !== saidSettings) {
        saidSettings = text;
        say({ settings });
      }
    }
    for (const fn of [...viewers]) fn();
    // A setting can change the size of the bar and the marks (the size of text), or take them away (quiet).
    coversMayHaveChanged();
  });

  const rowOf = (id: string): MenuRow | null => {
    if (!world || !id.startsWith(WORLDS)) return null;
    const rowId = id.slice(WORLDS.length);
    for (const s of world.sections) for (const row of s.rows) if (row.id === rowId) return row;
    return world.hand?.find((row) => row.id === rowId) ?? null;
  };
  const host = () => {
    try {
      return origin ? new URL(origin).host : "";
    } catch {
      return "";
    }
  };

  /** Which menu the sheet shows: the world's own (its tile's tabs) or this client's. A new page starts at the client's. */
  let menuOf: "world" | "kit" = "kit";
  let worldAccent: string | undefined;
  const port: WorldPort = {
    // Whether the frame has the microphone, as this client lent it: only a client that lends it can say it hasn't. One
    // that has no way to lend it never lends on a press, so it takes the world's word for its row.
    view: () => {
      const view = mergeView(controls.view(), speaks ? world : null, { address: host(), pins: controls.pins, pictures, micLent: micLentNow(), ...(worldAccent ? { accent: worldAccent } : {}) });
      return logRows ? logRows.lay(view, speaks ? world : null) : view;
    },
    get menuOf() {
      return menuOf === "world" && speaks && world?.tile ? "world" : "kit";
    },
    set menuOf(next) {
      const to = next === "world" && speaks && world?.tile ? "world" : "kit";
      if (to === menuOf) return;
      menuOf = to;
      for (const fn of [...viewers]) fn();
    },
    // The world's tile, where it is a press of the world's own: said down to the one world that described it.
    pressWorld() {
      if (!speaks || !world?.tile?.press) return;
      if (!open) setTimeout(() => !open && frame.focus(), 0);
      controls.signal("press");
      say({ tile: true });
    },
    subscribe(fn) {
      viewers.add(fn);
      return () => void viewers.delete(fn);
    },
    run(id, typed, file) {
      // A press on anything of this page's takes the keys from the frame, and the world stops hearing them: walking
      // stops. So with the menu down they are given back once the press has been taken, whatever it did.
      if (!open) setTimeout(() => !open && frame.focus(), 0);
      if (!id.startsWith(WORLDS)) return controls.run(id, typed, file);
      const row = rowOf(id);
      // Only for something in the world's last description, and something that can be pressed.
      if (!row || row.kind === "line") return false;
      if (row.kind === "file") {
        // The file the visitor chose in this page's chooser, as it is, to the one world that described the row. It is
        // checked here whoever drew the menu: one of the kinds the row asked for, within the limit. Its own name goes
        // with it only where a name may; otherwise the file goes without one.
        const kind = file ? menuFileKind(file.type) : null;
        if (!file || !kind || !row.accept?.includes(kind) || file.size < 1 || file.size > MENU_LIMITS.file) return false;
        controls.signal("press");
        const name = (file as { name?: unknown }).name;
        pressed();
        say({ press: row.id, file: name === undefined || menuFileName(name) ? file : file.slice(0, file.size, file.type) });
        return true;
      }
      // A row that saves: what the world hands up for it, for a while after this press, is saved here.
      if (row.kind === "save") {
        forget();
        const at = now();
        saving = { id: row.id, at, until: at + MENU_SAVE_MS, left: MENU_LIMITS.saves, making: false };
      }
      controls.signal("press");
      pressed();
      // The visitor's own press, here, on the world's microphone row: the one thing that may lend the frame the
      // microphone, for a moment (`micAnswer`).
      if (row.id === MIC_ROW) micPressedAt = now();
      say({ press: row.id, ...(row.kind === "field" && typed !== undefined ? { field: typed.slice(0, MENU_LIMITS.field) } : {}) });
      return true;
    },
    say: (text, more) => controls.say(text, more),
    onSay(fn) {
      sayers.add(fn);
      const stop = controls.onSay(fn);
      return () => {
        sayers.delete(fn);
        stop();
      };
    },
    onUnsay(fn) {
      unsayers.add(fn);
      const stop = controls.onUnsay(fn);
      return () => {
        unsayers.delete(fn);
        stop();
      };
    },
    signal(name) {
      controls.signal(name);
      // The visitor changed tab with the menu up: the world is told which, so that it sends a turning card's pictures
      // only while that card is in sight.
      if (name === "menuTab") return void (open && say({ open: true, ...tabNow() }));
      if (name !== "menuOpen" && name !== "menuClose") return;
      open = name === "menuOpen";
      showKnows(open);
      say(open ? { open, ...tabNow() } : { open });
      coversMayHaveChanged();
      // While the menu is up this page has the keys, so nothing typed in it reaches the world. As it goes, they go
      // back to the frame: a page above a frame hears no key the frame doesn't forward, and the frame none while this
      // page has them.
      if (!open) frame.focus();
    },
    onSignal: (fn) => controls.onSignal(fn),
    setPinned: (tab, pinned) => controls.setPinned(tab, pinned),
    get presence() {
      return speaks && world ? (world.level === "hidden" ? "hidden" : world.playing ? "quiet" : "full") : controls.presence;
    },
    get theme() {
      return controls.theme;
    },
    get chat() {
      return controls.chat;
    },
    get feed() {
      return controls.feed;
    },
    get letters() {
      return controls.letters;
    },
  };

  return {
    port,
    get origin() {
      return origin;
    },
    get speaks() {
      return speaks;
    },
    get world() {
      return world;
    },
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    attach(next) {
      menu = next;
      stopMenuCover();
      stopMenuCover = onCoverChange(next, coversMayHaveChanged);
      coversMayHaveChanged();
    },
    leave() {
      if (leaving) return;
      const from = origin;
      say({ go: "home" });
      // The world may go by itself, carrying what the visitor carries: then the frame loads, and this is put away.
      // If it hasn't in `LEAVE_MS`, or it never spoke the words, the client takes them home itself.
      if (!speaks) return void opts.home?.(false);
      leaving = setTimeout(() => {
        leaving = null;
        if (origin === from) opts.home?.(true);
      }, LEAVE_MS);
    },
    signOut() {
      say({ sign: "out" });
    },
    lendTab(section, o) {
      if (!speaks && section !== null) return;
      lending.lend(section, o);
    },
    hold(item, how = {}) {
      if (!speaks) return Promise.resolve(false);
      say({ settings: { holding: item ? { item, ...(how.tints && Object.keys(how.tints).length ? { tints: how.tints } : {}), ...(how.script ? { script: how.script } : {}) } : "" } });
      const held = () => (world?.state.holding ?? "") === item;
      if (held()) return Promise.resolve(true);
      return new Promise<boolean>((resolve) => {
        const done = (ok: boolean) => {
          clearTimeout(giveUp);
          watchers.delete(look);
          resolve(ok);
        };
        const look = () => void (held() && done(true));
        const giveUp = setTimeout(() => done(held()), HOLD_MS);
        watchers.add(look);
      });
    },
    dispose() {
      if (leaving) clearTimeout(leaving);
      if (fading) clearTimeout(fading);
      if (coloursBack) clearTimeout(coloursBack);
      if (coloursAre) controls.setTheme({});
      if (skinAre) controls.setSkin(undefined);
      forget();
      lending.drop();
      frame.removeEventListener("load", onLoad);
      hear.removeEventListener("message", onMessage);
      stopControls();
      if (coversTimer) clearTimeout(coversTimer);
      if (typeof removeEventListener === "function") removeEventListener("resize", onResize);
      watchFrame?.disconnect();
      stopMenuCover();
      stopButtons();
      watchers.clear();
      viewers.clear();
      sayers.clear();
      unsayers.clear();
      menu = null;
    },
  };
}

/**
 * The client's own rows, under You, for signing in to the world in the frame and out of it. You is the visitor's
 * own tab, and a world never puts a row in it: a sign-in row under a world's name, naming a host, is exactly what a
 * visitor should never be taught to trust. So the world says only facts (`state.named`, `state.signIn`), and these
 * words are the menu's own, the same in every client.
 *
 * - Signing in opens the sign-in address's own panel for the world in the frame, which is the client's to do
 *   (`ask`): a world's word can't open it.
 * - Signing out tells the world, which does it without asking (`below.signOut`).
 * - Where the world names nothing that signs for a visitor, neither row is shown. Nor is signing out where it says
 *   it can't (`state.signOut` false): the press would do nothing.
 */
export function signInRows(below: Pick<MenuBelow, "world" | "signOut">, opts: { ask(): void; secure?(): void }): UiAction[] {
  const state = () => below.world?.state;
  const where = () => below.world?.title || "this world";
  /** A guest account has the world, by `state.guest`: told who they are, and offered an account and to secure this one. */
  const guest = () => !!state()?.named && !!state()?.guest;
  // In the You tab's words and order (docs/backlog/you-menu-overhaul.md): the client's own card says who they are
  // and its own main button signs in with their phone, so these are the smaller rows under it, each saying what it
  // does. No long line about guests: the card says it.
  return [
    {
      id: "world-sign-in",
      section: "you",
      icon: "key",
      hidden: () => !state() || (state()!.named && !guest()) || state()!.signIn === "none",
      label: () => (state()?.signIn === "asking" ? "Asking your sign-in address…" : state()?.signIn === "unanswered" ? "Your sign-in address didn't answer. Press to try again." : guest() ? "Other ways to sign in" : `Sign in to ${where()}`),
      detail: () => (guest() && state()?.signIn === "ready" ? "A passkey, a password, or a new account" : ""),
      short: "Sign in",
      act: () => opts.ask(),
    },
    {
      id: "world-secure",
      section: "you",
      icon: "keep",
      hidden: () => !guest() || !opts.secure,
      label: "Keep this guest as your account",
      detail: "It becomes a real account, with everything it has",
      short: "Keep",
      act: () => opts.secure?.(),
    },
    {
      id: "world-sign-out",
      section: "you",
      icon: "leave",
      hidden: () => !state()?.named || guest() || state()?.signOut === false,
      label: "Sign out",
      detail: () => `Here only: you become a guest in ${where()}`,
      short: "Sign out",
      act: () => below.signOut(),
    },
  ];
}
