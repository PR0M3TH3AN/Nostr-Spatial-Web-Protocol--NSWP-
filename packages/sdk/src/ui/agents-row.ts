/**
 * The menu's BitAgents tab, right after Travel in every world (docs/backlog/bitagents-tab-in-every-world.md), and the one
 * button in it. The visitor's agents are their own client's to show, and never a world's to see or press. The button takes
 * the first way that works where they are, and says which before the press:
 *
 * 1. **A window over this world**, in a browser that shows a page's window in the headset (`windowsShownInVr`,
 *    BitBrowser): their client's own BitAgents page, opened from the press. They stay in VR and in the world. It is
 *    opened with `noopener`, so this page gets no handle on it, and can't tell whether it opened.
 * 2. **The tab their client lent this world** (ui/lent-tab.ts): it is in this menu already, so this one steps aside.
 * 3. **Their client's room and back**: `who=agents` on the door back here, as the sign-in row leaves to say who they are.
 *    Their client offers the way back, through its Airlock, and they arrive where they stood: the row marks this tab
 *    before it goes (`markComingBack`), and the page puts them back (stay.ts, `cameBack`).
 *
 * Shown only towards a client on a site this page names (`namedHere`), as who they are is: a place with no client to
 * go back to (opened by itself, with no Airlock named) has nobody's agents to open. The address is always that client's.
 */
import { portal, type GoOptions, type StayedWhy } from "../index.js";
import { markComingBack, stayedAfterAll } from "../stay.js";
import { identityHost, type Leaving } from "./identity.js";
import { tabLent } from "./lent-tab.js";
import type { Controls, UiAction } from "./model.js";
import { windowsShownInVr } from "./vr-aside.js";

/**
 * What the button says, and under it where pressing it leads (the orchestrator, 2026-12-25): `open` and `here` where it
 * opens over the world, `go` and `room` where it leaves for their room. `short` is the product's one name, for the bar.
 * `opening` is said at a press that opens a window: true in a headset, and of a tab outside VR.
 *
 * A button, and not the tab itself: tabs are also gone through with the keys and the sticks, and a browser that refuses a
 * window tells this page nothing, which would leave an empty tab.
 */
export const AGENTS_ROW = {
  open: "Open BitAgents",
  here: "Opens here. You stay in this world.",
  go: "Go to your agents",
  room: "They open in your room. Its way back brings you here, where you stand.",
  short: "BitAgents",
  opening: "BitAgents is opening.",
} as const;

/** Their client's BitAgents page, or null towards a client this page doesn't name. Never an address a world gives. */
const agentsPage = (): string | null => (identityHost() === null ? null : new URL("/agents/", portal.airlockFor()!).href);

/**
 * The button's own words and place, for a page's menu and an engine's alike. `leave` is the way to the room (3): the press
 * opens the window instead wherever the browser shows one.
 */
export function agentsRowOf(controls: Controls, leave: () => void | Promise<void>): UiAction {
  return {
    id: "agents",
    section: "agents",
    icon: "chat",
    tone: "primary",
    label: () => (windowsShownInVr() ? AGENTS_ROW.open : AGENTS_ROW.go),
    detail: () => (windowsShownInVr() ? AGENTS_ROW.here : AGENTS_ROW.room),
    short: AGENTS_ROW.short,
    hidden: () => identityHost() === null || tabLent(controls, "agents"),
    act: () => {
      const page = windowsShownInVr() ? agentsPage() : null;
      if (!page) return leave();
      // From the press itself. Null comes back whether it opened or not, so nothing is read of it.
      window.open(page, "_blank", "noopener");
      controls.say(AGENTS_ROW.opening);
    },
  };
}

let going = false;

/** The button. `leaving` is the visitor's state as they go (in a room, moving the intense way, in a headset), so they come back as they left. */
export function agentsAction(controls: Controls, leaving: Leaving = () => ({})): UiAction {
  return agentsRowOf(controls, async () => {
    if (going) return;
    going = true;
    const host = identityHost() ?? "your own client";
    controls.say(`Taking you to your room at ${host}, with your agents open. Its way back brings you here, where you stand.`);
    // Still here after all: the row works again, and the world lets them go on (its own `stayed`).
    let to: GoOptions = {};
    const stayed = (why: StayedWhy) => {
      going = false;
      stayedAfterAll(why);
      to.stayed?.(why);
    };
    try {
      to = await leaving({ title: "Your agents", address: host });
      markComingBack();
      if (await portal.ask("agents", { ...to, stayed })) return;
    } catch {
      /* they stay */
    }
    stayed("failed");
  });
}
