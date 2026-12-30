/**
 * The client has the menu: the words between a world in a frame and the page above it that draws the visitor's
 * console (protocol/02-doors.md, "The client has the menu"; docs/plans/the-clients-menu.md).
 *
 * A client that keeps the screen can draw the console itself, above the world, so that it is the same in every
 * world. The world's own console steps aside and says a few words upward: what it is called, the tabs it fills,
 * and the state of the things only it can run. Presses on those come back down as words.
 *
 * This file is those words as data, and nothing else: what each side may say, the limits a client holds a world
 * to, and the reading of whatever arrives. Nothing here draws, sends or listens. Everything a world says is plain
 * data, shown as text; nothing in it is ever run. What is over a limit is left out, never cut to fit.
 *
 * Both sides read with these functions, so a world and a client built from different copies of the kit agree on
 * what a word means. The examples are `vectors/menu-words.json`.
 */
import { AVATAR_KIND, cleanItemsRule, type ItemsRule } from "./constants.js";
import { cleanSettings, type TravelSettings } from "./settings.js";
import { decodeLook } from "./avatar.js";
import { decodeNaddr } from "./nip19.js";

/** The version of these words this code speaks: what a world says as `menu` in its `here`, and a client as `v`. */
export const MENU_VERSION = 1;

/** What a client holds a world to, whatever it sends. */
export const MENU_LIMITS = {
  /**
   * Tabs in one description: 16 (was 12 until 2026-11-25, when BitPortal's room, with a guest's tabs, had 14 and lost
   * two without a word). Past it, the rest are left out, and said in the console (`readMenuWorld`).
   */
  sections: 16,
  /** Rows in one tab. */
  rows: 60,
  /** Rows in all. */
  allRows: 200,
  /** Characters in a row's label, and in any other short line. */
  label: 120,
  /** Pixels a side, for a picture. */
  picture: 256,
  /** Bytes of description, as JSON, without its pictures. */
  bytes: 65536,
  /** Tabs of its own a world may add. */
  ownTabs: 2,
  /** Rows in `hand`: what is in the visitor's hand does on its first and second press. */
  hand: 2,
  /** Characters in words shown for a moment. */
  say: 200,
  /** Characters in the rest of them, shown only when the visitor presses More beside them (`more`). */
  sayMore: 300,
  /** Characters of text a `copy` row carries. */
  copy: 2000,
  /** Characters typed into a `field` row. */
  field: 500,
  /** Characters in the world's name. */
  title: 80,
  /** Characters in a tab's note, and in what a card says at length. */
  note: 400,
  /** Bytes in a file the visitor chose for a `file` row: 64 MB. */
  file: 64 * 1024 * 1024,
  /** Characters in that file's own name. A longer name is left out, and the file goes without one. */
  fileName: 255,
  /** Bytes in a picture or a clip a world hands up to be saved: 64 MB. */
  save: 64 * 1024 * 1024,
  /** How many a world may hand up in answer to one press. */
  saves: 12,
  /** Pixels, for any number in what a client says its menu covers of a world's view, and in a world's `buttons`. */
  covers: 8192,
  /** Boxes in a world's `buttons`: the buttons it draws over its view, which a client's lines keep clear of. */
  buttons: 8,
  /** Characters in a message of a conversation a client lends a world (`clientTab.letters`): a session's 8,000. */
  letter: 8000,
  /** Lines of that conversation, the newest: older ones stay with the client. */
  letterLines: 60,
  /** Reports in a client's answer with its fault log, and characters in all of it as JSON. */
  logParts: 3,
  log: 65536,
} as const;

/**
 * How long a framed world waits for a client to say it has the menu, before drawing its own. 100 ms (300 until
 * 2026-11-25): a world under a page that says nothing is that much late with its menu, for every visitor, and a
 * client that has the menu answers from its first script. Not less without timing a real client on a real phone:
 * a world that gives up too soon shows its own menu under its client's (docs/plans/the-clients-menu.md, section 6).
 */
export const MENU_WAIT_MS = 100;
/**
 * How long a menu keeps an asking for a tab it doesn't have yet (`show`, or a world's own "show this tab"). A world
 * may ask for a tab of its own a moment before whoever draws the menu has heard of that tab; the menu comes up
 * where it last was, and goes to the tab if it arrives within this, unless the visitor has chosen a tab meanwhile
 * or put the menu away. Two seconds: a world says a changed description within an eighth of a second of the
 * change, and a slow device a few times that, so two seconds has room to spare; and it is short enough that a tab
 * arriving later doesn't move a visitor who has settled on another.
 */
export const MENU_SHOW_KEEP_MS = 2000;
/** How long a client waits for a world to leave by itself, before taking the visitor home. */
export const LEAVE_MS = 1000;
/** How long after a press on a `save` row a client still takes what the world hands up for it. */
export const MENU_SAVE_MS = 10_000;
/**
 * How long that press is held open instead, once the world has answered it with `making`: it heard the press and
 * is making what was asked for. A slow device takes longer than ten seconds over a picture, and a visitor who
 * pressed should not get nothing for it. It is still that one press, on that one row.
 */
export const MENU_MAKING_MS = 60_000;

/**
 * The visitor's own tabs. A world never fills, reads or presses them, and is never told what is in them.
 * (`figure` is "Your look" and `look` is "Display": the names are the kit's, and travel as pins already. `agents` is
 * BitAgents, the visitor's own agents.)
 */
export const MENU_VISITOR_TABS = ["you", "agents", "figure", "bag", "wallet", "files", "following", "messages", "look"] as const;
/**
 * The tabs every place has that a world fills: its room and people, its own doors under Travel, its keeper's list.
 * Several are filled by both: the client's own rows come first in them, and the world's stand below, under the
 * world's name. Sound, Help and Moving are of that kind. The volumes and the visitor's own music are the client's,
 * and a world adds what is its own (the piece it is playing); the client's help comes first, and a world's words
 * about itself are a note after it; how the visitor moves is the client's to switch, and a world adds what it does
 * for them (a jump). Nothing typed goes to a world from any of the three: a `field` row there is left out.
 */
export const MENU_WORLD_TABS = ["travel", "room", "people", "camera", "panels", "view", "scores", "achievements", "guests", "sound", "help", "moving"] as const;

