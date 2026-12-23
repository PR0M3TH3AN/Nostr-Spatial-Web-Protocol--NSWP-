/**
 * The menu's BitAgents row, in every world: "BitAgents · opens in your room" (docs/plans/agents-panel-in-every-worlds-vr.md,
 * way 3). The visitor's agents are their own client's to show, and never a world's to see, so the row leaves: to
 * their client's room with its BitAgents panel open (`who=agents` on the door back here), as the sign-in row leaves to
 * say who they are. Their client offers the way back, through its Airlock, and they arrive where they stood: the row
 * marks this tab before it goes (`markComingBack`), and the page puts them back (stay.ts, `cameBack`).
 *
 * Shown only towards a client on a site this page names (`namedHere`), as who they are is: a place with no client to
 * go back to (opened by itself, with no Airlock named) has nobody's room to open.
 */
import { namedHere, portal, type GoOptions, type StayedWhy } from "../index.js";
import { markComingBack } from "../stay.js";
import { identityHost, type Leaving } from "./identity.js";
import type { Controls, UiAction } from "./model.js";

/** What the row says: where pressing it leads, in the words the owner chose (2026-12-15; the product's one name, 2026-12-23). */
export const AGENTS_ROW = { label: "BitAgents · opens in your room", short: "BitAgents" } as const;

let going = false;

/** The row. `leaving` is the visitor's state as they go (in a room, moving the intense way, in a headset), so they come back as they left. */
export function agentsAction(controls: Controls, leaving: Leaving = () => ({})): UiAction {
  return {
    id: "agents",
    section: "travel",
    icon: "chat",
    label: AGENTS_ROW.label,
    short: AGENTS_ROW.short,
    hidden: () => portal.airlockFor() === null || !namedHere(portal.airlockFor()),
    act: async () => {
      if (going) return;
      going = true;
      const host = identityHost() ?? "your own client";
      controls.say(`Taking you to your room at ${host}, with your agents open. Its way back brings you here, where you stand.`);
      // Still here after all: the row works again, and the world lets them go on (its own `stayed`).
      let to: GoOptions = {};
      const stayed = (why: StayedWhy) => {
        going = false;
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
    },
  };
}
