/**
 * The flat-screen HUD: a world's controls on a desktop or a phone, laid out
 * like a game's. The world's name in one corner, a row of the things always at
 * hand along the bottom, and everything else in a sheet that opens over it.
 *
 *   const hud = mountHud(controls);
 *
 * It draws whatever the controls hold (see model.ts) and holds no logic of its
 * own. It is real HTML in its own shadow root: buttons a keyboard can reach
 * and a screen reader can name, styled the same in every world because no
 * world's stylesheet reaches in.
 *
 * What the people in a room write to each other is a panel at the side
 * (ui/chat.ts): a few lines that come and go while it is put away, and a
 * list with a place to write when it is open.
 *
 * Keys: 1 to 6 press the hotbar, M opens the menu, Escape closes it, and
 * Enter or T opens the chat to write in. A world
 * can change or switch off those keys, and can make the whole HUD quiet (one
 * small mark in a corner) or hidden, so that it never competes with an
 * interface of the world's own (spec §21.3). See `Presence` in model.ts.
 */
import { MENU_LIMITS, MENU_SHOW_KEEP_MS, menuFileKind, type MenuFileKind } from "@nswp/core";
import { onClientSignIn, setMenuPlace } from "../client-frame.js";
import { plainPress } from "../means.js";
import { placeAll, rowsKept } from "./rows-kept.js";
import { VR_ASKS_TAB, createListHold, type RowNowView } from "./row-now.js";
import { createChatBox, readersOf } from "./chat-box.js";
import { signerKeyNow } from "./identity.js";
import { keysKept } from "./bar-keys.js";
import { keepPresses } from "./same-press.js";
import { createBarStays, createNearing, createVrMay } from "./bar-stays.js";
import { headsetBrowser } from "../headset-browser.js";
import { ICONS, type IconName } from "./icons.js";
import { portHere, type WorldPort } from "./port.js";
import { keepSheet } from "./sheet-box.js";
import { loadPicture } from "../picture.js";
import { barWheel, overWorld } from "./bar-wheel.js";
import { startingForm } from "../form.js";
import { MARK } from "./mark.js";
import { alpha as a, FAINT_KEY, lengths, scrollMore, SHEET_LOOK as LOOK } from "./sheet-look.js";
import { tabMovedAway, type TabStands, wholeTabShown, wholeTabsBand } from "./tabs-whole.js";

/** The mark's own numbers, as the menu's styles take them (ui/mark.ts): the one shape, drawn from one place. */
const T = MARK.tile;
const A = MARK.arch;
const L = MARK.sill;
import { ago } from "./feed.js";
import { chatParts } from "./chat.js";
import { archSwaps, sayStays, sayWhole, type Controls, type UiCard, type UiItemView, type UiPinView, type UiView } from "./model.js";
import { createHoldWatch, isSummons } from "./summon.js";
import { menuKeySaid, pageHoldsMouse } from "./menu-key.js";
import { createClock, onTheMinute } from "./clock.js";
import { escapeDoes, escapeHeld, fullPlace, type FullPlace, fullscreenButton, leaveFullscreen, onBrowserLeftFullscreen } from "./fullscreen.js";
import { rgb } from "./theme.js";
import { PIECE_SELECTORS, skinCss, skinnable } from "./skin.js";
import { addViewCover, viewCovers } from "../view-covers.js";
import { edgesCovered, watchCover } from "./bar-cover.js";
import { asPlace, pressedOnPage } from "./as-place.js";
import { SAYS_LIFT_CARD, saysLift, saysOverPage } from "./says-place.js";
/** The most of the view's height the lines said over it may be lifted to clear the buttons (ui/says-place.ts). */
export { SAYS_LIFT_MOST } from "./says-place.js";

export interface Hud {
  /** The element on the page. */
  element: HTMLElement;
  readonly open: boolean;
  /**
   * The tab the menu shows while it is up, or "" while it is down. Each change of it with the menu up is signalled as
   * `menuTab`: a client's port tells the world in its frame which tab is in sight (port-below.ts).
   */
  readonly tab: string;
  /** Bring the menu up or put it away. `at` names the section to bring it up on. */
  setOpen(open: boolean, at?: string): void;
  /** Whether the chat panel is open to write in. */
  readonly chatOpen: boolean;
  /** Which of its two sides the panel is on: what the room writes, or the visitor's own public feed. */
  readonly chatTab: "room" | "feed" | "letters";
  /**
   * Open the panel to write in, or put it away. `tab` says which side: the room's chat, which opens only where
   * there is a room to write to, or "feed", the visitor's own public posts, which opens only once something
   * signs for them. Left out, the side it was on.
   */
  setChatOpen(open: boolean, tab?: "room" | "feed" | "letters"): void;
  /**
   * How much of each edge of the window the HUD covers, in pixels. For placing a scene's picture clear of it.
   * Nothing when it is quiet or hidden, and nothing for a part that isn't laid out yet. This menu has nothing at a side, so left and right are 0; they are said so
   * that a world reads the same four whoever draws its menu (`KeptMenu.cover`).
   */
  cover(): { top: number; bottom: number; left: number; right: number };
  /** Where each visible part of the HUD is, so a world can lay its own interface out around it. */
  bounds(): { x: number; y: number; width: number; height: number }[];
  /** Hide it all (in a headset session, where the page can't be seen anyway) or show it again. */
  setHidden(hidden: boolean): void;
  /**
   * Do what one of the visitor's few keys does, by its name: "summon", "escape", "menu" or a digit "1" to "9". For a
   * client's menu, drawn above a framed world: while the world has the keyboard this page hears no key, and the
   * world says the key's name (protocol/02-doors.md, "The client has the menu").
   */
  pressKey(key: string): void;
  remove(): void;
}