/** The few keys that are the visitor's, which a world forwards while it has the keyboard. Never any other. */
export const MENU_KEYS = ["summon", "escape", "menu", "bar-next", "bar-prev", "bar-choose", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
export type MenuKey = (typeof MENU_KEYS)[number];

/**
 * Before a tab's id, for the picture of the card at its head: a card has no id of its own, so its picture is sent
 * as `{ picture, id: "card:people" }`. So that this can never be taken for a row's picture, no row's id may begin
 * with it: a row that does is left out as it is read.
 */
export const MENU_CARD_PICTURE = "card:";

/**
 * How many pictures a second a world sends of a turning card (`turning` on a card: "Your look"'s preview, a thing that
 * turns), and only while its tab is the one the client's menu shows (`{ open: true, tab }`). Under the eight a second
 * a client takes for one thing: enough to see it turn and a change show, a bitmap of 256 pixels at most each time.
 */
export const MENU_TURNING_HZ = 5;

/**
 * What kind of row it is. `copy` and `field` are done by the client itself, since the word of a press is not a
 * press in the world's page: `copy` carries text the client writes to the clipboard, and `field` is typed into.
 *
 * `file` and `save` are the two things a browser gives only to the page that was pressed, handed across instead.
 * A `file` row has the client's page open the browser's chooser and hand the chosen file down with the press. A
 * `save` row's press may be answered by the world handing a picture or a clip up, which the client's page saves.
 */
export const MENU_ROW_KINDS = ["button", "swatch", "tile", "line", "copy", "field", "file", "save"] as const;
export type MenuRowKind = (typeof MENU_ROW_KINDS)[number];

/**
 * The kinds of file a `file` row may ask for. A world names some of these and never "any file": the chooser offers
 * only them, and a file of another kind is not handed over. A file's kind is the first part of the type the
 * browser gives it (`image/png` is an `image`).
 */
export const MENU_FILE_KINDS = ["image", "video"] as const;
export type MenuFileKind = (typeof MENU_FILE_KINDS)[number];

/** What a world may hand up to be saved: a picture or a clip, of one of these types. Anything else is not read. */
export const MENU_SAVE_TYPES = ["image/jpeg", "image/png", "image/webp", "video/webm", "video/mp4"] as const;
export type MenuSaveType = (typeof MENU_SAVE_TYPES)[number];

export interface MenuRow {
  id: string;
  label: string;
  /** A word or two for where there is little room. */
  short?: string;
  /** A name from the console's own set of icons. A client leaves out a name it has no icon for. */
  icon?: string;
  kind: MenuRowKind;
  /** Whether it is so, for a row that is on or off. */
  on?: boolean;
  tone?: "primary" | "warn";
  /** A colour, as `#rrggbb`. */
  color?: string;
  /** A tile's small icon in its corner. */
  mark?: string;
  /** A tile drawn greyed, and still pressable. */
  faint?: true;
  /** The world would have it on the bar. */
  bar?: true;
  /** For a `line` row that says how far something is: 0 to 1, or null while it goes on and nobody knows how far. */
  progress?: number | null;
  /** For a `copy` row: the text. */
  copy?: string;
  /** For a `file` row: the kinds of file it takes. */
  accept?: MenuFileKind[];
  /** A small picture, as whatever the caller's own check let through (a bitmap, in a browser). */
  picture?: unknown;
}

/** A card at the head of a tab: who, or what, the tab is about just now. Every word on it is plain text. */
export interface MenuCard {
  title: string;
  tag?: string;
  /** The mark for a name their own client vouched for. Only ever kept from a page of the client's own origin. */
  proven?: true;
  sub?: string;
  /** Text to copy from it (a key in full). */
  copy?: string;
  text?: string;
  color?: string;
  /** What is so about them now, a line each. */
  now?: string[];
  /** Which of the tab's rows are about this card, by id. */
  acts?: string[];
  /**
   * A card about a thing that turns or changes as it is looked at ("Your look"'s preview): its picture comes alone
   * as `card:<tab>`, several a second (`MENU_TURNING_HZ`) while its tab is the one shown, and is drawn large, as a
   * thing and not a face.
   */
  turning?: true;
  picture?: unknown;
}

export interface MenuSection {
  id: string;
  /** For a world's own tab only: its name. The tabs every place has are named by the client. */
  label?: string;
  icon?: string;
  note?: string;
  card?: MenuCard;
  rows: MenuRow[];
}

/**
 * Where a world's own way of signing in stands, as a fact. The client words its own row from it ("Sign in",
 * "Asking again…", "It didn't answer"): a world never supplies those words, and never puts a row in You.
 *
 * - `none`: this world names nothing that signs for a visitor. There is no signing in here.
 * - `ready`: it can be asked, or has answered.
 * - `asking`: asked, and waiting on the visitor's sign-in address.
 * - `unanswered`: the sign-in address didn't answer.
 */
export const MENU_SIGN_IN = ["none", "ready", "asking", "unanswered"] as const;
export type MenuSignIn = (typeof MENU_SIGN_IN)[number];

/** The sets of tabs already said to be left out, so a description sent again and again says it once. */
const toldDropped = new Set<string>();
/**
 * A description with more tabs than a client takes: those past `MENU_LIMITS.sections` are left out, as any word over
 * a limit is, but said in the console with their ids, once for each set, so whoever made the place can see which.
 */
function tellDropped(rest: unknown[]): void {
  const ids = rest.map((r) => (isObject(r) && typeof r.id === "string" ? r.id.slice(0, 40) : "(no id)"));
  const key = ids.join(",");
  if (toldDropped.has(key)) return;
  if (toldDropped.size > 50) toldDropped.clear();
  toldDropped.add(key);
  globalThis.console?.warn?.(`nswp: this place's menu has more than ${MENU_LIMITS.sections} tabs; these are left out: ${ids.join(", ")}`);
}

/** The things every place has and only the world can run. */
export interface MenuState {
  room: { has: boolean; joined: boolean; mic: boolean | null; count: number };
  headset: { supported: boolean; presenting: boolean };
  /** Whether this world has the visitor's name. */
  named: boolean;
  /**
   * Whether who it has is a guest account (protocol/10-identity.md, "A guest"): a key their sign-in address made, not
   * yet secured. Only where `named`. A client words its own You rows from it: who they are as a guest, and Secure.
   */
  guest: boolean;
  /** Where the world's own way of signing in stands (`MENU_SIGN_IN`). */
  signIn: MenuSignIn;
  /**
   * Whether the world does anything at the client's own "Sign out". Only an exact `false` hides that row; left out, as
   * by a page from before this was said, the row is shown.
   */
  signOut?: boolean;
  /** The address of what is in their hand, or "". */
  holding: string;
  /**
   * The hand it is in, as the world draws it at a desk and on a phone: "left" only while something is held and it is
   * the left (drawn low on the left of the view), else "right". A client's lines said over the view then stand on the
   * right, so they never lie over it.
   */
  heldSide: "left" | "right";
  /** The world's rule for items. */
  items: ItemsRule;
  /** Whether the place has a hum under its music: the visitor's own switch for it is shown only where it does. */
  hum: boolean;
  /** Whether the place has an echo (its `acoustics.reverb`): the visitor's own "Room echo" is shown only where it does. */
  echo: boolean;
}

/** A world's description of itself, as a client keeps it after reading. */
export interface MenuWorld {
  title: string;
  level: "full" | "quiet" | "hidden";
  /** A round is being played: the bar and the title step aside until it ends (protocol/02-doors.md). */
  playing?: true;
  corner?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** The world's page holds the mouse just now: there is no pointer to press the client's menu with, so its button names its key. */
  mouse?: true;
  /** False while the world has taken every key. */
  keys: boolean;
  state: MenuState;
  /** What is pointed at: its name, then a few more lines about it. Empty for nothing. */
  target: string[];
  loading: { fraction: number | null; words: string } | null;
  sections: MenuSection[];
  /**
   * What the thing in the visitor's hand does now, its first and second press ("Fire", "Reload"; protocol/17-items.md,
   * "Pressing it"): buttons, two at most, which lead the client's bar as they lead the world's own. They are rows of
   * no tab, since the Bag they stand in is the visitor's own and no world fills it. Pressed by id, as any row is.
   * Left out while nothing in hand does anything, and on a touch screen, where the world draws them under the thumb.
   */
  hand?: MenuRow[];
  /**
   * The buttons this world draws over its own view, where a client's menu is above it: an item's thumb buttons (Fire,
   * Reload) and the touch pad, each a box in pixels of the world's page, from its top left. A client keeps the lines it
   * says over the view clear of them, as the world's own menu does (the owner, 2026-12-03: "hidden behind the HUB
   * bar"; BitPortal's picture at 0.123.0: three lines said by the shell over Fire, the count and the sight). Eight at
   * most. Left out while there are none.
   */
  buttons?: MenuBox[];
  /**
   * The world's own tile beside the client's arch (protocol/02-doors.md, "The world's tile"): its name and icon, and
   * either the tabs of its own it opens (in the client's sheet, in the world's colour) or a press of the world's own
   * (`press`, answered by `{ tile: true }`). A client that doesn't know it ignores it and shows the arch alone. Never
   * the arch's own name or icon (`MENU_TILE_REFUSED`), and only tabs of the world's own, never the visitor's.
   */
  tile?: MenuTile;
  /**
   * That this world keeps a fault log its client can work (protocol/02-doors.md, "The fault log"), and whether it is
   * open for reading just now. A client with a log of its own then draws the rows for both.
   */
  log?: { open: boolean };
}

/** One report of a client's fault log, as it answers a world with it. Read here for its shape only: the kit checks it. */
export interface MenuLogPart {
  /** This page of the client's, the one before it, or the last door the visitor went through. */
  which: (typeof MENU_LOG_PARTS)[number];
  /** The fixed words the report is written in. */
  words: Record<string, unknown>;
  report: Record<string, unknown>;
}
export const MENU_LOG_PARTS = ["now", "before", "door"] as const;

/** A world's tile as a client keeps it (`MenuWorld.tile`). */
export interface MenuTile {
  name: string;
  icon?: string;
  /** Tabs of the world's own in this description, in its order. Absent where it is a press. */
  tabs?: string[];
  press?: true;
  /**
   * With `press` alone: the arch is a toggle with the world's own interface (protocol/02-doors.md, "`tile`"). The
   * tile isn't drawn beside the arch; while the client's menu is open, the arch's own spot shows it, and a press there
   * puts the client's menu away (`{ open: false }`), back to the world's.
   */
  toggle?: true;
}

/** What a world's tile may not be: anything that could pass for the arch, the visitor's way out of any world. */
export const MENU_TILE_REFUSED = { names: ["bitportal", "menu", "bitportal's menu", "bitportal menu"], icons: ["menu", "door"], nameMost: 24 } as const;

/** A box in pixels of a page, from its top left: whole numbers, within `MENU_LIMITS.covers`. */
export interface MenuBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MenuReadOptions {
  /**
   * The page is of the client's own origin, exactly (its own room, its Airlock). Such a page may fill any tab, add
   * any number of its own, and put a `field` row anywhere. This is a client's rule about itself.
   */
  own?: boolean;
  /**
   * Visitor's tabs this client does not yet run itself, and so still takes from a world. A `field` row may stand
   * in one. Empty in a client that runs them all, which is what the protocol describes.
   */
  also?: readonly string[];
  /** Whether something sent as a picture may be kept: the caller's own check of its kind and size. No check, no pictures. */
  picture?: (value: unknown) => boolean;
}

/** A tab's name: a short plain word, as a pin's is (settings.ts). */
const TAB_NAME = /^[a-z][a-z0-9-]{0,11}$/;
const ICON_NAME = /^[a-z][a-z0-9-]{0,23}$/;
const COLOR = /^#[0-9a-f]{6}$/;
const LEVELS = ["full", "quiet", "hidden"] as const;
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
/** Control characters, and the marks that turn text round or hide in it. */
const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
const UNSEEN_BUT_LINES = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const count = (s: string): number => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};

