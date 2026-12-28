/**
 * One menu, never two: who draws the visitor's menu for a world, kept in one place
 * (docs/plans/the-clients-menu.md, section 6; protocol/02-doors.md, "The client has the menu").
 *
 * A world asks the page above whether it has the menu (`portAbove`). This keeps to the answer, however the answer
 * and the world's own loading fall:
 *
 * - **Nobody above has it:** the world's own menu is mounted.
 * - **The client has it:** the world draws none. Until a client runs the room's chat, messages and posts itself,
 *   the world keeps that one pane, mounted only once there is something to write to.
 * - **The answer changes** (a client that answered late, or stopped): what was mounted is put away and the other
 *   takes its place.
 * - **The world's own menu arrives late.** Where the menu is a file fetched when it is needed, a client can answer
 *   while it is on its way. So who has the menu is asked again each time a mount finishes, and a menu that arrives
 *   for a world whose client now has one is put away before it is seen. (Asked only before the fetch, a world drew
 *   its menu over the client's: found by a trial on a busy machine, 2026-11-23.)
 *
 * This file is not the menu and doesn't load it: whoever uses it says how a menu is mounted (`mount`), which for a
 * world that fetches its menu when needed is where the fetching is.
 */
import type { MenuAbove } from "./menu-above.js";
import { onCoverChange } from "./ui/bar-cover.js";
import type { Hud } from "./ui/hud.js";
import type { Controls } from "./ui/model.js";

export interface KeptMenu {
  /** Whether the menu is up, whoever draws it. */
  readonly open: boolean;
  /** Bring the menu up or put it away, whoever draws it. `at` names a tab, where the world's own menu is the one. */
  setOpen(open: boolean, at?: string): void;
  /** Hide whatever this page draws (in a headset session, where the page can't be seen), or show it again. */
  setHidden(hidden: boolean): void;
  /**
   * How much of this page's view the menu covers at each edge, for what is always there (the bar, the marks),
   * whoever draws it: the world's own menu, or the client's as it last said (`covers`). In pixels of this page.
   * For keeping a view clear of it. Left out of it is what comes and goes (the sheet: `bounds`), so that a view
   * moved clear of the menu stays still. Nothing while hidden, as in a headset session.
   */
  cover(): { top: number; bottom: number; left: number; right: number };
  /** The box of each part of the menu that shows over this page, the sheet among them while it is up, whoever draws it. */
  bounds(): { x: number; y: number; width: number; height: number }[];
  /** The world's own menu, where that is what is drawn. Null where the client has the menu, or none is up yet. */
  readonly own: Hud | null;
  /** Whether this page is drawing the chat's pane by itself, its client having the rest of the menu. */
  readonly chatPane: boolean;
  /** Done once it is known who has the menu and, where it is the world, the world's own is up. */
  readonly ready: Promise<void>;
  /** Put away whatever this page draws, and stop keeping. */
  remove(): void;
}

/**
 * Keep one menu for these controls. `mount` makes the world's own menu, or with `"chat"` the chat's pane alone, and
 * may take its time (fetching the menu's file).
 */
