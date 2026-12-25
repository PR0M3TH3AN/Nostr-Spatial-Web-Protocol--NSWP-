/**
 * Doors straight through (protocol/02-doors.md, "Doors straight through"): every world part of the same place. A
 * door that checks out goes straight through, with no card. The first one shows the card once, in a line or two
 * (`firstDoorWords`), with what straight through means and where to turn it off under "More". A door with anything off stops at the card, as it always did.
 * "Ask at each door" is the one setting, the same in every client, and it travels with the visitor's other settings
 * (`doors`, `doorsNoted`, settings.ts).
 *
 * One rule for every Airlock, so a visitor meets the same thing at a door wherever they are: BitBrowser, the
 * portal's room, a kit world in any browser.
 */
import { cleanLine } from "./chat.js";
import type { TravelSettings } from "./settings.js";

/** What an Airlock does at a door. */
export type AtTheDoor =
  /** Straight through: no card. */
  | "through"
  /** The card, once, as `firstDoorWords` says it: then straight through at every clean door after. */
  | "note"
  /** The whole card, as for somewhere new. */
  | "card";

/** What straight through means, under "More" on the first card, said the same everywhere. */
export const DOORS_NOTE = "After this one, doors that check out take you straight in. To see a card at every door, turn on Ask at each door.";

/** The setting's name, as every client's settings say it. */
export const ASK_AT_EACH_DOOR = "Ask at each door";

/** What the first card says, a piece at a time, so that a client can draw the address bolder than the rest. */
export interface FirstDoorWords {
  /** Where it goes, in one sentence: "This door goes to The Cathedral, at cathedral.example." */
  readonly where: string;
  /** Who they go as: "You go as a guest." */
  readonly who: string;
  /** What to know before going in, where the world says so of itself; never under "More". */
  readonly warning?: string;
  readonly go: string;
  readonly back: string;
  /** Everything else the card has, `DOORS_NOTE` first, is under this. */
  readonly more: string;
}

/**
 * The first door's card, for somebody who has never met a door (`atTheDoor`'s "note"; protocol/02-doors.md). `host` is
 * the address the door really goes to, from the checked link, never a world's own word: it is always said, and whole.
 * `title` is the world's word for itself: one line of it, no longer than 60 characters. `name`: what they go by there;
 * a guest has none. `warning` is the world's content warning, "" for one with no words.
 */
export function firstDoorWords(o: { host: string; title?: string; name?: string; warning?: string }): FirstDoorWords {
  const title = cleanLine(o.title, 60);
  const name = cleanLine(o.name, 40);
  const warning = cleanLine(o.warning, 120);
  return {
    where: title && title !== o.host ? `This door goes to ${title}, at ${o.host}.` : `This door goes to ${o.host}.`,
    who: name ? `You go as ${name}.` : "You go as a guest.",
    ...(o.warning !== undefined ? { warning: warning ? `Content warning: ${warning}` : "It has a content warning." } : {}),
    go: "Go in",
    back: "Go back",
    more: "More",
  };
}

/**
 * What an Airlock does at a door. `o.ask` is the link's `ask=1`: someone else chose the door, so the card is shown.
 * `clean` is the Airlock's own word on the door: nothing fatal, nothing warned
 * about, the site proving who it is, and nothing waiting for an answer (protocol/02-doors.md). Anything else is the
 * whole card, whatever the visitor's setting.
 */
export function atTheDoor(settings: Pick<TravelSettings, "doors" | "doorsNoted"> | undefined, clean: boolean, o: { ask?: boolean } = {}): AtTheDoor {
  // `ask`: a door someone else chose for them (a link in a room's chat, `ask=1`), shown whole whatever they set.
  if (!clean || o.ask || settings?.doors === "ask") return "card";
  return settings?.doorsNoted === true ? "through" : "note";
}

/**
 * The visitor's door settings, from what their client keeps (`kept`) and what a link or a world said (`said`).
 * `ask` is taken from anyone: a link can make a visitor more careful, never less. `through` said by anyone else
 * never turns their own `ask` off; only their own press does. `doorsNoted` is taken from anyone, as only `true`.
 */
export function doorsSetting(kept: Pick<TravelSettings, "doors" | "doorsNoted"> | undefined, said: Pick<TravelSettings, "doors" | "doorsNoted"> | undefined): Pick<TravelSettings, "doors" | "doorsNoted"> {
  const doors = kept?.doors === "ask" || said?.doors === "ask" ? "ask" : (said?.doors ?? kept?.doors);
  return { ...(doors ? { doors } : {}), ...(kept?.doorsNoted === true || said?.doorsNoted === true ? { doorsNoted: true as const } : {}) };
}