/**
 * One line of plain text: anything unseen becomes a space, and the ends are trimmed. Undefined if it isn't text,
 * is empty, or is over `most` characters. Never cut to fit.
 */
function line(v: unknown, most: number): string | undefined {
  if (typeof v !== "string" || v.length > most * 4) return undefined;
  const s = v.replace(UNSEEN, " ").replace(/ {2,}/g, " ").trim();
  return s && count(s) <= most ? s : undefined;
}

/** Text carried whole, as it was written (to copy, or as it was typed): refused if anything in it is unseen. */
function whole(v: unknown, most: number): string | undefined {
  if (typeof v !== "string" || !v || v.length > most * 4 || UNSEEN_BUT_LINES.test(v)) return undefined;
  return count(v) <= most ? v : undefined;
}

/** An id is only ever compared, never shown: any text of a line's length with nothing unseen and no spaces. */
const id = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 && v.length <= MENU_LIMITS.label && !/\s/.test(v) && !UNSEEN_BUT_LINES.test(v) ? v : undefined);

/** Something sent as a file: a blob of at least one byte and at most `most`, or null. Never read, only measured. */
function fileOf(v: unknown, most: number): Blob | null {
  if (typeof Blob === "undefined" || !(v instanceof Blob)) return null;
  return Number.isInteger(v.size) && v.size > 0 && v.size <= most ? v : null;
}

/** The kind of a file, by the type the browser gives it (`image/png` is an `image`): one a row may ask for, or null. */
export function menuFileKind(type: unknown): MenuFileKind | null {
  if (typeof type !== "string" || type.length > 100) return null;
  const kind = type.slice(0, type.indexOf("/") === -1 ? 0 : type.indexOf("/")).toLowerCase();
  return (MENU_FILE_KINDS as readonly string[]).includes(kind) ? (kind as MenuFileKind) : null;
}

/**
 * A file's own name as it may go with the file: one line of plain text, `MENU_LIMITS.fileName` characters at most.
 * Undefined for anything else, and the file then goes without a name. Never cut to fit.
 */
export function menuFileName(name: unknown): string | undefined {
  return typeof name === "string" && !/[\\/]/.test(name) ? whole(name, MENU_LIMITS.fileName) : undefined;
}

/**
 * The type of something handed up to be saved, without what follows a `;` (a recorder adds how it packed a clip):
 * one of `MENU_SAVE_TYPES`, or null.
 */
export function menuSaveType(type: unknown): MenuSaveType | null {
  if (typeof type !== "string" || type.length > 100) return null;
  const plain = type.split(";")[0]!.trim().toLowerCase();
  return (MENU_SAVE_TYPES as readonly string[]).includes(plain) ? (plain as MenuSaveType) : null;
}

