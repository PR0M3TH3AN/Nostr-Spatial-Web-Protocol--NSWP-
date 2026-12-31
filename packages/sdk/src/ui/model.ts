/**
 * The controls a world gives its visitor, as a list of things they can do.
 *
 * A world says what the actions are, once. Two renderers draw them: a HUD on a
 * flat screen (`mountHud`, in `nswp-sdk/ui`) and a console inside a headset
 * (`createConsole`, in `nswp-sdk/three`). They look nothing alike, and they
 * always offer the same things, because neither holds any of the logic.
 *
 *   const controls = createControls({ title: "My world", address: "example.org" });
 *   controls.add({ id: "home", section: "travel", label: "Go home", icon: "home", hotbar: true, act: () => portal.home() });
 *
 * Adding a button, a section, or a whole new kind of control later means
 * adding to this list. Nothing about either renderer has to change.
 */
import { cleanProgress } from "./how-far.js";
import { cleanMenuWorld, cleanSettings, cleanUi, PINS_MOST, UI_SKIN, uiHudNow, type MenuFileKind, type Meaning, type UiHud, type UiLook, type UiPiece, type UiSpec } from "@nswp/core";
import { arrivedSettings, reportSettings } from "../settings.js";
import { createMeansHub, type Means, type MeaningSaid, type MeantThing } from "../means.js";
import { createOffers, type PlaceOffer, type PlaceOffered } from "../offer.js";
import { helpReadsLog } from "./help.js";
import { createUiChat, type ChatView, type UiChat } from "./chat.js";
import { createUiFeed, type FeedView, type UiFeed } from "./feed.js";
import { createUiLetters, type LettersView, type UiLetters } from "./letters.js";
import { ICONS, type IconName } from "./icons.js";
import type { FieldFits } from "../keys.js";
import { createRowsNow, type RowIs, type RowNowView, type RowsNow } from "./row-now.js";
import { sayWorldLook } from "../client-frame.js";
import { onOwnLookChange, ownLookOn, setOwnLook } from "./own-look.js";
import { DEFAULT_THEME, resolveTheme, saveVisitorTheme, loadVisitorTheme, UI_PRESETS, type UiTheme } from "./theme.js";

/**
 * The kit's one-time questions on how a visitor moves (fps.ts, visitor-switches.ts, comfort-controls.ts). At a
 * desk each is asked by whoever draws the menu, which above a world is the client; so a world never describes
 * them to a client (menu-above.ts), and their ids need not be a client's. Not part of the package's entries.
 */
export const KIT_QUESTION_TABS: readonly string[] = ["how-you-move-desk", "how-you-move"];

type Text = string | (() => string);

/** A bar that is moved along: where it is, where it ends, and words for where it is. Each is asked for as it is drawn. */
export interface UiSlider {
  value(): number;
  max(): number;
  text?(): string;
}

export interface UiAction {
  id: string;
  /** What it says. A function is read again as things change, so the words follow what they describe. */
  label: Text;
  /** A function is read again as things change, like the label. */
  icon?: IconName | (() => IconName);
  /** Which group it belongs to. Sections the kit doesn't know are added after the ones it does. */
  section?: string;
  /**
   * What a press does. For a row the visitor types into (`kind: "field"`) it is given what they typed, at their
   * press and not before. Where the menu has no box to type in (a headset's console draws the row as a button),
   * it is given nothing, and asks for the text its own way. For a bar that is moved along (`kind: "slider"`) it is
   * given where it was moved to, as a number in text. For a row that takes a file (`kind: "file"`) it is
   * given the file the visitor chose, second, and nothing first; where the menu can show no chooser, nothing at all.
   */
  act(typed?: string, file?: Blob): void | Promise<void>;
  /** Leave it out while this returns true. */
  hidden?: () => boolean;
  /** For something that is on or off: whether it is on now. */
  on?: () => boolean;
  /** A function is read again as things change, like the label: a row that is the main button only some of the time. */
  tone?: "normal" | "primary" | "warn" | (() => "normal" | "primary" | "warn");
  /**
   * Whether, in a headset, only a press on the row itself is one. Beside any other row a press up to 1.5° off counts as
   * that row's (menu-aim.ts), since a held-out hand sways. The kit knows its own rows; a world's own takes only a press on
   * itself until it says `careful: false`. Say that of one that only opens, shows or changes something the same press
   * puts back.
   */
  careful?: boolean;
  /** A tile's small icon in its corner, saying something about the thing at a glance (the bag's: it is in your bag). */
  mark?: IconName | (() => IconName | null);
  /** A tile drawn greyed: not the visitor's yet (offered here). Still pressable: grey is never "unavailable". */
  faint?: () => boolean;
  /** Drawn faded while it takes no press yet: for the moment after it came up under a finger. */
  waits?: () => boolean;
  /** Put it in the row of things always at hand. Keep that row to six. */
  hotbar?: boolean;
  /**
   * A thing the visitor keeps on their bar themselves (a thing from their bag: `pinnedItems`): on the bar after the
   * place's own six, its picture its key, and not a row in its tab. Only the visitor's own Bag adds these.
   */
  kept?: boolean;
  /**
   * Put it at the front of that row, ahead of what is always there: for what the visitor is doing right now with
   * the thing in their hand. So it is never one of those left off a narrow screen, and its key is 1 or 2.
   */
  lead?: boolean;
  /** A word or two for where there is little room, such as under a hotbar key. */
  short?: Text;
  /**
   * A few words under a row's label, smaller, on what pressing it does ("A passkey, a password, or a new account"):
   * for a row whose label alone wouldn't say which to choose. Not carried by the menu's port: a client drawing the
   * menu shows the label alone.
   */
  detail?: Text;
  /**
   * What kind of control it is. Each kind is drawn by one small function in
   * each renderer, so a new kind is added there and nowhere else.
   * "swatch" is a choice of colour, and needs `color`. "tile" is a thing with a picture of itself, one of several
   * laid out side by side: it needs `picture`. "line" is something to read and not to press: an icon, its words
   * (the whole sentence, in `label`) and whether it is so (`on`). A line never answers a press, is never focused
   * as a button and never goes on the hotbar; its `act` is never called. "copy" is a button that copies its `copy`
   * for the visitor. "field" is typed into: a box, and a button with the label, whose press gives `act` the text.
   * Whoever draws the menu does both of those itself: where a client above draws it, a press there is not a press
   * in this page, and a browser lets a page copy only at one (protocol/02-doors.md, "The client has the menu").
   * "file" takes a file from the visitor's device: whoever draws the menu opens the browser's chooser at the press,
   * offering only the kinds in `accept`, and gives `act` the file they chose. "save" is a button whose press may end
   * in something to save (`saveFile`): where a client above draws the menu, what is saved goes up to it.
   * "slider" is a bar to move along, for a place in something that runs (a song): it needs `slider`, and its `act`
   * is given where the visitor moved it to. It is never on the hotbar. It is one of the menu's own controls and no
   * word of the menu's port carries it, so a world's row of this kind is not described to a client. A menu that
   * draws no bar (a headset's console) leaves it out: give the same thing as buttons beside it.
   */
  kind?: "button" | "swatch" | "tile" | "line" | "copy" | "field" | "file" | "save" | "slider";
  /**
   * For a "slider" row: where it is now and where it ends, both asked for as it is drawn and again while it is in
   * sight, so that something that runs is seen to; and words for where it is ("1:23 of 3:45"). An end of 0 is "not
   * known yet": the bar is drawn, and can't be moved.
   */
  slider?: UiSlider;
  /**
   * For a "line" row: how far something is, 0 to 1, or null while it goes on and nobody knows how far. A bar stands under the
   * words then, only to be seen: no arrows, no knob, no press, no focus, and a screen reader hears it as progress. Read
   * again as things change, like the label. The words say what is going on; a kit from before this shows them alone.
   */
  progress?: () => number | null;
  /** For a "copy" row: the text to copy. */
  copy?: Text;
  /**
   * For a "field" row: what it holds now. A headset's keyboard opens with it, so that one letter of a name is mended
   * without typing all of it again; cleared there and sent, `act` is given "". Read by this page alone: no word of the menu's port carries it.
   */
  holds?: Text;
  /**
   * For a "field" row: what is typed into it, where that decides a headset's keys. "number" and "color" open on a pad of
   * large keys; "plain" is an address, a key or a search: letters, with no capital put in at the start. Read by this page alone.
   */
  fits?: FieldFits;
  /** For a "field" row: the word on the key that ends the writing in a headset, short: "Search", "Rename". Left out, by its label, or "Done". */
  does?: Text;
  /**
   * For a "field" row: which thing it is about, in a word that is another for each: the song search, this sign, this
   * person. In a headset, what was typed and not sent is then there again the next time the row is pressed, for the same
   * thing alone, and only while `holds` is as it was. Left out, the row always opens with what it holds. Read by this page alone.
   */
  about?: Text;
  /** For a "file" row: the kinds of file it takes (the core's `MENU_FILE_KINDS`). */
  accept?: readonly MenuFileKind[];
  /**
   * For a tile: its picture as it is now, or null while there is none (a renderer then shows its first letter).
   * Asked again whenever the menu is drawn.
   */
  picture?: () => CanvasImageSource | null;
  /** A function is read again as things change, for a swatch that shows a choice as it stands. */
  color?: Text;
}

/**
 * A card at the head of a section: who, or what, the section is about just
 * now. The People section shows whoever was chosen. Every word on it is
 * plain text, and what a person wrote about themselves is shown as theirs.
 */