export function keepMenu(controls: Controls, above: MenuAbove, mount: (only?: "chat") => Hud | Promise<Hud>): KeptMenu {
  let own: Hud | null = null;
  let chatPane: Hud | null = null;
  let ownComing: Promise<void> | null = null;
  let chatComing = false;
  let hidden = false;
  let gone = false;

  const chatIfNeeded = () => {
    if (gone || !above.has || own || chatPane || chatComing) return;
    // Fetched and mounted only once there is something to write to: a room joined, or a visitor signed in. The three
    // are asked themselves, never by `controls.view()`: this runs at every change, dozens of them while a world is
    // set up, and building every tab and row for it held the page up on each visit (BitPortal's profile, 2026-12-22).
    if (!controls.chat.view().ready && !controls.feed.view().ready && !controls.letters.view().ready) return;
    chatComing = true;
    void Promise.resolve(mount("chat")).then(
      (pane) => {
        chatComing = false;
        if (gone || !above.has || own || chatPane) return pane.remove();
        chatPane = pane;
        if (hidden) pane.setHidden(true);
      },
      () => (chatComing = false),
    );
  };

  const settle = (): Promise<void> => {
    if (gone) return Promise.resolve();
    if (above.has) {
      own?.remove();
      own = null;
      chatIfNeeded();
      return Promise.resolve();
    }
    chatPane?.remove();
    chatPane = null;
    if (own) return Promise.resolve();
    ownComing ??= Promise.resolve(mount()).then(
      (menu) => {
        ownComing = null;
        // Asked again now that it is here: a client may have answered while it was on its way.
        if (gone || above.has || own) menu.remove();
        else {
          own = menu;
          // Its bar is laid out a moment after it is mounted, with nothing else to say that it now covers something.
          onCoverChange(menu, tellCover);
          if (hidden) menu.setHidden(true);
        }
        return settle();
      },
      () => void (ownComing = null),
    );
    return ownComing;
  };

  // What the menu covers, said to the controls (`Controls.cover`, the `cover` event and the CSS variables) once the
  // bars may have changed: a change to the controls, the answer from above, the window's size, the bar laid out, a
  // client's word of what its own covers. Measured a moment after, once, however many changes came together: never each
  // frame.
  let coverSoon: ReturnType<typeof setTimeout> | null = null;
  const coverNow = (): { top: number; bottom: number; left: number; right: number } => {
    const none = { top: 0, bottom: 0, left: 0, right: 0 };
    if (hidden) return none;
    // Whoever draws the menu says what it covers; a menu that can't say (another engine's, a world's own made
    // without it) covers nothing as far as anyone can tell, and is never a reason to throw: this runs on a timer.
    const by = own ?? above.menu;
    try {
      return typeof by?.cover === "function" ? by.cover() : none;
    } catch {
      return none;
    }
  };
  const tellCover = () => {
    if (gone || coverSoon) return;
    coverSoon = setTimeout(() => {
      coverSoon = null;
      if (!gone) controls.setCover(coverNow());
    }, 60);
  };
  const onWindow = () => tellCover();
  if (typeof addEventListener === "function") addEventListener("resize", onWindow);
  const viewport = typeof visualViewport === "undefined" ? null : visualViewport;
  viewport?.addEventListener("resize", onWindow);
  const stopView = controls.subscribe(() => {
    chatIfNeeded();
    tellCover();
  });
  // One thing at a time over the world: as the chat comes up here, the client's menu is asked to go, which also
  // gives this frame the keys to write with.
  const stopSignals = controls.onSignal((name) => {
    if ((name === "chatOpen" || name === "feedOpen") && above.has && above.menu.open) above.menu.setOpen(false);
  });
  const stopCovers = onCoverChange(above.menu, tellCover);
  const stopChange = above.onChange(() => {
    void settle().then(tellCover);
    tellCover();
  });
  const ready = above.ready.then(() => settle()).then(() => tellCover());

  return {
    get open() {
      return own ? own.open : above.menu.open;
    },
    setOpen(open, at) {
      if (own) own.setOpen(open, at);
      else above.menu.setOpen(open, at);
    },
    setHidden(next) {
      hidden = next;
      own?.setHidden(next);
      chatPane?.setHidden(next);
      tellCover();
    },
    cover: coverNow,
    bounds() {
      if (hidden) return [];
      // The chat's pane is this page's own, over a menu the client draws: its box is with the client's.
      return own ? own.bounds() : [...above.menu.bounds(), ...(chatPane ? chatPane.bounds() : [])];
    },
    get own() {
      return own;
    },
    get chatPane() {
      return !!chatPane;
    },
    ready,
    remove() {
      gone = true;
      if (coverSoon) clearTimeout(coverSoon);
      if (typeof removeEventListener === "function") removeEventListener("resize", onWindow);
      viewport?.removeEventListener("resize", onWindow);
      stopView();
      stopSignals();
      stopChange();
      stopCovers();
      own?.remove();
      chatPane?.remove();
      own = null;
      chatPane = null;
    },
  };
}