function readRow(raw: unknown, mayType: boolean, mayFile: boolean, o: MenuReadOptions): MenuRow | null {
  if (!isObject(raw)) return null;
  const rowId = id(raw.id);
  const label = line(raw.label, MENU_LIMITS.label);
  // An id that begins as a card's picture's does is no row's: a picture for it would be the card's.
  if (!rowId || !label || rowId.startsWith(MENU_CARD_PICTURE)) return null;
  const kind = raw.kind === undefined ? "button" : (MENU_ROW_KINDS as readonly unknown[]).includes(raw.kind) ? (raw.kind as MenuRowKind) : null;
  // A kind this doesn't know is left out: it is never guessed to be a button.
  if (!kind) return null;
  if (kind === "field" && !mayType) return null;
  if (kind === "file" && !mayFile) return null;
  const row: MenuRow = { id: rowId, label, kind };
  if (kind === "file") {
    // Only the kinds it names from the ones there are. A row that names none of them asks for nothing, and is left out.
    const asked: unknown[] = Array.isArray(raw.accept) ? raw.accept.slice(0, 8) : [];
    const accept = MENU_FILE_KINDS.filter((k) => asked.includes(k));
    if (!accept.length) return null;
    row.accept = accept;
  }
  if (kind === "copy") {
    const text = whole(raw.copy, MENU_LIMITS.copy);
    if (!text) return null;
    row.copy = text;
  }
  const short = line(raw.short, MENU_LIMITS.label);
  if (short) row.short = short;
  if (typeof raw.icon === "string" && ICON_NAME.test(raw.icon)) row.icon = raw.icon;
  if (typeof raw.on === "boolean") row.on = raw.on;
  if (raw.tone === "primary" || raw.tone === "warn") row.tone = raw.tone;
  if (typeof raw.color === "string" && COLOR.test(raw.color)) row.color = raw.color;
  if (kind === "swatch" && !row.color) return null;
  if (typeof raw.mark === "string" && ICON_NAME.test(raw.mark)) row.mark = raw.mark;
  if (raw.faint === true) row.faint = true;
  // In whole hundredths, and never rounded up to done. Anything but a number or null isn't said: the row is its words.
  if (kind === "line" && raw.progress === null) row.progress = null;
  else if (kind === "line" && typeof raw.progress === "number" && Number.isFinite(raw.progress)) row.progress = Math.floor(Math.min(1, Math.max(0, raw.progress)) * 100 + 1e-9) / 100;
  // Something to read, or to type into, is never on the bar. Nor is a row that takes a file: where the file goes
  // is written under it, and the bar has no room for that.
  if (raw.bar === true && kind !== "line" && kind !== "field" && kind !== "file") row.bar = true;
  if (raw.picture !== undefined && o.picture?.(raw.picture)) row.picture = raw.picture;
  return row;
}

function readCard(raw: unknown, o: MenuReadOptions): MenuCard | undefined {
  if (!isObject(raw)) return undefined;
  const title = line(raw.title, MENU_LIMITS.label);
  if (!title) return undefined;
  const card: MenuCard = { title };
  const tag = line(raw.tag, MENU_LIMITS.label);
  if (tag) card.tag = tag;
  // The mark for a name their own client vouched for is the client's to give. Drawn by the client on a world's
  // say-so, it would be the client vouching for what it hasn't checked: so it is taken only from the client's own
  // pages. A world may still write what it likes in `tag`, which is its own words.
  if (raw.proven === true && o.own) card.proven = true;
  const sub = line(raw.sub, MENU_LIMITS.label);
  if (sub) card.sub = sub;
  const copy = whole(raw.copy, MENU_LIMITS.copy);
  if (copy) card.copy = copy;
  const text = line(raw.text, MENU_LIMITS.note);
  if (text) card.text = text;
  if (typeof raw.color === "string" && COLOR.test(raw.color)) card.color = raw.color;
  if (Array.isArray(raw.now)) {
    const now = raw.now.slice(0, 8).flatMap((n) => line(n, MENU_LIMITS.label) ?? []);
    if (now.length) card.now = now;
  }
  if (Array.isArray(raw.acts)) {
    const acts = raw.acts.slice(0, 8).flatMap((a) => id(a) ?? []);
    if (acts.length) card.acts = acts;
  }
  if (raw.turning === true) card.turning = true;
  if (raw.picture !== undefined && o.picture?.(raw.picture)) card.picture = raw.picture;
  return card;
}

function readState(raw: unknown): MenuState {
  const s = isObject(raw) ? raw : {};
  const room = isObject(s.room) ? s.room : {};
  const headset = isObject(s.headset) ? s.headset : {};
  const has = room.has === true;
  const n = typeof room.count === "number" && Number.isFinite(room.count) ? Math.min(9999, Math.max(0, Math.floor(room.count))) : 0;
  return {
    room: { has, joined: has && room.joined === true, mic: has && typeof room.mic === "boolean" ? room.mic : null, count: has ? n : 0 },
    headset: { supported: headset.supported === true, presenting: headset.supported === true && headset.presenting === true },
    named: s.named === true,
    guest: s.named === true && s.guest === true,
    signIn: (MENU_SIGN_IN as readonly unknown[]).includes(s.signIn) ? (s.signIn as MenuSignIn) : "none",
    holding: id(s.holding) ?? "",
    heldSide: s.heldSide === "left" && id(s.holding) ? "left" : "right",
    items: cleanItemsRule(s.items),
    hum: s.hum === true,
    echo: s.echo === true,
    ...(typeof s.signOut === "boolean" ? { signOut: s.signOut } : {}),
  };
}

/**
 * What a row of `hand` may never carry: the icons of a client's own keys (its Home, and its menu's mark) and the
 * word "home". A world's two rows lead the client's bar, ahead of the client's own keys, so none of them may look
 * like one. A client also refuses one that carries its own name or the icon or words of any key of its own.
 */
export const MENU_HAND_REFUSED = { icons: ["home", "menu"], words: ["home"] } as const;
const handPassesFor = (row: MenuRow): boolean =>
  (!!row.icon && (MENU_HAND_REFUSED.icons as readonly string[]).includes(row.icon)) ||
  [row.label, row.short ?? ""].some((text) => MENU_HAND_REFUSED.words.some((word) => new RegExp(`(^|[^\\p{L}\\p{N}])${word}($|[^\\p{L}\\p{N}])`, "iu").test(text)));

/** Whether a world may fill this tab, and so whether its rows are taken: "world", "own" for one of its own, or null. */
function tabOf(name: string, o: MenuReadOptions): "world" | "own" | "visitor" | null {
  if ((MENU_WORLD_TABS as readonly string[]).includes(name)) return "world";
  if ((MENU_VISITOR_TABS as readonly string[]).includes(name)) return o.own || o.also?.includes(name) ? "visitor" : null;
  return "own";
}

/**
 * A world's description as a client keeps it: everything unknown, over a limit or not the world's to say left
 * out. Null if it isn't a description at all, or is over the limit on its size once read. Never throws.
 *
 * The work done is bounded whatever is sent: only the first tabs and rows up to the limits are looked at.
 */