export interface UiCard {
  /** Their name. */
  title: string;
  /** The world's name, on a card a world described in a tab its client draws: said over it, as its rows are marked. */
  world?: string;
  /** A word for how they are known here: "By name", "Guest". */
  tag: string;
  /** Whether that word is one to trust a little more: a name their own client vouched for. */
  proven: boolean;
  /** One line under the name: the short form of their key, or that nobody vouched for them. */
  sub: string;
  /** Their key in full, to copy, or "". */
  copy: string;
  /** What they wrote about themselves, or "". Their own words, not a fact. */
  text: string;
  /** Where their picture is (for `loadPicture`), or "". */
  picture: string;
  /**
   * Their picture itself, already in hand, where there is no address to fetch it from: a card a framed world
   * described, whose picture crossed to the client's page as a bitmap. A client never fetches an address a world
   * names (protocol/02-doors.md, "The client has the menu").
   */
  face?: CanvasImageSource;
  /** A colour that stands for them where there is no picture, as CSS. */
  color: string;
  /** What is so about them now: recording, sharing their screen. */
  now: string[];
  /**
   * For a card about a thing and not a person: its picture as it is this moment, drawn large and asked for again
   * many times a second, so it may turn. Null while there is none.
   */
  draw?: () => CanvasImageSource | null;
  /**
   * Which of the section's own actions are about this card, by id: what to do with the thing it shows. Where
   * there is room they are drawn inside the card, beside its picture, and not in the list under it. Whatever
   * draws the menu may ignore this and list them as usual.
   */
  acts?: string[];
  /** In place of a picture: the sign for how what it is about stands (ui/row-now.ts), and "ask" for a question. */
  sign?: RowIs | "ask";
}

/** Optional local canvas layout for a world's own XR tools. Never sent over the menu bridge. */
/** Local client code only. Never part of a section sent over a bridge. */
export interface ConsolePanel extends WorldSheet {
  /** `kit.ask`: words for a field of the panel's own, written on this very sheet. Not there where the page has no keyboard. */
  press(id: string, kit?: PanelKit): void;
  /**
   * The field and its keys have come up over the panel's lower part, or a line more is written, or they have gone: the
   * height still in sight above them, in the panel's own units; null as all of it is there again.
   */
  room?(height: number | null): void;
  scroll(x: number, y: number, delta: number): void;
}

export interface PanelKit {
  ask(o: PanelAsk): Promise<PanelAnswer | null>;
}
/** Words asked for in the menu itself (`ConsolePanel.press`, `XrConsole.ask`). */
export interface PanelAsk {
  /** What is being asked for, shown over the words. */
  title: string;
  value?: string;
  /** More than one line: enter starts a new one, and `does` ends. */
  multiline?: boolean;
  maxLength?: number;
  /** Which keys it takes: a number, a color, or something written as it is (an address, a search). */
  fits?: FieldFits;
  /** What the key that ends it says: "Send", "Search". "Done" where it isn't said. */
  does?: string;
  /** Which field this is, and which thing it is about (`UiAction.about`): with both, what isn't sent is kept for the next time. */
  id?: string;
  about?: string;
  /** The words so far, each time they change: whatever ends the writing, the last ones have been here. */
  onText?(text: string): void;
  /** Aborted by the page, the writing is over, with the words so far (`by: "left"`). */
  until?: AbortSignal;
}
/**
 * The words, and what ended the writing. `"done"`: the key that says so (`does`). `"left"`: anything else, and they may be half a
 * sentence: another thing pressed, another tab, the menu closed, the headset taken off. Only `"done"` may ever send them.
 * Null in its place: given up on purpose (Escape).
 */
export interface PanelAnswer {
  text: string;
  by: "done" | "left";
}

export interface WorldSheet {
  key: string;
  width: number;
  height: number;
  draw(g: CanvasRenderingContext2D, section: UiSectionView, hot: string | null, scroll: number,
    track: (box: {x:number;w:number}, text:string) => {left:number;wide:number}): {
    /** Omit for a solid sheet. Only these panels intercept rays on split workspaces. */
    panels?: readonly {x:number;y:number;w:number;h:number}[];
    fixed: WorldButton[];
    rows: WorldButton[];
    viewport: { y: number; h: number };
    content: number;
  };
}
/** A button on a sheet a page draws itself. Give each its `label`, and `careful: false` where a near miss does no harm. */
export interface WorldButton {
  id: string; x: number; y: number; w: number; h: number;
  label?: string;
  /**
   * As `UiAction.careful`: in a headset only a press on the button itself is one, until it says `false`. The menu's tabs
   * (`tab:…`) and its `close` need not say it. One with a row of the menu behind it (`act:…`) goes by that row.
   */
  careful?: boolean;
  /** It is there, and does nothing now: the kit gives it no press, and gives a press on it to no other button. */
  off?: boolean;
}
export interface UiSection {
  workspace?: () => WorldSheet | undefined;
  /** Lay world tool tiles beside their inspector on the wrist when space permits. */
  toolRail?: boolean;
  id: string;
  label: string;
  icon?: IconName;
  /** A card at the head of the section, or null for none. Asked each time the section is drawn. */
  card?: () => UiCard | null;
  /** A few lines shown with the section: what a visitor should know before using it. */
  note?: Text;
}

/**
 * A world's own tile beside the arch (`controls.worldMenu`; docs/backlog/headset-menu-on-the-arm.md, "The same HUD on
 * every device"): its name and icon, and either the tabs of its own it opens, drawn by the kit in the same sheet and
 * place in the world's colour, or a press of the world's own for something the kit doesn't draw.
 */
export interface UiWorldMenu {
  /** On the tile, read aloud, and over the world's tabs. A short name: 24 characters at most are kept. */
  name: string;
  /** One of the kit's icons. Not the kit's own arch or door ("menu", "door"). */
  icon?: IconName;
  /** Or a small square picture of the world's own, drawn inside the tile's frame, never in place of it. Asked for as it is drawn. */
  picture?: () => CanvasImageSource | null;
  /** Tabs this world added (`addSection`): they leave BitPortal's strip and are opened by the tile. */
  tabs?: string[];
  /** Instead of tabs: what pressing the tile does, for a menu the world draws itself. */
  press?: () => void;
  /**
   * With `press`: the arch is a toggle with the world's own interface, for a game that draws its own (the owner,
   * 2026-12-14: "I see the arch icon as a toggle"; docs/world-owned-interface.md, "The Arch is a toggle"). No tile
   * beside the arch: while BitPortal's menu is open, the arch's own spot shows this tile, and pressing it puts
   * BitPortal's menu away, as Close does: the game hears `menuClose` and shows its own view again. The summons calls
   * `press`; the arch, the quiet mark among them, opens BitPortal's menu. At a desk, on a phone and on the arm alike.
   * Without `press` it is not read.
   */
  toggle?: boolean;
  /** A workspace with dedicated controls and no pause menu can make the desk key an Arch shortcut. */
  deskArch?: boolean;
}

/** The world's tile as drawn (`UiView.world`). */
export interface UiWorldView {
  deskArch?: boolean;
  name: string;
  icon: IconName | null;
  picture?: () => CanvasImageSource | null;
  /** The world's own colour: the tile is drawn in it whatever look the visitor chose. */
  accent: string;
  /** Its tabs, in the order the world gave them; empty where it presses instead. */
  tabs: string[];
  /** The tile is a press of the world's own (`press`), not tabs. */
  press: boolean;
  /** The arch is a toggle with the world's own interface (`UiWorldMenu.toggle`): the tile is drawn only in the arch's spot, while BitPortal's menu is open. */
  toggle: boolean;
}

/** Names a world's tile may not take: the arch is BitPortal's, and nothing passes for it. */
export const WORLD_TILE_REFUSED = { names: ["bitportal", "menu", "bitportal's menu", "bitportal menu"], icons: ["menu", "door"] as const, nameMost: 24 } as const;

/** Why a world's tile is refused, or "" where it is taken. */
export const worldTileRefusal = (m: UiWorldMenu, standard: readonly string[]): string => {
  const name = typeof m?.name === "string" ? m.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").trim() : "";
  if (!name) return "a world's tile needs a name";
  if ((WORLD_TILE_REFUSED.names as readonly string[]).includes(name.toLowerCase().replace(/\s+/g, " "))) return `"${name}" is BitPortal's menu's name, and a world's tile can't take it`;
  if (m.icon && (WORLD_TILE_REFUSED.icons as readonly string[]).includes(m.icon)) return `the "${m.icon}" icon is the arch's, and a world's tile can't take it`;
  const taken = (m.tabs ?? []).filter((t) => standard.includes(t));
  if (taken.length) return `${taken.map((t) => `"${t}"`).join(", ")} ${taken.length === 1 ? "is" : "are"} BitPortal's own tab${taken.length === 1 ? "" : "s"}, and stay${taken.length === 1 ? "s" : ""} behind the arch`;
  if (!m.press && !(m.tabs ?? []).length) return "a world's tile needs tabs of its own, or a press";
  return "";
};

