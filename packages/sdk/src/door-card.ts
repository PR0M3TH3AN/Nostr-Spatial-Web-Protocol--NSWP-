/**
 * What a door shows of where it leads, handed to a browser that takes doors itself, for its Airlock's page about the
 * place (`window.nswp.navigate(destination, carried, card)`; docs/backlog/the-door-card.md). A browser reading only
 * two arguments takes no notice of it.
 *
 * Everything in it is what the page with the door says of the place: a browser shows it as "As <that page's host>
 * describes it". Only an `announcement` the browser verifies for the place's own origin (protocol/01-worlds.md,
 * "Verified": its `/.well-known/nswp.json` names the signing key under `publishers`, with this world, at this
 * address) may be shown as the place's own words, "As <the place> describes itself", and never with a badge.
 */
import { hasEventShape, type NostrEvent } from "@nswp/core";

export const DOOR_CARD = {
  /** The title's most characters: a door's sign. */
  title: 60,
  /** The summary's most characters. */
  summary: 280,
  /** The most the card's JSON may be with its announcement in; past it the announcement is left out. */
  bytes: 12 * 1024,
} as const;

/** A picture checked against its hash: shown only where the bytes match `sha256` (lowercase hex). */
export interface CardPicture {
  url: string;
  sha256: string;
}

export interface DoorCard {
  /** What the door is called: its sign. 1 to 60 characters, plain text. */
  title: string;
  /** One line about the place, plain text, at most 280 characters. */
  summary?: string;
  /** The place's wide picture, https, hash-checked. */
  image?: CardPicture;
  /** A square mark, https, hash-checked. */
  logo?: CardPicture;
  /** The place's signed announcement (kind 37300), as the page has it: for the browser to verify, never to trust. */
  announcement?: NostrEvent;
}

// Control characters and the marks that turn text around (bidirectional overrides and isolates), and zero widths.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const plain = (text: unknown, most: number): string => (typeof text === "string" ? [...text.replace(CONTROL, " ").replace(/\s+/g, " ").trim()].slice(0, most).join("").trim() : "");

const picture = (p: unknown): CardPicture | null => {
  if (!p || typeof p !== "object") return null;
  const { url, sha256 } = p as { url?: unknown; sha256?: unknown };
  if (typeof url !== "string" || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password ? { url: u.href, sha256 } : null;
  } catch {
    return null;
  }
};

/**
 * A door's card, cleaned as a browser will read it: plain text cut to size, pictures only https with a hash, the
 * announcement only an event's shape and only while the whole card stays within `DOOR_CARD.bytes`. Null without a
 * title: then the browser shows the door's address alone, as before.
 */
export function doorCard(o: { title?: unknown; summary?: unknown; image?: unknown; logo?: unknown; announcement?: unknown }): DoorCard | null {
  const title = plain(o.title, DOOR_CARD.title);
  if (!title) return null;
  const summary = plain(o.summary, DOOR_CARD.summary);
  const image = picture(o.image);
  const logo = picture(o.logo);
  const card: DoorCard = { title, ...(summary ? { summary } : {}), ...(image ? { image } : {}), ...(logo ? { logo } : {}) };
  if (hasEventShape(o.announcement)) {
    const withIt: DoorCard = { ...card, announcement: o.announcement };
    if (new TextEncoder().encode(JSON.stringify(withIt)).length <= DOOR_CARD.bytes) return withIt;
  }
  return card;
}