export function cleanMenuWorld(input: unknown, opts: MenuReadOptions = {}): MenuWorld | null {
  if (!isObject(input)) return null;
  const world: MenuWorld = {
    title: line(input.title, MENU_LIMITS.title) ?? "",
    level: (LEVELS as readonly unknown[]).includes(input.level) ? (input.level as MenuWorld["level"]) : "full",
    keys: input.keys !== false,
    state: readState(input.state),
    target: [],
    loading: null,
    sections: [],
  };
  if ((CORNERS as readonly unknown[]).includes(input.corner)) world.corner = input.corner as NonNullable<MenuWorld["corner"]>;
  if (input.playing === true) world.playing = true;
  if (input.mouse === true) world.mouse = true;
  if (Array.isArray(input.target)) {
    const lines = input.target.slice(0, 6).map((t) => line(t, MENU_LIMITS.label));
    // Without a name for what is pointed at, the lines about it say nothing.
    if (lines[0]) world.target = lines.filter((t): t is string => !!t);
  }
  if (isObject(input.loading)) {
    const f = input.loading.fraction;
    world.loading = { fraction: typeof f === "number" && Number.isFinite(f) ? Math.round(Math.min(1, Math.max(0, f)) * 100) / 100 : null, words: line(input.loading.words, MENU_LIMITS.label) ?? "" };
  }

  const tabs = new Set<string>();
  const rows = new Set<string>();
  let own = 0;
  let all = 0;
  const sent = Array.isArray(input.sections) ? input.sections : [];
  if (sent.length > MENU_LIMITS.sections) tellDropped(sent.slice(MENU_LIMITS.sections));
  for (const raw of sent.slice(0, MENU_LIMITS.sections)) {
    if (!isObject(raw) || typeof raw.id !== "string" || !TAB_NAME.test(raw.id) || tabs.has(raw.id)) continue;
    const whose = tabOf(raw.id, opts);
    if (!whose) continue;
    const section: MenuSection = { id: raw.id, rows: [] };
    if (whose === "own") {
      // A tab of the world's own is named by the world, and there are only so many.
      const label = line(raw.label, MENU_LIMITS.label);
      if (!label || (!opts.own && own >= MENU_LIMITS.ownTabs)) continue;
      own++;
      section.label = label;
      if (typeof raw.icon === "string" && ICON_NAME.test(raw.icon)) section.icon = raw.icon;
    }
    tabs.add(raw.id);
    const note = line(raw.note, MENU_LIMITS.note);
    if (note) section.note = note;
    const mayType = !!opts.own || whose === "own" || whose === "visitor" || raw.id === "guests";
    // A file is taken only in Panels and in a world's own tabs.
    const mayFile = !!opts.own || whose === "own" || raw.id === "panels";
    for (const r of Array.isArray(raw.rows) ? raw.rows.slice(0, MENU_LIMITS.rows) : []) {
      if (all >= MENU_LIMITS.allRows) break;
      const row = readRow(r, mayType, mayFile, opts);
      // A press is by id, so an id said twice is the first one's.
      if (!row || rows.has(row.id)) continue;
      rows.add(row.id);
      section.rows.push(row);
      all++;
    }
    const card = readCard(raw.card, opts);
    if (card) {
      // A card's rows are this tab's own, and no others.
      if (card.acts) {
        const here = new Set(section.rows.map((r) => r.id));
        const acts = card.acts.filter((a) => here.has(a));
        if (acts.length) card.acts = acts;
        else delete card.acts;
      }
      section.card = card;
    }
    world.sections.push(section);
  }
  // What is in the hand: buttons only, two at most, each a row no tab has. Taken only while the world also says
  // something is in the hand, and never one that could pass for the client's own key (`MENU_HAND_REFUSED`): they
  // stand ahead of the client's Home on its bar, and a world writes their words.
  const hand = (Array.isArray(input.hand) && world.state.holding ? input.hand.slice(0, MENU_LIMITS.hand) : []).flatMap((r) => {
    const row = readRow(r, false, false, opts);
    if (!row || row.kind !== "button" || rows.has(row.id) || handPassesFor(row)) return [];
    rows.add(row.id);
    delete row.bar;
    return [row];
  });
  if (hand.length) world.hand = hand;
  // The buttons it draws over its view: boxes of whole pixels within the limit, eight at most. One with no width or
  // no height, or not a box, is left out by itself.
  const buttons = (Array.isArray(input.buttons) ? input.buttons.slice(0, MENU_LIMITS.buttons) : []).flatMap((b): MenuBox[] =>
    isObject(b) && pixels(b.x) && pixels(b.y) && pixels(b.width) && pixels(b.height) && b.width > 0 && b.height > 0 ? [{ x: b.x, y: b.y, width: b.width, height: b.height }] : [],
  );
  if (buttons.length) world.buttons = buttons;
  // The world's tile: a short plain name and one of the kit's icon names, never the arch's; its tabs only the world's
  // own tabs in this same description. A tile that opens nothing and presses nothing is left out.
  if (isObject(input.tile)) {
    const t = input.tile;
    const name = line(t.name, MENU_TILE_REFUSED.nameMost);
    const refused = !name || (MENU_TILE_REFUSED.names as readonly string[]).includes(name.toLowerCase().replace(/\s+/g, " "));
    const icon = typeof t.icon === "string" && ICON_NAME.test(t.icon) && !(MENU_TILE_REFUSED.icons as readonly string[]).includes(t.icon) ? t.icon : undefined;
    const ownTabs = new Set(world.sections.filter((x) => x.label !== undefined).map((x) => x.id));
    const tabs = Array.isArray(t.tabs) ? [...new Set(t.tabs.slice(0, MENU_LIMITS.sections).filter((id): id is string => typeof id === "string" && ownTabs.has(id)))] : [];
    if (!refused && name && (t.press === true || tabs.length)) world.tile = { name, ...(icon ? { icon } : {}), ...(t.press === true ? { press: true as const, ...(t.toggle === true ? { toggle: true as const } : {}) } : { tabs }) };
  }
  if (isObject(input.log)) world.log = { open: input.log.open === true };
  return menuBytes(world) > MENU_LIMITS.bytes ? null : world;
}

/** How big a description is, as the limit counts it: the bytes of its JSON, as UTF-8, without its pictures. */
export function menuBytes(world: MenuWorld): number {
  const text = JSON.stringify(world, (key, value: unknown) => (key === "picture" ? undefined : value));
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? (i++, 4) : 3;
  }
  return n;
}

/**
 * The visitor's settings as a client says them to a world: the settings that travel (settings.ts), and nothing a
 * link couldn't carry.
 *
 * Of where people's files come from, only the stricter choice is among them: `filesOwnHosts: true`, which keeps
 * files to the visitor's own hosts. Nothing above a world can loosen it. The older `filesAnywhere` is read as it
 * always was (`true` dropped, `false` kept) and no longer means anything to a world.
 */
export type MenuSettings = TravelSettings;

/** Settings as a client said them, cleaned as a link's are. Never throws. */
export function cleanMenuSettings(input: unknown): MenuSettings {
  return cleanSettings(input);
}

/**
 * The settings a world may report back, by name: comfort and layout, and nothing else. A world's report can never
 * turn a privacy switch on, or change who the visitor is, what they hold or what they see of other people. And their
 * size (`size`), which only a headset reads, and so only the world they wear it in: their own client keeps it for
 * the next world. "Drawn at my own size" (`ownSize`) is taken from a report only as off. "Keep a fault log" (`faultLog`)
 * covers the client's own log too, so a client takes it only from a world on a site of its own.
 */
export const MENU_REPORTED = ["headset", "intense", "turn", "hand", "narrow", "fade", "look", "fov", "wrist", "sound", "motion", "text", "tabs", "pins", "size", "mouseNoted", "faultLog"] as const;

/** What a client takes from the settings a world reported: the ones named in `MENU_REPORTED`, cleaned. Never throws. */
export function reportedSettings(input: unknown): TravelSettings {
  const clean = cleanSettings(input) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const name of MENU_REPORTED) if (clean[name] !== undefined) out[name] = clean[name];
  // "Drawn at my own size" only ever off: a world can keep a visitor's size back, never put it forward.
  if (clean.ownSize === false) out.ownSize = false;
  return out as TravelSettings;
}