export interface UiItemView {
  id: string;
  label: string;
  icon: IconName | null;
  on: boolean | null;
  tone: "normal" | "primary" | "warn";
  /** What the row says of itself (`UiAction.careful`), where it does. */
  careful?: boolean;
  /** The number key that presses it from the hotbar, or "". */
  key: string;
  short: string;
  /** A few words under the label, smaller (`UiAction.detail`), where it has them. */
  detail?: string;
  /** How it stands while it waits, or what came of it (ui/row-now.ts): drawn in place of the row's own words. */
  now?: RowNowView;
  kind: "button" | "swatch" | "tile" | "line" | "copy" | "field" | "file" | "save" | "slider";
  /** For a "slider" row: asked for as it is drawn. Not part of what is written out as text. */
  slider?: UiSlider;
  /** For a "line" row that says how far something is: 0 to 1 in whole hundredths, or null while nobody knows (`UiAction.progress`). */
  progress?: number | null;
  /** For a "copy" row: the text to copy. */
  copy?: string;
  /** For a "field" row: what it holds now, where the row says. */
  holds?: string;
  /** For a "field" row: what is typed into it, where the row says. */
  fits?: FieldFits;
  /** For a "field" row: the word on the key that ends the writing, where the row says. */
  does?: string;
  /** For a "field" row: which thing it is about, where the row says. */
  about?: string;
  /** For a "file" row: the kinds of file it takes. */
  accept?: readonly MenuFileKind[];
  color: string;
  /** A tile's small icon in its corner, or null. */
  mark: IconName | null;
  /** A tile drawn greyed, and still pressable. */
  faint: boolean;
  /** It takes no press yet, and is drawn faded. */
  waits?: true;
  /** A tile's picture, asked for as it is drawn. Not part of what is written out as text. */
  picture?: () => CanvasImageSource | null;
  /** A thing the visitor keeps on their bar themselves (`UiAction.kept`): drawn there as its picture. */
  kept?: true;
  /** It leads the bar (`UiAction.lead`): what is in the visitor's hand does on a press. */
  lead?: true;
  /**
   * Whose row it is, where it isn't the menu's own: the name of the world in the frame, for a row that world
   * described to a client drawing the menu above it. Such rows stand below the client's own in a tab both fill,
   * under this name, so that a world's part is never taken for the client's.
   */
  from?: string;
  /**
   * The world's name on every row a world described to a client drawing the menu above it, wherever it stands: in a
   * tab both fill, a tab of the world's own, on the bar, or in hand. The menu draws such a row in a look of its own,
   * apart from the client's, and says the name with it, so a world's row is never taken for the client's own, whatever
   * its words: a world may have its own "Pay" for its shop, and it is plainly the world's.
   */
  world?: string;
}
export interface UiSectionView {
  workspace?: () => WorldSheet | undefined;
  /** Lay world tool tiles beside their inspector on the wrist when space permits. */
  toolRail?: boolean;
  id: string;
  label: string;
  icon: IconName | null;
  note: string;
  card: UiCard | null;
  items: UiItemView[];
  /** The visitor keeps this tab on their bar. */
  pinned: boolean;
  /**
   * What the world in the frame says in this tab, where the menu is its client's: a note of the world's own, shown
   * after the menu's own note and under the world's name. Never in `note`, which is the menu's own words.
   */
  said?: { from: string; note: string };
  /** The tab is the world's own, opened by its tile beside the arch (`controls.worldMenu`), not by the arch. */
  world?: true;
}
/** A tab of the menu the visitor keeps on their bar: pressing it brings the menu up on that tab. */
export interface UiPinView {
  /** The tab's id. */
  id: string;
  label: string;
  icon: IconName | null;
  /** The number key that presses it, or "". */
  key: string;
}
/** Everything a renderer needs to draw, with every word already worked out. */
/**
 * How much of the screen the controls take. A world with an interface of its
 * own leads, and these controls stay out of its way (spec §21.3).
 *
 * - "full": the whole HUD (the title card, the bar with the visitor's pins), and in a headset the Menu button and
 *   the wrist.
 * - "quiet": the same HUD, in every world (the owner, 2026-11-30: "all worlds should have the same HUD"); the
 *   keyboard is the world's (the bar's number keys, the menu's key and the chat's are off: the summons still brings
 *   the menu up), and the world picks the corner of the mark shown while a round is being played.
 * - "hidden": nothing until the world opens it. For a world that draws these
 *   actions in menus of its own, or for a moment that shouldn't be interrupted.
 *
 * While a round is being played (`setPlaying`), the bar and the title step aside, in any but "hidden": one faint mark
 * in the world's corner, and a line says the controls are behind it. The summons (`~`, or a tap on the mark on a
 * phone) brings the whole HUD up in its places; in a headset, the arch is on a forearm turned palm up. `presence` and a view's `presence` say how it is drawn; `level`,
 * what the world chose.
 */
export type Presence = "full" | "quiet" | "hidden";
/** What of a world's skin is drawn (`UiView.looks`). */
export interface UiLooks {
  whole: UiLook;
  pieces: Partial<Record<UiPiece, UiLook>>;
}
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
/** Which keys the HUD answers to. A game needs its keys more than a menu does. */
export interface UiKeys {
  /** The key that opens the menu, or null for none. */
  menu: string | null;
  /** Whether 1 to 6 press the hotbar. */
  hotbar: boolean;
  /** The key that opens the chat panel to write in, or null for none. Enter does too, while this is a key. */
  chat: string | null;
}

/**
 * The world is still loading, though the visitor is in it (`setLoading`): its own words for what, and how far along,
 * from 0 to 1, or null where it can't say.
 */
export interface UiLoading {
  fraction: number | null;
  words: string;
}

export interface UiView {
  title: string;
  address: string;
  target: string;
  /** A few more lines about what is pointed at. */
  detail: string[];
  /** Still loading, though the visitor is in: a line in the HUD and the headset console. Null when it isn't. */
  loading: UiLoading | null;
  /** How it is drawn now: "hidden", "quiet" while a round is being played, else "full". */
  presence: Presence;
  /** What the world chose (`setPresence`). */
  level: Presence;
  /** A round is being played (`setPlaying`). */
  playing: boolean;
  /** In a client's menu: the world below holds the mouse (core `MenuWorld.mouse`). A page's own menu asks the page itself. */
  mouse?: boolean;
  /**
   * How the client's HUD is drawn now (protocol/11-the-visitors-console.md, "A world's skin"): the world's `ui.hud`,
   * but "restyled" while a HUD of its own means no action (core `uiHudNow`). At "own" the HUD is drawn as the quiet
   * form, on a touch screen too: only the mark, at `skin.mark.corner`, `skin.mark.dim` faint.
   */
  hud: UiHud;
  /** The world's skin, as core cleaned it (`setSkin`). */
  skin: UiSpec;
  /**
   * What of the skin is drawn now, after the visitor's own choices: `whole` for every piece, and each piece's own
   * fields over it. At "full", colours only; the whole's colours are already in `theme`, as the world's ask. Colours
   * the visitor chose for themselves leave every piece's out, and the visitor's own look in every world
   * (`ownLook`) leaves all of it out.
   */
  looks: UiLooks;
  /** The bar at the top of the screen (a restyled skin's `bar: "top"`), at a desk and on a phone. */
  barTop: boolean;
  /** A touch screen's stick and buttons are up (`setPad`): the bar steps aside while they are. */
  pad: boolean;
  /**
   * The hand what is held is drawn in at a desk and on a phone (`setHeldSide`): "left" while something is held in the
   * left, drawn low on the left of the view, and the lines said over the view then stand on the right. Else "right".
   */
  heldSide: "left" | "right";
  corner: Corner;
  keys: UiKeys;
  sections: UiSectionView[];
  hotbar: UiItemView[];
  /** The tabs they keep on the bar, after its own keys, in the order they pinned them. Only tabs this place has. */
  pins: UiPinView[];
  /** They have pinned as many as may be: another can't be until one is taken off. */
  pinsFull: boolean;
  theme: UiTheme;
  /** The world's own tile beside the arch, or null for none (`controls.worldMenu`). */
  world: UiWorldView | null;
  /** What the people in the room have written (ui/chat.ts). */
  chat: ChatView;
  /** The visitor's own public posts, and the place to send out another (ui/feed.ts). */
  feed: FeedView;
  /** A private conversation with one person (ui/letters.ts). */
  letters: LettersView;
  /** The row that waits for their sign-in address now, for a menu that is away or on another tab (ui/row-now.ts). */
  asks?: (RowNowView & { row: string }) | null;
}

/** How the visitor is playing (`Controls.moving`): the four ways of playing, a headset's first. */
export type ControlsMoving = "headset" | "intense" | "casual" | "touch";
export const CONTROLS_MOVING: readonly ControlsMoving[] = ["headset", "intense", "casual", "touch"];