const CSS = skinnable(`
:host { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; display: block;
  --s: 1; --accent: 255, 182, 92; --ink: 238, 245, 251; --glass: 10, 16, 24; --warn: 255, 117, 102;
  font: 500 calc(${LOOK.text.size}px * var(--s)) / ${LOOK.text.line} var(--font, ${LOOK.text.family});
  color: rgb(var(--ink)); -webkit-font-smoothing: antialiased; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible { outline: 2px solid rgb(var(--ink)); outline-offset: 3px; }
svg { width: ${LOOK.text.icon}em; height: ${LOOK.text.icon}em; fill: none; stroke: currentColor; stroke-width: calc(${LOOK.text.iconLine} * var(--icon-w, 1)); stroke-linecap: round; stroke-linejoin: round; flex: none; }
.glass { background: rgba(var(--glass), ${a(LOOK.glass.fill)}); border: 1px solid rgba(var(--accent), ${a(LOOK.glass.edge)});
  -webkit-backdrop-filter: blur(12px) saturate(1.25); backdrop-filter: blur(12px) saturate(1.25); }
.mono { font-family: ${LOOK.text.mono}; font-weight: 400; }
/* A piece of the HUD with a type of its own (a world's skin): set where its elements are, so it is theirs. */
:is(${Object.values(PIECE_SELECTORS).join(", ")}) { font-family: var(--font, ${LOOK.text.family}); }

/* ---- the corners of the view, marked lightly: this is a HUD, laid over a place */
.corner { position: absolute; width: 22px; height: 22px; border: 0 solid rgba(var(--accent), .5); }
.corner.a { left: 6px; bottom: 6px; border-left-width: 1px; border-bottom-width: 1px; border-bottom-left-radius: 6px; }
.corner.b { right: 6px; bottom: 6px; border-right-width: 1px; border-bottom-width: 1px; border-bottom-right-radius: 6px; }
@media (max-width: 640px) { .corner { display: none; } }

/* ---- who and where: top left */
.id { position: absolute; top: max(12px, env(safe-area-inset-top)); left: max(12px, env(safe-area-inset-left));
  display: flex; align-items: center; gap: 10px; max-width: min(60vw, 420px); padding: 8px 14px 8px 10px; border-radius: 6px 14px 14px 6px;
  border-left: 2px solid rgb(var(--accent)); }
/* The mark: a lit doorway. The arch is this kit's one shape, borrowed from the doors it leads to. */
.mark { width: ${A.w}px; height: ${A.h}px; border-radius: ${A.top}px ${A.top}px ${A.bottom}px ${A.bottom}px; flex: none; position: relative;
  background: linear-gradient(rgba(var(--accent), ${MARK.fill.top}), rgba(var(--accent), ${MARK.fill.foot})); box-shadow: 0 0 ${MARK.glow}px rgba(var(--accent), ${MARK.glowAlpha}); }
.mark::after { content: ""; position: absolute; left: -${L.over}px; right: -${L.over}px; bottom: -${L.below}px; height: ${L.h}px; background: rgb(var(--ink)); border-radius: ${L.h / 2}px; }
/* Without this a long name was as wide as its words, out of its box and under the menu's tile, never cut short. */
.id > div { min-width: 0; }
.id b { display: block; font-weight: 650; font-size: 1.12em; letter-spacing: .005em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.id .mono { display: block; font-size: .86em; color: rgba(var(--ink), .68); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ---- the menu button: top right */
.menu { position: absolute; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right));
  pointer-events: auto; display: grid; place-items: center; width: ${T.w}px; height: ${T.h}px; padding: 0; border-radius: ${T.top}px ${T.top}px ${T.bottom}px ${T.bottom}px; }
.menu .mark { margin-bottom: ${T.h - A.h - 2 * A.y}px; }
.menu:hover, .menu[aria-expanded="true"] { border-color: rgb(var(--accent)); }
/* The arch as a toggle: while BitPortal's menu is open, its spot wears the game's face, in the game's colour. */
.back-face { display: none; place-items: center; width: ${Math.round(T.w * 0.6)}px; height: ${Math.round(T.w * 0.6)}px; border-radius: 7px; overflow: hidden; color: rgb(var(--world)); }
.back-face svg { width: 78%; height: 78%; }
:is(.menu, .quiet).back .mark { display: none; }
:is(.menu, .quiet).back .back-face { display: grid; }
:is(.menu, .quiet).back { border-color: rgb(var(--world)); }
/* The hint: on hover with a mouse, and nowhere else. Below the tile, or above it in a bottom corner; its own corner's side. */
.hint { display: none; position: absolute; top: calc(100% + 6px); right: 0; white-space: nowrap; pointer-events: none;
  padding: 4px 8px; border-radius: 7px; font-size: .82em; font-weight: 600; letter-spacing: .01em;
  background: rgba(var(--glass), .94); color: rgb(var(--ink)); border: 1px solid rgba(var(--ink), .14); }
@media (hover: hover) and (pointer: fine) { :is(.menu, .quiet):hover .hint { display: block; } }
/* Its key, while the page holds the mouse and nothing can be pointed at: on the corner, as the bar's keys have theirs. */
:is(.menu, .quiet) .num { position: absolute; top: -6px; right: -2px; background: rgba(var(--glass), .94); pointer-events: none; }
:is(.menu, .quiet) .num:empty { display: none; }
:host([data-corner^="bottom"]) .quiet .hint { top: auto; bottom: calc(100% + 6px); }
:host([data-corner$="left"]) .quiet .hint { right: auto; left: 0; }
/* Fill the screen: small, top centre, on a desk while it isn't filled. */
.full { position: absolute; top: max(12px, env(safe-area-inset-top)); left: 50%; translate: -50% 0; pointer-events: auto;
  display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px 0 9px; border-radius: 10px; font-size: .9em; }
.full svg { width: 16px; height: 16px; }
.full:hover, .full:focus-visible { border-color: rgb(var(--accent)); color: rgb(var(--accent)); }
.full[hidden] { display: none; }
/* Where the middle would be over the place's name (\`placeFull\`): the icon alone, a tile like the menu's, beside the menu's;
   and where the name takes that room too, under it. The words are still its name, for a screen reader and on hover. */
.full:is([data-at="beside"], [data-at="under"]) { left: auto; right: var(--full-right, 12px); translate: none; justify-content: center; gap: 0;
  width: ${T.w}px; height: ${T.h}px; padding: 0; border-radius: ${T.top}px ${T.top}px ${T.bottom}px ${T.bottom}px; }
.full:is([data-at="beside"], [data-at="under"]) span { display: none; }
.full:is([data-at="beside"], [data-at="under"]) svg { width: 18px; height: 18px; }
.full[data-at="under"] { top: calc(max(12px, env(safe-area-inset-top)) + ${T.h + 8}px); }
/* The hints of the tiles above it are read over it. */
:is(.menu, .world-tile):hover { z-index: 1; }
kbd { font: inherit; font-size: .82em; min-width: 1.6em; padding: 1px 5px; text-align: center; border-radius: 5px;
  border: 1px solid rgba(var(--ink), .3); color: rgba(var(--ink), .75); }

/* ---- the bottom: what you point at, then the hotbar */
.low { position: absolute; left: 0; right: 0; bottom: max(10px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 0 12px; }
.target { max-width: min(92vw, 640px); padding: 6px 14px; border-radius: 999px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.target:empty { visibility: hidden; }
.target[hidden] { display: none; }
/* Still loading, though they are in (controls.setLoading): the world's words, how far, and a line that fills. Above
   what is pointed at, and pressing nothing. */
.loading { position: relative; overflow: hidden; max-width: min(92vw, 520px); padding: 6px 16px 8px; border-radius: 999px;
  display: flex; gap: 10px; align-items: baseline; white-space: nowrap; font-size: .92em; }
.loading[hidden] { display: none; }
.loading .what { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.loading .much { flex: none; color: rgb(var(--accent)); font-variant-numeric: tabular-nums; }
.loading .fill { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; transform-origin: left; transform: scaleX(var(--f, 0));
  background: rgb(var(--accent)); box-shadow: 0 0 8px rgb(var(--accent)); }
/* How far isn't known: a short light runs along the line. */
.loading.unknown .fill { width: 30%; transform: none; animation: loading-run 1.6s ease-in-out infinite; }
:host(:not(.moving)) .loading.unknown .fill { animation: none; width: 100%; opacity: .5; }
@keyframes loading-run { from { translate: -100% 0; } to { translate: 340% 0; } }
/* What is pointed at, with a few lines about it: a small card, always this size, never in the way of the thing itself. */
.target.card { max-width: min(92vw, 460px); padding: 10px 16px; border-radius: 14px; white-space: normal; text-align: left; display: grid; gap: 3px; }
.target.card b { font-weight: 650; }
.target.card span { opacity: 0.86; font-size: 0.93em; line-height: 1.35; }
.target.card span:last-child { opacity: 1; color: rgb(var(--accent)); }
/* The bar: as wide as its keys, and no wider than the screen. Wider than that (tabs pinned to it on a phone), the
   keys slide along it, with an arrow at each end like the menu's tabs. The arrows stand beside the keys, never over
   them, and while it is too wide both places are kept, so the keys don't jump as one comes and goes. */
.bar { pointer-events: auto; position: relative; display: flex; align-items: stretch; max-width: 100%; border-radius: ${LOOK.bar.corners[0]}px ${LOOK.bar.corners[0]}px ${LOOK.bar.corners[1]}px ${LOOK.bar.corners[1]}px; }
.bar[hidden] { display: none; }
.hotbar { display: flex; align-items: flex-start; justify-content: flex-start; gap: ${LOOK.bar.gap}px; padding: ${LOOK.bar.pad[0]}px ${LOOK.bar.pad[1]}px ${LOOK.bar.pad[2]}px; min-width: 0;
  overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
.hotbar::-webkit-scrollbar { display: none; }
.bar .more { display: none; flex: none; width: ${LOOK.bar.more}px; place-items: center; font-size: 1.55em; line-height: 1;
  color: rgb(var(--accent)); text-shadow: 0 0 10px rgb(var(--accent)); }
.bar.over .more { display: grid; }
.bar .more.left { border-radius: 20px 0 0 10px; }
.bar .more.right { border-radius: 0 20px 10px 0; }
/* Nothing more that way: its place is kept, empty, and it takes no press. */
.bar .more.spent { visibility: hidden; pointer-events: none; }
.bar .more:hover { color: rgb(var(--ink)); }
.key { position: relative; flex: none; width: ${LOOK.key.width}px; min-width: min-content; display: grid; justify-items: center; gap: ${LOOK.key.gap}px; text-align: center; }
/* Between the place's own keys and the tabs the visitor pinned: a line, so it is plain which are theirs. */
.hotbar .theirs { flex: none; align-self: stretch; width: 1px; margin: 2px 2px 8px; background: rgba(var(--ink), ${a(LOOK.bar.theirs)}); }
.key.pin .arch { border-style: dashed; }
/* A thing they keep on their bar: its own picture in the arch. Dimmed where it can't be held here, never dropped. */
.key.kept .arch canvas { width: 100%; height: 100%; border-radius: inherit; image-rendering: auto; }
/* A key that is there but waiting (a kept thing that can't be held here; the room's keys while it is joined): dimmed,
   arch, picture and words alike, and still in its place. The headset's bar draws it the same (menu-drawing.ts). */
.key.faint { opacity: ${FAINT_KEY}; }
/* A key is a small doorway: an arch, standing on a sill that lights when it is on. A name wraps between its words
   only: a word wider than the key (larger text, or a world's wider type) widens the key, never breaks. */
.key .arch { width: ${LOOK.key.arch[0]}px; height: ${LOOK.key.arch[1]}px; display: grid; place-items: center; border-radius: ${LOOK.key.corners[0]}px ${LOOK.key.corners[0]}px ${LOOK.key.corners[1]}px ${LOOK.key.corners[1]}px;
  background: rgba(var(--accent), ${a(LOOK.key.fill)}); border: 1px solid rgba(var(--accent), ${a(LOOK.key.edge)}); transition: background .15s, border-color .15s, transform .15s; }
.key .sill { width: ${LOOK.key.sill[0]}px; height: ${LOOK.key.sill[1]}px; margin-top: ${LOOK.key.sillAt}px; border-radius: 1px; background: rgba(var(--ink), ${a(LOOK.key.sillInk)}); transition: background .2s, box-shadow .2s; }
.key .name { font-size: ${a(LOOK.key.name)}em; line-height: ${LOOK.key.line}; color: rgba(var(--ink), ${a(LOOK.key.ink)}); max-width: 100%; overflow-wrap: break-word; }
.key .num { position: absolute; top: -6px; right: -2px; }
.key:hover .arch, .key:focus-visible .arch { background: rgba(var(--accent), ${a(LOOK.key.hoverFill)}); border-color: rgb(var(--accent)); transform: translateY(-2px); }
.key:hover .sill, .key[aria-pressed="true"] .sill { background: rgb(var(--accent)); box-shadow: 0 0 12px rgba(var(--accent), .8); }
.key[aria-pressed="true"] .arch { background: rgba(var(--accent), ${a(LOOK.key.onFill)}); color: rgb(var(--accent)); border-color: rgb(var(--accent)); }
.key.primary .arch { background: rgb(var(--accent)); color: rgb(var(--glass)); border-color: rgb(var(--accent)); box-shadow: 0 0 18px rgba(var(--accent), .45); }
.key.warn .arch { border-color: rgba(var(--warn), .7); color: rgb(var(--warn)); background: rgba(var(--warn), .08); }
.key[aria-current="true"] .arch { outline: 3px solid rgb(var(--accent)); outline-offset: 2px; transform: translateY(-2px); }
.key[aria-current="true"] .num { background: rgb(var(--accent)); color: rgb(var(--glass)); }
.key[aria-current="true"] .name { color: rgb(var(--accent)); }
.key:disabled { opacity: .5; cursor: default; }

/* ---- a few words for a moment: bottom left */
.says { position: absolute; left: max(12px, env(safe-area-inset-left)); bottom: calc(max(10px, env(safe-area-inset-bottom)) + 128px * var(--s)); display: grid; gap: 6px; max-width: min(80vw, 360px); }
.say { padding: 8px 12px; border-radius: 4px 12px 12px 4px; border-left: 2px solid rgb(var(--accent)); }
/* A line said over the view stands over whatever the world draws there (its own labels, signs): near-opaque, so a
   world's words behind it can't be read through it and the two never read as one (the orchestrator, 2026-12-09). */
.says .say { background: rgba(var(--glass), .94); }
/* Something held in the left hand is drawn low on the left of the view: the lines stand on the right instead, mirrored,
   so a message the visitor needs to read never lies over what they hold (the orchestrator, 2026-12-09). What is held
   stays where it is: it never moves for a line said (BitPortal's measure, 2026-12-04). */
.says.right { left: auto; right: max(12px, env(safe-area-inset-right)); justify-items: end; }
.says.right .say { border-radius: 12px 4px 4px 12px; border-left: 0; border-right: 2px solid rgb(var(--accent)); }
/* Only a line newly said comes in. One that is moved with the others (below) is simply there. */
.say.coming { animation: say-in .22s ease-out both; }
.say.going { opacity: 0; transition: opacity .5s; }
/* While the menu is up they are in a strip of the sheet's own, between its rows and its foot: the sheet lies over
   where they otherwise stand on all but the widest screens, and a press in the menu is what most of them answer.
   A said line never lies over anything that can be pressed: not a row, not a tab, not the foot's buttons. So the
   strip is always there while the menu is up, one line high when nothing is said or what is said fits, and nothing
   in the sheet moves as a line comes or goes. One line shows at a time, the newest.
   Words too long for one line are shown whole, on up to four: what a visitor most needs to read is often long (that
   others can see they are recording, that pressing Buy again charges nothing). The strip grows for them and the
   sheet is kept the size it was (fitSays, below), so the room comes from the bottom of the rows' own scrolling
   area: no row moves, and the last of them are out of sight while the words show. A press on a line puts it away. */
.sheet > .says { position: static; display: block; flex: none; max-width: none; min-height: calc(${LOOK.text.line}em + ${LOOK.says.pad}px); margin: ${LOOK.says.before}px ${LOOK.rows.pad}px ${LOOK.says.after}px; }
.sheet > .says.one { height: calc(${LOOK.text.line}em + ${LOOK.says.pad}px); overflow: hidden; }
.sheet > .says .say { line-height: 1.35; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; pointer-events: auto; cursor: pointer; }
.sheet > .says .say:not(:last-child), .says.over-page .say:not(:last-child) { display: none; }
/* The sign-in address is asking, and the row it asks for isn't in sight: said here for as long as it does. */
.says .say.asks, .sheet > .says .say.asks:last-child { display: flex; flex-wrap: wrap; align-items: center; gap: 6px ${LOOK.row.gap}px; }
.sheet > .says .say.asks { cursor: default; }
/* More, beside a line that has the rest of its words behind it: pressed, the rest shows in place. */
.say-more { margin-left: .35em; padding: 0 .25em; border: 0; background: none; color: rgb(var(--accent)); font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; pointer-events: auto; }
.sheet > .says .say.opened { -webkit-line-clamp: 8; }

/* ---- what the room writes: at the right-hand side. Put away, the newest lines pass by; open, a list and a place to write. */
.chat { position: absolute; right: max(12px, env(safe-area-inset-right)); top: calc(max(12px, env(safe-area-inset-top)) + 54px);
  bottom: calc(max(10px, env(safe-area-inset-bottom)) + 128px * var(--s)); width: min(340px, calc(100vw - 24px));
  display: flex; flex-direction: column; justify-content: flex-end; pointer-events: none; }
.chat[data-state="closed"] { display: none; }
.chat:focus { outline: none; }
.chat [hidden] { display: none !important; }
.chat .frame { display: flex; flex-direction: column; min-height: 0; max-height: 100%; }
.chat[data-state="open"] .frame { pointer-events: auto; border-radius: 14px 6px 6px 14px; border-right: 2px solid rgb(var(--accent)); overflow: hidden; }
.chat[data-state="peek"] .frame { background: none; border: 0; -webkit-backdrop-filter: none; backdrop-filter: none; }
.chat header { display: flex; align-items: center; gap: 8px; padding: 9px 8px 8px 14px; border-bottom: 1px solid rgba(var(--accent), .22); }
.chat header b { flex: 1; font-weight: 650; }
.chat .whose { margin: 0; padding: 8px 14px 0; font-size: .86em; color: rgba(var(--ink), .6); }
.chat header button { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; color: rgba(var(--ink), .7); }
.chat header button:hover { color: rgb(var(--ink)); background: rgba(var(--ink), .1); }
.chat header svg { width: 1.2em; height: 1.2em; }
.chat ol { list-style: none; margin: 0; padding: 10px 14px; display: grid; gap: 7px; align-content: end; overflow-y: auto; min-height: 0;
  scrollbar-width: thin; scrollbar-color: rgba(var(--accent), .5) transparent; overflow-wrap: anywhere; }
.chat li b { font-weight: 650; margin-right: .45em; color: var(--who, rgb(var(--accent))); }
.chat li.mine b { color: rgba(var(--ink), .62); }
.chat li.aside { color: rgba(var(--ink), .6); font-size: .93em; }
.chat li .link { color: rgb(var(--accent)); text-decoration: underline; text-underline-offset: 2px; word-break: break-all; }
.chat li a.link { cursor: pointer; }
.chat .empty { margin: 0; padding: 14px; color: rgba(var(--ink), .7); }
.chat form { display: flex; gap: 6px; padding: 8px; border-top: 1px solid rgba(var(--accent), .22); }
.chat input { flex: 1; min-width: 0; font: inherit; font-size: max(16px, 1em); color: rgb(var(--ink)); background: rgba(var(--ink), .07);
  border: 1px solid rgba(var(--ink), .22); border-radius: 9px; padding: 8px 10px; outline: none; }
.chat input::placeholder { color: rgba(var(--ink), .5); }
.chat input:focus { border-color: rgb(var(--accent)); }
.chat form button { padding: 0 13px; border-radius: 9px; background: rgba(var(--accent), .18); border: 1px solid rgba(var(--accent), .7); }
.chat form button:hover { background: rgb(var(--accent)); color: rgb(var(--glass)); }
.chat .tells { margin: 0; padding: 0 12px 8px; font-size: .9em; color: rgb(var(--warn)); }
.chat .tells:empty { display: none; }
/* Three sides may be up at once: the strip slides under a finger sooner than run under the button that puts the panel away. */
.chat header .tabs2 { flex: 1; display: flex; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.chat header .tabs2::-webkit-scrollbar { display: none; }
.chat header .tabs2 .tab { flex: 0 0 auto; white-space: nowrap; }
.chat header .tab { width: auto; height: 30px; padding: 0 10px; font-weight: 650; white-space: nowrap; border-bottom: 2px solid transparent; border-radius: 8px 8px 0 0; }
.chat header .tab[aria-selected="true"] { color: rgb(var(--ink)); border-bottom-color: rgb(var(--accent)); }
.chat .lead, .chat .said { margin: 0; padding: 8px 14px 0; font-size: .9em; color: rgba(var(--ink), .7); }
.chat .said { padding: 0 12px 8px; }
.chat .said:empty { display: none; }
/* The feed reads the other way up from the chat: where to write is at the top, and the newest post under it. */
.chat[data-tab="feed"] form { order: 1; border-top: 0; flex-wrap: wrap; }
.chat[data-tab="feed"] form input { flex: 1 1 100%; min-height: 38px; }
.chat[data-tab="feed"] form button { margin-left: auto; min-height: 34px; font-weight: 650; }
.chat[data-tab="feed"] :is(.tells, .said) { order: 2; }
.chat[data-tab="feed"] :is(ol, .empty) { order: 3; border-top: 1px solid rgba(var(--accent), .22); }
.chat[data-tab="feed"] ol { align-content: start; gap: 0; padding: 0 14px; }
.chat li.post { padding: 10px 0; border-bottom: 1px solid rgba(var(--ink), .12); overflow-wrap: anywhere; }
.chat li.post:last-child { border-bottom: 0; }
.chat li.letter { white-space: pre-wrap; overflow-wrap: anywhere; }
.chat li.letter.sending { opacity: .6; }
.chat li.letter.failed small { color: rgb(var(--warn)); opacity: 1; }
.chat li.letter small, .chat li.post small { display: block; margin-top: 3px; font-size: .86em; color: rgba(var(--ink), .55); }
.chat li.post.failed small { color: rgb(var(--warn)); }
.chat li.post.sending, .chat li.post.removing { opacity: .7; }
.chat li.post .post-remove { font: inherit; color: rgba(var(--ink), .8); text-decoration: underline; text-underline-offset: 3px; padding: 6px 2px; margin: -6px 0; pointer-events: auto; }
.chat li.post .post-remove:hover { color: rgb(var(--warn)); }
.chat[data-state="peek"] :is(header, form, .tells, .empty, .lead, .said) { display: none; }
.chat[data-state="peek"] ol { padding: 0; overflow: hidden; justify-items: end; }
.chat[data-state="peek"] li { padding: 7px 12px; border-radius: 12px 4px 4px 12px; border-right: 2px solid rgb(var(--accent)); max-width: 100%;
  background: rgba(var(--glass), .7); -webkit-backdrop-filter: blur(12px) saturate(1.25); backdrop-filter: blur(12px) saturate(1.25); animation: chat-in .22s ease-out both; }
.chat[data-state="peek"].going { opacity: 0; transition: opacity .6s; }
:host([data-presence="hidden"]) .chat { display: none; }
:host(:not([data-bar])) .chat { bottom: max(72px, env(safe-area-inset-bottom)); }

/* ---- the sheet: everything else, by section */
.sheet { position: absolute; left: 50%; bottom: calc(max(10px, env(safe-area-inset-bottom)) + 122px * var(--s)); transform: translateX(-50%);
  width: min(${LOOK.sheet.narrow}px, calc(100vw - ${LOOK.sheet.side}px)); max-height: min(${LOOK.sheet.tall.narrowShare}vh, ${LOOK.sheet.tall.narrow}px); display: flex; flex-direction: column; pointer-events: auto;
  border-radius: ${lengths(LOOK.sheet.corners)}; overflow: hidden; }
.sheet[hidden] { display: none; }
/* One size on every tab: what a short tab leaves is here, above the foot. A tab that isn't up is measured in a box nobody sees. */
.sheet > .room { flex: 1 1 0; min-height: 0; }
/* It stands beside the sheet and not in it, as wide as the sheet is, so that tabs can be measured while the sheet is down. */
.measure { position: absolute; left: 0; top: 0; width: min(${LOOK.sheet.narrow}px, calc(100vw - ${LOOK.sheet.side}px)); border: 1px solid transparent; visibility: hidden; pointer-events: none; }
.measure > .rows { overflow: visible; }
/* Everything outside the sheet while it is up: a press there closes the menu, and is nothing else. */
.outside { position: absolute; inset: 0; pointer-events: auto; background: none; }
.outside[hidden] { display: none; }
/* Where there is room, at a desk, the menu is larger: more of a list at once, and rows side by side. */
@media (min-width: ${LOOK.sheet.desk.width}px) and (min-height: ${LOOK.sheet.desk.height}px) {
  .sheet { width: min(${LOOK.sheet.wide}px, calc(100vw - ${LOOK.sheet.deskSide}px)); max-height: min(${LOOK.sheet.tall.deskShare}vh, ${LOOK.sheet.tall.desk}px); }
  .measure { width: min(${LOOK.sheet.wide}px, calc(100vw - ${LOOK.sheet.deskSide}px)); }
  .rows { grid-template-columns: 1fr 1fr; align-content: start; }
  .rows > .person, .rows > .swatches, .rows > .tiles, .rows > .row.primary { grid-column: 1 / -1; }
  .rows > .person.thing { grid-template-columns: ${LOOK.card.thing}px 1fr; grid-template-areas: "face about" "face acts"; grid-template-rows: auto 1fr; }
  .rows > .person.with-acts:not(.thing) { grid-template-columns: auto 1fr minmax(0, 46%); }
  .rows > .person.with-acts:not(.thing) > .acts { grid-column: 3; grid-row: 1 / span 2; }
  .rows > .tiles { grid-template-columns: repeat(auto-fill, minmax(${LOOK.tiles.min}px, 1fr)); }
}
.sheet::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: ${LOOK.sheet.top.line}px; pointer-events: none;
  background: linear-gradient(90deg, transparent, rgb(var(--accent)), transparent); box-shadow: 0 0 ${LOOK.sheet.top.glow}px rgb(var(--accent)); }
.tabs { position: relative; display: flex; gap: ${LOOK.tabs.gap}px; padding: ${lengths(LOOK.tabs.pad)}; overflow-x: auto; scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }
/* There are more sections than fit: an arrow at the side they are on, over a fade, and it takes them there. */
.tabbar { position: relative; }
.tabbar .more { position: absolute; top: 2px; bottom: 0; width: ${LOOK.tabs.more.width}px; display: grid; align-items: center; z-index: 1; font-size: 1.55em; line-height: 1;
  color: rgb(var(--accent)); text-shadow: 0 0 10px rgb(var(--accent)); }
.tabbar .more.left { left: 0; justify-items: start; padding-left: ${LOOK.tabs.more.inset}px; border-radius: ${LOOK.sheet.corners[0]}px 0 0 0; background: linear-gradient(90deg, rgb(var(--glass)) ${LOOK.tabs.more.fade}%, rgba(var(--glass), 0)); }
.tabbar .more.right { right: 0; justify-items: end; padding-right: ${LOOK.tabs.more.inset}px; border-radius: 0 ${LOOK.sheet.corners[1]}px 0 0; background: linear-gradient(270deg, rgb(var(--glass)) ${LOOK.tabs.more.fade}%, rgba(var(--glass), 0)); }
.tabbar .more[hidden] { display: none; }
.tabbar .more:hover { color: rgb(var(--ink)); }
.tab { display: flex; align-items: center; gap: ${LOOK.tabs.tab.gap}px; padding: ${LOOK.tabs.tab.pad[0]}px ${LOOK.tabs.tab.pad[1]}px ${LOOK.tabs.tab.pad[2]}px; border-radius: ${LOOK.tabs.tab.corners}px ${LOOK.tabs.tab.corners}px 0 0; color: rgba(var(--ink), ${a(LOOK.tabs.tab.ink)}); border-bottom: ${LOOK.tabs.tab.under}px solid transparent; white-space: nowrap; }
.tab:hover { color: rgb(var(--ink)); }
.tab[aria-selected="true"] { color: rgb(var(--accent)); background: rgba(var(--accent), ${a(LOOK.tabs.tab.on)}); border-bottom-color: rgb(var(--accent)); }
/* Each row keeps its own height whatever room the list is given: when long words take room from the list's foot,
   the rows are scrolled out of sight there, and none is squeezed (a squeezed row moves every row under it). */
.rows { display: grid; gap: ${LOOK.rows.gap}px; grid-auto-rows: max-content; padding: ${LOOK.rows.pad}px; overflow-y: auto; border-top: 1px solid rgba(var(--accent), ${a(LOOK.rows.line)});
  scrollbar-width: thin; scrollbar-color: rgba(var(--accent), .5) transparent; }
/* More of the list above or below what shows: that edge fades into the glass, as the tab strip's ends do. */
.rows.more-above { --above: ${LOOK.rows.fade}px; }
.rows.more-below { --below: ${LOOK.rows.fade}px; }
.rows.more-above, .rows.more-below {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 var(--above, 0px), #000 calc(100% - var(--below, 0px)), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 var(--above, 0px), #000 calc(100% - var(--below, 0px)), transparent 100%); }
/* A choice of colour is a row of small doorways, each lit in its own. */
.swatches { display: flex; flex-wrap: wrap; gap: ${LOOK.swatches.gap[0]}px ${LOOK.swatches.gap[1]}px; padding: ${lengths(LOOK.swatches.pad)}; }
.swatch { width: ${LOOK.swatch.width}px; display: grid; justify-items: center; gap: ${LOOK.swatch.gap}px; font-size: ${a(LOOK.swatch.text)}em; color: rgba(var(--ink), ${a(LOOK.swatch.ink)}); }
.swatch i { width: ${LOOK.swatch.arch[0]}px; height: ${LOOK.swatch.arch[1]}px; border-radius: ${LOOK.swatch.corners[0]}px ${LOOK.swatch.corners[0]}px ${LOOK.swatch.corners[1]}px ${LOOK.swatch.corners[1]}px; background: linear-gradient(var(--c), color-mix(in srgb, var(--c) 30%, transparent)); border: 1px solid var(--c); transition: transform .15s, box-shadow .15s; }
.swatch u { width: ${LOOK.swatch.sill[0]}px; height: ${LOOK.swatch.sill[1]}px; margin-top: ${LOOK.swatch.sillAt}px; border-radius: 1px; background: rgba(var(--ink), ${a(LOOK.swatch.sillInk)}); }
.swatch:hover i { transform: translateY(-2px); }
.swatch[aria-pressed="true"] i { box-shadow: 0 0 16px var(--c); }
.swatch[aria-pressed="true"] u { background: var(--c); box-shadow: 0 0 10px var(--c); }
.swatch[aria-pressed="true"] { color: rgb(var(--ink)); }
/* Things with pictures of themselves, side by side: what is in a bag. Each is a small plinth the thing stands on. */
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(${LOOK.tiles.narrowMin}px, 1fr)); gap: ${LOOK.tiles.gap}px; padding: ${lengths(LOOK.tiles.pad)}; }
.tile { display: grid; grid-template-rows: auto auto; justify-items: center; gap: ${LOOK.tile.gap}px; padding: ${lengths(LOOK.tile.pad)}; border-radius: ${LOOK.tile.corners[0]}px ${LOOK.tile.corners[0]}px ${LOOK.tile.corners[1]}px ${LOOK.tile.corners[1]}px; text-align: center;
  border: 1px solid rgba(var(--ink), ${a(LOOK.row.edge)}); background: radial-gradient(120% 90% at 50% 100%, rgba(var(--accent), ${a(LOOK.tile.glow)}), rgba(var(--ink), ${a(LOOK.row.fill)}) 70%);
  font-size: ${a(LOOK.tile.text)}em; line-height: ${LOOK.tile.line}; color: rgba(var(--ink), ${a(LOOK.tile.ink)}); transition: background .12s, border-color .12s, transform .12s; }
.tile .shown { width: 100%; aspect-ratio: 1; display: grid; place-items: center; font-weight: 700; font-size: ${LOOK.tile.letter}em; color: rgba(var(--ink), .35); }
.tile canvas { width: 100%; height: 100%; display: block; }
.tile:hover { border-color: rgba(var(--accent), .7); transform: translateY(-2px); }
.tile[aria-pressed="true"] { border-color: rgb(var(--accent)); color: rgb(var(--ink)); box-shadow: 0 0 0 1px rgb(var(--accent)), 0 0 18px rgba(var(--accent), .35); }
.tile span { overflow-wrap: anywhere; }
/* A tile's mark, in its corner: the bag's says the thing is in your bag. Drawn in the accent, on the glass. */
.tile { position: relative; }
.tile .corner-mark { position: absolute; top: ${LOOK.tile.mark.inset}px; right: ${LOOK.tile.mark.inset}px; width: ${LOOK.tile.mark.size}px; height: ${LOOK.tile.mark.size}px; display: grid; place-items: center; border-radius: ${LOOK.tile.mark.corners}px;
  background: rgba(var(--glass), ${a(LOOK.tile.mark.glass)}); border: 1px solid rgba(var(--accent), ${a(LOOK.tile.mark.edge)}); color: rgb(var(--accent)); }
.tile .corner-mark svg { width: ${LOOK.tile.mark.icon}px; height: ${LOOK.tile.mark.icon}px; }
/* Faint: not theirs yet. Greyed, and still pressable: it brightens under the pointer, as any tile does. */
.tile.faint { color: rgba(var(--ink), .55); background: rgba(var(--ink), .03); border-style: dashed; }
.tile.faint .shown { filter: grayscale(1); opacity: .5; }
.tile.faint:hover { color: rgba(var(--ink), .85); }
.tile.faint:hover .shown { opacity: .8; }
.row { display: flex; align-items: center; gap: ${LOOK.row.gap}px; min-height: ${LOOK.row.height}px; padding: ${LOOK.row.pad[0]}px ${LOOK.row.pad[1]}px; border-radius: ${LOOK.row.corners}px; text-align: left;
  border: 1px solid rgba(var(--ink), ${a(LOOK.row.edge)}); background: rgba(var(--ink), ${a(LOOK.row.fill)}); transition: background .12s, border-color .12s; }
.row:hover { background: rgba(var(--accent), ${a(LOOK.row.hoverFill)}); border-color: rgba(var(--accent), ${a(LOOK.row.hoverEdge)}); }
/* A line is read and not pressed: no edge, no hover, nothing that looks like a button. Lit is the accent; dark is dim. */
.line { grid-column: 1 / -1; display: flex; align-items: flex-start; gap: ${LOOK.line.gap}px; margin: 0; padding: ${LOOK.line.pad[0]}px ${LOOK.line.pad[1]}px; line-height: ${LOOK.text.line}; color: rgba(var(--ink), ${a(LOOK.line.dim)}); }
.line svg { flex: none; margin-top: ${LOOK.line.iconAt}px; opacity: ${a(LOOK.line.iconDim)}; }
.line.on { color: rgb(var(--ink)); }
.line.on svg { opacity: 1; color: rgb(var(--accent)); }
/* How far something is: a bar under the words, only to be seen. */
.line.far { flex-wrap: wrap; row-gap: ${LOOK.far.gap}px; }
.line.far > span { flex: 1; min-width: 0; }
.line.far .track { flex: 0 0 100%; height: ${LOOK.far.bar}px; border-radius: ${LOOK.far.bar / 2}px; overflow: hidden; background: rgba(var(--ink), ${a(LOOK.far.track)}); }
.line.far .track i { display: block; height: 100%; width: calc(var(--f, 0) * 100%); border-radius: inherit; background: rgb(var(--accent)); transition: width .3s ease-out; }
.line.far.unknown .track i { width: 30%; animation: loading-run 4s ease-in-out infinite; }
:host(:not(.moving)) .line.far.unknown .track i { width: 100%; border-radius: 0; opacity: ${LOOK.far.still}; background: repeating-linear-gradient(90deg, rgb(var(--accent)) 0 ${LOOK.far.dash[0]}px, transparent ${LOOK.far.dash[0]}px ${LOOK.far.dash[0] + LOOK.far.dash[1]}px); }
/* The chat's pane and nothing else, for a world whose client has the menu. */
:host(.chat-only) :is(.corner, .id, .menu, .quiet, .as, .full, .says, .sheet, .clock, .low) { display: none !important; }
.row .grow { flex: 1; min-width: 0; }
.row .detail { display: block; margin-top: ${LOOK.row.detailAt}px; font-size: ${a(LOOK.row.detail)}em; line-height: ${LOOK.text.line}; color: rgba(var(--ink), ${a(LOOK.row.detailInk)}); }
/* A row typed into: a box and its button, and under them where what is typed goes. */
.field { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr auto; gap: ${LOOK.field.gap[0]}px ${LOOK.field.gap[1]}px; margin: 0; padding: ${LOOK.field.pad[0]}px ${LOOK.field.pad[1]}px; border-radius: ${LOOK.row.corners}px;
  border: 1px solid rgba(var(--ink), ${a(LOOK.row.edge)}); background: rgba(var(--ink), ${a(LOOK.row.fill)}); }
.field input { min-width: 0; min-height: ${LOOK.field.box}px; padding: ${LOOK.field.boxPad[0]}px ${LOOK.field.boxPad[1]}px; border-radius: ${LOOK.field.boxCorners}px; font: inherit; color: inherit;
  border: 1px solid rgba(var(--ink), ${a(LOOK.field.boxEdge)}); background: rgba(var(--glass), ${a(LOOK.field.boxGlass)}); }
.field input:focus-visible { outline: 2px solid rgb(var(--ink)); outline-offset: 2px; }
.field button { min-height: ${LOOK.field.box}px; padding: ${LOOK.field.buttonPad[0]}px ${LOOK.field.buttonPad[1]}px; border-radius: ${LOOK.field.boxCorners}px; border: 1px solid rgba(var(--accent), ${a(LOOK.row.hoverEdge)}); background: rgba(var(--accent), ${a(LOOK.row.hoverFill)}); }
.field .to { grid-column: 1 / -1; margin: 0; font-size: ${a(LOOK.field.to)}em; color: rgba(var(--ink), ${a(LOOK.field.toInk)}); }
/* A bar that is moved along: what it is of, the bar, and where it is in words. */
.slide { grid-column: 1 / -1; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: ${LOOK.slide.gap[0]}px ${LOOK.slide.gap[1]}px; margin: 0; padding: ${LOOK.slide.pad[0]}px ${LOOK.slide.pad[1]}px;
  border-radius: ${LOOK.row.corners}px; border: 1px solid rgba(var(--ink), ${a(LOOK.row.edge)}); background: rgba(var(--ink), ${a(LOOK.row.fill)}); }
.slide.on { border-color: rgba(var(--accent), ${a(LOOK.slide.onEdge)}); }
.slide.on svg { color: rgb(var(--accent)); }
.slide .name { min-width: 0; grid-column: 2 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.slide input { grid-column: 1 / 3; width: 100%; min-height: ${LOOK.slide.bar}px; margin: 0; accent-color: rgb(var(--accent)); }
.slide input:focus-visible { outline: 2px solid rgb(var(--ink)); outline-offset: 2px; }
.slide .time { font-size: ${a(LOOK.slide.time)}em; color: rgba(var(--ink), ${a(LOOK.slide.timeInk)}); white-space: nowrap; }
/* A row that takes a file: its button, and under it where the file goes. */
.takes { grid-column: 1 / -1; display: grid; gap: ${LOOK.takes.gap}px; }
.takes .to { margin: 0; padding: 0 ${LOOK.row.pad[1]}px; font-size: ${a(LOOK.takes.to)}em; color: rgba(var(--ink), ${a(LOOK.takes.toInk)}); }
.row .state { font-size: ${a(LOOK.row.state)}em; color: rgba(var(--ink), ${a(LOOK.row.stateInk)}); }
.row[aria-pressed="true"] { border-color: rgba(var(--accent), ${a(LOOK.row.onEdge)}); }
.row[aria-pressed="true"] .state { color: rgb(var(--accent)); }
.row.warn { color: rgb(var(--warn)); }
/* A row that waits, or says what came of it (row-now.ts): in the row's own place, at the height it had. */
.now { --edge: var(--accent); }
.now.done { --edge: 79, 209, 139; }
.now.unknown { --edge: 255, 180, 84; }
.now.failed { --edge: var(--warn); }
.row.now { flex-wrap: wrap; padding-block: ${LOOK.now.pad}px; }
.row.now, .row.now:hover { background: rgba(var(--ink), ${a(LOOK.row.fill)}); border-color: rgba(var(--edge), ${a(LOOK.row.hoverEdge)}); }
.row.now:is(.working, .no), .row.now:is(.working, .no):hover { border-color: rgba(var(--ink), ${a(LOOK.row.edge)}); }
.now .grow { flex: 1 1 ${LOOK.now.words}px; min-width: 0; font-weight: 400; }
.now .grow.two { font-weight: ${LOOK.now.weight}; }
.now .grow small { display: block; font-size: ${a(LOOK.row.detail)}em; font-weight: 400; color: rgba(var(--ink), ${a(LOOK.row.detailInk)}); }
.now .does { display: flex; gap: ${LOOK.now.button.gap}px; margin-left: auto; }
.now .does button { position: relative; min-height: ${LOOK.now.button.height}px; padding: 0 ${LOOK.now.button.padX}px; border-radius: ${LOOK.now.button.corners}px; border: 1px solid rgba(var(--ink), ${a(LOOK.foot.close.edge)}); background: rgba(var(--ink), ${a(LOOK.row.fill)}); pointer-events: auto; }
.now .does button.main { background: rgba(var(--accent), ${a(LOOK.row.primaryFill)}); border-color: rgba(var(--accent), ${a(LOOK.row.primaryEdge)}); font-weight: ${LOOK.row.primaryWeight}; }
.now .does button:not(:disabled):hover { border-color: rgba(var(--accent), ${a(LOOK.row.hoverEdge)}); background: rgba(var(--accent), ${a(LOOK.row.hoverFill)}); }
.row.waits { opacity: ${a(LOOK.now.off)}; }
.now .does button:disabled { opacity: ${a(LOOK.now.off)}; cursor: default; }
/* A finger's press just beside it is its own. */
.now .does button::after { content: ""; position: absolute; inset: -6px -3px; }
.now .stands { flex: none; box-sizing: border-box; width: ${a(LOOK.text.icon)}em; height: ${a(LOOK.text.icon)}em; display: grid; place-items: center; border-radius: 50%; border: 2px solid rgb(var(--edge)); color: rgb(var(--edge)); font-weight: 800; font-size: 1em; line-height: 1; }
.now .stands svg { width: 1.05em; height: 1.05em; stroke-width: 3; }
.now.done .stands { background: rgb(var(--edge)); color: rgb(var(--glass)); }
.now:is(.asking, .working) .stands { border-color: rgba(var(--ink), .25); border-top-color: rgb(var(--accent)); }
:host(.moving) .now:is(.asking, .working) .stands { animation: now-turns 1.1s linear infinite; }
@keyframes now-turns { to { rotate: 1turn; } }
.row.primary { background: rgba(var(--accent), ${a(LOOK.row.primaryFill)}); border-color: rgba(var(--accent), ${a(LOOK.row.primaryEdge)}); }
.row.primary .grow { font-weight: ${LOOK.row.primaryWeight}; }
.row.primary .detail { font-weight: 400; }
/* Who a section is about: a face, a name, how they are known, and what they say of themselves, set apart as theirs. */
/* A person: the card at the head of a section. Its own name, so it is never taken for the card about what is pointed at. */
.person { display: grid; grid-template-columns: auto 1fr; gap: ${LOOK.card.gap[0]}px ${LOOK.card.gap[1]}px; align-items: center; padding: ${LOOK.card.pad}px; border-radius: ${LOOK.card.corners[0]}px ${LOOK.card.corners[0]}px ${LOOK.card.corners[1]}px ${LOOK.card.corners[1]}px;
  border: 1px solid rgba(var(--accent), ${a(LOOK.card.edge)}); background: rgba(var(--accent), ${a(LOOK.card.fill)}); }
.person .face { grid-row: span 2; width: ${LOOK.card.face}px; height: ${LOOK.card.face}px; border-radius: 50%; display: grid; place-items: center; overflow: hidden;
  background: var(--c, rgba(var(--ink), .2)); color: rgb(var(--glass)); font-weight: 700; font-size: 1.5em; }
.person .face canvas { width: 100%; height: 100%; display: block; }
/* A card about a thing: the thing itself, large, on a lit plinth, where a person's card has a face. */
.person.with-acts > .acts { grid-column: 1 / -1; display: grid; gap: 8px; }
.person.thing { grid-template-columns: minmax(112px, 30%) 1fr; grid-template-areas: "face about" "acts acts"; align-items: start; gap: 10px 14px; }
.person.thing .about { grid-area: about; display: grid; gap: 5px; min-width: 0; align-content: start; }
.person.thing .about blockquote { margin: 3px 0 0; }
/* What to do with the thing: side by side where they fit, and one under another where they don't. */
.person.thing .acts { grid-area: acts; display: flex; flex-wrap: wrap; gap: 8px; align-items: stretch; align-content: start; min-width: 0; }
.person.thing .acts > .row { flex: 1 1 210px; min-width: 0; }
.person.thing .acts > .swatches { flex: 1 1 100%; }
.person.thing .face { grid-area: face; width: 100%; height: auto; aspect-ratio: 1; border-radius: 14px;
  background: radial-gradient(90% 70% at 50% 92%, rgba(var(--accent), .3), transparent 70%), rgba(var(--ink), .05); color: rgba(var(--ink), .4); }
.person h3 { margin: 0; font-size: ${LOOK.card.title}em; font-weight: 650; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; overflow-wrap: anywhere; }
.person .tag { font-size: ${a(LOOK.card.tag)}em; font-weight: 500; padding: 1px 8px; border-radius: 999px; border: 1px solid rgba(var(--ink), .3); color: rgba(var(--ink), .75); white-space: nowrap; }
.person .tag.proven { border-color: rgba(var(--accent), .8); color: rgb(var(--accent)); }
.person .keyline { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; color: rgba(var(--ink), .7); font-size: ${a(LOOK.card.keyline)}em; }
.person .keyline button { padding: 2px 10px; border-radius: 7px; border: 1px solid rgba(var(--ink), .25); color: rgb(var(--ink)); }
.person .keyline button:hover { border-color: rgb(var(--accent)); color: rgb(var(--accent)); }
.person blockquote { grid-column: 1 / -1; margin: ${LOOK.card.quote}px 0 0; padding: 1px 0 1px 10px; border-left: 2px solid rgba(var(--accent), .6); overflow-wrap: anywhere; }
.person .now { grid-column: 1 / -1; margin: 5px 0 0; font-size: .9em; color: rgb(var(--accent)); }

/* A row or a key a world described, in a menu its client draws: a look of its own, apart from the client's (a broken
   edge and a lighter face), so that it is never taken for the client's, whatever its words. */
.row.world { border-left: 2px dashed rgba(var(--ink), .7); background: rgba(var(--ink), .04); }
.key.world .arch { outline: 1.5px dashed rgba(var(--ink), .7); outline-offset: -3px; }
.key.world .name { font-style: italic; }
.swatch.world, .tile.world { outline: 1px dashed rgba(var(--ink), .5); outline-offset: 1px; }
.person.world { border-left: 2px dashed rgba(var(--ink), .5); }
/* A world's part of a tab its client draws: the world's name over its rows, and before its words. */
.from { grid-column: 1 / -1; margin: ${LOOK.from.top}px 0 0; padding: 0 ${LOOK.from.padX}px; font-size: ${a(LOOK.from.text)}em; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: rgba(var(--ink), ${a(LOOK.from.ink)}); }
.note.said { border-left-color: rgba(var(--ink), .3); }
.note.said b { color: rgba(var(--ink), .9); margin-right: .45em; }
.note { margin: 0; padding: ${lengths(LOOK.note.pad)}; color: rgba(var(--ink), ${a(LOOK.note.ink)}); border-left: 2px solid rgba(var(--accent), ${a(LOOK.note.edge)}); margin-left: ${LOOK.note.inset}px; font-size: ${a(LOOK.note.text)}em; }
.note:empty { display: none; }
.foot { display: flex; justify-content: space-between; align-items: center; gap: ${LOOK.foot.gap}px; padding: ${lengths(LOOK.foot.pad)}; }
/* Keeping this tab on the bar: a quiet button, opposite Close. */
.pin-it { display: inline-flex; align-items: center; gap: ${LOOK.foot.pin.gap}px; padding: ${LOOK.foot.pin.pad[0]}px ${LOOK.foot.pin.pad[1]}px; border-radius: ${LOOK.foot.pin.corners}px; border: 1px solid rgba(var(--ink), ${a(LOOK.foot.pin.edge)}); color: rgba(var(--ink), ${a(LOOK.foot.pin.ink)}); font-size: ${a(LOOK.foot.pin.text)}em; }
.pin-it svg { width: ${LOOK.foot.pin.icon}px; height: ${LOOK.foot.pin.icon}px; }
/* Its own display would otherwise show it while hidden; and with it away, Close stays where it was, at the right. */
.pin-it[hidden] { display: none; }
.foot .close { margin-left: auto; }
.pin-it:hover:not(:disabled), .pin-it:focus-visible { border-color: rgb(var(--accent)); color: rgb(var(--accent)); }
.pin-it[aria-pressed="true"] { border-color: rgba(var(--accent), .8); color: rgb(var(--accent)); background: rgba(var(--accent), .12); }
.pin-it:disabled { opacity: .5; cursor: default; }
.close { min-height: ${LOOK.foot.close.height}px; padding: 0 ${LOOK.foot.close.padX}px; border-radius: ${LOOK.foot.close.corners}px; border: 1px solid rgba(var(--ink), ${a(LOOK.foot.close.edge)}); }
.close:hover { border-color: rgb(var(--ink)); }

/* ---- the clock (ui/clock.ts): over the sheet's top right corner, or in its foot beside Close where nothing fits above.
   Read, never pressed: a press on it is a press on what is behind it. */
.clock { position: absolute; right: 0; bottom: 0; display: flex; align-items: baseline; gap: ${LOOK.clock.between}px; padding: ${lengths(LOOK.clock.pad)}; border-radius: ${LOOK.clock.corners}px;
  white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
.clock[hidden] { display: none; }
.clock.no-room { visibility: hidden; }
:is(.clock, .clock-in) span { font-size: ${a(LOOK.clock.day)}em; color: rgba(var(--ink), ${a(LOOK.clock.dayInk)}); }
:is(.clock, .clock-in) b { font-size: ${a(LOOK.clock.time)}em; line-height: ${LOOK.clock.line}; font-weight: ${LOOK.clock.weight}; }
/* In the foot, the date goes to a second line, out of sight, where there is room for the time alone: the time is laid
   first, at the right, and is never made narrower than it is. */
.clock-in { flex: 0 1 auto; min-width: min-content; margin-left: auto; display: flex; flex-flow: row-reverse wrap; justify-content: flex-start; align-content: flex-start; align-items: baseline; column-gap: ${LOOK.clock.between}px;
  height: ${a(LOOK.clock.inside * LOOK.clock.line)}em; overflow: hidden; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
.clock-in[hidden] { display: none; }
.clock-in b { order: -1; font-size: ${a(LOOK.clock.inside)}em; }
.clock-in:not([hidden]) + .close { margin-left: 0; }

/* ---- the world's own tile, just left of the menu's (controls.worldMenu): the same glass tile, in the world's colour,
   whatever look the visitor chose. A picture of the world's own is drawn inside its frame, never in place of it; its
   place is the kit's, and no world moves it. */
.world-tile { --accent: var(--world); position: absolute; top: max(12px, env(safe-area-inset-top)); right: calc(max(12px, env(safe-area-inset-right)) + ${T.w + 8}px);
  pointer-events: auto; display: grid; place-items: center; width: ${T.w}px; height: ${T.h}px; padding: 0; border-radius: ${T.top}px ${T.top}px ${T.bottom}px ${T.bottom}px; }
.world-tile .face { display: grid; place-items: center; width: ${Math.round(T.w * 0.6)}px; height: ${Math.round(T.w * 0.6)}px; border-radius: 7px; overflow: hidden; color: rgb(var(--accent)); }
.world-tile .face svg { width: 78%; height: 78%; }
.world-tile .face canvas { width: 100%; height: 100%; display: block; }
.world-tile:hover, .world-tile[aria-expanded="true"] { border-color: rgb(var(--accent)); }
.world-tile[hidden] { display: none; }
.world-tile .hint { right: 0; }
/* The world's own menu in the sheet: the same sheet in the same place, in the world's colour. */
:is(.sheet, .clock).world { --accent: var(--world); }
/* The way to the other menu, at the head of the tabs: the arch in the world's menu, the world's tile in BitPortal's. */
.tab.switch { gap: 8px; }
.tab.switch .mark { width: ${Math.round(A.w * 0.62)}px; height: ${Math.round(A.h * 0.62)}px; border-radius: ${Math.round(A.top * 0.62)}px ${Math.round(A.top * 0.62)}px ${Math.round(A.bottom * 0.62)}px ${Math.round(A.bottom * 0.62)}px; }
.tab.switch .mark::after { display: none; }
.tab.switch.to-world { color: rgb(var(--world)); }
.tab.switch.to-world svg { color: rgb(var(--world)); }
.tab.switch + .tab { margin-left: 10px; }
/* BitPortal's menu, chosen, is drawn over everything: the world's own panels too. */
:host([data-over]) { z-index: 2147483647; }

/* ---- quiet: one mark in a corner, and everything else behind it. A world's HUD of its own may dim it, never hide it. */
.quiet { opacity: var(--mark-dim, 1); transition: opacity .2s; }
.quiet:hover, .quiet:focus-visible, .quiet[aria-expanded="true"] { opacity: 1; }
.quiet { position: absolute; pointer-events: auto; display: none; width: ${T.w}px; height: ${T.h}px; place-items: center; border-radius: ${T.top}px ${T.top}px ${T.bottom}px ${T.bottom}px; }
.quiet .mark { margin-bottom: ${T.h - A.h - 2 * A.y}px; }
.quiet:hover, .quiet[aria-expanded="true"] { border-color: rgb(var(--accent)); }
:host([data-presence="quiet"]) .quiet { display: grid; }
/* On a phone the mark floats by itself, smaller, with no tile behind it: a tap brings the HUD up. */
:host([data-touch]) .quiet { background: none; border-color: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; scale: .72; }
:host([data-touch]) .quiet .mark { box-shadow: 0 0 ${MARK.glow * 1.6}px rgba(var(--accent), ${MARK.glowAlpha}), 0 0 1px rgba(0, 0, 0, .6); }
/* Quiet where the visitor plays by touch keeps the bar: there is no keyboard to keep for play, and nothing else to press for what it carries. */
:host([data-presence="quiet"][data-bar]) .bar { display: flex; }
:host([data-pad]) .bar { display: none !important; }
:host([data-presence="quiet"]) :is(.id, .menu, .world-tile, .bar, .target, .corner),
:host([data-presence="hidden"]) :is(.id, .menu, .world-tile, .bar, .target, .corner, .says, .loading) { display: none; }
:host([data-corner="top-left"]) .quiet { top: max(12px, env(safe-area-inset-top)); left: max(12px, env(safe-area-inset-left)); }
:host([data-corner="top-right"]) .quiet { top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); }
:host([data-corner="bottom-left"]) .quiet { bottom: max(12px, env(safe-area-inset-bottom)); left: max(12px, env(safe-area-inset-left)); }
:host([data-corner="bottom-right"]) .quiet { bottom: max(12px, env(safe-area-inset-bottom)); right: max(12px, env(safe-area-inset-right)); }
/* With no hotbar under it, the sheet opens in the middle of the bottom edge, clear of the corners. */
:host(:not([data-bar])) .sheet, :host([data-bar-top]) .sheet { bottom: max(72px, env(safe-area-inset-bottom)); }
:host(:not([data-bar])) .says, :host([data-bar-top]) .says { bottom: max(72px, env(safe-area-inset-bottom)); }
/* A world's skin with the bar on top: the bar, what is pointed at and what is loading, along the top edge, under the
   world's name and the menu's mark where the screen is narrow. */
:host([data-bar-top]) .low { bottom: auto; top: max(10px, env(safe-area-inset-top)); flex-direction: column-reverse; }
@media (max-width: 760px) { :host([data-bar-top]) .low { top: calc(max(12px, env(safe-area-inset-top)) + 60px * var(--s)); }
  :host([data-bar-top]) .full[data-at="under"]:not([hidden]) ~ .low { top: calc(max(12px, env(safe-area-inset-top)) + ${2 * (T.h + 8) + 4}px); } }
/* A touch screen's stick and buttons up (touch-pad.ts): what is said stands over the stick, left of the buttons. */
:host([data-pad]) .says { bottom: calc(max(18px, env(safe-area-inset-bottom)) + 160px); max-width: min(calc(100vw - 150px), 360px); }
/* Keys the world has switched off aren't advertised. */
:host(.no-hotbar-keys) :is(.key .num, .row kbd) { display: none; }

/* Who they are signed in as, said once when it becomes so: top centre, just below what can be pressed there
   (ui/as-place.ts), in one place, and gone again. It can't be clicked, and what is under it can. */
.as { position: absolute; top: max(12px, env(safe-area-inset-top)); left: 50%; translate: -50% 0; display: flex; align-items: center; gap: 10px;
  padding: 6px 18px 6px 6px; border-radius: 999px; max-width: min(72vw, 380px); opacity: 0; visibility: hidden; pointer-events: none; }
.as.plain { padding-left: 18px; }
.as .face { flex: none; width: calc(36px * var(--s)); height: calc(36px * var(--s)); border-radius: 50%; display: grid; place-items: center; overflow: hidden;
  background: rgba(var(--accent), .16); color: rgb(var(--accent)); font-weight: 650; box-shadow: 0 0 0 2px rgba(var(--accent), .75); }
.as.plain .face { display: none; }
.as .face canvas { width: 100%; height: 100%; display: block; }
.as .who { min-width: 0; }
.as small { display: block; font-size: .8em; line-height: 1.15; color: rgba(var(--ink), .72); white-space: nowrap; }
.as b { display: block; font-weight: 650; font-size: 1.06em; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.as.shown { opacity: 1; visibility: visible; }
/* It comes into focus where it stands and goes out the same way: nothing slides across the view. */
:host(.moving) .as { transform: scale(.9); filter: blur(8px); transition: opacity .4s ease, transform .5s cubic-bezier(.2, .8, .2, 1), filter .4s ease, visibility 0s linear .5s; }
:host(.moving) .as.shown { transform: none; filter: none; transition: opacity .4s ease, transform .5s cubic-bezier(.2, .8, .2, 1), filter .4s ease, visibility 0s; }
:host(.moving) .as.shown .face { animation: as-ring 1.2s ease-out .15s both; }
:host(.moving) .as.shown b { animation: as-name .5s ease-out .12s both; }
@keyframes as-ring { from { box-shadow: 0 0 0 2px rgba(var(--accent), .95), 0 0 0 0 rgba(var(--accent), .55); } to { box-shadow: 0 0 0 2px rgba(var(--accent), .75), 0 0 0 14px rgba(var(--accent), 0); } }
@keyframes as-name { from { opacity: 0; letter-spacing: .08em; } }
/* On a narrow screen the place's name and the menu take the top row: it stands just under them. */
@media (max-width: 760px) { .as { top: calc(max(12px, env(safe-area-inset-top)) + 60px * var(--s)); } }

/* ---- one moment of motion: things arrive. Nothing loops, but the light on a bar that can't say how far (.loading, .far). */
@keyframes say-in { from { opacity: 0; transform: translateX(-8px); } }
@keyframes chat-in { from { opacity: 0; transform: translateX(8px); } }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } }
/* The menu's motion (the owner, 2026-11-24: "menu opens and closes as fine lines that fill in"; rows come in). Its
   outline first, as fine lines drawn out from the top, then the glass and what it holds; closed, the lines draw back.
   Nothing that can be pressed moves: motion is in how things are seen, never where they are, and all of it can be
   pressed from the first frame. A fraction of a second, and off with less motion (the rule below).
   Its words are seen from the first frame too: they brighten from three quarters seen (a row coming in within a part
   coming in is still over half), and never wait behind a delay. A page whose one thread stalls just as the menu opens
   (a world starting up behind it) keeps showing that first frame: it showed empty glass for up to 2 s while they
   faded in from nothing (BitPortal, 2026-12-16). */
@keyframes trace { from { clip-path: inset(0 50% 100% 50%); } 45% { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes trace-settle { to { opacity: 0; } }
@keyframes untrace { from { clip-path: inset(0 0 0 0); opacity: .9; } 55% { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 50% 100% 50%); opacity: 0; } }
@keyframes fill-in { from { background-color: transparent; } }
@keyframes hold-in { from { opacity: .75; } }
:host(.moving.arriving) .key { animation: rise .32s cubic-bezier(.2, .8, .2, 1) both; animation-delay: calc(var(--i) * 45ms + 120ms); }
:host(.moving.arriving) .id, :host(.moving.arriving) .menu { animation: rise .32s cubic-bezier(.2, .8, .2, 1) both; }
:host(.moving) .sheet:not([hidden]) { animation: fill-in .16s ease-out both; }
:host(.moving) :is(.sheet:not([hidden]) > :not(.room), .clock:not([hidden])) { animation: hold-in .16s ease-out both; }
:host(.moving) .sheet:not([hidden])::after { content: ""; position: absolute; inset: 0; border: 1px solid rgba(var(--accent), .9); border-radius: inherit; pointer-events: none;
  animation: trace .14s ease-out both, trace-settle .3s ease-out .14s both; }
/* Rows come in, when a tab is chosen or the menu comes up: by how they are seen, a few at a time, never where they are. */
:host(.moving) .rows.arriving > * { animation: hold-in .16s ease-out both; animation-delay: calc(min(var(--n, 0), 8) * 18ms); }
/* The lines left where the sheet was as it goes, drawing back: pressed through, and gone in a moment. */
.trace { position: fixed; pointer-events: none; display: none; border: 1px solid rgba(var(--accent), .9); border-radius: 22px 22px 12px 12px; }
:host(.moving) .trace.leaving { display: block; animation: untrace .16s ease-in both; }
:host(:not(.moving)) * { transition: none !important; animation: none !important; }

/* ---- a phone: the same things, closer together */
@media (max-width: 640px) {
  .id { max-width: calc(100vw - 86px); padding: 6px 10px 6px 8px; }
  /* The world's own tile beside the menu's: the name ends before it. */
  .id:has(~ .world-tile:not([hidden])) { max-width: calc(100vw - ${86 + T.w + 8}px); }
  .key .num { display: none; }
  .hotbar { gap: 4px; padding: 10px 8px 6px; }
  .bar .more { width: 26px; }
  .key { width: 54px; }
  .key .arch { width: 46px; height: 46px; border-radius: 23px 23px 6px 6px; }
  .key .sill { width: 50px; }
  .key .name { font-size: .76em; }
  .sheet { bottom: calc(max(10px, env(safe-area-inset-bottom)) + 108px * var(--s)); }
  .says { bottom: calc(max(10px, env(safe-area-inset-bottom)) + 116px * var(--s)); }
  /* The chat is across the bottom, over the hotbar's shoulder, and no taller than half the screen. */
  .chat { left: 8px; right: 8px; width: auto; top: auto; max-height: 46vh; bottom: calc(max(10px, env(safe-area-inset-bottom)) + 108px * var(--s)); }
  .chat[data-state="peek"] { max-height: 30vh; }
}
/* A keyboard on the glass covers the bottom of the page: the place to write stands on top of it. */
:host(.keys-up) .chat[data-state="open"] { top: auto; bottom: calc(var(--kb, 0px) + 8px); max-height: calc(100vh - var(--kb, 0px) - 24px); }
@media (hover: none) { kbd { display: none; } }
`);