/**
 * What of a world's view its client's menu covers (`covers`). In whole CSS pixels of the world's own view, which is
 * the world's page as its own script measures it. Each edge is how far the menu reaches in from that edge, for what
 * is always there (a bar, the marks); all four are always said, 0 where nothing is covered. `sheet` is the box of
 * the sheet while it is up, from the view's top left: said as a box and never as an edge, so that a view moved clear
 * of the edges stays still as the sheet comes and goes.
 */
export interface MenuCovers {
  top: number;
  bottom: number;
  left: number;
  right: number;
  sheet?: { x: number; y: number; width: number; height: number };
}

const pixels = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MENU_LIMITS.covers;
/**
 * What a client said its menu covers, or null if it is not that: carried whole or not at all. Every edge a whole
 * number of pixels within the limit, and all four there; a sheet, if one is said, a box of such numbers. A sheet
 * with no width or no height is no sheet. Whether a side is more than the view has, only the world knows: it reads
 * that as the whole side.
 */
function cleanCovers(input: unknown): MenuCovers | null {
  if (!isObject(input)) return null;
  const { top, bottom, left, right, sheet } = input;
  if (!pixels(top) || !pixels(bottom) || !pixels(left) || !pixels(right)) return null;
  if (sheet === undefined) return { top, bottom, left, right };
  if (!isObject(sheet) || !pixels(sheet.x) || !pixels(sheet.y) || !pixels(sheet.width) || !pixels(sheet.height)) return null;
  return { top, bottom, left, right, ...(sheet.width > 0 && sheet.height > 0 ? { sheet: { x: sheet.x, y: sheet.y, width: sheet.width, height: sheet.height } } : {}) };
}

/**
 * A client's own word, in its first `has` to a world it brought a visitor to, that they were in the open room where
 * they came from with their microphone on (protocol/02-doors.md, "Staying joined"): from the client's own record of
 * what that place reported, never from a link. A world believes it only from a client it names itself (its default
 * Airlock's site, its signer's, its listed clients), and only beside an arrival that says `joined`; then it opens the
 * microphone without a press.
 */
export interface MenuRoomWord {
  joined: true;
  mic: true;
}

/**
 * A client's answer to a world that asked for the microphone (`mic: "wanted"`, said up when the visitor pressed its
 * microphone row and the frame may not have it): protocol/02-doors.md, "The client has the menu".
 * - `yours`: the frame was lent the microphone already; the world opens it as it would anywhere.
 * - `again`: the client has just lent it, on the visitor's own press. The frame takes that up only when it loads again,
 *   so the world reloads itself, keeping where they stood, and the client's first word to the new page says the room
 *   and the microphone (`room`), which opens it without another press.
 * - `no`: not lent, and not lending it: no press of the visitor's was seen, or the client has no way to lend it. The world
 *   says the microphone is off here, and asks the browser for nothing.
 */
export type MenuMicAnswer = "yours" | "again" | "no";
const MIC_ANSWERS: readonly MenuMicAnswer[] = ["yours", "again", "no"];

/** Whether text is an naddr of a look note (kind 37301): what an arrival's `avatar` is. */
const naddrOfLook = (text: string): boolean => {
  try {
    return decodeNaddr(text).kind === AVATAR_KIND;
  } catch {
    return false;
  }
};

/**
 * A tab of the client's own, lent to the world in its frame to draw in the world's own menu, where the client's can't
 * be seen (a headset session: protocol/02-doors.md, "A tab the client lends"). Rows of four kinds, and the
 * conversation it has up, if any. The world draws it and sends presses back by id; the client acts on a press only
 * for an id it last lent. Whatever is lent, the world can read and press: a client lends only to a world it trusts
 * as the visitor's own.
 */
export interface MenuClientTab {
  id: string;
  label: string;
  icon?: string;
  note?: string;
  /** `button`, `line`, `field` and `copy` rows only. */
  rows: MenuRow[];
  letters?: MenuClientLetters;
}

/** The conversation a lent tab has up (the kit's letters view), as words: the newest lines that fit. */
export interface MenuClientLetters {
  /** What a press to send is for: `{ tabPress: id, typed }`. */
  id: string;
  with: string;
  title: string;
  lead: string;
  /** How the last thing sent went, in a few words. */
  said: string;
  /** A next message suggested, or "". */
  suggestion: string;
  /** The most characters a message may have. */
  limit: number;
  lines: MenuClientLine[];
}

export interface MenuClientLine {
  key: string;
  mine: boolean;
  who: string;
  /** Plain text: cut to `MENU_LIMITS.letter` characters, with anything unseen but line breaks and tabs taken out. */
  text: string;
  /** When, in seconds. */
  at: number;
  /** Still on its way, or not sent. Absent: sent, or arrived. */
  state?: "sending" | "failed";
}

const LENT_KINDS: readonly MenuRowKind[] = ["button", "line", "field", "copy"];
const UNSEEN_BUT_LINES_ALL = new RegExp(UNSEEN_BUT_LINES.source, "g");
/** A conversation's text, as shown: what can't be seen taken out, and cut to the limit. Display only: nothing is sent from it. */
const shownText = (v: unknown, most: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const s = v.slice(0, most * 4).replace(UNSEEN_BUT_LINES_ALL, "");
  if (!s.trim()) return undefined;
  return count(s) <= most ? s : `${[...s].slice(0, most - 1).join("")}…`;
};

/**
 * A lent tab as a world keeps it: everything unknown, over a limit or of another kind left out; the conversation's
 * oldest lines left out until the whole is within `MENU_LIMITS.bytes`. Null if it isn't a tab at all. Never throws.
 */
export function cleanMenuClientTab(input: unknown): MenuClientTab | null {
  if (!isObject(input)) return null;
  const tabId = id(input.id);
  const label = line(input.label, MENU_LIMITS.label);
  if (!tabId || !label) return null;
  const tab: MenuClientTab = { id: tabId, label, rows: [] };
  if (typeof input.icon === "string" && ICON_NAME.test(input.icon)) tab.icon = input.icon;
  const note = line(input.note, MENU_LIMITS.note);
  if (note) tab.note = note;
  const seen = new Set<string>();
  for (const raw of (Array.isArray(input.rows) ? input.rows : []).slice(0, MENU_LIMITS.rows)) {
    const row = readRow(raw, true, false, {});
    if (!row || !LENT_KINDS.includes(row.kind) || seen.has(row.id)) continue;
    seen.add(row.id);
    delete row.picture;
    delete row.bar;
    tab.rows.push(row);
  }
  if (isObject(input.letters)) {
    const l = input.letters;
    const lettersId = id(l.id);
    if (lettersId && !seen.has(lettersId)) {
      const limit = typeof l.limit === "number" && Number.isInteger(l.limit) && l.limit > 0 ? Math.min(l.limit, MENU_LIMITS.letter) : MENU_LIMITS.letter;
      const letters: MenuClientLetters = {
        id: lettersId,
        with: line(l.with, MENU_LIMITS.label) ?? "",
        title: line(l.title, MENU_LIMITS.label) ?? "",
        lead: line(l.lead, MENU_LIMITS.note) ?? "",
        said: line(l.said, MENU_LIMITS.label) ?? "",
        suggestion: shownText(l.suggestion, limit) ?? "",
        limit,
        lines: [],
      };
      const sent = Array.isArray(l.lines) ? l.lines.slice(-MENU_LIMITS.letterLines) : [];
      const lines: MenuClientLine[] = [];
      for (const raw of sent) {
        if (!isObject(raw)) continue;
        const key = id(raw.key);
        const text = shownText(raw.text, MENU_LIMITS.letter);
        if (!key || !text || typeof raw.at !== "number" || !Number.isFinite(raw.at)) continue;
        lines.push({ key, mine: raw.mine === true, who: line(raw.who, MENU_LIMITS.label) ?? "", text, at: Math.max(0, Math.floor(raw.at)), ...(raw.state === "sending" || raw.state === "failed" ? { state: raw.state } : {}) });
      }
      // The newest lines that fit, with the rest of the tab, in the size a description may have.
      let room = MENU_LIMITS.bytes - JSON.stringify({ ...tab, letters }).length;
      let from = lines.length;
      while (from > 0) {
        const size = JSON.stringify(lines[from - 1]).length + 1;
        if (size > room) break;
        room -= size;
        from--;
      }
      letters.lines = lines.slice(from);
      tab.letters = letters;
    }
  }
  return JSON.stringify(tab).length <= MENU_LIMITS.bytes ? tab : null;
}