/** How much of the view the visitor's menu covers at each edge, in the page's pixels (`Controls.cover`). */
export interface ControlsCover {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Controls {
  readonly theme: UiTheme;
  /**
   * The world's own ask of colours, without the visitor's choice: what `theme` would be for someone who chose none.
   * Said to a client above this page (`{ nswp: "look" }`, client-frame.ts) so its bar is drawn in them.
   */
  readonly worldColours: Pick<UiTheme, "accent" | "ink" | "glass" | "warn">;
  add(...actions: UiAction[]): void;
  remove(id: string): void;
  /** Whether there is a control with this id, showing or not. */
  has(id: string): boolean;
  addSection(section: UiSection): void;
  /**
   * The world's own tile beside the arch, at a desk, on a phone and on the arm in a headset: its name and icon, and
   * the tabs of its own it opens (drawn by the kit, in the same sheet and place, in the world's colour) or a press of
   * its own. Null takes it away. Called again, it replaces it. Refused (false, and said in the console) where it
   * could pass for the arch, or names one of BitPortal's own tabs: the arch is the visitor's way out of any world.
   */
  worldMenu(menu: UiWorldMenu | null): boolean;
  /** The world's tile as given, or null. */
  readonly worldTile: UiWorldMenu | null;
  /**
   * Which menu the sheet shows: the world's (its tile's tabs) or BitPortal's (every other tab). Set by whatever draws
   * the menu, as the visitor picks; told to everyone that draws it.
   */
  menuOf: "world" | "kit";
  /**
   * Say what the visitor is pointing at, or "" for nothing. `detail` is a
   * few more lines about it: what it is, why it is here, how to use it. On a
   * flat screen they are shown beside the controls, the same size wherever
   * the thing is, so that a world needn't hang a sign in front of it.
   */
  setTarget(text: string, detail?: string[]): void;
  /**
   * A few words shown for a moment. `more`, where given, is the rest of them: the line shows alone, with a More
   * press beside it that shows the rest in place (the room's notice: "You are in the room", and More). So a long
   * notice takes one line of the menu's strip, and never pushes a tab's rows out of sight.
   */
  say(text: string, more?: string): void;
  /**
   * Take back a line said a moment ago that no longer holds (`text`, as it was said): it goes at once wherever it is
   * still up, and nothing happens where it has gone. "Look in your wallet…" must not stand beside the next tip's answer.
   */
  unsay(text: string): void;
  /**
   * The world is still loading, though the visitor is in it: a slim line in the HUD and the headset console says so,
   * in the world's own words (plain text, at most 80 characters) and with how far along it is (0 to 1) where it can
   * say. Nothing is held up by it: the console, the way home and everything else work throughout. Null ends it.
   */
  setLoading(state: { fraction?: number; words?: string } | null): void;
  /** Do an action by its id, as pressing it would. Returns false if it isn't there or isn't showing. */
  run(id: string, typed?: string, file?: Blob): boolean;
  /** How each pressed row stands while it waits, and what came of it. The kit's own; not for a world to use. */
  readonly rowsNow?: RowsNow;
  /** Change the look. `keep` also remembers it as this visitor's choice, for this site. */
  setTheme(patch: Partial<UiTheme>, keep?: boolean): void;
  /** How the controls are drawn now (see `Presence`): what the world chose, and whether a round is being played. */
  readonly presence: Presence;
  /** How much of the screen the controls take. A world can change it as it goes. */
  setPresence(presence: Presence): void;
  /**
   * A round is being played, or is over: while it is, the bar and the title step aside (see `Presence`), and are back
   * the moment it ends. For the length of a round only, never a whole visit.
   */
  setPlaying(on: boolean): void;
  /**
   * The world's skin for the console (protocol/11-the-visitors-console.md, "A world's skin"): its `ui` from
   * world.json or the page, `{ hud, skin, mark }`, cleaned by core field by field. Its colours are the world's ask of
   * the look, under the visitor's own; the rest is drawn at "restyled"; "own" leaves only the mark. A client above
   * this page is told it, so it draws its own bar and menu in it. A client drawing a framed world's skin says
   * `drawnNow`: its `hud` is as that world draws it now, the world's actions being the world's (`portBelow`).
   */
  setSkin(ui: unknown, opts?: { drawnNow?: boolean }): void;
  /** The world's skin, as cleaned. */
  readonly skin: UiSpec;
  /** How the HUD is drawn now (`UiView.hud`). */
  readonly hud: UiHud;
  /**
   * Open the visitor's console from a button of the world's own: the client's, where a client above draws it, and
   * this page's own where none does. A convenience, never the only way back: the mark and the summons always are.
   */
  openMenu(): void;
  /**
   * A touch screen's stick and buttons are up, or put away (touch-pad.ts): set by the offer when a place's pad is
   * taken and when it is put away. While they are up the bar steps aside, upright and on its side alike (the owner,
   * 2026-12-02); the rest stays.
   */
  setPad(on: boolean): void;
  /** Whether a touch screen's stick and buttons are up. */
  readonly pad: boolean;
  /**
   * Something is held in the left hand ("left"), or in the right or nothing is ("right"): set by the item's controls
   * (item-controls.ts) as the visitor swaps hands. What is held is then drawn low on the left of the view, and the
   * lines said over the view stand on the right, so a message the visitor needs to read never lies over it.
   */
  setHeldSide(side: "left" | "right"): void;
  /** Which corner the quiet mark sits in. */
  setCorner(corner: Corner): void;
  /**
   * Which place this is, for a page with more than one: the name in the menu's title card and in a client's
   * description of the world, and `sub` the line under it (the address given at the start, until this). Left out,
   * `sub` stays as it was.
   */
  setTitle(title: string, sub?: string): void;
  /** Which keys the HUD answers to. */
  setKeys(keys: Partial<UiKeys>): void;
  /** The tabs the visitor keeps on their bar, by id, in order. They go with them to the next world (settings.ts). */
  readonly pins: readonly string[];
  /**
   * Pin a tab of the menu to the bar, or take it off. It is the visitor's own doing, from the menu: a world
   * doesn't pin for them. False if it couldn't be: the bar holds `PINS_MOST`, or there is no such tab.
   */
  setPinned(section: string, pinned: boolean): boolean;
  /**
   * Take every key for the world, or give them back. While claimed, the HUD
   * answers to no key at all; its mark can still be clicked. For play that
   * needs the whole keyboard.
   */
  claimInput(claimed: boolean): void;
  view(): UiView;
  /** Be told when something changed: a new action, the theme, the target. Returns how to stop being told. */
  subscribe(fn: () => void): () => void;
  /** Be told when there is something to say: the line, and the rest behind More where there is one. */
  onSay(fn: (text: string, more?: string) => void): () => void;
  /** Be told when a line that was said is taken back (`unsay`): its words, as they were said. */
  onUnsay(fn: (text: string) => void): () => void;
  /**
   * Say that something happened, by a short name: a control was pressed
   * (`press`, which `run` says itself), the menu opened, a room was joined.
   * Nothing is shown. It is for whatever makes the controls heard or felt.
   */
  signal(name: string): void;
  onSignal(fn: (name: string) => void): () => void;
  /**
   * How much of the view the visitor's menu covers at each edge, in the page's pixels, whoever draws it: the bar and
   * the marks that are always there (`KeptMenu.cover`), never what comes and goes. Zeros where no menu is drawn, or
   * while it is hidden (in a headset). The same four are on the page's root as CSS variables, kept current:
   * `--nswp-cover-top`, `-bottom`, `-left`, `-right`, so a world's own words can keep clear with no script.
   */
  cover(): ControlsCover;
  /** Be told when what the menu covers changes (the `cover` event): measured as the bars change, never each frame. */
  onCover(fn: (cover: ControlsCover) => void): () => void;
  /** Say what the menu covers now: for whoever keeps the menu (`keepMenu`), not a world. */
  setCover(cover: ControlsCover): void;
  /**
   * How the visitor is playing now (docs/plans/intent-in-every-mode.md, section 6): in a headset, at a desk the
   * intense way (the mouse is the view) or the casual way, or by touch. For a world to lay out for how they play.
   * Theirs, and read on their own page only: nothing of it is said to a room.
   */
  moving(): ControlsMoving;
  /** Be told when how the visitor plays changes. */
  onMoving(fn: (moving: ControlsMoving) => void): () => void;
  /** Say how the visitor plays now: for whoever reads their input (the world's page), not a world's own code. */
  setMoving(moving: ControlsMoving): void;
  /**
   * Say what a player can mean here (docs/plans/intent-in-every-mode.md): meanings from one list (core `MEANINGS`),
   * each in words of the world's own, heard from every way of playing by the one table, and from code by `mean`.
   * Never a key. Put away with `done`.
   */
  means(list: readonly MeaningSaid[]): Means;
  /**
   * The place offers more than walking about, and the visitor takes it or not (offer.ts): a stick and buttons on a
   * touch screen (`pad`), the intense way at a casual desk (`intense`). One line of the world's own (`says`) is said
   * once a visit; the rows are the kit's. Nothing is offered in a headset. Put away with `done` as the place is left.
   */
  offer(o: PlaceOffer): PlaceOffered;
  /**
   * The things a click or a tap means something on now (`MeaningSaid.things`), for whoever draws the place: on a
   * casual desk and a phone, a press on one is `meanOn` its meaning, on it.
   */
  meantThings(): MeantThing[];
  /** A click or a tap on a thing a world said a meaning of: the world is told it, with the thing. */
  meanOn(meaning: Meaning, thing: unknown): void;
  /** What the people in the room write to each other (ui/chat.ts). The room fills it; every renderer draws it. */
  readonly chat: UiChat;
  /** The visitor's own public posts (ui/feed.ts). The room fills it once something signs for them; every renderer draws it. */
  readonly feed: UiFeed;
  /** A private conversation with one person (ui/letters.ts). Whoever holds the visitor's messages fills it; every renderer draws it. */
  readonly letters: UiLetters;
}

export interface ControlsOptions {
  /** The world's name. */
  title: string;
  /** Its address, as a visitor should read it. This is the world speaking about itself, not a verification. */
  address?: string;
  /** The look this world would like. The visitor's own choice overrides it. */
  theme?: Partial<UiTheme>;
  sections?: UiSection[];
  /** How much of the screen the controls take. "full" unless the world says otherwise. */
  presence?: Presence;
  /** Which corner the quiet mark sits in. Top left by default. */
  corner?: Corner;
  /** The world's skin (`setSkin`): its world.json's `ui`. */
  ui?: unknown;
  keys?: Partial<UiKeys>;
}

const PRESENCES: readonly Presence[] = ["full", "quiet", "hidden"];
const CORNERS: readonly Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
/** A key setting, kept only if it is one: these arrive from a world's settings file as well as from code. */
function cleanKeys(now: UiKeys, k: Partial<UiKeys> | undefined): UiKeys {
  const out = { ...now };
  if (k && (k.menu === null || (typeof k.menu === "string" && k.menu.length === 1))) out.menu = k.menu === null ? null : k.menu.toLowerCase();
  if (k && typeof k.hotbar === "boolean") out.hotbar = k.hotbar;
  if (k && (k.chat === null || (typeof k.chat === "string" && k.chat.length === 1))) out.chat = k.chat === null ? null : k.chat.toLowerCase();
  return out;
}

const read = (t: Text | undefined): string => (typeof t === "function" ? t() : (t ?? ""));

/** The sections every world has, in the order they are shown. */
const STANDARD: UiSection[] = [
  { id: "travel", label: "Travel", icon: "door" },
  // Their own agents, beside Travel in every world (ui/agents-row.ts): the owner looked for them there (2026-12-25). In a
  // client's own menu its BitAgents tab, by the same id, stands here too. Empty, and not shown, with no client to ask.
  { id: "agents", label: "BitAgents", icon: "chat" },
  // Who the visitor is here. It has something in it only for one who came through a client (ui/identity.ts).
  { id: "you", label: "You", icon: "you" },
  // How other people see them. A visitor's own client fills this in, in its own place: a look is changed there and
  // nowhere else (ui/identity.ts, protocol/05-looks.md). In a world it is empty, and isn't shown.
  { id: "figure", label: "Your look", icon: "look" },
  { id: "room", label: "Room", icon: "room" },
  { id: "people", label: "People", icon: "people" },
  // Who the visitor follows (following.ts). Empty, and not shown, for a guest.
  { id: "following", label: "Following", icon: "list" },
  // Their private messages (messaging.ts). Empty, and not shown, for a guest.
  { id: "messages", label: "Messages", icon: "chat" },
  // The owner's Claude Code sessions (sessions-tab.ts): only where this page's own server carries his Sessions relay.
  { id: "sessions", label: "Sessions", icon: "chat" },
  // A world's boards, where it keeps score (scoring.ts). Added by the world; empty, and not shown, otherwise.
  { id: "scores", label: "Scores", icon: "list" },
  // What a world marks, and which of it the visitor has earned (achieving.ts). Added by the world, like Scores.
  { id: "achievements", label: "Achievements", icon: "check" },
  // The items a visitor has, and the one in their hand (bagging.ts). Empty, and not shown, for a guest.
  { id: "bag", label: "Bag", icon: "save" },
  { id: "camera", label: "Camera", icon: "camera" },
  { id: "panels", label: "Panels", icon: "panel" },
  { id: "view", label: "View", icon: "vr" },
  { id: "moving", label: "Moving", icon: "step" },
  { id: "sound", label: "Sound", icon: "sound" },
  // How the controls themselves look. Called "Display", since "your look" is how other people see you.
  { id: "look", label: "Display", icon: "look", note: "How these controls look to you: their colour, the size of their text, whether things move. They go with you from world to world." },
  { id: "help", label: "Help", icon: "help" },
];

/**
 * A tab the kit knows that isn't on every place's list: a keeper's "Who comes in" is there only for a world's
 * keeper, and the part that fills it adds it (front-room.ts). It stands after People.
 */
const KEEPERS: UiSection = { id: "guests", label: "Who comes in", icon: "people" };
/** The tabs the menu has its own name for, by id, in the order they are shown. */
export const STANDARD_TABS: readonly string[] = STANDARD.flatMap((s) => (s.id === "people" ? [s.id, KEEPERS.id] : [s.id]));
/** What one of them is called, and its icon: the menu's own words for it, whoever fills it. Null for any other tab. */
export const standardTab = (id: string): { label: string; icon: IconName | null } | null => {
  const s = id === KEEPERS.id ? KEEPERS : STANDARD.find((x) => x.id === id);
  return s ? { label: s.label, icon: s.icon ?? null } : null;
};

/**
 * The order of the things every place has, wherever in a world's code they
 * were added. So the taskbar reads the same in every world, and the same
 * number key does the same thing: the way home is first, then the visitor's
 * doors, the headset, the room and its chat, and jumping. A world's own things come after,
 * in the order it added them.
 */
export const STANDARD_ORDER: readonly string[] = ["back", "main", "home", "go-home", "doors", "list", "vr", "room-join", "room-everyone", "room-mic", "room-chat", "jump"];
const rank = (id: string): number => {
  const i = STANDARD_ORDER.indexOf(id);
  return i === -1 ? STANDARD_ORDER.length : i;
};
const inOrder = <T extends { id: string }>(list: T[]): T[] =>
  list
    .map((a, i) => [a, i] as const)
    .sort((x, y) => rank(x[0].id) - rank(y[0].id) || x[1] - y[1])
    .map((x) => x[0]);

const PINS_KEY = "nswp:ui:pins";
/** The tabs this visitor keeps on their bar, as this site remembers them. Null if they have never chosen. */
function loadPins(): string[] | null {
  try {
    const kept = globalThis.localStorage?.getItem(PINS_KEY);
    return kept === null || kept === undefined ? null : (cleanSettings({ pins: JSON.parse(kept) }).pins ?? null);
  } catch {
    return null;
  }
}
function savePins(pins: string[]): void {
  try {
    globalThis.localStorage?.setItem(PINS_KEY, JSON.stringify(pins));
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
}

/** The most a world's words about what is loading may be: they share a line with how far along it is. */
const LOADING_WORDS = 80;
/** A world's word that it is still loading, as the console shows it: plain text, one line, a fraction or none. */
/**
 * How long words said for a moment stay up, in milliseconds. Four seconds and a little for a short line, as it has
 * always been; and for a longer one, a little more for each letter past sixty, up to ten seconds: what most needs
 * reading is often long (that others can see you are recording, that pressing Buy again charges nothing), and four
 * seconds is not enough to read three lines of it.
 */
export const SAY_STAYS = { least: 4200, most: 10_000, easy: 60, each: 70 } as const;
/**
 * A said line and the rest behind its More (`say(text, more)`), as one: the whole words that More shows. Joined with
 * ". " only where the line doesn't already end in a mark of its own (. ! ? … : ; , and any closing quote or bracket
 * after one), so "You are in the room." and its rest read "room. Others", never "room.. Others" (BitPortal,
 * 2026-12-15). Every place in the kit that shows the whole uses this; a client drawing its own words should too.
 */
export const sayWhole = (text: string, more?: string): string => {
  const line = String(text ?? "").trimEnd();
  const rest = String(more ?? "").trim();
  if (!rest) return line;
  if (!line) return rest;
  return /[.!?…:;,]["'”’»)\]]*$/u.test(line) ? `${line} ${rest}` : `${line}. ${rest}`;
};
export const sayStays = (text: string): number => Math.min(SAY_STAYS.most, SAY_STAYS.least + Math.max(0, [...text].length - SAY_STAYS.easy) * SAY_STAYS.each);

export function cleanLoading(state: { fraction?: unknown; words?: unknown } | null | undefined): UiLoading | null {
  if (!state || typeof state !== "object") return null;
  const raw = typeof state.words === "string" ? state.words : "";
  // One line of plain text: no control characters, runs of space made one, and cut at a whole character.
  const words = [...raw.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, LOADING_WORDS).join("").trim();
  const f = state.fraction;
  const fraction = typeof f === "number" && Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : null;
  return { fraction, words };
}

/**
 * The controls something stands for. A wrapper of them (the headset console's sheet shows them through a Proxy, with
 * its own `view`) is not them, so what the kit keeps for each controls (a WeakMap keyed by them: its way out of VR,
 * its signer's asking, its sign-in offer, its meanings) is found under the controls themselves, whatever is handed in.
 * Missed, a file row pressed in the headset's menu opened the chooser with the session left running (56ee554c,
 * found 2026-12-11 by menu-in-headset).
 */
const SELF = Symbol("nswp-controls");
export const controlsOf = <C extends object>(controls: C): C => ((controls as unknown as Record<symbol, C | undefined>)[SELF] ?? controls);

/** Each controls' keeper of meanings, for the kit's own touch pad (`padMeanings`): not a world's to reach. */
const hubs = new WeakMap<Controls, { give(meaning: Meaning, value: boolean | number): void; meant(): Meaning[]; held(meaning: Meaning): boolean }>();

/**
 * For the kit's own touch pad, which the page makes (touch-pad.ts): which meanings some world means now, for which
 * buttons to show, and a button's meaning given as a key gives it. Not on `Controls`: a world has `means.mean` and its
 * own list, and nothing else needs these.
 */
export function padMeanings(controls: Controls): { give(meaning: Meaning, value: boolean | number): void; meant(): Meaning[] } {
  return hubs.get(controlsOf(controls)) ?? { give: () => {}, meant: () => [] };
}

/**
 * Whether a hold is held now, for any world here that means it (crouch, for the kit's own view: crouch.ts). Not on
 * `Controls`: a world asks its own `means.is`.
 */
export function heldMeaning(controls: Controls, meaning: Meaning): boolean {
  return hubs.get(controlsOf(controls))?.held(meaning) ?? false;
}

/**
 * The keys that lead the bar, in this order, in every world and under every client: the main place, Home, joining
 * the room, and the microphone beside it while the visitor is in the room (it is hidden otherwise). The same key does the same thing wherever the visitor is (the owner, 2026-12-03: Fire was 1 in one world and
 * Home was 1 in the next). Home is either `home` (the visitor's own, back through their Airlock) or `go-home` (a
 * place's own way to its home, as BitPortal's Cyberspace has under the shell, which hides its own Home there): left
 * out, `go-home` came after Join (BitPortal's picture at 0.123.0, Join 1, Home 2).
 */
export const BAR_FIRST: readonly string[] = ["main", "home", "go-home", "room-join", "room-mic"];

/**
 * The bar's keys in their one order: the place's own first (`BAR_FIRST`), then what is in the visitor's hand does
 * (`lead`: Fire, Reload), then the rest as they were added.
 */
export function barInOrder<T extends { id: string; lead?: boolean | true }>(keys: readonly T[]): T[] {
  const first = BAR_FIRST.flatMap((id) => keys.filter((k) => k.id === id && !k.lead));
  const hand = keys.filter((k) => k.lead);
  return [...first, ...hand, ...keys.filter((k) => !first.includes(k) && !k.lead)];
}

export function createControls(opts: ControlsOptions): Controls {
  const sections: UiSection[] = STANDARD.map((s) => ({ ...s }));
  for (const s of opts.sections ?? []) addSection(s);
  const actions: UiAction[] = [];
  const listeners = new Set<() => void>();
  const sayers = new Set<(text: string, more?: string) => void>();
  const unsayers = new Set<(text: string) => void>();
  const signals = new Set<(name: string) => void>();
  let covered: ControlsCover = { top: 0, bottom: 0, left: 0, right: 0 };
  let movingAs: ControlsMoving = "casual";
  // The number row, paused for the bar while a place means `choose`, as the world had it before.
  let barKeysBefore: boolean | null = null;
  let menuUp = false;
  const typingIn = (e?: KeyboardEvent) => {
    const t = (e?.composedPath?.()[0] ?? e?.target) as HTMLElement | null | undefined;
    return !!t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
  };
  const meansHub = createMeansHub({
    way: () => movingAs,
    quiet: (e) => menuUp || typingIn(e),
    pauseBar: (paused) => {
      if (paused) {
        barKeysBefore = keys.hotbar;
        keys = cleanKeys(keys, { hotbar: false });
      } else {
        keys = cleanKeys(keys, { hotbar: barKeysBefore ?? keys.hotbar });
        barKeysBefore = null;
      }
      changed();
    },
  });
  const movingFns = new Set<(moving: ControlsMoving) => void>();
  const coverFns = new Set<(cover: ControlsCover) => void>();
  let visitor = loadVisitorTheme();
  // What they arrived with, if they came through a door, in place of what this site remembered: the size of their
  // text, whether things move, which wrist. The colours stay the world's (settings.ts).
  const came = arrivedSettings();
  const brought: Partial<UiTheme> = { ...(came.text !== undefined ? { scale: came.text } : {}), ...(came.motion !== undefined ? { motion: came.motion } : {}), ...(came.wrist !== undefined ? { wrist: came.wrist } : {}) };
  if (Object.keys(brought).length) {
    visitor = { ...visitor, ...brought };
    saveVisitorTheme(visitor);
  }
  // Only what they chose themselves goes on with them. A world's own setting, or a device's, is not theirs to carry.
  reportSettings(
    "look",
    () => ({ ...(visitor.scale !== undefined ? { text: visitor.scale } : {}), ...(visitor.motion !== undefined ? { motion: visitor.motion } : {}), ...(visitor.wrist !== undefined ? { wrist: visitor.wrist } : {}) }),
    // Their client's menu changed one (settings.ts, `changeSettings`): as their own hand on it here would.
    (now) => {
      const patch: Partial<UiTheme> = { ...(now.text !== undefined ? { scale: now.text } : {}), ...(now.motion !== undefined ? { motion: now.motion } : {}), ...(now.wrist !== undefined ? { wrist: now.wrist } : {}) };
      if (!Object.keys(patch).length) return;
      visitor = { ...visitor, ...patch };
      saveVisitorTheme(visitor);
      theme = resolveTheme(opts.theme, visitor);
      changed();
    },
  );
  // The tabs they keep on their bar. Null until they have chosen: then nothing is said of it to the next world.
  let pins: string[] | null = loadPins();
  if (came.pins !== undefined) {
    pins = [...came.pins];
    savePins(pins);
  }
  reportSettings(
    "pins",
    () => (pins ? { pins } : {}),
    (now) => {
      if (now.pins === undefined) return;
      pins = [...now.pins];
      savePins(pins);
      changed();
    },
  );
  /** The world's skin: its colours are part of its ask of the look, the rest is how the HUD is drawn. */
  let skin: UiSpec = cleanUi(opts.ui);
  const skinColours = (): Partial<UiTheme> => {
    const out: Partial<UiTheme> = {};
    for (const k of UI_SKIN.colours) if (skin.skin[k]) out[k] = skin.skin[k];
    return out;
  };
  /** What the world asked of the look since (`setTheme` not kept): the world's, not the visitor's. */
  let worldPatch: Partial<UiTheme> = {};
  const worldAsk = (): Partial<UiTheme> => ({ ...opts.theme, ...skinColours(), ...worldPatch });
  /** The world's ask as it is drawn: without its colours while the visitor keeps their client's own look (D2). */
  const drawnAsk = (): Partial<UiTheme> => {
    const ask = worldAsk();
    if (!ownLookOn()) return ask;
    const { accent: _a, ink: _i, glass: _g, warn: _w, ...rest } = ask;
    return rest;
  };
  let theme = resolveTheme(drawnAsk(), visitor);
  const worldColours = (): Pick<UiTheme, "accent" | "ink" | "glass" | "warn"> => {
    const w = resolveTheme(worldAsk(), {});
    return { accent: w.accent, ink: w.ink, glass: w.glass, warn: w.warn };
  };
  /** How the HUD is drawn now: a HUD of the world's own that means nothing keeps the bar (core `uiHudNow`). */
  /** The skin is a framed world's, with `hud` as it drew it (`setSkin(ui, { drawnNow })`): its actions are its own. */
  let hudGiven = false;
  const hudNow = (): UiHud => (hudGiven ? skin.hud : uiHudNow(skin, meansHub.meant().length));
  // Said once, in the console, where the world's maker will see it: a HUD of its own that still means nothing a few
  // seconds after it said so keeps the client's bar, and the maker should know why.
  let toldOfOwnHud = false;
  const tellOfOwnHud = () => {
    if (toldOfOwnHud || hudGiven || skin.hud !== "own") return;
    setTimeout(() => {
      if (toldOfOwnHud || skin.hud !== "own" || meansHub.meant().length > 0) return;
      toldOfOwnHud = true;
      console.warn('NSWP: this world\'s ui.hud is "own", but it means no action (controls.means), so the client\'s bar stays, drawn in its skin: the bar is then the only place a visitor finds its keys. Say what a player can do with controls.means, and the bar steps aside.');
    }, 4000);
  };
  tellOfOwnHud();
  const looksNow = (): UiLooks => {
    if (ownLookOn()) return { whole: {}, pieces: {} };
    const h = hudNow();
    const visitorColours = UI_SKIN.colours.some((k) => visitor[k] !== undefined);
    const pick = (l: UiLook | undefined, colours: boolean): UiLook => {
      const out: UiLook = {};
      for (const [k, v] of Object.entries(l ?? {}) as [keyof UiLook, never][]) {
        const colour = (UI_SKIN.colours as readonly string[]).includes(k);
        if (colour ? colours && !visitorColours : h !== "full") out[k] = v;
      }
      return out;
    };
    const { pieces, bar: _bar, ...whole } = skin.skin;
    const out: UiLooks = { whole: pick(whole, false), pieces: {} };
    for (const p of UI_SKIN.pieces) {
      const one = pick(pieces?.[p], true);
      if (Object.keys(one).length) out.pieces[p] = one;
    }
    return out;
  };
  /** The skin as it is said upward: with `hud` as drawn now, so a client above never needs this world's actions. */
  const skinSaid = (): UiSpec | undefined => (skin.hud === "full" && !Object.keys(skin.skin).length && skin.mark.dim === 1 && skin.mark.corner === "top-right" ? undefined : { ...skin, hud: hudNow() });
  // A client above this page draws its bar in them (protocol/02-doors.md, "A client that keeps the screen").
  sayWorldLook(worldColours(), skinSaid());
  let target = "";
  let detail: string[] = [];
  let loading: UiLoading | null = null;
  let presence: Presence = PRESENCES.includes(opts.presence as Presence) ? (opts.presence as Presence) : "full";
  let playing = false;
  let padUp = false;
  let heldSide: "left" | "right" = "right";
  /** How the controls are drawn: hidden where the world chose it, quiet while a round is played, else full. */
  const drawnAs = (): Presence => (presence === "hidden" ? "hidden" : playing || hudNow() === "own" ? "quiet" : "full");
  let corner: Corner = CORNERS.includes(opts.corner as Corner) ? (opts.corner as Corner) : "top-left";
  let keys = cleanKeys({ menu: "m", hotbar: true, chat: "t" }, opts.keys);
  let claimed = false;
  const changed = () => {
    for (const fn of listeners) fn();
  };
  const rowsNow = createRowsNow(changed, (words) => controls.say(words));
  const chat = createUiChat(changed);
  const feed = createUiFeed(changed);
  const letters = createUiLetters(changed);

  // A tab whose id a client's menu won't take is in this world's own menu and in no client's, with its rows, and
  // nothing said so: a world's maker found out only by looking in a client (my own trial's first id was fourteen
  // letters long, 2026-11-24). Asked of the client's own reading, so the rule is never written twice: said once
  // for each id, in the console, where whoever is making the world will see it.
  const toldOfTabs = new Set<string>();
  const tellOfTab = (id: string) => {
    if (toldOfTabs.has(id) || KIT_QUESTION_TABS.includes(id)) return;
    toldOfTabs.add(id);
    if (cleanMenuWorld({ sections: [{ id, label: "a tab", rows: [] }] }, { own: true })?.sections.length) return;
    console.warn(`NSWP: the tab "${id}" is in this world's own menu, but will not be in a client's (BitPortal's): a tab's id is a lowercase word of letters, digits and hyphens, beginning with a letter, twelve at most. Its rows go with it.`);
  };

  function addSection(s: UiSection): void {
    tellOfTab(s.id);
    const i = sections.findIndex((x) => x.id === s.id);
    // A tab the client lent (ui/lent-tab.ts, `LENT`) stands where the menu's own of that name does, not after Help.
    const own = i === -1 && s.id.startsWith("lent:") ? sections.findIndex((x) => x.id === s.id.slice(5)) : -1;
    if (own !== -1) sections.splice(own + 1, 0, { ...s });
    else if (i === -1) sections.push({ ...s });
    else sections[i] = { ...sections[i], ...s };
  }

  /** The world's own tile beside the arch (`worldMenu`), and which menu the sheet shows. */
  let worldTile: UiWorldMenu | null = null;
  let menuOf: "world" | "kit" = "kit";
  const worldTabs = (): readonly string[] => (worldTile && !worldTile.press ? (worldTile.tabs ?? []) : []);

  /** The place's offers, made the first time one is (offer.ts). */
  let offers: ((o: PlaceOffer) => PlaceOffered) | null = null;
  const controls: Controls = {
    get theme() {
      return theme;
    },
    get worldColours() {
      return worldColours();
    },
    add(...more) {
      for (const a of more) {
        const i = actions.findIndex((x) => x.id === a.id);
        if (i === -1) actions.push(a);
        else actions[i] = a;
      }
      changed();
    },
    has: (id) => actions.some((x) => x.id === id),
    remove(id) {
      const i = actions.findIndex((x) => x.id === id);
      // Nothing there, nothing changed: no one is told.
      if (i === -1) return;
      actions.splice(i, 1);
      changed();
    },
    worldMenu(m) {
      if (m === null) {
        if (!worldTile) return true;
        worldTile = null;
        menuOf = "kit";
        changed();
        return true;
      }
      const why = worldTileRefusal(m, STANDARD_TABS);
      if (why) {
        console.warn(`NSWP: controls.worldMenu refused: ${why}. The arch beside it is the visitor's way out of any world, and nothing may pass for it.`);
        return false;
      }
      const name = m.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").trim().slice(0, WORLD_TILE_REFUSED.nameMost);
      // An icon the kit hasn't got drew an empty tile: the tile goes without it, and the console says which there are.
      const known = m.icon === undefined || Object.hasOwn(ICONS, m.icon);
      if (!known) console.warn(`NSWP: controls.worldMenu: there is no icon "${String(m.icon)}"; the tile goes without one. The kit's icons: ${Object.keys(ICONS).join(", ")}.`);
      worldTile = { ...m, name, ...(known ? {} : { icon: undefined }), ...(m.tabs ? { tabs: [...new Set(m.tabs)] } : {}) };
      for (const id of worldTile.tabs ?? []) tellOfTab(id);
      changed();
      return true;
    },
    get worldTile() {
      return worldTile;
    },
    get menuOf() {
      return menuOf;
    },
    set menuOf(next) {
      const to = next === "world" && worldTile ? "world" : "kit";
      if (to === menuOf) return;
      menuOf = to;
      changed();
    },
    addSection(s) {
      addSection(s);
      changed();
    },
    get presence() {
      return drawnAs();
    },
    get skin() {
      return skin;
    },
    get hud() {
      return hudNow();
    },
    setSkin(ui, how) {
      skin = cleanUi(ui);
      hudGiven = how?.drawnNow === true;
      theme = resolveTheme(drawnAsk(), visitor);
      sayWorldLook(worldColours(), skinSaid());
      tellOfOwnHud();
      changed();
    },
    openMenu() {
      controls.signal("openMenu");
    },
    setPlaying(on) {
      if (on === playing) return;
      playing = on;
      if (on && presence !== "hidden") for (const fn of sayers) fn("Playing: your controls are behind the mark.");
      changed();
    },
    setPresence(next) {
      if (!PRESENCES.includes(next) || next === presence) return;
      presence = next;
      changed();
    },
    setCorner(next) {
      if (!CORNERS.includes(next) || next === corner) return;
      corner = next;
      changed();
    },
    setTitle(title, sub) {
      if (typeof title !== "string" || (sub !== undefined && typeof sub !== "string")) return;
      if (title === opts.title && (sub === undefined || sub === (opts.address ?? ""))) return;
      // Read from where it was given, as before: a page that changed those options itself still reads the same.
      opts.title = title;
      if (sub !== undefined) opts.address = sub;
      changed();
    },
    setKeys(next) {
      keys = cleanKeys(keys, next);
      changed();
    },
    claimInput(next) {
      if (claimed === next) return;
      claimed = next;
      changed();
    },
    setLoading(state) {
      const next = cleanLoading(state);
      if (JSON.stringify(next) === JSON.stringify(loading)) return;
      loading = next;
      changed();
    },
    setTarget(text, more = []) {
      const next = text ? more.filter((line) => typeof line === "string" && line.trim()).slice(0, 4) : [];
      if (text === target && next.join("\n") === detail.join("\n")) return;
      target = text;
      detail = next;
      changed();
    },
    say(text, more) {
      if (!text) return;
      for (const fn of sayers) fn(text, more || undefined);
    },
    unsay(text) {
      if (text) for (const fn of unsayers) fn(text);
    },
    rowsNow,
    run(id, typed, file) {
      const a = actions.find((x) => x.id === id);
      // A line is read, never pressed: nothing runs it, by a key, a click or a ray.
      if (!a || a.hidden?.() || a.kind === "line") return false;
      for (const fn of signals) fn("press");
      // One that waits, or says what came of it, is that row's main button (ui/row-now.ts).
      if (rowsNow.takes(id)) return true;
      const by = rowsNow.pressing;
      void Promise.resolve()
        .then(() => rowsNow.running(id, by, () => void controls.run(id, typed, file), () => read(a.label), () => (a.kind === "file" ? a.act(undefined, file) : a.act(a.kind === "field" || a.kind === "slider" ? typed : undefined))))
        .catch(() => {})
        .finally(changed);
      return true;
    },
    setTheme(patch, keep = false) {
      if (keep) {
        visitor = { ...visitor, ...patch };
        saveVisitorTheme(visitor);
      }
      // As the look itself is worked out below: a kept change leaves only the world's first ask under the visitor's.
      worldPatch = keep ? {} : patch;
      theme = resolveTheme(drawnAsk(), visitor);
      sayWorldLook(worldColours(), skinSaid());
      changed();
    },
    get pins() {
      return pins ?? [];
    },
    setPinned(section, pinned) {
      const now = pins ?? [];
      if (pinned === now.includes(section)) return true;
      if (pinned && (now.length >= PINS_MOST || cleanSettings({ pins: [section] }).pins?.length !== 1)) return false;
      pins = pinned ? [...now, section] : now.filter((id) => id !== section);
      savePins(pins);
      changed();
      return true;
    },
    view() {
      const showing = inOrder(actions.filter((a) => !a.hidden?.()));
      const pressable = showing.filter((a) => a.kind !== "line" && a.kind !== "slider");
      // The place's own six, in one order in every world and under every client (`barInOrder`), then the things the
      // visitor keeps there themselves.
      const own = pressable.filter((a) => !a.kept);
      const bar = [...barInOrder(own.filter((a) => a.hotbar)).slice(0, 6), ...pressable.filter((a) => a.kept).slice(0, 6)];
      const item = (a: UiAction): UiItemView => {
        const slot = bar.indexOf(a);
        // How it stands, where it waits or says what came of it: whoever draws no more than a label shows those words, and what a press does.
        const now = rowsNow.of(a.id);
        return { id: a.id, label: now ? [now.words, now.small, now.buttons.find((b) => b.main)?.label ?? ""].filter(Boolean).reduce((all, next) => all + (/[.…]$/.test(all) ? " " : " · ") + next) : read(a.label), ...(now ? { now } : {}), icon: (typeof a.icon === "function" ? a.icon() : a.icon) ?? null, on: a.on ? a.on() : null, tone: (typeof a.tone === "function" ? a.tone() : a.tone) ?? "normal", key: slot === -1 ? "" : String(slot + 1), short: read(a.short) || read(a.label), ...(!now && a.detail && read(a.detail) ? { detail: read(a.detail) } : {}), kind: a.kind ?? "button", ...(a.kind === "copy" ? { copy: read(a.copy) } : {}), ...(a.kind === "field" && a.holds !== undefined ? { holds: read(a.holds) } : {}), ...(a.kind === "field" && a.fits ? { fits: a.fits } : {}), ...(a.kind === "field" && a.does !== undefined ? { does: read(a.does) } : {}), ...(a.kind === "field" && a.about !== undefined ? { about: read(a.about) } : {}), ...(a.kind === "file" ? { accept: a.accept ?? [] } : {}), ...(a.kind === "slider" && a.slider ? { slider: a.slider } : {}), ...(a.kind === "line" && a.progress ? { progress: cleanProgress(a.progress()) } : {}), color: read(a.color), ...(a.picture ? { picture: a.picture } : {}), mark: (typeof a.mark === "function" ? a.mark() : a.mark) ?? null, faint: a.faint?.() === true, ...(a.waits?.() ? { waits: true as const } : {}), ...(a.careful !== undefined ? { careful: a.careful } : {}), ...(a.kept ? { kept: true as const } : {}), ...(a.lead && a.hotbar && !a.kept ? { lead: true as const } : {}) };
      };
      const known = new Set(sections.map((s) => s.id));
      const extra = [...new Set(showing.filter((a) => !a.kept).map((a) => a.section ?? "travel").filter((id) => !known.has(id)))].map((id) => ({ id, label: id }) as UiSection);
      const shown = [...sections, ...extra]
        .map((s) => ({ id: s.id, label: s.label, icon: s.icon ?? null, note: read(s.note), ...(s.toolRail ? { toolRail: true } : {}), ...(s.workspace && worldTabs().includes(s.id) ? { workspace: s.workspace } : {}), card: s.card?.() ?? null, items: showing.filter((a) => !a.kept && (a.section ?? "travel") === s.id).map(item), pinned: (pins ?? []).includes(s.id), ...(worldTabs().includes(s.id) ? { world: true as const } : {}) }))
        .filter((s) => s.items.length > 0 || s.note || s.card)
        .map((s) => (s.id === "help" && helpReadsLog(s.items) ? { ...s, note: "" } : s));
      return {
        title: opts.title,
        address: opts.address ?? "",
        target,
        detail,
        loading,
        sections: shown,
        hotbar: bar.map(item),
        // Only tabs this place has: a tab pinned in another world that isn't here is kept, and not shown.
        pins: (pins ?? []).flatMap((id, i) => {
          const tab = shown.find((x) => x.id === id);
          const n = bar.length + i + 1;
          return tab ? [{ id, label: tab.label, icon: tab.icon, key: n <= 9 ? String(n) : "" }] : [];
        }),
        pinsFull: (pins ?? []).length >= PINS_MOST,
        theme,
        presence: drawnAs(),
        level: presence,
        playing,
        hud: hudNow(),
        skin,
        looks: looksNow(),
        barTop: !ownLookOn() && hudNow() === "restyled" && skin.skin.bar === "top",
        pad: padUp,
        heldSide,
        // A HUD of its own: the mark in the corner its skin says.
        corner: hudNow() === "own" ? skin.mark.corner : corner,
        // Claimed, or a quiet world's: the keyboard is the world's (the summons is the visitor's still).
        keys: claimed || presence === "quiet" ? { menu: null, hotbar: false, chat: null } : keys,
        world: worldTile ? { name: worldTile.name, ...(worldTile.deskArch ? { deskArch: true } : {}), icon: worldTile.icon ?? null, ...(worldTile.picture ? { picture: worldTile.picture } : {}), accent: worldColours().accent, tabs: worldTabs().filter((id) => shown.some((x) => x.id === id)), press: !!worldTile.press, toggle: !!worldTile.press && worldTile.toggle === true } : null,
        chat: chat.view(),
        feed: feed.view(),
        letters: letters.view(),
        asks: rowsNow.asks(),
      };
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    offer(o) {
      offers ??= createOffers({
        add: (...a) => controls.add(...a),
        remove: (id) => controls.remove(id),
        say: (text) => controls.say(text),
        run: (id) => controls.run(id),
        moving: () => movingAs,
        showing: () => controls.view().sections.map((x) => x.id),
        subscribe: (fn) => controls.subscribe(fn),
        setPad: (on) => controls.setPad(on),
      });
      return offers(o);
    },
    means(list) {
      const m = meansHub.means(list);
      // What is meant decides whether a HUD of the world's own keeps the bar: a client above hears the change.
      sayWorldLook(worldColours(), skinSaid());
      changed();
      return {
        ...m,
        done() {
          m.done();
          sayWorldLook(worldColours(), skinSaid());
          changed();
        },
      } as typeof m;
    },
    meantThings() {
      return meansHub.things();
    },
    setPad(on) {
      if (on === padUp) return;
      padUp = on;
      changed();
    },
    setHeldSide(side) {
      const next = side === "left" ? "left" : "right";
      if (next === heldSide) return;
      heldSide = next;
      changed();
    },
    get pad() {
      return padUp;
    },
    meanOn(meaning, thing) {
      meansHub.meanOn(meaning, thing);
    },
    signal(name) {
      if (name === "menuOpen") menuUp = true;
      else if (name === "menuClose") menuUp = false;
      for (const fn of signals) {
        try {
          fn(name);
        } catch {
          /* a listener's trouble is not the controls' */
        }
      }
    },
    onSignal(fn) {
      signals.add(fn);
      return () => signals.delete(fn);
    },
    cover() {
      return { ...covered };
    },
    onCover(fn) {
      coverFns.add(fn);
      return () => coverFns.delete(fn);
    },
    moving() {
      return movingAs;
    },
    onMoving(fn) {
      movingFns.add(fn);
      return () => movingFns.delete(fn);
    },
    setMoving(next) {
      if (!CONTROLS_MOVING.includes(next) || next === movingAs) return;
      movingAs = next;
      for (const fn of movingFns) fn(movingAs);
    },
    setCover(next) {
      const was = covered;
      const px = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);
      covered = { top: px(next?.top), bottom: px(next?.bottom), left: px(next?.left), right: px(next?.right) };
      if (covered.top === was.top && covered.bottom === was.bottom && covered.left === was.left && covered.right === was.right) return;
      // On the page's root, so a world's own words keep clear with no script.
      const root = typeof document === "undefined" ? null : document.documentElement;
      if (root?.style) for (const edge of ["top", "bottom", "left", "right"] as const) root.style.setProperty(`--nswp-cover-${edge}`, `${covered[edge]}px`);
      for (const fn of coverFns) fn({ ...covered });
    },
    onSay(fn) {
      sayers.add(fn);
      return () => sayers.delete(fn);
    },
    onUnsay(fn) {
      unsayers.add(fn);
      return () => unsayers.delete(fn);
    },
    chat,
    feed,
    letters,
  };

  // Their own look in every world, turned on or off (here, by a link, or by their client): drawn afresh.
  onOwnLookChange(() => {
    theme = resolveTheme(drawnAsk(), visitor);
    changed();
  });
  // The Look section comes with the kit, so every world lets a visitor change it the same way.
  const keep = (patch: Partial<UiTheme>) => controls.setTheme(patch, true);
  controls.add(
    ...UI_PRESETS.map(
      (p): UiAction => ({ id: `look-${p.id}`, careful: false, section: "look", kind: "swatch", color: p.accent, label: p.label, on: () => theme.accent === p.accent, act: () => keep({ accent: p.accent }) }),
    ),
    { id: "look-size", section: "look", icon: "size", label: () => (theme.scale > 1 ? "Text: larger" : "Text: normal"), on: () => theme.scale > 1, act: () => keep({ scale: theme.scale > 1 ? 1 : 1.25 }) },
    { id: "look-motion", section: "look", icon: "motion", label: () => (theme.motion ? "Motion: on" : "Motion: off"), on: () => theme.motion, act: () => keep({ motion: !theme.motion }) },
    // Every world's console in the client's own look (D2): theirs, and on goes with them.
    { id: "look-own", section: "look", icon: "look", short: "Own look", label: () => (ownLookOn() ? "Use BitPortal's look in every world: on" : "Use BitPortal's look in every world: off"), on: () => ownLookOn(), act: () => setOwnLook(!ownLookOn()) },
    {
      id: "look-wrist",
      section: "look",
      icon: "menu",
      // In a headset the menu is on the arm, on either hand turned palm up (console.ts): on, or off. "left" and
      // "right" are both on, as they are kept in every world's settings (settings.ts).
      label: () => (theme.wrist === "off" ? "Menu on your arm: off" : "Menu on your arm: on"),
      on: () => theme.wrist !== "off",
      act: () => keep({ wrist: theme.wrist === "off" ? "left" : "off" }),
    },
    { id: "look-reset", section: "look", icon: "turn", label: "Back to this world's look", hidden: () => Object.keys(visitor).length === 0, act: () => {
        visitor = {};
        saveVisitorTheme({});
        theme = resolveTheme(drawnAsk(), visitor);
      } },
  );
  hubs.set(controls, meansHub);
  // Itself, for what is kept by controls to be found through a wrapper of them (`controlsOf`).
  Object.defineProperty(controls, SELF, { value: controls });
  return controls;
}

export { DEFAULT_THEME };

/** Quiet tab worlds have their own always-available controls. The arch hands the screen to the kit. */
export const archSwaps = (v: UiView) => !!v.world && (v.world.toggle || (v.presence === "quiet" && v.level === "quiet" && v.world.tabs.length > 0));