function icon(name: IconName | null): SVGElement | null {
  if (!name) return null;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

type Child = Node | string | null | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const c of children) if (c) e.append(c);
  return e;
}

/**
 * The visitor's menu, drawn from a world's port and from nothing else (ui/port.ts; docs/plans/the-clients-menu.md).
 * The port is all it is given of the world: what to draw comes as `view()`, and a press goes back as an id. So the
 * same menu can be given a port carried some other way (by words, from a page above the world) and not know it.
 */
export interface MenuMountOptions {
  parent?: HTMLElement;
  /**
   * Draw the chat's pane and nothing else: no bar, no mark, no sheet, no words for a moment, and no key but the
   * chat's own. For a world whose client above has the menu (protocol/02-doors.md, "The client has the menu"): until
   * a client runs the room's chat, messages and posts itself, the world keeps that one pane, in its own frame, opened
   * from a row it describes. Its colour is the world's, as the client's menu's is the visitor's.
   */
  only?: "chat";
}

export function mountMenu(port: WorldPort, opts: MenuMountOptions = {}): Hud {
  // Called `controls` throughout what follows, as it was when this was given a world's controls whole.
  const controls = port;
  const host = document.createElement("nswp-hud");
  const chatOnly = opts.only === "chat";
  if (chatOnly) host.classList.add("chat-only");
  const root = host.attachShadow({ mode: "open" });
  // Before every listener of the menu's own: what is no press reaches none of them.
  const stopPresses = keepPresses(root);
  // A constructed stylesheet, not a <style> element: a site with a strict
  // content security policy forbids inline styles, and this isn't one.
  let style: HTMLStyleElement | "" = "";
  /** The world's skin (ui/skin.ts), as a second sheet replaced whenever it changes. */
  let skinSheet: CSSStyleSheet | null = null;
  let skinStyle: HTMLStyleElement | null = null;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    skinSheet = new CSSStyleSheet();
    root.adoptedStyleSheets = [sheet, skinSheet];
  } catch {
    style = document.createElement("style");
    style.textContent = CSS;
    skinStyle = document.createElement("style");
  }
  let skinSaid = "";
  const drawSkin = (css: string) => {
    if (css === skinSaid) return;
    skinSaid = css;
    if (skinSheet) skinSheet.replaceSync(css);
    else if (skinStyle) skinStyle.textContent = css;
  };

  const title = el("b");
  const address = el("span", { class: "mono" });
  const id = el("div", { class: "id glass" }, el("span", { class: "mark", "aria-hidden": "true" }), el("div", {}, title, address));
  /**
   * Whether the bar is shown: in full, and in quiet where the visit started by touch; never while a touch screen's
   * stick and buttons are up (the owner, 2026-12-02: stepped aside while a game is played, upright and on its side).
   */
  // Where a world has the screen (quiet, playing), the mark alone, on a phone too: a tap brings the bar up with the
  // rest (docs/backlog/headset-menu-on-the-arm.md, "The same HUD on every device").
  const barShown = (presence: string, pad = false) => !pad && presence === "full";
  // The menu's button is the mark, with no words, in every form (the owner, 2026-11-24: "can we use this menu icon
  // everywhere? With no text? Still have the color changes of course."). Its name is still read aloud, and its key
  // still opens it; a hint says both on hover with a mouse (the owner: "Yes, hover hint"), and nowhere else.
  const hint = () => el("span", { class: "hint", "aria-hidden": "true" }, "Menu, M");
  // Where the arch is a toggle with a game's own interface (`worldMenu`'s `toggle`), the game's face, worn in the
  // arch's spot while BitPortal's menu is open.
  const backFace = () => el("span", { class: "back-face", "aria-hidden": "true" });
  const keyTag = () => el("kbd", { class: "num mono", "aria-hidden": "true" });
  const menu = el("button", { class: "menu glass", type: "button", "aria-label": "Menu", "aria-haspopup": "dialog", "aria-expanded": "false" }, el("span", { class: "mark", "aria-hidden": "true" }), backFace(), hint(), keyTag());
  const quiet = el("button", { class: "quiet glass", type: "button", "aria-label": "Menu", "aria-haspopup": "dialog", "aria-expanded": "false" }, el("span", { class: "mark", "aria-hidden": "true" }), backFace(), hint(), keyTag());
  // The world's own tile, just left of the menu's (`controls.worldMenu`): its face is the world's icon or picture.
  const worldFace = el("span", { class: "face", "aria-hidden": "true" });
  const worldHint = el("span", { class: "hint", "aria-hidden": "true" });
  const worldTile = el("button", { class: "world-tile glass", type: "button", "aria-haspopup": "dialog", "aria-expanded": "false", hidden: "" }, worldFace, worldHint);
  const target = el("div", { class: "target glass", "aria-live": "polite" });
  // Still loading, though they are in: the world's words, how far along, and a line that fills (controls.setLoading).
  // Its words are read out when they change; how far along is not, or every percent would be.
  const loadingWhat = el("span", { class: "what", "aria-live": "polite" });
  const loadingMuch = el("span", { class: "much" });
  const loadingFill = el("i", { class: "fill", "aria-hidden": "true" });
  const loadingLine = el("div", { class: "loading glass", hidden: "" }, loadingWhat, loadingMuch, loadingFill);
  const hotbar = el("nav", { class: "hotbar", "aria-label": "Controls" });
  // Wider than the screen, the keys slide along: an arrow at each end, as the menu's tabs have (the owner, 2026-11-21).
  const barBack = el("button", { class: "more left spent", type: "button", "aria-label": "Earlier keys", tabindex: "-1" }, "‹");
  const barOn = el("button", { class: "more right spent", type: "button", "aria-label": "More keys", tabindex: "-1" }, "›");
  const bar = el("div", { class: "bar glass" }, barBack, hotbar, barOn);
  const says = el("div", { class: "says", role: "status" });
  // Where the lines said over the view stand (`keepSaysClear`, below): lifted, on the right while something is held in
  // the left, and the chat's foot above them then.
  let heldLeft = false;
  let saysPlace = "";
  let chatPlace = "";
  // Who they are signed in as: a picture and a name, top centre, for a few seconds when it becomes so.
  const asFace = el("span", { class: "face", "aria-hidden": "true" });
  const asLead = el("small");
  const asName = el("b");
  const asWho = el("div", { class: "as glass", role: "status" }, asFace, el("span", { class: "who" }, asLead, asName));
  // A small way to fill the screen, top centre, on a desk while the screen isn't filled (the owner's ask, 2026-11-21).
  const full = el("button", { class: "full glass", type: "button", "aria-label": fullscreenButton.label, hidden: "" }, icon("full"), el("span", {}, fullscreenButton.label));
  /**
   * Where the way to fill the screen stands: the middle of the top, while that is clear of the place's name and of the
   * tiles at the right (BitPortal's finding, 2026-12-21: in a narrow window it covered the end of the name and part of
   * the address). Where it isn't, the icon alone beside the menu's tile; and where a long name leaves no room there
   * either, under it. Read from where things are, so a long name, larger text or a world's skin is counted as it is.
   */
  const FULL_GAP = 8;
  let fullAt: FullPlace = "middle";
  const placeFull = () => {
    if (full.hidden || !full.isConnected) return;
    const all = host.getBoundingClientRect();
    full.removeAttribute("data-at");
    const own = full.getBoundingClientRect();
    const tiles = [menu, worldTile, quiet].map((t) => t.getBoundingClientRect()).filter((t) => t.width > 0 && t.top < own.bottom && t.left > all.left + all.width / 2);
    const name = [id, quiet].map((t) => t.getBoundingClientRect()).filter((t) => t.width > 0 && t.top < own.bottom && t.left <= all.left + all.width / 2);
    const from = Math.max(all.left, ...name.map((t) => t.right));
    const to = Math.min(all.right, ...tiles.map((t) => t.left));
    fullAt = fullPlace({ from, to, left: own.left, right: own.right, tile: T.w, gap: FULL_GAP });
    if (fullAt === "middle") return void full.removeAttribute("title");
    full.dataset.at = fullAt;
    full.title = fullscreenButton.label;
    const edge = fullAt === "beside" ? to - FULL_GAP : Math.max(all.left, ...tiles.map((t) => t.right));
    full.style.setProperty("--full-right", `${Math.round(all.right - edge)}px`);
    if (open && fullAt === "under") full.hidden = true;
  };
  const tabs = el("div", { class: "tabs", role: "tablist" });
  // A tab pressed: the row's one listener, for tabs built anew at each change to them.
  tabs.addEventListener("click", (e) => {
    const b = (e.target as Element | null)?.closest?.("button[data-tab]") as HTMLElement | null;
    const id = b?.dataset.tab;
    if (!b || id === undefined || !tabs.contains(b)) return;
    // The visitor has chosen a tab: whatever was asked for and hasn't come is no longer waited for.
    wanted = null;
    section = id;
    chose = true;
    draw();
    (tabs.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
  });
  // The sections may not all fit. Nothing said so: the strip scrolled sideways with no bar and no sign of it.
  const tabsBack = el("button", { class: "more left", type: "button", "aria-label": "Earlier sections", hidden: "" }, "‹");
  const tabsOn = el("button", { class: "more right", type: "button", "aria-label": "More sections", hidden: "" }, "›");
  const tabbar = el("div", { class: "tabbar" }, tabsBack, tabs, tabsOn);
  let tabsShowing = "";
  /** What the card at the head of the list was last about, so a new one takes the list back to its top. */
  let cardShown = "";
  /** The open tab, as it last stood in the strip while the menu was up. */
  let tabStood: TabStands | null = null;
  const openTab = () => tabs.querySelector('[aria-selected="true"]') as HTMLElement | null;
  const bringTab = (chosen: HTMLElement) => {
    // Clear of the arrows at either end. (The strip is what its tabs are placed in, so these are along it.)
    const clear = LOOK.tabs.clear;
    const left = chosen.offsetLeft - clear;
    const right = chosen.offsetLeft + chosen.offsetWidth + clear - tabs.clientWidth;
    if (tabs.scrollLeft > left) tabs.scrollLeft = Math.max(0, left);
    else if (tabs.scrollLeft < right) tabs.scrollLeft = right;
  };
  const tendTabs = () => {
    const band = markTabs();
    const chosen = openTab();
    // Put away, every width is nought: how it stood before is what counts when it is up again.
    if (!chosen || !tabs.clientWidth) return;
    const at = { x: chosen.offsetLeft, w: chosen.offsetWidth };
    const stands = (band: { from: number; to: number }): TabStands => ({
      id: chosen.dataset.tab ?? "", ...at, wide: tabs.clientWidth, at: tabs.scrollLeft,
      end: tabs.scrollLeft >= tabs.scrollWidth - tabs.clientWidth - 1, seen: wholeTabShown(at, tabs.scrollLeft, band),
    });
    const now = stands(band);
    const away = tabMovedAway(tabStood, now);
    tabStood = now;
    if (!away) return;
    bringTab(chosen);
    tabStood = stands(markTabs());
  };
  /** The arrows and the fade at either end, as the strip stands now. Returns the part of it that shows. */
  const markTabs = (): { from: number; to: number } => {
    const most = tabs.scrollWidth - tabs.clientWidth;
    tabsBack.hidden = tabs.scrollLeft <= 6;
    tabsOn.hidden = most <= 6 || tabs.scrollLeft >= most - 6;
    // Only whole tabs, clear of the arrows (tabs-whole.ts): a tab cut by an arrow is faded out entirely, so the row
    // ends on a whole tab and reads as more that way, not as broken ("Pe…" by the arrow at 375 wide, BitPortal's walk).
    const more = { left: !tabsBack.hidden, right: !tabsOn.hidden };
    if (!more.left && !more.right) {
      tabs.style.removeProperty("mask-image");
      tabs.style.removeProperty("-webkit-mask-image");
      return { from: 0, to: tabs.clientWidth };
    }
    const all = [...tabs.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains("tab"));
    const band = wholeTabsBand(all.map((c) => ({ x: c.offsetLeft, w: c.offsetWidth })), tabs.scrollLeft, tabs.clientWidth, more, LOOK.tabs.more.width);
    const mask = `linear-gradient(90deg, transparent ${band.from}px, #000 ${band.from}px, #000 ${band.to}px, transparent ${band.to}px)`;
    tabs.style.setProperty("mask-image", mask);
    tabs.style.setProperty("-webkit-mask-image", mask);
    return band;
  };
  const slideTabs = (by: number) => tabs.scrollBy({ left: by * Math.max(120, tabs.clientWidth * 0.6), behavior: controls.theme.motion ? "smooth" : "auto" });
  tabsBack.addEventListener("click", () => slideTabs(-1));
  tabsOn.addEventListener("click", () => slideTabs(1));
  tabs.addEventListener("scroll", tendTabs, { passive: true });
  // The window was made narrower or wider, or the text larger: what fits has changed.
  const tabsWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => tendTabs());
  tabsWatch?.observe(tabs);
  // A mouse's wheel turns up and down: over the strip, that is along it. Over any of it: the arrows at its ends too.
  tabbar.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || tabs.scrollWidth <= tabs.clientWidth) return;
      e.preventDefault();
      tabs.scrollLeft += e.deltaY;
    },
    { passive: false },
  );
  // The bar: too wide or not, and which way there is more. Too wide, both arrows' places are kept (they take 2 × their
  // width from the keys), so whether it would fit is asked of the keys' own width against the bar with those back.
  const arrowsTake = () => (bar.classList.contains("over") ? barBack.offsetWidth + barOn.offsetWidth : 0);
  const tendBar = () => {
    const over = hotbar.scrollWidth > hotbar.clientWidth + arrowsTake() + 1;
    if (bar.classList.contains("over") !== over) bar.classList.toggle("over", over);
    const most = hotbar.scrollWidth - hotbar.clientWidth;
    barBack.classList.toggle("spent", !over || hotbar.scrollLeft <= 6);
    barOn.classList.toggle("spent", !over || most <= 6 || hotbar.scrollLeft >= most - 6);
  };
  // Slid by the page itself, a frame at a time: a browser's own smooth scroll, asked for from a tap, was found to be
  // dropped now and then (a scripted Chrome, 2026-11-21). Any touch, press or wheel on the bar stops it at once.
  let sliding = 0;
  const stopSliding = () => {
    if (sliding) cancelAnimationFrame(sliding);
    sliding = 0;
  };
  const slideBar = (by: number) => {
    stopSliding();
    const from = hotbar.scrollLeft;
    const to = Math.max(0, Math.min(hotbar.scrollWidth - hotbar.clientWidth, from + by * Math.max(110, hotbar.clientWidth * 0.6)));
    if (!controls.theme.motion || typeof requestAnimationFrame !== "function") {
      hotbar.scrollLeft = to;
      return void tendBar();
    }
    const began = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - began) / 240);
      hotbar.scrollLeft = from + (to - from) * (1 - (1 - k) ** 3);
      sliding = k < 1 ? requestAnimationFrame(step) : 0;
      if (!sliding) tendBar();
    };
    sliding = requestAnimationFrame(step);
  };
  for (const type of ["pointerdown", "wheel", "touchstart"] as const) hotbar.addEventListener(type, stopSliding, { passive: true });
  barBack.addEventListener("click", () => slideBar(-1));
  barOn.addEventListener("click", () => slideBar(1));
  hotbar.addEventListener("scroll", tendBar, { passive: true });
  const barWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => tendBar());
  barWatch?.observe(hotbar);
  // A mouse's wheel over the bar, too wide: along it, as over the tabs.
  bar.addEventListener(
    "wheel",
    (e) => {
      if (startingForm() === "desk" && !open && !chatOnly && !host.classList.contains("no-hotbar-keys")) return;
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || hotbar.scrollWidth <= hotbar.clientWidth) return;
      e.preventDefault();
      hotbar.scrollLeft += e.deltaY;
    },
    { passive: false },
  );
  /** The key that led the bar last time it was drawn: one new at its head (Fire, taken in hand) is brought into sight. */
  let barLed = "";
  /** What the bar's keys were last drawn from. */
  let barDrawn = "";
  // The bar's keys, each the same button for as long as its id is on the bar (`bar-keys.ts`): made anew at every
  // change, a key reached with Tab lost the keys and a key a controller had chosen was let go, so the visitor's next
  // press of it did nothing (Performance, 2026-12-16, a press lost when the bar was rebuilt on a busy page). What a
  // key shows is changed in place, and a press acts on what the key is at the press, not on what it was when made.
  // The lines between the client's keys, the world's, the things kept and the tabs pinned are kept the same way.
  type BarSlot = { key: string; at: number; item?: UiItemView; pin?: UiPinView; on?: boolean };
  /** What each key's face was drawn from: an icon by name, or a picture by its number (`markOf`). */
  const barFaces = new WeakMap<Element, string>();
  const setAttr = (e: Element, name: string, v: string | null) => {
    if (v === null) e.removeAttribute(name);
    else if (e.getAttribute(name) !== v) e.setAttribute(name, v);
  };
  const setText = (e: Element | null, v: string) => {
    if (e && e.textContent !== v) e.textContent = v;
  };
  const patchKey = (b: HTMLElement, s: BarSlot) => {
    const item = s.item;
    const pin = s.pin;
    if (!item && !pin) return;
    setAttr(b, "class", item ? `key ${item.tone}${item.kept ? " kept" : ""}${item.faint ? " faint" : ""}${item.world ? " world" : ""}` : "key pin normal");
    setAttr(b, "aria-label", item ? (item.world ? `${item.label}, from ${item.world}` : item.label) : `${pin!.label}: a tab you keep on your bar`);
    // What a press on it is (ui/same-press.ts): its row, and its words without whose it is.
    setAttr(b, "data-press", item ? item.id : `pin ${pin!.id}`);
    setAttr(b, "data-means", item ? item.label : pin!.label);
    setAttr(b, "aria-pressed", item ? (item.on === null ? null : String(item.on)) : String(!!s.on));
    if (b.style.getPropertyValue("--i") !== String(s.at)) b.style.setProperty("--i", String(s.at));
    setText(b.querySelector(".name"), item ? item.short : pin!.label);
    setText(b.querySelector("kbd"), item ? item.key : pin!.key);
    // A thing they keep there: its picture, drawn small, where the place's own keys have an icon.
    const arch = b.querySelector(".arch");
    if (!arch) return;
    const picture = item?.kept ? (item.picture?.() ?? null) : null;
    const name = item ? (item.icon ?? "door") : (pin!.icon ?? "menu");
    const drawnFrom = picture ? `picture ${markOf(picture)}` : `icon ${name}`;
    if (barFaces.get(arch) === drawnFrom) return;
    barFaces.set(arch, drawnFrom);
    let face: Node | null = icon(name);
    if (picture) {
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      try {
        c.getContext("2d")?.drawImage(picture, 0, 0, 96, 96);
        face = c;
      } catch {
        /* its icon, then */
      }
    }
    arch.replaceChildren(...(face ? [face] : []));
  };
  const barKeys = keysKept<BarSlot, ChildNode>(
    (s) => s.key,
    (key) => {
      if (key.startsWith("|")) return el("i", { class: "theirs", "aria-hidden": "true" });
      const b = el("button", { class: "key", type: "button" }, el("span", { class: "arch" }), el("span", { class: "sill" }), el("span", { class: "name" }), el("kbd", { class: "num mono" }));
      b.addEventListener("click", () => {
        const s = barKeys.now(key);
        if (s?.item) press(s.item);
        else if (s?.pin) openPin(s.pin.id);
      });
      return b;
    },
    (node, s) => patchKey(node as HTMLElement, s),
  );
  const rows = el("div", { class: "rows" });
  // Where more of the list is above or below what shows, that edge fades (`scrollMore`): told as it is scrolled, as
  // its room changes size, and after each drawing (`draw`).
  const cue = () => {
    const more = scrollMore(rows.scrollTop, rows.clientHeight, rows.scrollHeight);
    rows.classList.toggle("more-above", more.above);
    rows.classList.toggle("more-below", more.below);
  };
  rows.addEventListener("scroll", cue, { passive: true });
  const rowsSized = typeof ResizeObserver === "function" ? new ResizeObserver(cue) : null;
  rowsSized?.observe(rows);
  const note = el("p", { class: "note" });
  const said = el("p", { class: "note said", hidden: "" });
  const close = el("button", { class: "close", type: "button" }, "Close");
  // Keep the tab that is open on the bar, or take it off: the visitor's own doing, and nobody else's.
  const pinWords = el("span");
  const pinIt = el("button", { class: "pin-it", type: "button", "aria-pressed": "false" }, icon("pin"), pinWords);
  // The clock, above the sheet, and in the foot where it can't be: one of the two is seen (`roomUnderClock`, below).
  const clockPlate = el("div", { class: "clock glass", hidden: "" }, el("span"), el("b"));
  const clockInFoot = el("div", { class: "clock-in", hidden: "" }, el("span"), el("b"));
  const foot = el("div", { class: "foot" }, pinIt, clockInFoot, close);
  // The room left over on a tab shorter than the largest: the sheet is one size on every tab (`sizeSheet`), and a
  // short tab is not stretched to fill it. It is above the strip of said lines and the foot, which stay where they are.
  const room = el("div", { class: "room", "aria-hidden": "true" });
  // Where a tab that isn't up is laid out to be measured, at the sheet's own width: never seen, never pressed.
  const measure = el("div", { class: "measure", "aria-hidden": "true", inert: "" });
  const sheet = el("section", { class: "sheet glass", role: "dialog", "aria-label": "Menu", hidden: "" }, tabbar, rows, note, said, room, foot);
  // What the room writes. The lines are plain text in a list; the place to write is a real field, so a phone's
  // keyboard, a screen reader and a password manager all know what it is (and that it is not a password).
  const chatTitle = el("b");
  // Whose pane it is, at its head, where it is the only thing this page draws: the client above has the menu, and the
  // pane is this world's own (the client's menu wears the visitor's colour, and this the world's).
  const chatWhose = el("p", { class: "whose", hidden: "" });
  const tabRoom = el("button", { type: "button", class: "tab", role: "tab" }, "Room chat");
  const tabFeed = el("button", { type: "button", class: "tab", role: "tab" }, "My public feed");
  // A private conversation with one person: named for who it is with, so it is never taken for the other two.
  const tabLetters = el("button", { type: "button", class: "tab", role: "tab" }, "Private messages");
  const chatTabs = el("div", { class: "tabs2", role: "tablist" }, tabRoom, tabLetters, tabFeed);
  const feedLead = el("p", { class: "lead" });
  const feedSaid = el("p", { class: "said", role: "status" });
  const chatClose = el("button", { type: "button", "aria-label": "Put this away" }, icon("close"));
  const chatLines = el("ol", { "aria-live": "polite" });
  const ROOM_EMPTY = "Nobody has written anything yet. What is written here goes to the people in this room, and is kept nowhere.";
  const chatEmpty = el("p", { class: "empty" }, ROOM_EMPTY);
  const chatField = el("input", { type: "text", autocomplete: "off", enterkeyhint: "send", "aria-label": "Write to the room", placeholder: "Write to the room" });
  // Not "hint": those are the words beside the menu's button, shown only while it is pointed at.
  const chatHint = el("p", { class: "tells", role: "status" });
  const chatSend = el("button", { type: "submit" }, "Send");
  const chatForm = el("form", {}, chatField, chatSend);
  const chat = el("section", { class: "chat", tabindex: "-1", "aria-label": "Room chat", "data-state": "closed", "data-tab": "room" }, el("div", { class: "frame glass" }, chatWhose, el("header", {}, chatTitle, chatTabs, chatClose), feedLead, chatEmpty, chatLines, chatHint, feedSaid, chatForm));
  // Everything outside the sheet, while the sheet is up. It lies over the page and under the rest of the menu, so
  // the bar, the marks and the sheet are pressed as before, and a press anywhere else lands here.
  const outside = el("div", { class: "outside", "aria-hidden": "true", hidden: "" });
  // The sheet's outline, drawing back where it was as it is put away (the menu's motion). Never pressed.
  const trace = el("div", { class: "trace", "aria-hidden": "true" });
  /** Which tab's rows were last laid with the menu up, and whether it was up: to tell a tab newly chosen from a redraw. */
  let rowsFor = "";
  let rowsOpen = false;
  let arrivingTimer: ReturnType<typeof setTimeout> | null = null;
  root.append(style, skinStyle ?? "", outside, trace, el("i", { class: "corner a", "aria-hidden": "true" }), el("i", { class: "corner b", "aria-hidden": "true" }), id, worldTile, menu, quiet, asWho, full, says, chat, clockPlate, sheet, measure, el("div", { class: "low" }, loadingLine, target, bar));
  (opts.parent ?? document.body).append(host);

  let open = false;
  let section = "";
  /**
   * Stepped in: where a world has the screen (quiet, playing, or the mouse captured), the summons brought the whole
   * HUD up in its places. It stays until the summons again, Escape, or a press on the game puts it away.
   */
  let up = false;
  /** The whole view, every tab: `draw` works on the sheet's own menu's tabs, the world's or BitPortal's. */
  let wholeView: UiView | null = null;
  /** The tabs of the menu the sheet shows: the world's own (its tile's) or BitPortal's (every other). */
  const ofSheet = (v: UiView): UiView => ({ ...v, sections: v.sections.filter((x) => (controls.menuOf === "world" ? !!x.world : !x.world)) });
  /** The world's tile as last drawn: its words and face are only changed when they change. */
  let worldDrawn = "";
  const drawWorldTile = (whole: UiView) => {
    const w = whole.world;
    host.style.setProperty("--world", rgb(w?.accent ?? whole.theme.accent));
    // A toggle has no tile beside the arch: it is worn in the arch's spot while BitPortal's menu is open.
    worldTile.hidden = !w || whole.presence === "hidden" || archSwaps(whole);
    worldTile.setAttribute("aria-expanded", String(open && controls.menuOf === "world"));
    menu.setAttribute("aria-expanded", String(open && controls.menuOf === "kit"));
    const back = backToGame(whole);
    for (const b of [menu, quiet]) {
      b.classList.toggle("back", back);
      b.setAttribute("aria-label", back && w ? `Back to ${w.name}` : "Menu");
      if (back && w) {
        const words = b.querySelector(".hint");
        if (words) words.textContent = `Back to ${w.name}`;
        const face = b.querySelector(".back-face");
        if (face && face.getAttribute("data-icon") !== (w.icon ?? "list")) {
          face.setAttribute("data-icon", w.icon ?? "list");
          face.replaceChildren(...[icon(w.icon ?? "list")].filter((x): x is NonNullable<typeof x> => !!x));
        }
      }
    }
    if (!w) return void (worldDrawn = "");
    const picture = w.picture?.() ?? null;
    const said = JSON.stringify([w.name, w.icon, w.press, picture ? markOf(picture) : 0]);
    if (said === worldDrawn) return;
    worldDrawn = said;
    worldTile.setAttribute("aria-label", `${w.name}: this world's menu`);
    worldHint.textContent = w.name;
    let face: Node | null = icon(w.icon ?? "list");
    if (picture) {
      // Drawn small inside the tile's frame, never in place of it: a world's picture can't pass for the arch.
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      try {
        c.getContext("2d")?.drawImage(picture, 0, 0, 96, 96);
        face = c;
      } catch {
        /* its icon, then */
      }
    }
    worldFace.replaceChildren(...(face ? [face] : []));
  };
  /**
   * At the head of the tabs, the way to the other menu: in the world's own, the arch, to BitPortal's (one arrow press
   * from the world's first tab, then Enter); in BitPortal's, the world's tile, back to the world's. None without a tile.
   */
  const switchTab = (whole: UiView): HTMLElement[] => {
    const w = whole.world;
    if (!w || w.press || !w.tabs.length || archSwaps(whole)) return [];
    const toKit = controls.menuOf === "world";
    const b = el("button", { class: `tab switch ${toKit ? "to-kit" : "to-world"}`, type: "button", role: "tab", "aria-selected": "false", tabindex: "-1", "data-switch": "" }, toKit ? el("span", { class: "mark", "aria-hidden": "true" }) : icon(w.icon ?? "list"), toKit ? "BitPortal" : w.name);
    b.setAttribute("aria-label", toKit ? "BitPortal's menu" : `${w.name}: this world's menu`);
    b.addEventListener("click", () => (toKit ? openKit() : openWorld()));
    return [b];
  };
  /** Said once ever, the first time a world's menu opens first: where BitPortal's is. */
  const FOUND_ARCH = "nswp.hud.found-arch";
  const tellOfArch = () => {
    try {
      if (localStorage.getItem(FOUND_ARCH)) return;
      localStorage.setItem(FOUND_ARCH, "1");
    } catch {
      /* said every time, then: better than never */
    }
    controls.say("BitPortal's menu: the arch, or ← then Enter.");
  };
  /** The arch's spot is the way back to the game: a toggle world's, with BitPortal's menu open. */
  const backToGame = (whole: UiView): boolean => archSwaps(whole) && open && controls.menuOf === "kit";
  /**
   * Back to the game, from the arch's spot: BitPortal's menu put away, as Close and Escape put it away. The game hears
   * `menuClose` and restores its own view; its press isn't called, since a press that toggles its menu would pause it.
   */
  const goBack = () => {
    if (up) stepOut();
    else setOpen(false);
  };
  /** The world's own menu, on its first tab: or the world's own press, for a menu the kit doesn't draw. */
  const openWorld = (first = false) => {
    const w = controls.view().world;
    if (!w) return;
    if (w.press) {
      controls.pressWorld();
      return;
    }
    const was = controls.menuOf;
    controls.menuOf = "world";
    if (!open || was !== "world") {
      section = w.tabs[0] ?? "";
      chose = true;
    }
    if (open) draw();
    else setOpen(true);
    focusTab();
    if (first && !archSwaps(controls.view())) tellOfArch();
  };
  /** BitPortal's menu: drawn over everything. */
  const openKit = () => {
    const was = controls.menuOf;
    controls.menuOf = "kit";
    if (was !== "kit") {
      chose = false;
      section = "";
    }
    if (open) {
      draw();
      focusTab();
    } else setOpen(true);
  };
  const focusTab = () => (tabs.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
  /** The game's menu first: the world's, where it has a tile, else BitPortal's, as before. */
  const openFirst = () => {
    const w = controls.view().world;
    if (w) openWorld(true);
    else openKit();
  };
  /** Bring the whole HUD up where the world has the screen; the mouse is let go, and full screen is kept. */
  const stepIn = (then: () => void = openFirst) => {
    if (up) return;
    up = true;
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch {
      /* nothing held */
    }
    draw();
    then();
  };
  const stepOut = () => {
    if (!up) return;
    up = false;
    if (open) setOpen(false);
    draw();
  };
  /** The summons, the visitor's own in every world: the game's menu first; again, it is all put away. */
  const summon = (desk = false) => {
    if (up) return stepOut();
    // Workspaces can keep their own tabs for explicit actions and the wrist.
    // The desktop shortcut then uses the same visitor menu as the Arch.
    if (desk && controls.view().world?.deskArch) {
      if (open) return setOpen(false);
      if (archSwaps(controls.view())) return stepIn(openKit);
      return openKit();
    }
    const v = controls.view();
    if (v.presence === "quiet" && (!archSwaps(v) || v.world?.press)) return stepIn();
    if (open) return setOpen(false);
    openFirst();
  };
  /** The tab last signalled as the one in sight (`menuTab`). */
  let toldTab = "";
  /** Whether the visitor has picked a section themselves. Until they do, the menu comes up on the first: the way home. */
  let chose = false;
  let drawn = "";
  /** A number for each picture that has been drawn from, so that another in its place is seen as a change. */
  const marks = new WeakMap<object, number>();
  let marked = 0;
  const markOf = (picture: unknown): number => {
    if (!picture || typeof picture !== "object") return 0;
    let n = marks.get(picture);
    if (!n) marks.set(picture, (n = ++marked));
    return n;
  };

  /**
   * A row that takes a file (`kind: "file"`): the menu opens the browser's chooser itself, at this press, in this
   * page, offering only the kinds of file the row asked for. Where a client above draws the menu, a press here is
   * no press in the world's page, and a browser shows its chooser only to the page that was pressed. Choosing a
   * file there is the visitor's yes: nothing is given to the row before that, and nothing if they choose none. A
   * file of another kind, or over the limit, is not handed over, and the menu says why.
   */
  const kindsWords = (accept: readonly MenuFileKind[]) => (accept.length === 1 ? (accept[0] === "image" ? "pictures" : "video") : "pictures and video");
  const fileRow = (item: UiItemView): boolean => {
    const accept = item.accept ?? [];
    const picker = el("input", { type: "file", accept: accept.map((k) => `${k}/*`).join(","), hidden: "" });
    picker.addEventListener("cancel", () => picker.remove());
    picker.addEventListener("change", () => {
      const file = picker.files?.[0];
      picker.remove();
      if (!file) return;
      const kind = menuFileKind(file.type);
      if (!kind || !accept.includes(kind)) return controls.say(`Only ${kindsWords(accept)} can go here.`);
      if (file.size > MENU_LIMITS.file) return controls.say("That file is too large to hand over: 64 MB at most.");
      if (file.size < 1) return controls.say("That file is empty.");
      controls.run(item.id, undefined, file);
    });
    root.append(picker);
    picker.click();
    return true;
  };
  const press = (item: UiItemView) => (item.kind === "file" ? fileRow(item) : controls.run(item.id));
  /**
   * A row that copies (`kind: "copy"`): the menu writes the text itself, at this press, in this page. Where a client
   * above draws the menu, a press here is no press in the world's page, and a browser lets a page copy only at one.
   * The world is told of the press like any other.
   */
  const copyRow = (item: UiItemView) => {
    const text = item.copy ?? "";
    void (text && navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("nothing to copy with"))).then(
      () => controls.say("Copied."),
      () => controls.say(text ? `It couldn't be copied here. It is: ${text}`.slice(0, 200) : "There is nothing to copy."),
    );
    press(item);
  };
  /**
   * The rows typed into (`kind: "field"`), by id: each box is kept while the menu is up, so that what is half typed
   * is still there when the menu is drawn again, which happens whenever anything changes. What is typed is given
   * to the row only at the visitor's press on its button, is never filled in by the menu or the browser, and is
   * gone once pressed or once the menu is put away.
   */
  const fields = new Map<string, { form: HTMLFormElement; input: HTMLInputElement; button: HTMLButtonElement; to: HTMLElement }>();
  /** The box that has the keys just now, if one of them does. */
  const typingNow = () => {
    let at = document.activeElement as HTMLElement | null;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement as HTMLElement;
    return [...fields.values()].find((f) => f.input === at);
  };
  /**
   * A tab is being laid out only to be measured (`measureTab`, for the sheet's one size): nobody sees it and nothing
   * of it is pressed. **Nothing laid out that way asks for anything, draws anything, or keeps anything.** No picture
   * is asked for (a tile's picture is the making of a thing's model, fetched from its maker's host; a person's is
   * fetched from wherever they keep it), no card is painted, nothing is fetched, no row's own element is taken from
   * where it is, and no timer is started. Each thing is its own shape with nothing in it, which is all a measure
   * needs. In kit 0.88.0 a tile asked for its picture whoever laid it out, so the things in a visitor's bag were
   * fetched a moment after they arrived in any world, the menu never opened (found by BitPortal, 2026-11-24).
   * A thing's model is fetched on looking in a bag (protocol/17-items.md), and looking is the Bag tab being up.
   */
  let measuringOnly = false;
  // The rows drawn last time, by what each shows: one that shows the same is the same element (`rows-kept.ts`).
  const kept = rowsKept<HTMLElement>();
  const keepRow = (item: UiItemView, make: () => HTMLElement, also = ""): HTMLElement =>
    measuringOnly ? make() : kept.keep(JSON.stringify([item.kind, item.id, item.label, item.icon, item.on, item.tone, item.key, item.copy ?? "", item.accept ?? [], item.world ?? "", item.from ?? "", item.now ?? 0, item.waits ?? 0, also]), make);
  /** How tall each row was before it began to wait, and what waits in the list now. */
  const rowTall = new Map<string, number>();
  let waitsFor = "";
  /** The row that is put away by their own press on it moves the list as they meant to: not held then. */
  let nowPressed = false;
  const listHold = createListHold();
  rows.addEventListener("click", (e) => {
    if (!listHold.held) return;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
  /** The kinds drawn as a row of their own: a tile or a swatch has no room to say how it stands, and the strip says it. */
  const ALONE: ReadonlySet<UiItemView["kind"]> = new Set(["button", "copy", "save", "file", "field"]);
  const stopSeen = controls.rowsNow?.seenBy((id) => open && !host.hidden && !!controls.view().sections.find((s) => s.id === section)?.items.some((i) => i.id === id && ALONE.has(i.kind)));
  /** The parts of a row that waits, for the row and for the strip: its sign, its words, its buttons. */
  const signOf = (is: RowNowView["is"], own: IconName | null): Node | null => (is === "held" || is === "no" ? icon(own) : el("span", { class: "stands", "aria-hidden": "true" }, is === "done" ? icon("check") : is === "failed" ? "!" : is === "unknown" ? "?" : ""));
  const nowParts = (id: string, now: RowNowView, own: IconName | null): (Node | null)[] => {
    const sign = signOf(now.is, own);
    const does = now.buttons.map((button, n) => {
      const b = el("button", { type: "button", ...(button.main && now.is !== "asking" ? { class: "main" } : {}), ...(now.ready ? {} : { disabled: "" }) }, button.label);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        nowPressed = true;
        controls.rowsNow?.press(id, n);
      });
      return b;
    });
    return [sign, el("span", { class: `grow${now.small ? " two" : ""}` }, now.words, now.small ? el("small", {}, now.small) : null), does.length ? el("span", { class: "does" }, ...does) : null];
  };
  /** The strip's line for a question whose row isn't in sight: the menu is away, or on another tab. */
  let asksLine: HTMLElement | null = null;
  let asksDrawn = "";
  const drawAsks = (waits: UiView["asks"] | null, view: UiView) => {
    const at = view.sections.find((s) => s.id === section);
    const asks = waits && !(open && at?.items.some((i) => i.id === waits.row && ALONE.has(i.kind))) ? waits : null;
    const now = asks ? JSON.stringify(asks) : "";
    if (now === asksDrawn) return;
    asksDrawn = now;
    asksLine?.remove();
    asksLine = asks && el("div", { class: `say glass asks now ${asks.is}` }, ...nowParts(asks.row, asks, "key"));
    // First of them, so that what is said meanwhile is over it, and it is there again afterwards.
    if (asksLine) says.prepend(asksLine);
    fitSays();
    keepSaysClear();
  };
  const drawField = (item: UiItemView, whose: string): HTMLElement => {
    // Its shape and its words, and not the row's own box, which stays where it is with whatever is typed in it.
    if (measuringOnly) return el("form", { class: "field" }, el("input", { type: "text" }), el("button", { type: "submit" }, item.label), el("p", { class: "to" }, whose ? `What you type here goes to ${whose}.` : ""));
    let f = fields.get(item.id);
    if (!f) {
      const input = el("input", { type: "text", maxlength: String(MENU_LIMITS.field), autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
      const button = el("button", { type: "submit" });
      const to = el("p", { class: "to" });
      const form = el("form", { class: "field" }, input, button, to);
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = input.value;
        if (!text.trim()) return;
        // Gone from the box before anything else happens: nothing typed is kept after the press.
        input.value = "";
        controls.run(item.id, text);
      });
      f = { form, input, button, to };
      fields.set(item.id, f);
    }
    f.input.setAttribute("aria-label", item.label);
    f.button.textContent = item.label;
    f.to.textContent = whose ? `What you type here goes to ${whose}.` : "";
    return f.form;
  };
  /** Forget every box, and anything half typed in one. */
  const clearFields = () => {
    for (const f of fields.values()) f.input.value = "";
    fields.clear();
    sliders.clear();
    if (looking) clearInterval(looking);
    looking = null;
  };
  /**
   * The bars that are moved along (`kind: "slider"`), by id: each is kept while the menu is up, as a box typed into
   * is, so that the list being laid out afresh doesn't take one from under the visitor's hand. Where it is and its
   * words are not part of what the menu is drawn from: they are asked for again twice a second while one is in
   * sight, so that a song is seen to run without anything else being drawn again. The row is told only where the
   * visitor let go, not every place on the way.
   */
  const sliders = new Map<string, { box: HTMLElement; name: HTMLElement; range: HTMLInputElement; time: HTMLElement; item: UiItemView; held: boolean }>();
  let looking: ReturnType<typeof setInterval> | null = null;
  const showSlider = (s: { range: HTMLInputElement; time: HTMLElement; item: UiItemView; held: boolean }) => {
    const max = s.item.slider?.max() ?? 0;
    s.range.max = String(Math.max(1, Math.floor(max)));
    // Until its end is known there is nowhere to move it to.
    s.range.disabled = !(max > 0);
    if (s.held) return;
    s.range.value = String(Math.floor(s.item.slider?.value() ?? 0));
    s.time.textContent = s.item.slider?.text?.() ?? "";
  };
  const drawSlider = (item: UiItemView): HTMLElement => {
    // Its shape, and not the bar itself: nothing is asked of what it moves along, and no watching of it is begun.
    if (measuringOnly) return el("label", { class: item.on === true ? "slide on" : "slide" }, icon(item.icon), el("span", { class: "name" }, item.label), el("input", { type: "range", min: "0", step: "1", value: "0" }), el("span", { class: "time mono" }, "0:00 of 0:00"));
    let s = sliders.get(item.id);
    if (!s) {
      const range = el("input", { type: "range", min: "0", step: "1", value: "0" });
      const name = el("span", { class: "name" });
      const time = el("span", { class: "time mono" });
      const box = el("label", { class: "slide" }, icon(item.icon), name, range, time);
      const made: { box: HTMLElement; name: HTMLElement; range: HTMLInputElement; time: HTMLElement; item: UiItemView; held: boolean } = { box, name, range, time, item, held: false };
      s = made;
      const letGo = () => (made.held = false);
      range.addEventListener("pointerdown", () => (made.held = true));
      range.addEventListener("input", () => (made.held = true));
      range.addEventListener("change", () => {
        letGo();
        controls.run(made.item.id, range.value);
        // Shown at once where they left it; the next look says where it really is.
        setTimeout(() => showSlider(made), 150);
      });
      range.addEventListener("pointerup", () => setTimeout(letGo, 0));
      range.addEventListener("blur", letGo);
      sliders.set(item.id, s);
    }
    s.item = item;
    s.name.textContent = item.label;
    s.range.setAttribute("aria-label", item.label);
    s.box.classList.toggle("on", item.on === true);
    showSlider(s);
    looking ??= setInterval(() => {
      let seen = false;
      for (const each of sliders.values()) {
        if (!each.box.isConnected) continue;
        seen = true;
        showSlider(each);
      }
      // None in sight (another tab): nothing is asked until one is drawn again.
      if (!seen && looking) {
        clearInterval(looking);
        looking = null;
      }
    }, 500);
    return s.box;
  };
  /** A tab kept on the bar: pressed, the menu comes up on it; pressed again while it is up, the menu is put away. */
  const openPin = (id: string) => {
    controls.signal("press");
    if (open && section === id) setOpen(false);
    else setOpen(true, id);
  };

  /** The card at the head of a section. Every word is set as text; the picture is fetched the kit's way and drawn. */
  const drawCard = (card: UiCard, acts: (HTMLElement | string)[] = [], onlyMeasured = false): HTMLElement => {
    const face = card.sign ? el("span", { class: `face now ${card.sign}`, "aria-hidden": "true" }, card.sign === "ask" ? icon("key") : signOf(card.sign, null)) : el("span", { class: "face", "aria-hidden": "true" }, [...card.title][0]?.toUpperCase() ?? "");
    if (card.color) face.style.setProperty("--c", card.color);
    // A card laid out only to be measured (`sizeSheet`) is the same shape with nothing in its picture's place: a
    // tab that isn't up paints nothing, and fetches nobody's picture.
    onlyMeasured ||= measuringOnly;
    const paint = onlyMeasured ? undefined : card.draw;
    if (paint) {
      // A thing, not a person: drawn large, and again many times a second while it is on show, so it may turn.
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const g = canvas.getContext("2d");
      let had = false;
      const tick = (): void => {
        // Left alone once it is off the page, or the menu is put away: nothing is drawn that nobody sees. At a desk the
        // sheet can still be on the page, unhidden, for a moment after it is put away: `open` says so at once (the
        // Bag's turning pictures and "Your look"'s preview were drawn on behind a closed menu).
        if (had && (!canvas.isConnected || sheet.hidden || !open)) return;
        const now = paint();
        if (now && g) {
          g.clearRect(0, 0, 256, 256);
          g.drawImage(now, 0, 0, 256, 256);
          if (!had) face.replaceChildren(canvas);
          had = true;
        }
        if (canvas.isConnected || !had) requestAnimationFrame(tick);
      };
      // Tried a few times before giving up: its model may be on its way.
      let tries = 0;
      const begin = (): void => {
        if (!face.isConnected && ++tries < 3) return void requestAnimationFrame(begin);
        tick();
      };
      requestAnimationFrame(begin);
    }
    if (card.face && !card.draw && !onlyMeasured) {
      // Their picture, already in hand (a framed world's card): drawn as it is, with nothing fetched.
      const from = card.face as { width?: number; height?: number };
      const copy = document.createElement("canvas");
      copy.width = Math.max(1, Math.min(256, Math.round(from.width ?? 128)));
      copy.height = Math.max(1, Math.min(256, Math.round(from.height ?? 128)));
      try {
        copy.getContext("2d")?.drawImage(card.face, 0, 0, copy.width, copy.height);
        face.replaceChildren(copy);
      } catch {
        /* a picture that can't be drawn leaves the letter in its place */
      }
    }
    if (card.picture && !onlyMeasured) {
      void loadPicture(card.picture).then((drawn) => {
        if (!drawn || !face.isConnected) return;
        // A copy of its own: a canvas can be in one place only, and the same picture is over their head too.
        const copy = document.createElement("canvas");
        copy.width = drawn.width;
        copy.height = drawn.height;
        copy.getContext("2d")?.drawImage(drawn, 0, 0);
        face.replaceChildren(copy);
      });
    }
    const copyKey = card.copy ? el("button", { type: "button" }, "Copy key") : null;
    copyKey?.addEventListener("click", () => {
      void (navigator.clipboard?.writeText(card.copy) ?? Promise.reject(new Error("no clipboard"))).then(
        () => controls.say("The key is copied, in full."),
        () => controls.say(`The key: ${card.copy}`),
      );
    });
    const head = el("h3", {}, card.title, card.tag && el("span", { class: card.proven ? "tag proven" : "tag" }, card.tag));
    const key = el("div", { class: "keyline" }, el("span", { class: card.copy ? "mono" : "" }, card.sub), copyKey);
    const words = card.text && el("blockquote", {}, card.text);
    const now = card.now.length > 0 && el("p", { class: "now" }, card.now.join(", "));
    // A thing: its picture on one side, and beside it everything about it and everything to do with it, so the
    // card is filled and what to press is next to what it is about. On a narrow screen what to do goes under.
    if (card.draw) {
      return el(
        "div",
        { class: `person thing${card.world ? " world" : ""}`, role: "group", "aria-label": card.world ? `About ${card.title}, from ${card.world}` : `About ${card.title}` },
        card.world ? el("p", { class: "from" }, card.world) : null,
        face,
        el("div", { class: "about" }, head, key, words, now),
        acts.length > 0 && el("div", { class: "acts" }, ...acts),
      );
    }
    // A person's own actions (You's "Change how you look"): beside the words at a desk, under them on a phone.
    return el("div", { class: `person${card.world ? " world" : ""}${acts.length ? " with-acts" : ""}`, role: "group", "aria-label": card.world ? `About ${card.title}, from ${card.world}` : `About ${card.title}` }, card.world ? el("p", { class: "from" }, card.world) : null, face, head, key, words, now, acts.length > 0 && el("div", { class: "acts" }, ...acts));
  };

  // ---- the chat panel. "closed" shows nothing, "peek" the newest lines for a few seconds, "open" all of it.
  let chatState: "closed" | "peek" | "open" = "closed";
  /** Which side of it is up while it is open: what the room writes, or the visitor's own public feed. */
  let dockTab: "room" | "feed" | "letters" = "room";
  let chatDrawn = "";
  /** Whose the words in the box are: each side keeps its own (chat-box.ts). */
  const box = createChatBox(signerKeyNow, controls);
  /** The side drawn: the room's lines pass by while the panel is away. */
  const sideUp = () => (chatState === "open" ? dockTab : "room");
  const turnBox = () => {
    if (box.anotherTypist()) chatField.value = "";
    chatField.value = box.turn(readersOf(controls, sideUp()), chatField.value);
  };
  const readyNow = (side: typeof dockTab) => (side === "feed" ? controls.feed : side === "letters" ? controls.letters : controls.chat).view().ready;
  /**
   * What was up went away, or another came in its place, and not by their press. What they are writing never goes on
   * into it: the keys are taken out of the box, to the panel itself, and it says why. Returns whether anything turned.
   */
  const turnedByItself = (gone: typeof dockTab | null): boolean => {
    const writing = focused() === chatField;
    const had = !!chatField.value.trim();
    const other = box.anotherTypist();
    if (other) chatField.value = "";
    if (!other && gone === null && readersOf(controls, sideUp()) === box.for) return false;
    const side = sideUp();
    turnBox();
    if (!writing && !had) return true;
    const words = `${other ? "Who is signed in here has changed." : gone === "letters" ? "That conversation was closed." : gone === "feed" ? "Your feed was closed." : gone === "room" ? "You are no longer in that room." : side === "letters" ? "Another conversation is open now." : side === "feed" ? "Another feed is open now." : "This is another room now."}${had ? " What you were writing wasn't sent." : ""}`;
    if (chatState !== "open") controls.say(words);
    else {
      if (writing) chat.focus({ preventScroll: true });
      chatHint.textContent = words;
    }
    return true;
  };
  /** The unsent post last put back in the box, so that it is put back once. */
  let putBack = "";
  let chatNewest = "";
  let peekTimer: ReturnType<typeof setTimeout> | undefined;
  let goingTimer: ReturnType<typeof setTimeout> | undefined;
  const PEEK_LINES = 4;
  const PEEK_MS = 9000;
  const setChatState = (next: "closed" | "peek" | "open") => {
    clearTimeout(peekTimer);
    clearTimeout(goingTimer);
    chat.classList.remove("going");
    chatState = next;
    if (next === "peek") {
      goingTimer = setTimeout(() => chat.classList.add("going"), PEEK_MS - 700);
      peekTimer = setTimeout(() => {
        if (chatState === "peek") setChatState("closed");
        draw();
      }, PEEK_MS);
    }
  };
  const drawChat = (view: UiView) => {
    const c = view.chat;
    const f = view.feed;
    const l = view.letters;
    const readyOf = (tab: "room" | "feed" | "letters") => (tab === "feed" ? f.ready : tab === "letters" ? l.ready : c.ready);
    // The side that is up has gone (the room was left, they signed out, a conversation was put away): another, or nothing.
    const gone = chatState === "open" && !readyOf(dockTab) ? dockTab : null;
    if (gone) {
      const other = (["room", "letters", "feed"] as const).find(readyOf);
      if (other) dockTab = other;
      else setChatState("closed");
    }
    if (chatState === "peek" && !c.ready) setChatState("closed");
    turnedByItself(gone);
    // Something new was written while it was put away: it passes by, where it will be when the panel opens.
    const newest = c.lines[c.lines.length - 1]?.key ?? "";
    if (c.ready && newest && newest !== chatNewest && chatState !== "open" && !c.lines[c.lines.length - 1]!.mine) setChatState("peek");
    chatNewest = newest;
    const showing = chatState === "open" ? dockTab : "room";
    if (chatOnly) {
      chatWhose.hidden = false;
      chatWhose.textContent = controls.view().title;
    }
    // "5 min ago" is worked out again each minute.
    const now = JSON.stringify([chatState, showing, c.version, c.ready, f.version, f.ready, l.version, l.ready, l.suggestion, showing === "feed" ? [Math.floor(Date.now() / 60000), f.lead] : showing === "letters" ? [Math.floor(Date.now() / 60000), l.title] : 0]);
    if (now === chatDrawn) return;
    chatDrawn = now;
    chat.dataset.state = chatState;
    chat.dataset.tab = showing;
    chat.setAttribute("aria-label", showing === "feed" ? f.title : showing === "letters" ? l.title : "Room chat");
    // More than one side is there: a tab for each. One: its name.
    const both = [c.ready, f.ready, l.ready].filter(Boolean).length > 1;
    chatTabs.hidden = !both;
    chatTitle.hidden = both;
    chatTitle.textContent = showing === "feed" ? f.title : showing === "letters" ? l.title : c.title;
    tabRoom.hidden = !c.ready;
    tabFeed.hidden = !f.ready;
    tabLetters.hidden = !l.ready;
    tabLetters.textContent = l.title;
    tabLetters.setAttribute("aria-selected", String(showing === "letters"));
    tabRoom.textContent = c.unread && showing !== "room" ? `Room chat: ${c.unread} new` : "Room chat";
    tabRoom.setAttribute("aria-selected", String(showing === "room"));
    tabFeed.setAttribute("aria-selected", String(showing === "feed"));
    feedLead.hidden = showing === "room";
    feedSaid.hidden = showing === "room";
    chatField.maxLength = showing === "feed" ? f.limit : showing === "letters" ? l.limit : c.limit;
    const words = showing === "feed" ? "Write a post" : showing === "letters" ? `Write to ${l.with}, privately` : "Write to the room";
    // A conversation's suggestion stands faded in the empty box; Tab or Send sends it (`letters.take`).
    const suggestion = showing === "letters" ? l.suggestion : "";
    chatField.placeholder = suggestion || words;
    chatField.setAttribute("aria-label", suggestion ? `${words}. Suggested: ${suggestion}. Tab or Send sends it.` : words);
    chatSend.textContent = showing === "feed" ? "Send out a post" : "Send";
    if (showing === "feed") {
      feedLead.textContent = f.lead;
      feedSaid.textContent = f.said;
      // What didn't go for want of a moment is back in the box, once, and never over what they have written since.
      if (f.unsent && f.unsent !== putBack && !chatField.value) chatField.value = f.unsent;
      putBack = f.unsent;
      const nowSec = Math.floor(Date.now() / 1000);
      // Every word is set as text. A post may hold an address: it is shown as words, and nothing is fetched or opened.
      chatLines.replaceChildren(
        ...f.posts.map((p) => {
          const when = el("small", {}, p.state === "sending" ? "Sending…" : p.state === "failed" ? "Not sent" : p.state === "removing" ? "Deleting…" : ago(p.at, nowSec));
          // A post that is out, and that their sign-in address can be asked about: deleting it is theirs to ask for.
          // The asking, and the "are you sure", are their sign-in address's own (NSWP-10, "Asking the person").
          if (f.removable && p.id && p.state === "out") {
            const remove = el("button", { type: "button", class: "post-remove" }, "Delete");
            remove.addEventListener("click", () => {
              const trouble = controls.feed.remove(p.key);
              if (trouble) controls.say(trouble);
            });
            when.append(" · ", remove);
          }
          return el("li", { class: `post ${p.state}` }, p.text, when);
        }),
      );
      chatEmpty.textContent = f.loading ? "Fetching your posts…" : "Nothing here yet. What you send out appears here, and on Nostr for anyone to read.";
      chatEmpty.hidden = f.posts.length > 0;
      chatLines.hidden = f.posts.length === 0;
      return;
    }
    if (showing === "letters") {
      feedLead.textContent = l.lead;
      feedSaid.textContent = l.said;
      const nowSec = Math.floor(Date.now() / 1000);
      const wasAtEnd = chatLines.scrollHeight - chatLines.scrollTop - chatLines.clientHeight < 40;
      // Every word is set as text. A message may hold an address: it is shown as words, and nothing is fetched or opened.
      chatLines.replaceChildren(
        ...l.lines.map((line) =>
          el("li", { class: `letter ${line.mine ? "mine" : ""} ${line.state}` }, el("b", {}, line.mine ? "You" : line.who), " ", line.text, el("small", {}, line.state === "sending" ? "Sending…" : line.state === "failed" ? "Not sent" : ago(line.at, nowSec))),
        ),
      );
      chatEmpty.textContent = `Nothing yet. What you write here is for ${l.with} alone.`;
      chatEmpty.hidden = l.lines.length > 0;
      chatLines.hidden = l.lines.length === 0;
      if (wasAtEnd || l.lines[l.lines.length - 1]?.mine) chatLines.scrollTop = chatLines.scrollHeight;
      controls.letters.seen();
      return;
    }
    const lines = chatState === "peek" ? c.lines.slice(-PEEK_LINES) : c.lines;
    const atEnd = chatLines.scrollHeight - chatLines.scrollTop - chatLines.clientHeight < 40;
    // A link in a line is shown whole, as it was written. Pressed, it is a door someone else chose: the page takes
    // the visitor through their Airlock, whose card shows where it really leads. Where the page has no way through,
    // it is only words.
    const linked = (text: string): Child[] =>
      chatParts(text).map((p) => {
        if (!p.link) return p.text;
        if (!c.follows) return el("span", { class: "link" }, p.text);
        const a = el("a", { class: "link", href: p.link, rel: "noreferrer" }, p.text);
        a.addEventListener("click", (e) => {
          e.preventDefault();
          controls.chat.follow(p.link!);
        });
        return a;
      });
    chatLines.replaceChildren(
      ...lines.map((line) => {
        // A space between the name and the words, for whoever hears the line read out: the gap seen is a margin.
        const li = el("li", { class: line.note ? "aside" : line.mine ? "mine" : "" }, !line.note && el("b", {}, line.mine ? "You" : line.who), line.note ? "" : " ", ...(line.note ? [line.text] : linked(line.text)));
        if (line.color && !line.mine) li.style.setProperty("--who", line.color);
        return li;
      }),
    );
    chatEmpty.textContent = ROOM_EMPTY;
    chatEmpty.hidden = lines.length > 0;
    chatLines.hidden = lines.length === 0;
    if (chatState === "open" && (atEnd || lines[lines.length - 1]?.mine)) chatLines.scrollTop = chatLines.scrollHeight;
    if (chatState === "open") controls.chat.seen();
  };
  const setChatOpen = (next: boolean, tab?: "room" | "feed" | "letters") => {
    if (next) {
      const c = controls.chat.view();
      const f = controls.feed.view();
      const l = controls.letters.view();
      const want = tab ?? (chatState === "open" ? dockTab : c.ready ? "room" : l.ready ? "letters" : "feed");
      if (!(want === "feed" ? f.ready : want === "letters" ? l.ready : c.ready) || host.hidden || controls.view().presence === "hidden") return;
      const was = chatState === "open";
      if (was && want === dockTab) return;
      dockTab = want;
      if (was) turnBox();
      // Their posts are asked for when they ask to see them, and not before.
      if (want === "feed") controls.feed.opened();
      chatHint.textContent = "";
      if (!was) {
        // One thing at a time over the world: the menu goes away for the chat, and the chat for the menu.
        if (open) setOpen(false);
        chatCameFrom = focused();
        setChatState("open");
      }
      turnBox();
      draw();
      chatLines.scrollTop = want === "feed" ? 0 : chatLines.scrollHeight;
      chatField.focus({ preventScroll: true });
      controls.signal(want === "feed" ? "feedOpen" : "chatOpen");
      return;
    }
    if (chatState !== "open") return;
    setChatState("closed");
    turnBox();
    draw();
    controls.signal("chatClose");
    const back = chatCameFrom;
    chatCameFrom = null;
    if (back?.isConnected && back !== document.body && !chat.contains(back) && getComputedStyle(back).display !== "none") back.focus({ preventScroll: true });
    else focused()?.blur();
  };
  let chatCameFrom: HTMLElement | null = null;
  chatClose.addEventListener("click", () => setChatOpen(false));
  tabRoom.addEventListener("click", () => setChatOpen(true, "room"));
  tabFeed.addEventListener("click", () => setChatOpen(true, "feed"));
  tabLetters.addEventListener("click", () => setChatOpen(true, "letters"));
  /** The box is still for whom it was drawn for: only then is anything sent from it. */
  const boxStands = (): boolean => {
    if (readyNow(dockTab) && !turnedByItself(null)) return true;
    draw();
    return false;
  };
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!boxStands()) return;
    const text = chatField.value;
    // Send on an empty box with a suggestion in it sends the suggestion.
    if (!text.trim() && dockTab === "letters" && controls.letters.view().suggestion) {
      chatHint.textContent = controls.letters.take() ?? "";
      return chatField.focus({ preventScroll: true });
    }
    // Enter on an empty line puts the panel away, as it does in a game. A press on Send with nothing to send does nothing.
    if (!text.trim()) return focused() === chatField ? setChatOpen(false) : undefined;
    const trouble = dockTab === "feed" ? controls.feed.send(text) : dockTab === "letters" ? controls.letters.send(text) : controls.chat.send(text);
    chatHint.textContent = trouble ?? "";
    if (!trouble) chatField.value = "";
    if (!trouble && dockTab === "feed") putBack = "";
    if (!trouble && dockTab === "feed") chatLines.scrollTop = 0;
    chatField.focus({ preventScroll: true });
  });
  // What is typed here is for the room, not for the world: no key pressed in the field walks anybody anywhere or
  // opens anything. Letting go of a key is still heard, so one held on the way in doesn't stay held.
  chatField.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      setChatOpen(false);
    }
    // Tab on an empty box sends the suggestion, as Claude Code's own input takes it. Elsewhere Tab moves on as ever.
    if (e.key === "Tab" && !e.shiftKey && !chatField.value.trim() && dockTab === "letters" && controls.letters.view().suggestion) {
      e.preventDefault();
      if (boxStands()) chatHint.textContent = controls.letters.take() ?? "";
    }
  });
  // The panel itself has the keys once the box was turned from under them (`turnedByItself`): what they go on typing is
  // for nobody, and walks nobody anywhere. A press on the box, or Tab, and they write again.
  chat.addEventListener("keydown", (e) => {
    if (e.target !== chat) return;
    e.stopPropagation();
    if (e.key !== "Escape") return;
    e.preventDefault();
    setChatOpen(false);
  });
  chatField.addEventListener("keypress", (e) => e.stopPropagation());
  // A keyboard on the glass (a phone's) covers the bottom of the page without telling the layout. The window that
  // can still be seen says where it ends, and the panel stands on that.
  const vv = typeof visualViewport === "undefined" ? null : visualViewport;
  const onViewport = () => {
    if (!vv) return;
    const covered = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    host.classList.toggle("keys-up", covered > 80 && chatState === "open");
    host.style.setProperty("--kb", `${covered}px`);
  };
  vv?.addEventListener("resize", onViewport);
  vv?.addEventListener("scroll", onViewport);

  /**
   * Say who they are signed in as, when that becomes so, and that they are signed out, when that does: once each
   * time, for a few seconds. It is read from the card at the head of You, which every world and client fills the
   * same way, so it says the same thing everywhere. A guest who was never signed in is told nothing.
   */
  let asKey: string | null = null;
  let asPicture = "";
  let asTimer: ReturnType<typeof setTimeout> | undefined;
  const AS_SHOWN_MS = 5200;
  const sayWho = (card: UiCard | null) => {
    const key = card ? card.copy || card.title : "";
    const first = asKey === null;
    const changed = key !== asKey;
    asKey = key;
    if (card) {
      // The same person, whose name or picture has only now arrived: what is shown is put right where it stands.
      asLead.textContent = "Signed in as";
      asName.textContent = card.title;
      if (changed || card.picture !== asPicture) {
        asPicture = card.picture;
        asFace.replaceChildren([...card.title][0]?.toUpperCase() ?? "");
        const want = card.picture;
        if (want) {
          void loadPicture(want).then((drawn) => {
            if (!drawn || asPicture !== want) return;
            const copy = document.createElement("canvas");
            copy.width = drawn.width;
            copy.height = drawn.height;
            copy.getContext("2d")?.drawImage(drawn, 0, 0);
            asFace.replaceChildren(copy);
          });
        }
      }
    }
    if (!changed || (first && !card)) return;
    if (!card) {
      asPicture = "";
      asLead.textContent = "Signed out";
      asName.textContent = "You are a guest here";
    }
    const words = card ? `Signed in as ${card.title}.` : "Signed out. You are a guest here.";
    const sayIt = () => queueMicrotask(() => controls.say(words));
    // In a headset the page can't be seen: it is said the way everything is said there.
    if (host.hidden) return sayIt();
    asWho.classList.toggle("plain", !card);
    asSaid = sayIt;
    asAt = Infinity;
    asDown = 0;
    asWho.style.marginTop = "";
    keepAsClear();
    if (!asSaid) return;
    asWho.classList.add("shown");
    asAt = performance.now();
    clearTimeout(asTimer);
    asTimer = setTimeout(asGone, AS_SHOWN_MS);
  };
  /** How to say it another way, while it is up; and how far below its own place it stands. */
  let asSaid: (() => void) | null = null;
  let asDown = 0;
  /** When it came up, and how long it takes to read: gone after that, it isn't said a second time. */
  let asAt = Infinity;
  const AS_READ_MS = 1500;
  const asGone = () => {
    clearTimeout(asTimer);
    asSaid = null;
    asWho.classList.remove("shown");
  };
  /**
   * Never over a button of the page's (a world's own bar along the top): it stands just below them, and where there is no
   * room near the top it is said as a line instead. While it is up it only ever goes further down, as a bar comes in under
   * it, and never back up again under their eyes. Its own place is read without what moves it, since the open menu keeps
   * its room by it (`roomFor`): with the menu up and that place taken, it is said as a line too.
   */
  function keepAsClear(): void {
    if (!asSaid) return;
    const all = host.getBoundingClientRect();
    const [w, h] = [asWho.offsetWidth, asWho.offsetHeight];
    const home = { x: all.left + asWho.offsetLeft - w / 2, y: all.top + asWho.offsetTop - asDown, w, h };
    const covers = [...pressedOnPage(host), ...viewCovers(["buttons", "card", "page"])];
    const down = asPlace({ ...home, y: home.y + asDown }, covers, { w: innerWidth, h: innerHeight });
    const toStand = down === null ? null : asDown + down;
    if (toStand === null || (open && toStand > 0)) {
      const say = asAt === Infinity || performance.now() - asAt < AS_READ_MS ? asSaid : () => {};
      asGone();
      asDown = 0;
      asWho.style.marginTop = "";
      return say();
    }
    if (toStand === asDown) return;
    asDown = toStand;
    asWho.style.marginTop = `${toStand}px`;
  }

  /**
   * Keep the sheet the size it is while words too long for one line show in its strip. The sheet is measured with
   * the strip held to one line, which is its size with nothing said; if the strip then needs more, the sheet is
   * held at that size, and the rows' own scrolling area gives up the difference from its bottom. Done in one go,
   * with nothing drawn between, whenever a line comes or goes, the menu comes or goes, or the menu is drawn.
   */
  /**
   * One size on every tab (the owner, 2026-11-24: "The menus size should be the same across all tabs. So the tabs
   * always stay at eye level"). The sheet is the height it has on its largest tab, on every tab, so the strip of
   * tabs stays where it is. A short tab has room left over (`room`); it is not stretched.
   *
   * The largest is found, not guessed: every tab the visitor has just now, a world's own among them, is laid out at
   * the sheet's own width and measured. The tab that is up is measured where it is; each other one in a box nobody
   * sees, with nothing painted or fetched for it, and only when what it holds has changed. The sheet is never
   * taller than the screen allows (its `max-height`): a tab longer than that scrolls inside it, as before.
   *
   * While the menu is up the sheet only grows. A tab that arrives while it is up (a world adding one) and is larger
   * than any before makes the sheet grow once, then; a tab that goes or shrinks doesn't make it smaller until the
   * menu next comes up, or the width changes. So the strip moves at most upward, and never on changing tab.
   *
   * Words said for a moment are in a strip of the sheet's own, above its foot. One line of it is part of every
   * tab's size. Longer words take their extra lines from the room left over, and then from the foot of the rows'
   * own scrolling area: the sheet is held its size.
   */
  const measured = new Map<string, number>();
  let heldFor = "";
  let heldTall = 0;
  type Section = UiView["sections"][number];
  type LayOut = (s: Section) => (HTMLElement | string)[];
  // Each as it is laid out, whatever it is marked: a list with nothing in it still has its own edges, and takes
  // their room (the first writing of this counted it as nothing, and the sheet grew by them on such a tab).
  const tallOf = (r: HTMLElement, n: HTMLElement, w: HTMLElement) => r.scrollHeight + (r.offsetHeight - r.clientHeight) + n.getBoundingClientRect().height + w.getBoundingClientRect().height;
  // Each tab by what it holds: laid out again only when that, the width or the size of text has changed.
  const placeOf = (wide: number) => `${wide}|${host.style.getPropertyValue("--s")}|`;
  const keyOf = (at: string, s: Section) =>
    `${at}${s.id}|${JSON.stringify([s.note ?? "", s.said ?? null, s.card ? [s.card.title, s.card.sub, s.card.text, s.card.now, !!s.card.draw, s.card.acts ?? []] : null, s.items.map((i) => [i.id, i.kind, i.label, i.short, i.on, i.from ?? "", i.tone])])}`;
  /** One tab that isn't up, laid out in the box nobody sees and measured. */
  const measureTab = (s: Section, layOut: LayOut): number => {
    // The one place a tab is laid out without being shown: everything made here is made for its shape alone.
    let made: (HTMLElement | string)[];
    measuringOnly = true;
    try {
      made = layOut(s);
    } finally {
      measuringOnly = false;
    }
    const r = el("div", { class: "rows" }, ...made);
    r.hidden = !s.items.length && !s.card;
    const n = el("p", { class: "note" }, s.note ?? "");
    const w = el("p", { class: "note said" }, ...(s.said ? [el("b", {}, s.said.from), s.said.note] : []));
    w.hidden = !s.said;
    measure.replaceChildren(r, n, w);
    return tallOf(r, n, w);
  };
  /**
   * Measured ahead, not at the press. Laying out every tab that isn't up is the whole cost of one size, and it fell
   * on the moment the menu first comes up: about 5 ms on a desk's processor, about 55 ms on one six times slower
   * (timed 2026-11-24). So while the menu is down, the tabs are measured in the page's idle moments, a tab at a
   * time, at the width the sheet will have. By the time a visitor first brings the menu up their sizes are already
   * kept, and coming up costs what it did before the sheet was one size. A tab not yet measured when the menu
   * comes up is measured then, as before; so is one that changed in the moment between.
   */
  //
  // It is never at the cost of the world's own frames, which are drawn by the same page where a world draws its
  // own menu:
  // - one tab in a moment, and only in a moment the browser says is idle with room left in it (never forced by a
  //   time limit: a page that is never idle measures at the press, as it did);
  // - not while the visitor is doing something: the pointer held by the world, a key or a button down, or within
  //   half a second of a key, a press, a turn of the wheel or the mouse moving with a button down;
  // - not while this is hidden, which it is in a headset session.
  // Whatever makes the kept sizes stale is measured again the same way, ahead and not at the press: a world's tab
  // arriving or changing and the size of text (each is a drawing, and each drawing with the menu down asks for it),
  // and the window changing width (asked for below).
  let lastView: UiView | null = null;
  let lastLayOut: LayOut | null = null;
  let aheadWaiting = false;
  let lastInput = -Infinity;
  let downs = 0;
  const AHEAD_ROOM_MS = 5;
  const AHEAD_QUIET_MS = 500;
  const onInput = (e: Event) => {
    if (e.type === "pointermove" && !(e as PointerEvent).buttons) return;
    lastInput = performance.now();
    if (e.type === "keydown" && !(e as KeyboardEvent).repeat) downs++;
    if (e.type === "keyup") downs = Math.max(0, downs - 1);
  };
  const INPUTS = ["keydown", "keyup", "pointerdown", "pointerup", "pointermove", "wheel"] as const;
  for (const type of INPUTS) addEventListener(type, onInput, { capture: true, passive: true });
  const onBlurKeys = () => void (downs = 0);
  addEventListener("blur", onBlurKeys);
  const doing = () => downs > 0 || document.pointerLockElement !== null || performance.now() - lastInput < AHEAD_QUIET_MS;
  const idle = (fn: (left: () => number) => void) => {
    const ask = (globalThis as { requestIdleCallback?: (cb: (d: { timeRemaining(): number }) => void) => number }).requestIdleCallback;
    if (typeof ask === "function") ask((d) => fn(() => d.timeRemaining()));
    // A browser with no word for an idle moment: a tab every quarter of a second, which is little enough.
    else setTimeout(() => fn(() => AHEAD_ROOM_MS + 1), 250);
  };
  const measureAhead = () => {
    if (aheadWaiting) return;
    aheadWaiting = true;
    idle((left) => {
      aheadWaiting = false;
      // Only while the menu is down and this page is seen: with it up, the sizing at each drawing does the same.
      if (!lastView || !lastLayOut || !sheet.hidden || host.hidden) return;
      measure.style.width = "";
      const at = placeOf(Math.round(measure.getBoundingClientRect().width));
      const next = lastView.sections.find((s) => !measured.has(keyOf(at, s)));
      if (!next) return;
      // The visitor is doing something, or this moment has no room in it: asked again a little later.
      if (doing() || left() < AHEAD_ROOM_MS) return void setTimeout(measureAhead, doing() ? AHEAD_QUIET_MS : 50);
      measured.set(keyOf(at, next), measureTab(next, lastLayOut));
      measure.replaceChildren();
      // The rest, each in a moment of its own.
      if (lastView.sections.some((s) => !measured.has(keyOf(at, s)))) measureAhead();
    });
  };
  /**
   * The sheet never lies over the row at the top (the owner, 2026-11-24, of kit 0.88.0, with a picture: "can we
   * make sure the menu on flat screens dont cover the items at the top? Like the full screen or login badge or the
   * world info or menu button."). One size made every tab as tall as the largest, so on a wide, short window the
   * sheet reached up over the world's card, "Full screen" and the Menu button on every tab.
   *
   * So the sheet is no taller than the room under those things: its top stops a gap below the lowest of the ones
   * it would lie over. Measured from where they are, not from a share of the window: a card that grows with a long
   * name, or a row that wraps, moves the limit with it. A thing clear to one side of the sheet doesn't limit it.
   * One size holds: the sheet is the size of its largest tab or as tall as that room allows, whichever is less, and
   * a tab longer than that scrolls inside it.
   *
   * Where the window is too short for both (a phone on its side), the sheet gives way first, down to the least it
   * can be used at: its tabs, a row or two, the strip of said lines and its foot. Under that, the top row gives way:
   * the things the sheet would lie over are put out of sight while the sheet is up, and come back as it goes. The
   * sheet has its own Close, and nothing that can be pressed is ever under something else.
   */
  const TOP_GAP = 10;
  const SHEET_LEAST = 240;
  const tucked = new Set<HTMLElement>();
  const untuck = () => {
    for (const thing of tucked) thing.style.visibility = "";
    tucked.clear();
  };
  /** How tall the sheet may be, as wide as it is: the room under the top row, or its own rule where that is less. */
  const roomFor = (across: number): number => {
    untuck();
    sheet.style.maxHeight = "";
    const ruled = parseFloat(getComputedStyle(sheet).maxHeight);
    const all = host.getBoundingClientRect();
    const foot = all.bottom - parseFloat(getComputedStyle(sheet).bottom);
    const left = all.left + all.width / 2 - across / 2;
    const over: HTMLElement[] = [];
    let lowest = -Infinity;
    for (const thing of [id, menu, quiet, asWho, full]) {
      let r = thing.getBoundingClientRect();
      // Its own place, wherever a button of the page's has it stand just now (`keepAsClear`).
      if (thing === asWho && asDown) r = new DOMRect(r.x, r.y - asDown, r.width, r.height);
      // Not there, clear to one side of the sheet, or below where the sheet ends (the quiet mark, in a lower corner).
      // The mark for who you are signed in as counts whether or not it is showing: it shows for a moment, and a
      // sheet that left it no room would either lie over it then or move as it came.
      if (!(r.width > 0 && r.height > 0) || r.right + TOP_GAP <= left || r.left - TOP_GAP >= left + across || r.top >= foot) continue;
      over.push(thing);
      lowest = Math.max(lowest, r.bottom);
    }
    if (!over.length) return ruled;
    const room = foot - lowest - TOP_GAP;
    if (room >= SHEET_LEAST) return Math.min(ruled, room);
    // Too short for both: the sheet is the least it can be used at, and what it lies over is out of sight meanwhile.
    for (const thing of over) {
      thing.style.visibility = "hidden";
      tucked.add(thing);
    }
    return Math.min(ruled, Math.max(SHEET_LEAST, foot - all.top - TOP_GAP));
  };
  /**
   * The clock over the sheet's top right corner: how tall the sheet may be under it, clear of whatever stands at the
   * top over that corner (the menu's tile, on a phone). Their own places, as `roomFor` reads them, shown or not.
   */
  const roomUnderClock = (across: number): number => {
    const all = host.getBoundingClientRect();
    const foot = all.bottom - parseFloat(getComputedStyle(sheet).bottom);
    const right = all.left + (all.width + across) / 2;
    const left = right - clockPlate.offsetWidth;
    // Nothing over it: up to 4 px from the window's edge.
    let top = all.top + 4 - TOP_GAP;
    for (const thing of [id, menu, worldTile, quiet, asWho, full]) {
      const r = thing.getBoundingClientRect();
      const low = thing === asWho ? r.bottom - asDown : r.bottom;
      if (r.width > 0 && r.right + TOP_GAP > left && r.left - TOP_GAP < right && low < foot) top = Math.max(top, low);
    }
    return foot - top - TOP_GAP - clockPlate.offsetHeight - LOOK.clock.gap;
  };
  /** Put the clock where the sheet's corner is: the sheet stands on its foot, in the middle. */
  const standClock = () => {
    if (sheet.hidden || !clockPlate.isConnected) return;
    clockPlate.style.right = `${(host.clientWidth - sheet.offsetWidth) / 2}px`;
    clockPlate.style.bottom = `${parseFloat(getComputedStyle(sheet).bottom) + sheet.offsetHeight + LOOK.clock.gap}px`;
  };
  // Any change of the sheet's size moves its corner: a tab, a line said, a window let go of and held again.
  const clockWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(standClock);
  clockWatch?.observe(sheet);
  const clockNow = createClock();
  const sayClock = () => {
    const { day, time } = clockNow();
    for (const [span, b] of [clockPlate.children, clockInFoot.children]) (setText(span!, day), setText(b!, time));
  };
  let stopClock: (() => void) | null = null;
  /** With the menu up it says the time, and is told of each minute; put away, nothing runs. */
  const tendClock = () => {
    clockPlate.hidden = !open;
    if (!open) return void (stopClock?.(), (stopClock = null));
    clockPlate.classList.toggle("world", controls.menuOf === "world");
    sayClock();
    stopClock ??= onTheMinute(sayClock);
  };
  const sizeSheet = (view: UiView, layOut: LayOut) => {
    lastView = view;
    lastLayOut = layOut;
    // Measured, the sheet is let go of its size for a moment, and the list of rows is then as tall as all it holds,
    // with nothing to scroll: the browser takes its scroll back to the top, and it stayed there once the size came
    // back. So the list is put back where the visitor had it (Performance, 2026-12-11: drawn again under the pointer,
    // a list scrolled down went back up, and the row aimed at slid away).
    const scrolled = rows.scrollTop;
    sheet.style.height = "";
    says.classList.remove("one");
    if (sheet.hidden) {
      untuck();
      sheet.style.maxHeight = "";
      heldFor = "";
      heldTall = 0;
      // Down: what the tabs hold may have changed, and is measured again in an idle moment.
      measureAhead();
      return;
    }
    // As tall as this tab makes it with nothing holding it down, and one line said.
    const inSheet = says.parentElement === sheet;
    if (inSheet) says.classList.add("one");
    const across = sheet.getBoundingClientRect().width;
    let tallest = roomFor(across);
    sheet.style.maxHeight = "none";
    const wide = Math.round(across);
    // The measuring box is as wide as the sheet by its own rule; while the sheet is up it is made exactly so.
    measure.style.width = `${across}px`;
    const here = tallOf(rows, note, said);
    let around = sheet.getBoundingClientRect().height - here;
    const at = placeOf(wide);
    let most = here;
    const still = new Set<string>();
    for (const s of view.sections) {
      const key = keyOf(at, s);
      still.add(key);
      if (s.id === section) {
        measured.set(key, here);
        continue;
      }
      let tall = measured.get(key);
      if (tall === undefined) {
        tall = measureTab(s, layOut);
        measured.set(key, tall);
      }
      most = Math.max(most, tall);
    }
    measure.replaceChildren();
    for (const key of [...measured.keys()]) if (!still.has(key)) measured.delete(key);
    // The clock above it where the sheet still has what it needs, or enough of it to be used well; else in the foot.
    const under = tucked.size ? 0 : roomUnderClock(across);
    const above = under >= Math.min(tallest, around + most, LOOK.clock.keeps);
    if (above) tallest = Math.min(tallest, under);
    clockPlate.classList.toggle("no-room", !above);
    if (clockInFoot.hidden !== above) {
      // Come into the foot or gone from it: the foot may have another height now (its words on more lines).
      clockInFoot.hidden = above;
      around = sheet.getBoundingClientRect().height - here;
    }
    // As tall as the room under the top row lets it be, and never taller than its own rule.
    sheet.style.maxHeight = `${tallest}px`;
    if (heldFor !== at) {
      heldFor = at;
      heldTall = 0;
    }
    heldTall = Math.max(heldTall, Math.ceil(around + most));
    // How tall it may be still holds: a sheet told to be taller than that is that tall.
    sheet.style.height = `${heldTall}px`;
    if (inSheet) says.classList.remove("one");
    rows.scrollTop = scrolled;
    cue();
    standClock();
  };
  // The window changed size with the menu up: what fits has changed, and no drawing follows a window's change by
  // itself. The size held is let go at once, so the sheet is never left taller or shorter than its tab needs at
  // the new width, and found again once the window has stopped changing.
  let resized: ReturnType<typeof setTimeout> | null = null;
  const onWindowSize = () => {
    // With the menu down, the sizes kept are for the width it was: measured again ahead, for the width it is.
    if (sheet.hidden) return void measureAhead();
    sheet.style.height = "";
    sheet.style.maxHeight = "";
    untuck();
    heldFor = "";
    heldTall = 0;
    standClock();
    if (resized) clearTimeout(resized);
    resized = setTimeout(() => {
      resized = null;
      // Sized again here, and not by a drawing: nothing in the view changed with the window, so a drawing stops
      // before it sizes the sheet, and the sheet was left unheld until something else changed (found 2026-11-24 at
      // a phone's width: turned with the menu up, the sheet went back to each tab's own height and grew with a long
      // line, live since one size in 0.88.0). The rows are not made anew for it.
      if (open && !sheet.hidden && lastView && lastLayOut) sizeSheet(lastView, lastLayOut);
    }, 120);
  };
  addEventListener("resize", onWindowSize);
  // What the button at the top must keep clear of has changed: the window, the name, the text's size, a tile come or gone.
  const topWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(placeFull);
  for (const thing of [host, id, menu, worldTile, quiet]) topWatch?.observe(thing);
  const fitSays = () => {
    // The sheet is held one size by `sizeSheet`, at each drawing: a line that comes or goes between drawings takes
    // its room from inside the sheet, and the sheet's size is not touched.
    if (!sheet.hidden && heldTall > 0) return;
    sheet.style.height = "";
    if (says.parentElement !== sheet || sheet.hidden) return void says.classList.remove("one");
    says.classList.add("one");
    const size = sheet.getBoundingClientRect().height;
    const one = says.getBoundingClientRect().height;
    says.classList.remove("one");
    if (says.getBoundingClientRect().height > one + 0.5) sheet.style.height = `${size}px`;
  };

  // A press is the pointer going down on a thing and coming up on the same thing. Drawing the menu again makes
  // every row, tab and key anew, so a drawing between the two took the thing away from under the pointer and the
  // press was never delivered: lost, with nothing said. It happened whenever anything in the menu changed during a
  // press (a counter, a picture arriving, a world saying what it is), which a person's press is long enough for.
  // So while something here is being pressed, the menu is not drawn again: it is drawn as soon as the press is
  // over, once, with whatever changed meanwhile.
  //
  // It is never held still for long. A press is over when the pointer comes up anywhere, is cancelled (a finger
  // that began to scroll), or the page loses the keys or is put out of sight; and a thing held for longer than a
  // press is (a finger resting, a pointer that left the page with its button down) is not waited for at all.
  //
  // A bar being moved along is held for longer than a press, and is waited for longer: drawn again under the
  // pointer, the bar was let go of by the browser and stayed where it had got to. Its own movement is its own
  // (the bar and its time are moved as it is dragged, by `drawSlider`), so nothing of it is held up meanwhile.
  const PRESS_MS = 1200;
  const DRAG_MS = 8000;
  let pressedAt = -Infinity;
  let waitFor = PRESS_MS;
  let owed = false;
  const pressing = () => performance.now() - pressedAt < waitFor;
  const pressBegan = (e: Event) => {
    const at = e.composedPath()[0];
    waitFor = at instanceof HTMLInputElement && at.type === "range" ? DRAG_MS : PRESS_MS;
    pressedAt = performance.now();
  };
  const pressOver = () => {
    if (pressedAt === -Infinity) return;
    pressedAt = -Infinity;
    if (!owed) return;
    owed = false;
    // After the press itself has been delivered, which comes just after the pointer does.
    setTimeout(draw, 0);
  };
  // A key that is held down is told to the page again and again. Only its going down begins a press: begun anew
  // each time, a held space bar held the menu still for as long as it was held.
  const onSpace = (e: KeyboardEvent) => void (e.key === " " && (e.type === "keyup" ? pressOver() : e.repeat || pressBegan(e)));
  root.addEventListener("pointerdown", pressBegan, true);
  root.addEventListener("keydown", onSpace as EventListener, true);
  root.addEventListener("keyup", onSpace as EventListener, true);
  const PRESS_ENDS = ["pointerup", "pointercancel", "blur"] as const;
  for (const type of PRESS_ENDS) addEventListener(type, pressOver, true);
  document.addEventListener("visibilitychange", pressOver);

  const barStays = createBarStays();
  const vrMay = createVrMay(headsetBrowser(), (navigator as { xr?: Parameters<typeof createVrMay>[1] }).xr);
  let lastPress = -Infinity;
  let stayFrame = 0;
  let stayAt = 0;
  const stayOn = (now: number) => {
    stayFrame = 0;
    const ms = stayAt ? now - stayAt : 0;
    stayAt = now;
    // Drawn again once it is over; a press on the bar holds that drawing until it is done (`pressing`).
    const coming = nearing(pointerAt, bar.getBoundingClientRect());
    if (barStays.frame(ms, coming || bar.matches(":hover"))) draw();
    if (barStays.staying) stayFrame = requestAnimationFrame(stayOn);
    else stayAt = 0;
  };
  const onAnyPress = (e: Event) => {
    lastPress = performance.now();
    if (e.type === "pointerdown" && !e.composedPath().includes(host) && barStays.pressedWorld()) draw();
  };
  // Where a mouse or a controller points, kept from its last move and read only while the bar stays.
  const nearing = createNearing();
  let pointerAt: { x: number; y: number } | null = null;
  const onPointerAt = (e: PointerEvent) => {
    if (e.pointerType !== "touch") pointerAt = { x: e.clientX, y: e.clientY };
  };
  addEventListener("pointermove", onPointerAt, { capture: true, passive: true });
  const PRESSES = ["pointerdown", "keydown"] as const;
  for (const type of PRESSES) addEventListener(type, onAnyPress, { capture: true, passive: true });

  const draw = () => {
    if (pressing()) return void (owed = true);
    owed = false;
    const whole: UiView = controls.view();
    wholeView = whole;
    // A world's tile went: its menu with it.
    if (!whole.world && controls.menuOf === "world") controls.menuOf = "kit";
    const view: UiView = ofSheet(whole);
    // Stepped in where the world has the screen: the whole HUD, in its places, as at "full".
    if (up && view.presence !== "quiet") up = false;
    if (up) view.presence = "full";
    // The world has taken the screen by itself: the bar stays a moment, so a press on its way to it still finds it.
    else if (barStays.drawn(view.presence === "full", view.presence === "quiet" && view.hud !== "own" ? performance.now() - lastPress : 0, vrMay(view.hotbar.some((i) => i.id === "vr"))) && view.presence === "quiet") {
      view.presence = "full";
      if (!stayFrame) stayFrame = requestAnimationFrame(stayOn);
    }
    const t = view.theme;
    host.style.setProperty("--accent", rgb(t.accent));
    host.style.setProperty("--ink", rgb(t.ink));
    host.style.setProperty("--glass", rgb(t.glass));
    host.style.setProperty("--warn", rgb(t.warn));
    // The skin's size times the visitor's own, never in place of it.
    host.style.setProperty("--s", String(Math.round(t.scale * (view.looks.whole.size ?? 1) * 1000) / 1000));
    drawSkin(skinCss(view.looks, t));
    host.toggleAttribute("data-bar-top", view.barTop);
    // A HUD of the world's own: only the mark, as faint as the world asks, never fainter than core lets it.
    host.style.setProperty("--mark-dim", String(view.hud === "own" ? view.skin.mark.dim : 1));
    host.dataset.hud = view.hud;
    host.classList.toggle("moving", t.motion);
    host.dataset.presence = view.presence;
    host.toggleAttribute("data-up", up);
    host.toggleAttribute("data-touch", startingForm() === "touch");
    // BitPortal's menu, chosen, over everything; the world's own menu stays at the HUD's place among the world's things.
    host.toggleAttribute("data-over", open && controls.menuOf === "kit");
    drawWorldTile(whole);
    sheet.classList.toggle("world", controls.menuOf === "world");
    // Where the bar is: in full, and in quiet where the visitor plays by touch (the owner, 2026-11-24, of the Arcade
    // on his phone: "On mobile I can't see the menu bar in the arcade"). Quiet keeps the keyboard for play; a touch
    // screen has none, and without the bar nothing is there to press for what it carries. By the form the visit
    // started in, which doesn't change during it, so the bar never comes and goes as a hand moves to a mouse.
    // A HUD of the world's own takes the bar away on a touch screen too (D1): the world draws its own buttons there.
    host.toggleAttribute("data-bar", view.hud !== "own" && barShown(view.presence, view.pad));
    // A touch screen's stick and buttons up: the bar steps aside, whatever the presence.
    host.toggleAttribute("data-pad", view.pad);
    host.dataset.corner = view.corner;
    // Something held in the left: the lines said over the view stand on the right (`keepSaysClear`).
    if (heldLeft !== (view.heldSide === "left")) {
      heldLeft = view.heldSide === "left";
      keepSaysClear();
    }
    host.classList.toggle("no-menu-key", view.keys.menu === null);
    host.classList.toggle("no-hotbar-keys", !view.keys.hotbar);
    // The hint says the key, where there is one: a world can switch it off.
    // Stepped in, or where the world has the screen, the summons is the way: "~" says it, and puts it away again.
    const hintWords = up ? "BitPortal's menu. ~ puts it all away" : view.keys.menu ? `Menu, ${view.keys.menu.toUpperCase()}` : "Menu";
    const quietWords = "Menu, ~";
    // Not while the arch's spot is the way back to a game: its hint says so (drawWorldTile).
    for (const [b, w] of [[menu, hintWords], [quiet, quietWords]] as const) { const words = b.querySelector(".hint"); if (!b.classList.contains("back") && words && words.textContent !== w) words.textContent = w; }
    const byKey = menuKeySaid(view, { mouse: view.mouse === true || pageHoldsMouse(), open, up });
    for (const [b, k] of [[menu, byKey.menu], [quiet, byKey.quiet]] as const) setText(b.querySelector(".num"), k);
    setText(title, view.title);
    setText(address, view.address);
    // "Signed in as" only for an account: You's card also says "Guest", or "Not signed in" (ui/identity.ts, youCard).
    const you = whole.sections.find((section) => section.id === "you")?.card ?? null;
    sayWho(you && you.copy && you.tag !== "Guest" ? you : null);
    // The way to fill the screen, where there is one and it isn't filled: out of the way while who they are is said there.
    // Under the menu's tile it would take room from the open menu, which has a row for it: put away meanwhile.
    const noFull = (view.presence === "quiet" && !whole.world?.press && archSwaps(whole)) || !fullscreenButton.shown() || view.presence === "hidden" || asWho.classList.contains("shown");
    if (full.hidden && !noFull) {
      full.hidden = false;
      placeFull();
    }
    full.hidden = noFull || (open && fullAt === "under");
    // Still loading: said in the world's own words, as text, with how far along where it can say.
    const loads = view.loading;
    // Out of the way while the menu is up, where it would sit over the sheet's foot; back when it is put away.
    loadingLine.hidden = !loads || open;
    if (loads) {
      loadingWhat.textContent = loads.words || "Still loading";
      loadingMuch.textContent = loads.fraction === null ? "" : `${Math.floor(loads.fraction * 100)}%`;
      loadingLine.classList.toggle("unknown", loads.fraction === null);
      loadingFill.style.setProperty("--f", String(loads.fraction ?? 0));
    }
    // What is pointed at, the same way: a press beside the sheet only puts it away, and on a phone the words lay over its foot.
    target.hidden = open;
    const shown = [view.target, ...view.detail].join("\n");
    if (target.dataset.shown !== shown) {
      target.dataset.shown = shown;
      target.classList.toggle("card", view.detail.length > 0);
      if (view.detail.length) target.replaceChildren(el("b", {}, view.target), ...view.detail.map((line) => el("span", {}, line)));
      else target.textContent = view.target;
    }

    drawChat(view);

    // The tab that was asked for a moment ago has come: gone to, once. Too late, or with the menu away, it is let go.
    if (wanted) {
      if (!open || performance.now() > wanted.until) wanted = null;
      else if (view.sections.some((s) => s.id === wanted!.id)) {
        section = wanted.id;
        chose = true;
        wanted = null;
      }
    }
    if (!view.sections.some((s) => s.id === section)) section = view.sections[0]?.id ?? "";
    // The tab in sight, said whenever it changes with the menu up.
    if (open && section !== toldTab) {
      toldTab = section;
      controls.signal("menuTab");
    } else if (!open) toldTab = "";
    // No menu on the page to build: the chat's pane alone (the client above draws the menu), or put away (crossing
    // to another place, in a headset). Its tabs and rows were built anew at every change regardless, each with its own
    // listener: hundreds a minute inside a client's shell as a hall's doors came and went (BitPortal's Cyberspace
    // soak, 2026-12-11). Built once it is shown again (`setHidden`).
    if (chatOnly || host.hidden) {
      drawn = "";
      return;
    }
    // Rebuilding the buttons would drop the keyboard's place among them, so only do it when something they show has changed.
    // A picture is not text, so a new one is told from the old by which thing it is: where the menu is up, the
    // pictures of the tab in sight are each given a number the first time they are seen.
    const inSight = open ? view.sections.find((s) => s.id === section) : undefined;
    const pictured = inSight ? [inSight.card?.face ? markOf(inSight.card.face) : 0, ...inSight.items.map((i) => (i.picture ? markOf(i.picture()) : 0))] : [];
    const now = JSON.stringify([view.hotbar, view.pins, view.pinsFull, view.sections, section, open, view.presence, pictured, controls.menuOf, whole.world?.name ?? "", whole.world?.tabs ?? []]);
    drawAsks(whole.asks ?? null, view);
    if (now === drawn) return;
    drawn = now;

    const here = view.sections.find((s) => s.id === section);
    // A tab is kept on the bar only where there is a bar.
    pinIt.hidden = !here || !barShown(view.presence, view.pad);
    pinIt.setAttribute("aria-pressed", String(!!here?.pinned));
    pinIt.disabled = !here?.pinned && view.pinsFull;
    pinWords.textContent = here?.pinned ? "On your bar. Take it off" : view.pinsFull ? "Your bar is full" : "Keep this tab on your bar";
    pinIt.title = here?.pinned ? "" : view.pinsFull ? "Take a tab off your bar to keep another on it." : "It stays on your bar in every world that has this tab.";

    // The bar's own keys, likewise: only when something on them has changed. Rebuilt for a change elsewhere in the
    // menu, a bar the visitor was sliding along would stop where it was.
    // A kept thing's picture comes when its model has been fetched: the bar is drawn again when it does.
    const barNow = JSON.stringify([view.hotbar, view.pins, open ? section : "", view.hotbar.map((i) => (i.kept && i.picture ? markOf(i.picture()) : 0))]);
    if (barNow !== barDrawn) {
      barDrawn = barNow;
      const firstKept = view.hotbar.findIndex((i) => i.kept);
      const firstWorld = view.hotbar.findIndex((i) => !!i.world && !i.kept);
      const slots: BarSlot[] = [];
      view.hotbar.forEach((item, i) => {
        // The world's keys, apart from the client's own; and the things they keep, apart from the place's own keys.
        if (i === firstWorld && i > 0) slots.push({ key: "|world", at: i });
        else if (i === firstKept && i > 0) slots.push({ key: "|kept", at: i });
        slots.push({ key: `key ${item.id}`, at: i, item });
      });
      // The tabs they pinned, after the place's own keys: each brings the menu up on its tab, or puts it away.
      if (view.pins.length && view.hotbar.length) slots.push({ key: "|pins", at: view.hotbar.length });
      view.pins.forEach((pin, i) => slots.push({ key: `pin ${pin.id}`, at: view.hotbar.length + i, pin, on: open && section === pin.id }));
      barKeys.lay(hotbar, slots);
      // The key a controller or the wheel had chosen stays chosen while it is still on the bar.
      if (choice && !barKeys.holds(choice)) clearChoice();
      bar.hidden = view.hotbar.length === 0 && view.pins.length === 0;
      // What leads the bar is what is in hand (Fire and Reload lead it): new at its head, the bar goes back to its start
      // so a visitor who had slid it along sees them. Otherwise a bar they slid stays where they left it.
      const led = view.hotbar[0]?.id ?? "";
      if (led !== barLed && led) {
        // A slide under way would carry on from where it was: it is stopped first.
        stopSliding();
        hotbar.scrollLeft = 0;
      }
      barLed = led;
      // Watched for size, the keys too: one that grows (text made larger, a font arriving late) changes what fits
      // without the bar's own box changing.
      barWatch?.disconnect();
      barWatch?.observe(hotbar);
      for (const k of hotbar.children) barWatch?.observe(k);
      requestAnimationFrame(tendBar);
    }

    tabs.replaceChildren(
      ...switchTab(whole),
      ...view.sections.map((s) => {
        // One stop for the Tab key, on the tab that is up: left and right go along the rest (below).
        // Pressed through the row's one listener (below), by its `data-tab`: none of its own to make each time.
        return el("button", { class: "tab", type: "button", role: "tab", "data-tab": s.id, "data-press": `tab ${s.id}`, "aria-selected": String(s.id === section), tabindex: s.id === section ? "0" : "-1" }, icon(s.icon), s.label);
      }),
    );
    // The section that is up is brought into sight when it is chosen or the menu comes up, and where the strip was laid
    // out anew under it (`tendTabs`). A strip the visitor has slid along stays where they left it. The arrows say which
    // way there is more.
    const showing = open ? section : "";
    const bring = showing !== tabsShowing;
    tabsShowing = showing;
    // Measured once the menu has been laid out: asked for now, while it may still be put away, every width is nought.
    requestAnimationFrame(() => {
      const chosen = openTab();
      if (bring && open && chosen) bringTab(chosen);
      tendTabs();
    });
    const current = view.sections.find((s) => s.id === section);
    const drawSwatch = (item: UiItemView) => {
      const b = el("button", { "data-press": item.id, "data-means": item.label, class: `swatch${item.world ? " world" : ""}`, type: "button", "aria-label": item.world ? `${item.label}, from ${item.world}` : item.label, "aria-pressed": String(item.on === true) }, el("i"), el("u"), item.label);
      b.style.setProperty("--c", item.color);
      b.addEventListener("click", () => press(item));
      return b;
    };
    const drawTile = (item: UiItemView) => {
      const shown = el("span", { class: "shown", "aria-hidden": "true" }, [...item.short][0]?.toUpperCase() ?? "");
      // Asked for only where the tile is shown: asking is what has a thing's model made, or a person's picture fetched.
      const picture = measuringOnly ? null : item.picture?.();
      if (picture) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 192;
        canvas.getContext("2d")?.drawImage(picture, 0, 0, 192, 192);
        shown.replaceChildren(canvas);
      }
      const b = el(
        "button",
        { "data-press": item.id, "data-means": item.label, class: `tile${item.faint ? " faint" : ""}${item.world ? " world" : ""}`, type: "button", "aria-label": item.world ? `${item.label}, from ${item.world}` : item.label, "aria-pressed": String(item.on === true) },
        shown,
        el("span", {}, item.label),
        ...(item.mark ? [el("i", { class: "corner-mark", "aria-hidden": "true" }, icon(item.mark))] : []),
      );
      b.addEventListener("click", () => press(item));
      return b;
    };
    // One that waits, or says what came of it: as tall as the row it stands in was, or taller where its buttons go under.
    const drawNow = (item: UiItemView, now: RowNowView) => {
      const b = el("div", { class: `row now ${now.is}${item.world ? " world" : ""}`, role: "group", tabindex: "-1", "data-row": item.id, "aria-label": item.world ? `${item.label}, from ${item.world}` : item.label }, ...nowParts(item.id, now, item.icon));
      const was = measuringOnly ? null : [...rows.querySelectorAll<HTMLElement>("[data-row]")].find((r) => r.dataset.row === item.id && !r.classList.contains("now"));
      if (was) rowTall.set(item.id, was.offsetHeight);
      const tall = rowTall.get(item.id);
      if (tall) b.style.minHeight = `${tall}px`;
      return b;
    };
    const drawRow = (item: UiItemView) => {
      const b = el(
        "button",
        // A world's row says whose it is to someone who can't see its look.
        { "data-row": item.id, "data-press": item.id, "data-means": item.label, class: `row ${item.tone}${item.waits ? " waits" : ""}${item.world ? " world" : ""}`, type: "button", ...(item.waits ? { "aria-disabled": "true" } : {}), ...(item.world ? { "aria-label": `${item.label}, from ${item.world}` } : {}), ...(item.on === null ? {} : { "aria-pressed": String(item.on) }) },
        icon(item.icon),
        el("span", { class: "grow" }, item.label, item.detail ? el("small", { class: "detail" }, item.detail) : null),
        item.on !== null && el("span", { class: "state" }, item.on ? "On" : "Off"),
        item.key ? el("kbd", { class: "mono" }, item.key) : null,
      );
      b.addEventListener("click", () => (item.kind === "copy" ? copyRow(item) : press(item)));
      return b;
    };
    // A row that takes a file: its button, and under it whose the file will be.
    const drawFile = (item: UiItemView, whose: string) =>
      el("div", { class: "takes" }, drawRow(item), whose ? el("p", { class: "to" }, `The file you choose goes to ${whose}.`) : null);
    // Something to read: not a button, never focused, never pressed. Its words are the whole sentence, which says
    // whether it is so, so a screen reader hears that and not "dimmed".
    const drawLine = (item: UiItemView) => el("p", { class: `line ${item.on ? "on" : "off"}` }, icon(item.icon), el("span", {}, item.label));
    // How far something is. The element stays while its words and its bar change, so the light goes on where it is.
    const drawFar = (item: UiItemView, at: number | null) => {
      const make = () => el("div", { class: "line", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100" }, icon(item.icon), el("span"), el("div", { class: "track" }, el("i")));
      const row = measuringOnly ? make() : kept.keep(JSON.stringify(["far", item.id, item.icon]), make);
      row.className = `line far ${item.on ? "on" : "off"}${at === null ? " unknown" : ""}`;
      row.setAttribute("aria-label", item.label);
      if (at === null) row.removeAttribute("aria-valuenow");
      else row.setAttribute("aria-valuenow", String(Math.round(at * 100)));
      row.style.setProperty("--f", String(at ?? 0));
      const words = row.querySelector("span")!;
      if (words.textContent !== item.label) words.textContent = item.label;
      return row;
    };
    // In the order they were given. Choices of colour that come together are one strip, and things with pictures
    // that come together are laid out side by side: each where it was put, among the rows.
    const lay = (items: UiItemView[]): (HTMLElement | string)[] => {
      const laid: (HTMLElement | string)[] = [];
      let run = null as { kind: string; box: HTMLElement } | null;
      let whose = "";
      for (const item of items) {
        // Where a world's rows begin, its name: what is under it is the world's, and what is above the menu's own.
        if ((item.from ?? "") !== whose) {
          whose = item.from ?? "";
          run = null;
          if (whose) laid.push(el("p", { class: "from" }, whose));
        }
        // Every kind is drawn here, and in the headset's drawing (menu-drawing.ts, `kindLaid`): a kind added to
        // ui/model.ts fails the type check in both until it is.
        const { now } = item;
        const alone = now && ALONE.has(item.kind) ? keepRow(item, () => drawNow(item, now)) : ((kind: UiItemView["kind"]): HTMLElement | null => {
          switch (kind) {
            case "line":
              return item.progress !== undefined ? drawFar(item, item.progress) : keepRow(item, () => drawLine(item));
            case "field":
              return drawField(item, view.title);
            case "file":
              return keepRow(item, () => drawFile(item, view.title), view.title);
            case "slider":
              return drawSlider(item);
            case "button":
            case "copy":
            case "save":
              return keepRow(item, () => drawRow(item));
            case "swatch":
            case "tile":
              return null;
            default: {
              const never: never = kind;
              throw new Error(`the menu doesn't draw a row of kind ${String(never)}`);
            }
          }
        })(item.kind);
        if (alone) {
          run = null;
          laid.push(alone);
          continue;
        }
        if (run?.kind !== item.kind) {
          run = { kind: item.kind, box: el("div", { class: item.kind === "tile" ? "tiles" : "swatches" }) };
          laid.push(run.box);
        }
        run.box.append(item.kind === "tile" ? drawTile(item) : drawSwatch(item));
      }
      return laid;
    };
    // What is about the card's own thing goes inside the card, beside its picture; the rest is the list under it.
    const inCard = new Set(current?.card?.acts ?? []);
    kept.begin();
    const laid = lay((current?.items ?? []).filter((item) => !inCard.has(item.id)));
    const beside = lay((current?.items ?? []).filter((item) => inCard.has(item.id)));
    kept.end();
    // A card about something else than before: it is at the top of the list, so the list is taken back there.
    const about = current?.card ? `${section}:${current.card.title}` : "";
    const fresh = about !== cardShown;
    cardShown = about;
    // A box being typed in keeps the keys, and where the visitor was in it, though the list is laid out afresh.
    const typingIn = typingNow();
    const at = typingIn ? ([typingIn.input.selectionStart, typingIn.input.selectionEnd] as const) : null;
    // Changed in place, not emptied and filled: a row that is still there stays the same element, where it was, and
    // the list stays scrolled where the visitor left it (`rows-kept.ts`). Back at the top for another tab, the menu
    // come up again, or a card about something else (below).
    const scrolled = rows.scrollTop;
    const anotherTab = section !== rowsFor || !rowsOpen;
    // What of it waits: where that moves the list, nothing in it takes a press for a moment.
    const waits = JSON.stringify([section, ...(current?.items ?? []).flatMap((i) => (i.now ? [i.id, i.now.is] : []))]);
    const tallWas = !anotherTab && waits !== waitsFor ? rows.scrollHeight : null;
    waitsFor = waits;
    const keysOn = (root.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-row]")?.dataset.row;
    placeAll(rows, [...(current?.card ? [drawCard(current.card, beside)] : []), ...laid].filter((n): n is HTMLElement => typeof n !== "string") as ChildNode[]);
    rows.scrollTop = anotherTab ? 0 : scrolled;
    if (tallWas !== null && !nowPressed && Math.abs(rows.scrollHeight - tallWas) > 1) listHold.moved();
    nowPressed = false;
    // The keys stay with the row, whatever it says now.
    if (keysOn && !root.activeElement) [...rows.querySelectorAll<HTMLElement>("[data-row]")].find((r) => r.dataset.row === keysOn)?.focus({ preventScroll: true });
    cue();
    // Rows come in when a tab is chosen or the menu comes up, and only then: drawn again for any other reason (a world
    // saying something changed), they are simply there.
    if (open && (section !== rowsFor || !rowsOpen) && controls.theme.motion) {
      [...rows.children].forEach((row, n) => (row as HTMLElement).style.setProperty("--n", String(n)));
      rows.classList.remove("arriving");
      void rows.offsetWidth;
      rows.classList.add("arriving");
      if (arrivingTimer) clearTimeout(arrivingTimer);
      arrivingTimer = setTimeout(() => rows.classList.remove("arriving"), 400);
    }
    rowsFor = open ? section : "";
    rowsOpen = open;
    if (typingIn?.form.isConnected) {
      typingIn.input.focus();
      if (at && at[0] !== null && at[1] !== null) typingIn.input.setSelectionRange(at[0], at[1]);
    }
    // A row that is no longer anywhere takes what was half typed in it away with it.
    const still = new Set((wholeView ?? view).sections.flatMap((s) => s.items.filter((i) => i.kind === "field").map((i) => i.id)));
    for (const id of [...fields.keys()]) if (!still.has(id)) fields.delete(id);
    const bars = new Set((wholeView ?? view).sections.flatMap((s) => s.items.filter((i) => i.kind === "slider").map((i) => i.id)));
    for (const id of [...sliders.keys()]) if (!bars.has(id)) sliders.delete(id);
    if (fresh && about) rows.scrollTop = 0;
    rows.hidden = !current?.items.length && !current?.card;
    note.textContent = current?.note ?? "";
    // What the world says in this tab, after the menu's own words and under the world's name.
    said.hidden = !current?.said;
    said.replaceChildren(...(current?.said ? [el("b", {}, current.said.from), current.said.note] : []));
    sheet.hidden = !open;
    outside.hidden = !open;
    tendClock();
    // Words said for a moment stand where they can be read: in the sheet's own strip, above its foot, while the menu
    // is up, and at the lower left otherwise. Lines already up move with them, and go when their moment is over.
    // A line put into the page again would come in again, sliding and fading as if newly said: words the visitor
    // was already reading would flicker. So a line that is moved has done its coming in, however far it had got.
    if (open ? says.parentElement !== sheet : says.parentElement === sheet) {
      for (const line of says.children) line.classList.remove("coming");
      if (open) sheet.insertBefore(says, foot);
      else root.insertBefore(says, chat);
    }
    // The sheet is one size on every tab: the size it has on its largest, so the strip of tabs never moves as the
    // visitor goes from tab to tab. And it is that size whatever is said in it for a moment.
    sizeSheet(view, (s) => {
      const within = new Set(s.card?.acts ?? []);
      return [s.card ? drawCard(s.card, lay(s.items.filter((i) => within.has(i.id))), true) : "", ...lay(s.items.filter((i) => !within.has(i.id)))];
    });
    menu.setAttribute("aria-expanded", String(open));
    quiet.setAttribute("aria-expanded", String(open));
  };

  /** Whatever has the keys now, looked for inside shadow roots too. */
  const focused = (): HTMLElement | null => {
    let at = document.activeElement as HTMLElement | null;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement as HTMLElement;
    return at;
  };
  /** Whether the keys are with something that is not this menu, and not nothing: a frame, a box of the page's own. */
  const keysElsewhere = (): boolean => {
    const at = focused();
    return !!at && at !== document.body && at !== document.documentElement && at !== host && at.getRootNode() !== root;
  };
  /** What had the keys when the menu came up: they go back to it when the menu goes away. */
  let cameFrom: HTMLElement | null = null;
  // A tab asked for that this menu doesn't have yet. A world may ask for a tab of its own a moment before whoever
  // draws the menu has heard of it (a world's `show`, said before its description of the tab has arrived). The
  // asking used to be forgotten: the menu came up on its first tab and stayed there when the tab came. It is kept
  // for a short while (`MENU_SHOW_KEEP_MS`): the menu comes up where it last was, and goes to the tab when it
  // arrives, unless the visitor has chosen a tab meanwhile or put the menu away.
  let wanted: { id: string; until: number } | null = null;
  /** Where they were as a question came up in the menu (ui/vr-way.ts): the menu goes back there once that is over. */
  let cameBy: { open: boolean; section: string; chose: boolean; at: number } | null = null;
  const setOpen = (next: boolean, at?: string) => {
    // With only the chat's pane there is no menu here to bring up: the client above has it.
    if (chatOnly) return;
    // Put away: nothing asked for is kept past that.
    if (!next) {
      wanted = null;
      if (up && archSwaps(controls.view())) up = false;
      cameBy = null;
      if (open && section === VR_ASKS_TAB) controls.signal(`closed:${VR_ASKS_TAB}`);
    }
    // Asked for by name: that section, whether the menu is up already or not.
    if (next && at) {
      const tab = controls.view().sections.find((s) => s.id === at);
      if (tab) controls.menuOf = tab.world ? "world" : "kit";
      if (tab) {
        wanted = null;
        section = at;
        chose = true;
        if (open) return void draw();
      } else {
        // Not a tab this menu has, yet: where it last was, and kept for a moment in case it comes.
        wanted = { id: at, until: performance.now() + MENU_SHOW_KEEP_MS };
        if (open) return;
      }
    }
    if (open === next) return;
    if (next) {
      if (chatState === "open") setChatOpen(false);
      cameFrom = focused();
      // Sections fill in as a world starts up, so "the first" is asked for again each time it comes up.
      if (!chose) section = "";
    }
    // Put away with motion: the lines draw back where the sheet was. The sheet itself goes at once, as it always has,
    // so nothing about the menu being down waits on how it looks.
    if (!next && open && controls.theme.motion && !sheet.hidden) {
      const was = sheet.getBoundingClientRect();
      Object.assign(trace.style, { left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px` });
      trace.classList.remove("leaving");
      void trace.offsetWidth;
      trace.classList.add("leaving");
      setTimeout(() => trace.classList.remove("leaving"), 260);
    }
    open = next;
    if (!open) clearFields();
    controls.signal(open ? "menuOpen" : "menuClose");
    // Whoever is told the menu went may give the keys away as it goes: a client's port gives them to the world in
    // its frame (port-below.ts), which hears no key while this page has them. Then they are not ours to take back.
    // (They were, until a real client found it: the frame was given the keys, the menu's own mark took them two
    // milliseconds later, and the visitor could not walk until they pressed on the view.)
    const givenAway = !open && keysElsewhere();
    draw();
    if (open) return void (tabs.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
    // Closing leaves nothing of ours holding the keys: they go back to whatever had them, the world's own
    // interface included, and to our own mark only if that is where the visitor came from.
    const back = cameFrom;
    cameFrom = null;
    if (givenAway) return;
    if (back?.isConnected && back !== document.body && getComputedStyle(back).display !== "none") back.focus({ preventScroll: true });
    else focused()?.blur();
  };
  // A press outside the sheet while it is up closes the menu, and does nothing else: it is not a step, a shot or a
  // door in the world, in a world's own page or in a client's above one (where, without this, the press went to
  // the frame and the world heard keys with the menu still up). Closed at the end of the press, so that no part of
  // it reaches what is underneath.
  outside.addEventListener("click", () => {
    setOpen(false);
    stepOut();
  });
  // Shown inside a client that draws the sign-in address's panel over the world (client-frame.ts): the panel is
  // drawn where this menu is, so the menu says where that is, steps aside while the panel is up, and comes back.
  setMenuPlace(() => {
    if (!open || sheet.hidden) return null;
    const r = sheet.getBoundingClientRect();
    return r.width > 0 ? { left: Math.round(r.left), width: Math.round(r.width), bottom: Math.round(innerHeight - r.bottom) } : null;
  });
  let asideFor: string | null = null;
  onClientSignIn((up, failed) => {
    // It never came up (a sign-in address that has no panel yet, or can't be reached): said, and the old way is next.
    if (failed) controls.say("The sign-in panel didn't come up. Press that again, and a window opens instead.");
    if (up) {
      asideFor = open ? section : null;
      if (open) setOpen(false);
    } else if (asideFor !== null) {
      const back = asideFor;
      asideFor = null;
      setOpen(true, back);
    }
  });
  menu.addEventListener("click", () => (backToGame(controls.view()) ? goBack() : open && controls.menuOf === "kit" ? setOpen(false) : openKit()));
  worldTile.addEventListener("click", () => (open && controls.menuOf === "world" ? setOpen(false) : openWorld()));
  // The mark, where the world has the screen: the step in. With a free cursor, the mouse resting on it does the same.
  // Where the arch is a toggle with a game's own interface, the quiet mark is that arch: BitPortal's menu, never the
  // game's (the summons opens the game's).
  quiet.addEventListener("click", () => (backToGame(controls.view()) ? goBack() : up ? stepOut() : archSwaps(controls.view()) ? stepIn(openKit) : stepIn()));
  let markRest: ReturnType<typeof setTimeout> | null = null;
  quiet.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || document.pointerLockElement) return;
    if (archSwaps(controls.view())) return;
    markRest = setTimeout(() => {
      markRest = null;
      stepIn();
    }, 260);
  });
  quiet.addEventListener("pointerleave", () => {
    if (markRest) clearTimeout(markRest);
    markRest = null;
  });
  // Stepped in, a press on the game puts the HUD away and play goes on: on a phone, the tap on the game.
  const onGamePress = (e: PointerEvent) => {
    if (!up || e.composedPath().includes(host)) return;
    stepOut();
  };
  addEventListener("pointerdown", onGamePress, true);
  close.addEventListener("click", () => setOpen(false));
  pinIt.addEventListener("click", () => {
    const here = controls.view().sections.find((s) => s.id === section);
    if (!here) return;
    if (!controls.setPinned(here.id, !here.pinned)) return controls.say("Your bar is full. Take a tab off it to keep another on it.");
    controls.say(here.pinned ? `${here.label} is off your bar.` : `${here.label} is on your bar, here and in every world that has it.`);
  });

  /** One of the visitor's few keys, by name, said by a framed world that heard it. */
  // Scrolling must never execute a shortcut (including travel, mic or undo).
  let choice: HTMLButtonElement | undefined, choiceTimer = 0;
  function clearChoice() {
    if (!choice) return;
    choice.removeAttribute("aria-current");
    choice = undefined;
    clearTimeout(choiceTimer);
  }
  const canBrowse = () => !host.hidden && (up || host.dataset.presence === "full") && !chatOnly && !open && chatState !== "open" && !bar.hidden &&
    host.hasAttribute("data-bar") && !host.classList.contains("no-hotbar-keys") && startingForm() === "desk";
  const browse = (dir: number) => {
    if (!canBrowse()) return;
    const keys = Array.from(hotbar.querySelectorAll<HTMLButtonElement>("button.key:not(:disabled)"));
    if (!keys.length) return;
    // Leave and the microphone can be "on" at the same time. Neither is a cursor.
    let i = choice ? keys.indexOf(choice) : -1;
    if (i < 0) i = dir > 0 ? -1 : 0;
    clearChoice();
    choice = keys[(i + dir + keys.length) % keys.length]!;
    choice.setAttribute("aria-current", "true");
    stopSliding();
    choice.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    choiceTimer = window.setTimeout(clearChoice, 2500);
  };
  const choose = () => {
    const b = choice;
    clearChoice();
    if (!b || !canBrowse() || !hotbar.contains(b)) return;
    b.click();
  };
  const notch = barWheel();
  const wheel = (e: WheelEvent) => {
    if (e.defaultPrevented || (!overWorld(e) && !e.composedPath().includes(bar)) || !canBrowse()) return;
    const dir = notch(e);
    if (!dir) return;
    e.preventDefault();
    browse(dir);
  };
  addEventListener("wheel", wheel, { passive: false });
  addEventListener("pointerdown", clearChoice, true);
  addEventListener("blur", clearChoice);
  const pressKey = (key: string): void => {
    if (host.hidden || chatOnly) return;
    if (key === "bar-next" || key === "bar-prev") return browse(key === "bar-next" ? 1 : -1);
    if (key === "bar-choose") return choose();
    clearChoice();
    if (key === "summon") return summon(true);
    if (key === "escape" && up && !open) return stepOut();
    if (key === "escape") {
      const does = escapeDoes({ menuOpen: open, held: escapeHeld() });
      if (does === "close-menu") return setOpen(false);
      if (does === "open-menu") return setOpen(true);
      if (does === "leave-fullscreen") return void leaveFullscreen();
      return;
    }
    const view = controls.view();
    if (key === "menu") return void (view.keys.menu && view.presence !== "hidden" && setOpen(!open));
    if (!/^[1-9]$/.test(key) || !((view.keys.hotbar && view.presence === "full") || up)) return;
    const item = view.hotbar.find((i) => i.key === key);
    if (item) return void press(item);
    const pin = view.pins.find((p) => p.key && p.key === key);
    if (pin) openPin(pin.id);
  };
  /** The Escape that is down did something here: what a keyboard repeats of it is ours too, and does nothing more. */
  let escapeOurs = false;
  const onKey = (e: KeyboardEvent) => {
    if (host.hidden || !plainPress(e)) return;
    const at = e.composedPath()[0] as HTMLElement | undefined;
    if (at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.tagName === "SELECT" || at.isContentEditable)) return clearChoice();
    if (choice && e.key === "Enter" && !e.repeat && !e.ctrlKey && !e.shiftKey && canBrowse()) {
      e.preventDefault();
      return choose();
    }
    clearChoice();
    // A key held down is one press, however often a keyboard repeats it.
    if (e.repeat) return;
    // Escape: in fullscreen, where the page holds the key, the first opens the menu and the next leaves fullscreen
    // (ui/fullscreen.ts, `escapeDoes`). Otherwise it closes an open menu whatever the world has done with the other
    // keys: a way out of our own sheet is ours to keep.
    if (e.key === "Escape" && !chatOnly && up && !open) {
      e.preventDefault();
      escapeOurs = true;
      return stepOut();
    }
    if (e.key === "Escape" && !chatOnly) {
      const does = escapeDoes({ menuOpen: open, held: escapeHeld() });
      if (does !== "nothing") e.preventDefault(), (escapeOurs = true);
      if (does === "close-menu") return setOpen(false);
      if (does === "open-menu") return setOpen(true);
      if (does === "leave-fullscreen") return void leaveFullscreen();
    }
    const view = controls.view();
    if (!chatOnly && view.keys.menu && e.key.toLowerCase() === view.keys.menu && view.presence !== "hidden") return setOpen(!open);
    // Enter, or the chat key, opens the chat to write in. Enter on a button is that button's, and is left alone.
    if (view.keys.chat && view.chat.ready && view.presence !== "hidden" && !open && (e.key.toLowerCase() === view.keys.chat || (e.key === "Enter" && at?.tagName !== "BUTTON" && at?.tagName !== "A"))) {
      // Or the letter that opened it would be the first thing written.
      e.preventDefault();
      return setChatOpen(true);
    }
    // Stepped in, the number keys press the bar, whatever the world has done with them.
    if (chatOnly || !((view.keys.hotbar && view.presence === "full") || up)) return;
    const item = view.hotbar.find((i) => i.key === e.key);
    if (item) return press(item);
    const pin = view.pins.find((p) => p.key && p.key === e.key);
    if (pin) openPin(pin.id);
  };
  addEventListener("keydown", onKey);
  // Escape that puts BitPortal's open menu away is consumed: heard first, in the capture phase, so a game's own Escape
  // (its back or pause) doesn't act on the same press under it (docs/world-owned-interface.md: "Consume dismissal").
  // Only while the sheet is open and the key isn't being written into a field; everything else is as onKey says.
  const onEscapeFirst = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (e.repeat) {
      if (escapeOurs) e.preventDefault(), e.stopImmediatePropagation();
      return;
    }
    escapeOurs = false;
    if (!open || chatOnly || host.hidden || !plainPress(e)) return;
    const at = e.composedPath()[0] as HTMLElement | undefined;
    if (at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.isContentEditable)) return;
    if (escapeDoes({ menuOpen: open, held: escapeHeld() }) !== "close-menu") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    escapeOurs = true;
    setOpen(false);
  };
  addEventListener("keydown", onEscapeFirst, true);
  full.addEventListener("click", () => {
    void fullscreenButton.press(controls).then(draw);
  });
  // Where a browser won't hand the page Escape, its own Escape takes the screen back: the menu comes up then, as the
  // first Escape does where it is the page's.
  const stopLeft = onBrowserLeftFullscreen(() => {
    if (!open && !host.hidden) setOpen(true);
    draw();
  });
  document.addEventListener("fullscreenchange", draw);
  document.addEventListener("pointerlockchange", draw);

  // Left and right go along the menu's tabs while it is up, wherever the keys are: unless they are somewhere with
  // a use of its own for them (a box being typed in, a slider). Home and End go to the first and the last. Heard
  // before the world hears anything, and kept from it: or it would turn the visitor round behind their menu.
  const onTabKey = (e: KeyboardEvent) => {
    if (!open || host.hidden || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const at = e.composedPath()[0] as HTMLElement | undefined;
    const onStrip = !!at && typeof at.tagName === "string" && tabs.contains(at);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step && e.key !== "Home" && e.key !== "End") return;
    if (at && !onStrip && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.tagName === "SELECT" || at.isContentEditable)) return;
    // The way to the other menu stands first: one press of the left arrow from the first tab, then Enter.
    const toOther = tabs.querySelector("[data-switch]") as HTMLElement | null;
    if (toOther && at === toOther) {
      if (e.key === "ArrowLeft" || e.key === "Home") return void (e.preventDefault(), e.stopImmediatePropagation());
      if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopImmediatePropagation();
        return focusTab();
      }
    }
    const ids = ofSheet(controls.view()).sections.map((x) => x.id);
    const now = Math.max(0, ids.indexOf(section));
    if (toOther && (e.key === "Home" || (e.key === "ArrowLeft" && now === 0))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return toOther.focus();
    }
    if (ids.length < 2) return;
    const to = step ? (now + step + ids.length) % ids.length : e.key === "Home" ? 0 : ids.length - 1;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (to === now) return;
    wanted = null;
    section = ids[to]!;
    chose = true;
    draw();
    (tabs.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
  };
  addEventListener("keydown", onTabKey, true);

  // The summons (summon.ts): the visitor's own way to their controls, in every world. It answers whatever the
  // world has done with its screen and its keys, and it is heard before the world hears anything, so a world
  // can neither take the gesture nor be disturbed by it.
  const onSummonKey = (e: KeyboardEvent) => {
    // With only the chat's pane, the summons is the world's end of the port's to hear, and to say upward.
    if (chatOnly || host.hidden || !isSummons(e, plainPress)) return;
    const at = e.composedPath()[0] as HTMLElement | undefined;
    if (at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.isContentEditable)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) summon(true);
  };
  const swallow = (e: KeyboardEvent) => {
    if (!chatOnly && !host.hidden && isSummons(e, plainPress)) e.stopImmediatePropagation();
  };
  const hold = createHoldWatch({
    onHeld: () => {
      if (!host.hidden) summon();
    },
  });
  const onTouch = (e: TouchEvent) => hold.touches([...e.touches].map((t) => ({ x: t.clientX, y: t.clientY })));
  const listening = { capture: true } as const;
  const watching = { capture: true, passive: true } as const;
  addEventListener("keydown", onSummonKey, listening);
  addEventListener("keyup", swallow, listening);
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) addEventListener(type, onTouch, watching);

  // The lines still up, by their words and the rest behind More, oldest first.
  const saysUp = new Map<string, { again: () => void; away: () => void }>();
  const stopSay = controls.onSay((text, more) => {
    // The same line said while it is still up (two presses, both right to say it) stands once, and its time starts
    // again: never twice, one over the other. In a headset the newest line takes the last one's place as it is.
    const key = JSON.stringify([text, more ?? ""]);
    const up = saysUp.get(key);
    if (up) return up.again();
    const line = el("div", { class: "say glass coming" }, text);
    line.addEventListener("animationend", () => line.classList.remove("coming"), { once: true });
    // In the sheet's strip one line shows. A press on it puts it away, and is nothing else: where it has grown
    // over the place a row was a moment ago, that row is out of sight, and is not what is pressed.
    const whole = sayWhole(text, more);
    line.title = whole;
    let going: ReturnType<typeof setTimeout> | undefined;
    let gone: ReturnType<typeof setTimeout> | undefined;
    const away = () => {
      clearTimeout(going);
      clearTimeout(gone);
      line.remove();
      saysUp.delete(key);
      fitSays();
      keepSaysClear();
    };
    // Longer words stay longer: four seconds is enough for a short line, and not for a long one.
    const stay = (words: string) => {
      clearTimeout(going);
      clearTimeout(gone);
      line.classList.remove("going");
      const stays = sayStays(words);
      going = setTimeout(() => line.classList.add("going"), stays - 600);
      gone = setTimeout(away, stays);
    };
    // Last again, where other words were said since: the menu's strip shows the last alone.
    const again = () => {
      if (says.lastElementChild !== line) {
        saysUp.delete(key);
        saysUp.set(key, { again, away });
        says.append(line);
        fitSays();
        keepSaysClear();
      }
      stay(whole);
    };
    saysUp.set(key, { again, away });
    line.addEventListener("click", (e) => {
      e.stopPropagation();
      away();
    });
    // The rest behind More, beside the line (the room's notice): pressed, it is shown in place, and stays as long as
    // the whole needs. Only the visitor's press opens it; the line alone is all that takes room before then.
    if (more) {
      const words = el("span", {}, text);
      const open = el("button", { class: "say-more", type: "button" }, "More");
      open.addEventListener("click", (e) => {
        e.stopPropagation();
        words.textContent = whole;
        open.remove();
        line.classList.add("opened");
        fitSays();
        keepSaysClear();
        stay(whole);
      });
      line.replaceChildren(words, " ", open);
    }
    says.append(line);
    // Three at most: the oldest goes at once.
    for (const old of [...saysUp.values()].slice(0, -3)) old.away();
    fitSays();
    // Where they stand, and the chat's lines above them, at once: not at the next look a moment later.
    keepSaysClear();
    // A line with the rest behind More stays as long as the whole would: time to read it and to press More.
    stay(whole);
  });
  // A line that no longer holds goes at once.
  const stopUnsay = controls.onUnsay?.((text) => {
    for (const [key, up] of [...saysUp]) if ((JSON.parse(key) as string[])[0] === text) up.away();
  });
  // At most one redraw a frame for what the controls say changed (Performance, 2026-12-15): on Cyberspace's arrival the
  // HUD redrew 15 to 50 times a second, 113 of 270 redraws within a frame of the last, each building the whole view. The
  // first change in a frame draws at once, as before; any more in that frame are drawn once, a frame's time later. Draws the
  // HUD asks for itself (a press, opening a tab) and the slow tick are unchanged. A timer, not requestAnimationFrame: a
  // headset browser may stop the page's own frames while it shows an immersive session, and a queued draw must not wait
  // for the visitor to leave VR.
  let framed: ReturnType<typeof setTimeout> | undefined;
  let queued = false;
  const drawSoon = () => {
    if (framed) return void (queued = true);
    framed = setTimeout(() => {
      framed = undefined;
      if (!queued) return;
      queued = false;
      drawSoon();
    }, 16);
    draw();
  };
  const stop = controls.subscribe(drawSoon);
  // Something in the world asks for the menu on one of its sections: pressing someone's picture asks for People.
  // The page is given the keys while the chat is open with nothing holding them: they go to the box to write in.
  // A page in a frame can't take the keys for itself (a browser lets it only at a press in it), so when the chat is
  // opened from the page above, the box is focused once that page hands the keys down.
  const onPageFocus = () => {
    if (chatState === "open" && !host.hidden && (document.activeElement === document.body || document.activeElement === null)) chatField.focus({ preventScroll: true });
  };
  addEventListener("focus", onPageFocus);
  const stopAsking = controls.onSignal((name) => {
    // A line said, put away before its time: what it said is over (item-controls.ts, bagging.ts).
    if (name.startsWith("hush:")) return saysUp.get(JSON.stringify([name.slice(5), ""]))?.away();
    if (name === `show:${VR_ASKS_TAB}` && !(open && section === VR_ASKS_TAB)) cameBy = { open, section, chose, at: rows.scrollTop };
    if (name === `away:${VR_ASKS_TAB}` && cameBy) {
      const by = cameBy;
      cameBy = null;
      // Not where they have gone to another tab since.
      if (open && section === VR_ASKS_TAB) {
        section = by.section;
        chose = by.chose;
        if (by.open) {
          draw();
          rows.scrollTop = by.at;
        } else setOpen(false);
      }
    }
    if (name.startsWith("show:") && !host.hidden) setOpen(true, name.slice(5));
    // A button of the world's own for the console (`controls.openMenu`): this page's own, where it draws it.
    if (name === "openMenu" && !host.hidden && !open) setOpen(true);
    // Something that needs the view clear, pressed in the menu (comment-tool.ts): the menu is put away.
    if (name === "closeMenu" && open) setOpen(false);
    if (name === "toggle:chat" && !host.hidden) setChatOpen(!(chatState === "open" && dockTab === "room"), "room");
    if (name === "toggle:feed" && !host.hidden) setChatOpen(!(chatState === "open" && dockTab === "feed"), "feed");
    if (name === "open:letters" && !host.hidden) setChatOpen(true, "letters");
  });
  // Words that are worked out afresh each time (a room's status, a toggle) are read on a slow tick.
  const tick = setInterval(draw, 400);
  // Things arrive once, when the HUD first appears. A key redrawn later is simply there.
  host.classList.add("arriving");
  setTimeout(() => host.classList.remove("arriving"), 1200);
  draw();

  let stopCover = () => {};
  const hud: Hud = {
    element: host,
    get tab() {
      return open ? section : "";
    },
    get open() {
      return open;
    },
    setOpen,
    get chatOpen() {
      return chatState === "open";
    },
    get chatTab() {
      return dockTab;
    },
    setChatOpen,
    bounds() {
      if (host.hidden) return [];
      return [id, menu, quiet, bar, target, loadingLine, sheet, ...(chatState === "open" ? [chat] : [])]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }));
    },
    cover() {
      if (host.hidden || !barShown(controls.presence, controls.view().pad)) return { top: 0, bottom: 0, left: 0, right: 0 };
      // The controls, and not the words about what is pointed at: those come and go as the pointer moves, and a
      // page that moves its picture clear of what is covered would move it every time something was pointed at.
      // One that isn't laid out yet covers nothing, and `coverWatch` says so once it is.
      const [markBox, barBox] = [id.getBoundingClientRect(), bar.getBoundingClientRect()];
      if (!markBox.width || !markBox.height) coverWatch.unsized(id);
      if (!barBox.width || !barBox.height) coverWatch.unsized(bar);
      return edgesCovered(markBox, barBox, innerHeight);
    },
    pressKey,
    setHidden(hidden) {
      const was = host.hidden;
      host.hidden = hidden;
      if (hidden) {
        setOpen(false);
        setChatOpen(false);
      } else if (was) draw();
    },
    remove() {
      clearInterval(tick);
      if (looking) clearInterval(looking);
      clearTimeout(asTimer);
      tabsWatch?.disconnect();
      barWatch?.disconnect();
      stopSliding();
      clearTimeout(peekTimer);
      clearTimeout(goingTimer);
      vv?.removeEventListener("resize", onViewport);
      vv?.removeEventListener("scroll", onViewport);
      stop();
      // A redraw queued in the last 16 ms (`drawSoon`) is not drawn on a HUD that has gone.
      clearTimeout(framed);
      framed = undefined;
      queued = false;
      stopAsking();
      stopPresses();
      removeEventListener("focus", onPageFocus);
      removeEventListener("resize", onWindowSize);
      topWatch?.disconnect();
      coverWatch.stop();
      for (const type of INPUTS) removeEventListener(type, onInput, { capture: true });
      removeEventListener("blur", onBlurKeys);
      if (resized) clearTimeout(resized);
      for (const type of PRESS_ENDS) removeEventListener(type, pressOver, true);
      document.removeEventListener("visibilitychange", pressOver);
      stopSay();
      stopUnsay?.();
      stopSeen?.();
      if (saysClear) clearInterval(saysClear);
      clearChoice();
      removeEventListener("wheel", wheel);
      removeEventListener("pointerdown", clearChoice, true);
      removeEventListener("blur", clearChoice);
      removeEventListener("keydown", onKey);
      removeEventListener("keydown", onEscapeFirst, true);
      stopLeft();
      document.removeEventListener("fullscreenchange", draw);
      document.removeEventListener("pointerlockchange", draw);
      removeEventListener("keydown", onSummonKey, listening);
      removeEventListener("pointerdown", onGamePress, true);
      for (const type of PRESSES) removeEventListener(type, onAnyPress, true);
      removeEventListener("pointermove", onPointerAt, true);
      cancelAnimationFrame(stayFrame);
      rowsSized?.disconnect();
      clockWatch?.disconnect();
      stopClock?.();
      removeEventListener("keydown", onTabKey, true);
      removeEventListener("keyup", swallow, listening);
      for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) removeEventListener(type, onTouch, watching);
      hold.cancel();
      host.remove();
      stopCover();
    },
  };
  // The bar or the mark laid out, grown or put away, with nothing else changing: whoever passes on what they cover asks again.
  const coverWatch = watchCover(hud, [bar, id]);
  // What the bar covers of the view, at its foot: the kit's own, so what the visitor holds keeps clear of it with nothing
  // for the page to pass (view-covers.ts). What comes and goes over the view (a hint, the words about what is pointed
  // at) is let be.
  // Only what stays: the bar itself, as `cover()` reads it. What comes and goes over the view (a line said, the words
  // about what is pointed at) moves neither what they hold nor its buttons (BitPortal's measure, 2026-12-04: handing
  // those in threw the blaster large into the middle of an upright phone).
  stopCover = addViewCover(() => {
    if (host.hidden || !barShown(controls.presence, controls.view().pad)) return [];
    const r = bar.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? [{ x: r.x, y: r.y, width: r.width, height: r.height }] : [];
  }, "bar");
  // The lines said over the bar keep clear of an item's thumb buttons, and so of what is held under them, its count
  // and its sight (the owner, 2026-12-03: "hidden behind the HUB bar"; BitPortal measured three lines said over Reload,
  // half of Fire and the count). Where they fit beside the buttons they stay where they are; where they don't, they
  // stand above them, never higher than half the view (`SAYS_LIFT_MOST`, ui/says-place.ts): the buttons can be a framed
  // world's, and a world's word never takes the client's lines out of sight. Looked at a few times a second, as the
  // buttons come and go.
  //
  // While something is held in the left they stand on the right (`.says.right`), worked out the same way on the view
  // seen in a mirror: above the buttons where they don't fit beside them. The chat's lines then stand above them, never
  // under them, as both are on the right.
  function keepSaysClear(): void {
    const right = heldLeft && says.parentElement !== sheet;
    says.classList.toggle("right", right);
    if (says.parentElement === sheet || typeof innerWidth !== "number") return;
    const r = says.getBoundingClientRect();
    const over = (kind: "buttons" | "card", most?: number) => {
      const covers = viewCovers([kind]);
      return right
        ? saysLift(covers.map((c) => ({ ...c, x: innerWidth - c.x - c.w })), { w: innerWidth, h: innerHeight }, innerWidth - r.right || 12, most)
        : saysLift(covers, { w: innerWidth, h: innerHeight }, r.left || 12, most);
    };
    const lift = Math.max(over("buttons") ?? 0, over("card", SAYS_LIFT_CARD) ?? 0) || null;
    const place = lift === null ? "" : `${lift}`;
    if (place !== saysPlace) {
      saysPlace = place;
      says.style.bottom = place ? `${place}px` : "";
    }
    // Over a panel of the page's own (`addViewCover`): the newest alone. Measured with all of them there, in one go.
    says.classList.remove("over-page");
    const panels = says.children.length > 1 ? viewCovers(["page"]) : [];
    if (panels.length) {
      const all = says.getBoundingClientRect();
      if (saysOverPage({ x: all.left, y: all.top, w: all.width, h: all.height }, panels)) says.classList.add("over-page");
    }
    // Both on the right: the chat's foot just above the lines said, while there are any.
    const chatOver = right && says.children.length > 0 ? `${Math.ceil(innerHeight - says.getBoundingClientRect().top + 6)}` : "";
    if (chatOver !== chatPlace) {
      chatPlace = chatOver;
      chat.style.bottom = chatOver ? `${chatOver}px` : "";
    }
  }
  const saysClear = typeof setInterval === "function" ? setInterval(() => (keepSaysClear(), keepAsClear()), 250) : null;
  // Where the sheet is, for the client's end of the port to tell a framed world what the menu covers (sheet-box.ts).
  keepSheet(hud, () => {
    if (host.hidden || !open) return { box: null, moving: false };
    const r = sheet.getBoundingClientRect();
    const moving = typeof sheet.getAnimations === "function" && sheet.getAnimations().some((a) => a.playState === "running");
    return { box: r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null, moving };
  });
  return hud;
}

/**
 * The menu over a world's own controls: the direct carrier, which is what a world with no client above it has.
 * `mountMenu(portHere(controls))`, under the name it has always had.
 */
export function mountHud(controls: Controls, opts: { parent?: HTMLElement } = {}): Hud {
  return mountMenu(portHere(controls), opts);
}