/** A client's fault log as it was said: whole, or null. Whether the reports are what they say, the kit checks. */
function cleanLogParts(input: unknown): MenuLogPart[] | null {
  if (!Array.isArray(input) || input.length > MENU_LIMITS.logParts) return null;
  const parts: MenuLogPart[] = [];
  for (const p of input as unknown[]) {
    if (!isObject(p) || !isObject(p.words) || !isObject(p.report)) return null;
    const which = MENU_LOG_PARTS.find((w) => w === p.which);
    if (!which || parts.some((q) => q.which === which)) return null;
    parts.push({ which, words: p.words, report: p.report });
  }
  try {
    return JSON.stringify(parts).length <= MENU_LIMITS.log ? parts : null;
  } catch {
    return null; // something that goes round in itself
  }
}

/** What a client may say to a world. */
export type MenuWordDown =
  | {
      what: "has";
      has: true;
      v: number;
      settings: MenuSettings;
      room?: MenuRoomWord;
      /**
       * How the visitor is seen here, from their own client, in its first word (protocol/05-looks.md, "Your look goes
       * with you"): their look in its inline form (spec §4.2), or null where they chose to be seen plain. Absent where the
       * client said nothing of it, which changes nothing: an older client says nothing.
       */
      look?: string | null;
      /** Their look note (kind 37301) as an naddr, beside the look: null where plain, absent where nothing was said. */
      avatar?: string | null;
    }
  | { what: "has"; has: false }
  | { what: "settings"; settings: MenuSettings }
  | { what: "press"; press: string; field?: string; file?: undefined }
  /** The world's tile pressed, where it is a press of the world's own (`MenuTile.press`). */
  | { what: "tile" }
  | { what: "press"; press: string; file: Blob; kind: MenuFileKind; name?: string; field?: undefined }
  | { what: "open"; open: boolean; tab?: string }
  | { what: "go"; go: "home" }
  | { what: "sign"; sign: "out" }
  | { what: "playing"; playing: boolean }
  | { what: "covers"; covers: MenuCovers }
  | { what: "mic"; mic: MenuMicAnswer }
  /** A tab of the client's lent to the world to draw in its own menu, or null to take it back. */
  | { what: "clientTab"; tab: MenuClientTab | null }
  /** The visitor cleared the fault log in their client's menu; or the client's own reports, to a world that asked. */
  | { what: "log"; log: "clear" | MenuLogPart[] };

/** What a world may say to a client. */
export type MenuWordUp =
  | { what: "world"; world: MenuWorld }
  | { what: "key"; key: MenuKey }
  | { what: "say"; say: string; more?: string }
  /** A line it said that no longer holds: taken away if it is still up. */
  | { what: "unsay"; unsay: string }
  | { what: "settings"; settings: TravelSettings }
  | { what: "picture"; id: string; picture: unknown }
  | { what: "save"; id: string; save: Blob; type: MenuSaveType }
  | { what: "making"; id: string }
  | { what: "show"; show?: string }
  | { what: "mic"; mic: "wanted" }
  /** In a headset the visitor pressed "Read the fault log" (the client's part is wanted), or "Clear the fault log". */
  | { what: "log"; log: "wanted" | "clear" }
  /** A press on a row of a lent tab, or a message sent in its conversation (`typed`), by id. */
  | { what: "tabPress"; id: string; typed?: string };

const isMenu = (data: unknown): data is Record<string, unknown> => isObject(data) && data.nswp === "menu";
/** Only `settings`, `mic` and `log` are said both ways. A word with anything of the other side's in it is not this side's to read. */
const DOWN_ONLY = ["has", "v", "press", "field", "file", "open", "tab", "go", "sign", "playing", "covers", "room", "look", "avatar", "clientTab"] as const;
const UP_ONLY = ["world", "key", "say", "more", "unsay", "picture", "save", "id", "making", "show", "tabPress", "typed"] as const;
const hasAny = (data: Record<string, unknown>, names: readonly string[]): boolean => names.some((n) => data[n] !== undefined);

/**
 * A word from the page above, as a world reads it, or null if it is none of these words. One word says one thing:
 * the first of `has`, `settings`, `press`, `open`, `go`, `sign`, `playing`, `covers`, `mic`, `log` that is there. A word with anything in it that only a world
 * says is not read at all. Never throws.
 *
 * A `press` is given whatever its id: only the world knows what it last described, and it checks. A press may
 * carry what was typed (`field`) or a file the visitor chose (`file`), never both. A file is given with its kind
 * and, where it has one that may go with it, its name; the world checks the kind against the row it described.
 */
export function readMenuWordDown(data: unknown): MenuWordDown | null {
  if (!isMenu(data) || hasAny(data, UP_ONLY)) return null;
  if (data.has === true) {
    const v = typeof data.v === "number" && Number.isInteger(data.v) && data.v >= 1 ? Math.min(data.v, MENU_VERSION) : null;
    if (!v) return null;
    // The room, only as both words say it: anything else in it, or either missing, is no word about the room at all.
    const room = isObject(data.room) && data.room.joined === true && data.room.mic === true ? { room: { joined: true, mic: true } as MenuRoomWord } : {};
    // The look and its note, cleaned as an arrival's are: null is plain, said on purpose; anything unreadable is as if
    // nothing were said, so it changes nothing.
    const look = data.look === null ? { look: null } : typeof data.look === "string" && decodeLook(data.look).ok ? { look: data.look } : {};
    const avatar = data.avatar === null ? { avatar: null } : typeof data.avatar === "string" && naddrOfLook(data.avatar) ? { avatar: data.avatar } : {};
    return { what: "has", has: true, v, settings: cleanMenuSettings(data.settings), ...room, ...look, ...avatar };
  }
  if (data.has === false) return { what: "has", has: false };
  // A tab of the client's lent to this world, or taken back (null). Cleaned whole, or not a word at all.
  if (data.clientTab !== undefined) {
    if (data.clientTab === null) return { what: "clientTab", tab: null };
    const tab = cleanMenuClientTab(data.clientTab);
    return tab ? { what: "clientTab", tab } : null;
  }
  if (data.settings !== undefined) return isObject(data.settings) ? { what: "settings", settings: cleanMenuSettings(data.settings) } : null;
  if (data.tile === true) return { what: "tile" };
  if (data.press !== undefined) {
    const press = id(data.press);
    if (!press) return null;
    if (data.file !== undefined) {
      // Carried as it is or not at all: a press whose file is too big, empty or of no kind a row takes is not a press.
      if (data.field !== undefined) return null;
      const file = fileOf(data.file, MENU_LIMITS.file);
      const kind = file && menuFileKind(file.type);
      if (!file || !kind) return null;
      const name = menuFileName((file as { name?: unknown }).name);
      return { what: "press", press, file, kind, ...(name ? { name } : {}) };
    }
    if (data.field === undefined) return { what: "press", press };
    // What was typed is carried whole or not at all: a press whose text is over the limit is not a press.
    if (typeof data.field !== "string" || data.field.length > MENU_LIMITS.field * 4 || UNSEEN_BUT_LINES.test(data.field) || count(data.field) > MENU_LIMITS.field) return null;
    return { what: "press", press, field: data.field };
  }
  // The menu came up or went. Up, it may say which tab it shows (`tab`), said again whenever the visitor changes tab:
  // so that a world sends a turning card's pictures only while that card is in sight. A `tab` that is no id is no
  // tab named; with the menu down there is none.
  if (typeof data.open === "boolean") {
    const tab = data.open && data.tab !== undefined ? id(data.tab) : null;
    return { what: "open", open: data.open, ...(tab ? { tab } : {}) };
  }
  if (data.go === "home") return { what: "go", go: "home" };
  // Signing out of this world, at the visitor's press on their client's own row. It can only take away: the word
  // carries nothing, there is no word for signing in, and a world acts on it without asking.
  if (data.sign === "out") return { what: "sign", sign: "out" };
  // The visitor's own music is playing in the client's page, or has stopped: so that a world can be quiet under
  // it. One bit, and nothing else of it: not what is playing, how loud, or where in it. It only goes down.
  if (typeof data.playing === "boolean") return { what: "playing", playing: data.playing };
  // What of this world's view the client's menu covers: so that a world can keep what matters clear of it.
  if (data.covers !== undefined) {
    const covers = cleanCovers(data.covers);
    return covers ? { what: "covers", covers } : null;
  }
  // The client's answer to a world that asked for the microphone: one of three words and nothing else. `mic` is said
  // both ways, so it is read by what it says: "wanted" is a world's, and is no answer.
  if (data.mic !== undefined) return (MIC_ANSWERS as readonly unknown[]).includes(data.mic) ? { what: "mic", mic: data.mic as MenuMicAnswer } : null;
  // The fault log: cleared, or the client's own reports. "wanted" is a world's word, and is neither.
  if (data.log !== undefined) {
    const log = data.log === "clear" ? "clear" : cleanLogParts(data.log);
    return log ? { what: "log", log } : null;
  }
  return null;
}

/**
 * A word from the page in the frame, as a client reads it, or null if it is none of these words. One word says one
 * thing: the first of `world`, `key`, `say`, `unsay`, `settings`, `picture`, `save`, `making`, `show`, `mic`, `log` that is there. A word with anything in
 * it that only a client says is not read at all. Never throws.
 *
 * A `save` is read here for what it is (a picture or a clip, within the limit, for a row by id). Whether it is the
 * answer to a press this client sent, and in time, only the client knows, and it checks.
 */
export function readMenuWordUp(data: unknown, opts: MenuReadOptions = {}): MenuWordUp | null {
  if (!isMenu(data) || hasAny(data, DOWN_ONLY)) return null;
  if (data.world !== undefined) {
    const world = cleanMenuWorld(data.world, opts);
    return world ? { what: "world", world } : null;
  }
  if (data.key !== undefined) return (MENU_KEYS as readonly unknown[]).includes(data.key) ? { what: "key", key: data.key as MenuKey } : null;
  if (data.say !== undefined) {
    const text = line(data.say, MENU_LIMITS.say);
    if (!text) return null;
    // One line shown, and the rest of it behind More beside it: the rest is refused with the line where it isn't
    // plain words of its own size, so a word is never shown cut.
    if (data.more === undefined) return { what: "say", say: text };
    const more = line(data.more, MENU_LIMITS.sayMore);
    return more ? { what: "say", say: text, more } : null;
  }
  if (data.unsay !== undefined) {
    const text = line(data.unsay, MENU_LIMITS.say);
    return text ? { what: "unsay", unsay: text } : null;
  }
  if (data.settings !== undefined) return isObject(data.settings) ? { what: "settings", settings: reportedSettings(data.settings) } : null;
  if (data.picture !== undefined) {
    const row = id(data.id);
    return row && opts.picture?.(data.picture) ? { what: "picture", id: row, picture: data.picture } : null;
  }
  if (data.save !== undefined) {
    const row = id(data.id);
    const file = fileOf(data.save, MENU_LIMITS.save);
    const type = file && menuSaveType(file.type);
    return row && file && type ? { what: "save", id: row, save: file, type } : null;
  }
  // The world heard a press on a row that saves, and is making what was asked for: the row, by its id.
  if (data.making !== undefined) {
    const row = id(data.making);
    return row ? { what: "making", id: row } : null;
  }
  // The world asks for the menu to come up on a tab: one of its own rows was pressed ("Change how you look"). It
  // carries the tab's id and nothing else. A `show` that is no id is still the asking, with no tab named: the menu
  // comes up where it last was. Whether the client has that tab, and whether it honours the asking at all, only the
  // client knows. It is not the visitor's summons: it never puts a menu away.
  if (data.show !== undefined) {
    const tab = id(data.show);
    return tab ? { what: "show", show: tab } : { what: "show" };
  }
  // The visitor pressed the world's microphone row, and the world may not have the microphone in this frame: it asks
  // its client (protocol/02-doors.md, "The client has the menu"). It carries nothing else. Whether the visitor really
  // pressed, the client tells for itself, from its own page's activation: a world can say this whenever it likes.
  if (data.mic !== undefined) return data.mic === "wanted" ? { what: "mic", mic: "wanted" } : null;
  // The fault log, from a headset, where only the world draws the menu. Whether this world may have or clear the
  // client's own, the client decides from its origin.
  if (data.log !== undefined) return data.log === "wanted" || data.log === "clear" ? { what: "log", log: data.log } : null;
  // A press on a lent tab's row, or a message sent in its conversation. Read for what it is: whether the id is one
  // the client last lent, and may be typed into, only the client knows, and it checks. What was typed is carried
  // whole or not at all.
  if (data.tabPress !== undefined) {
    const press = id(data.tabPress);
    if (!press) return null;
    if (data.typed === undefined) return { what: "tabPress", id: press };
    const typed = whole(data.typed, MENU_LIMITS.letter);
    return typed ? { what: "tabPress", id: press, typed } : null;
  }
  return null;
}

/** Whether a `here` says the world speaks these words, and which version of them is spoken with it: the lower. 0 for none. */
export function menuVersionOf(here: unknown): number {
  if (!isObject(here) || here.nswp !== "here") return 0;
  return typeof here.menu === "number" && Number.isInteger(here.menu) && here.menu >= 1 ? Math.min(here.menu, MENU_VERSION) : 0;
}
