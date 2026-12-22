/**
 * Settings that travel: the few things a visitor sets once and expects to
 * find the same in the next world.
 *
 * Each world is a different website, and a website can only remember what a
 * visitor chose on that site. So someone who turned the music down, made the
 * text larger or filled their screen had to do it again in every world. These
 * settings go with them instead, through each door, the same way that how
 * they move does: the world they leave says what they are, their own client
 * passes that on, and the world they arrive in starts from it
 * (protocol/11-the-visitors-console.md, "Settings that travel").
 *
 * They are what the visitor has chosen, not what happened to be so when they
 * left: someone who prefers a filled screen and pressed Escape for a moment
 * in one world still prefers a filled screen in the next. Only their own
 * hand on the control for a thing changes what is said about it.
 *
 * They are preferences and nothing more. A link that says them falsely has
 * turned a volume down or made some text larger, and the visitor changes it
 * back. So nothing here is anything that needs asking about: a microphone,
 * who is blocked and hearing other people's music are not settings, and
 * travel under rules of their own or not at all.
 */
import { itemCoordinate } from "./bag.js";
import { cleanPlayerSize, type PlayerSize } from "./size.js";

/**
 * What a visitor had in their hand as they left a world (protocol/17-items.md): which item, in which colours,
 * and the mark of its own logic if that was running for them.
 */
export interface HeldThrough {
  /** The item's address: `37303:<its maker>:<its name>`. */
  item: string;
  /** The colours they chose for it, by slot. */
  tints?: Record<string, string>;
  /** The SHA-256 of the item's script, if it was running: they had been told about it, and let it. */
  script?: string;
}

/**
 * What a visitor wore on their head as they left a world (protocol/17-items.md, "Worn things"): which hat, and in
 * which colours. A hat runs no logic of its own, so there is nothing more to say of it.
 */
export interface WornThrough {
  /** The hat's address: `37303:<its maker>:<its name>`. */
  item: string;
  /** The colours they chose for it, by slot. */
  tints?: Record<string, string>;
}

/** What goes with a visitor. Every part is optional: what isn't said is the next world's to decide. */
export interface TravelSettings {
  /**
   * Their volumes, each from 0 to 1, and whether everything is off; the room's hum and echo; `words`, "Words of what
   * is sung" (protocol/18-performances.md, "The words on screen"): false where they turned the words off; and `nudge`,
   * "Sound comes late? Nudge", in milliseconds (`SOUND_NUDGE`): what this device's sound takes to reach them beyond
   * what their browser says, which mouths and hands drawn to go with a sound wait for as well.
   */
  sound?: { off?: boolean; effects?: number; music?: number; voices?: number; hum?: boolean; echo?: boolean; words?: boolean; nudge?: number };
  /** The size of text and controls, 1 being normal. */
  text?: number;
  /** Whether things move when they open and close. */
  motion?: boolean;
  /** Which wrist carries the console in a headset. */
  wrist?: "left" | "right" | "off";
  /** How far one turn goes in a headset, in degrees, turning a notch at a time. */
  turn?: 30 | 45 | 90;
  /** Which hand's stick moves them in a headset. */
  hand?: "left" | "right";
  /** Whether the view narrows while they move smoothly in a headset. */
  narrow?: boolean;
  /** Whether the view fades to black and back when the kit jumps them in a headset: a step, being stepped aside. */
  fade?: boolean;
  /** They prefer the world filling their screen: it is filled at their first press in each world. */
  full?: boolean;
  /** They prefer the intense way of moving at a desk: the mouse looks round and keys walk. */
  intense?: boolean;
  /**
   * How they prefer to move in a headset: `casual` (point at the floor to step there, turn a notch at a time) or
   * `intense` (one stick walks and the other turns, smoothly). Both are said, so a world can tell someone who chose
   * casual from someone never asked.
   */
  headset?: "casual" | "intense";
  /** How fast the view turns under a mouse or a finger, 1 being normal: from 0.25 to 3. */
  look?: number;
  /** How wide they see at a desk, top to bottom, in degrees: from 50 to 110. Left out, each world's own. */
  fov?: number;
  /**
   * Whether they see other people's pictures. A picture is fetched from wherever its owner keeps it, which tells
   * that place the visitor's address, so this is theirs to turn off. Left out, pictures are shown.
   */
  pictures?: boolean;
  /**
   * Whether they see people's own models (protocol/05-looks.md, "A model of your own"). Left out, they do, where a
   * world draws them. Turned off, everyone is drawn as their simple look.
   */
  models?: boolean;
  /**
   * Whether they see what other people write in a room, and may write there themselves. Left out, they do.
   * Turned off, nothing anyone writes is shown to them, and nobody is told.
   */
  chat?: boolean;
  /**
   * Whether anything people carry is fetched, drawn or run for them (protocol/17-items.md). Left out, it is, in
   * a world that has items. Turned off, it is off in the next world too: it is how they mute every item.
   */
  items?: boolean;
  /**
   * That other people's files (what their items are made of) are fetched only from the file hosts on the
   * visitor's own list (protocol/17-items.md, "Where a file is fetched from"). Only `false` travels: any world can
   * write a link, so turning loading from anywhere on can't come by one. It is turned on only by the visitor's own
   * press, in the place they are in. A `true` is dropped as it is read.
   */
  filesAnywhere?: false;
  /**
   * That other people's files are fetched only from the file hosts on the visitor's own list, the stricter choice
   * (protocol/17-items.md, "Where a file is fetched from"). Files come from where their notes say by default (the
   * owner, 2026-12-04). Only `true` travels: a link or a client can make it stricter, never looser. The older
   * `filesAnywhere: false` above is still read, and no longer means anything: every visitor who never touched the old
   * switch sent it.
   */
  filesOwnHosts?: true;
  /**
   * That every world's console is drawn in the visitor's client's own look, whatever skin the world has
   * (protocol/11-the-visitors-console.md, "A world's skin"). Off unless they choose it. Only `true` travels: a link
   * or a client may turn it on for them, and nothing turns it off but their own press.
   */
  ownLook?: true;
  /**
   * Which tabs of the menu they keep on their bar, by name, in the order they pinned them: `PINS_MOST` at most.
   * An empty list is a choice too: they took them all off. A name a world has no tab for is simply not shown
   * there. Only they pin: a world never does it for them.
   */
  pins?: string[];
  /**
   * Which things from their bag they keep on their bar, by their coordinates, in the order they pinned them:
   * `PINNED_ITEMS_MOST` at most (the owner, 2026-11-30: "user pinned items traveling across worlds seamlessly"). One
   * press on one there holds it, and a press on the one held puts it away. A thing a world doesn't allow is drawn
   * dimmed there, not dropped. Only they pin, as with tabs; and a thing is held from the bar only as it would be
   * from their Bag: where it is in their own bag, by the next world's rule (protocol/17-items.md).
   */
  pinnedItems?: string[];
  /**
   * What was in their hand, so that it is in their hand in the next world too; or `""`, when they put it away
   * themselves. A link can say this falsely, so a world acts on it only as far as is safe whoever wrote the
   * link: the thing is taken in hand only if it is in the visitor's own bag, as they signed it, and its logic
   * runs unasked only if it is the very script the link names. Anything else is as if nothing had been said.
   */
  holding?: HeldThrough | "";
  /**
   * What they wore on their head, so that they wear it in the next world too; or `""`, when they took it off
   * themselves. Taken up as `holding` is, and only as far: worn only if it is in their own bag, as they signed it,
   * where the next world draws items and lets them wear it.
   */
  wearing?: WornThrough | "";
  /**
   * Their size, as a headset read it (`PlayerSize`), so that their Docent is their size in the next world from the
   * first moment; or `""` when they turned "Drawn at my own size" off. It is a measurement of their body, so it is
   * never on a link and never taken from one: only their own client says it to the next world, in its first word.
   */
  size?: PlayerSize | "";
  /** Whether they are drawn at their own size in a headset ("Drawn at my own size"). Left out, they are. */
  ownSize?: boolean;
  /**
   * "Arrive unseen" (protocol/06-rooms.md, "Arriving in the room"): they arrive out of the room, and nobody sees them
   * until they join. Left out, or false, they arrive in the world's open room, seen, their microphone off. Their own
   * client says it both ways in its first word; an arrival, which a link writes, carries only `true`: a link can make
   * a visitor more private, never less (core `arrival.ts`).
   */
  unseen?: boolean;
  /**
   * What their Airlock does at a door that checks out ("Doors straight through", protocol/02-doors.md): `through`
   * goes straight through it, `ask` ("Ask at each door") shows the whole card first. Left out, `through`. A door with
   * anything off stops at the card either way. Only `ask` is always taken: `through` said by a link or a world never
   * turns a visitor's own `ask` off (`doorsSetting`).
   */
  doors?: "through" | "ask";
  /**
   * That they have been shown, once, what going straight through means and where to turn it off. Only `true`
   * travels, from anyone: a link can spare a visitor the note, and the note is all it spares.
   */
  doorsNoted?: true;
  /**
   * That they have been told, once, that the mouse looks round now and which keys bring the menu (moving the intense
   * way at a desk). Only `true` travels, from anyone: it spares them the line in the next world, and nothing else.
   */
  mouseNoted?: true;
  /**
   * "Keep a fault log" (protocol/11-the-visitors-console.md): whether the pages they visit keep a short log of what goes
   * wrong, on their own device. One switch for the world and for the client above it. Left out, each page's own. An
   * arrival carries only `false`: a link can stop a log, never start one they turned off (core `arrival.ts`).
   */
  faultLog?: boolean;
}

/** The most tabs of the menu a visitor may keep on their bar. */
export const PINS_MOST = 4;
/** The most things from their bag a visitor may keep on their bar. */
export const PINNED_ITEMS_MOST = 6;
/** A tab's name as it may travel: a short plain word, so a link can carry nothing else in its place. */
const PIN_NAME = /^[a-z][a-z0-9-]{0,11}$/;

/** The slowest and fastest the view may be set to turn, and the narrowest and widest it may be set to see. */
export const LOOK_RANGE = [0.25, 3] as const;
export const FOV_RANGE = [50, 110] as const;

/** The longest a set of settings may be on a link, in characters. */
export const SETTINGS_LINK_LIMIT = 900;
/** A colour slot's name, and a colour, as they may travel. */
const TINT_SLOT = /^[a-z][a-z0-9-]{0,15}$/;
const TINT_COLOR = /^#[0-9a-f]{6}$/;

/**
 * "Sound comes late? Nudge" (protocol/11-the-visitors-console.md): milliseconds added to what the visitor's browser says
 * its sound takes to reach them, for a browser that says too little (Bluetooth headphones, often). From `least` to
 * `most`, in steps of `step`.
 */
export const SOUND_NUDGE = { least: -100, most: 400, step: 50 } as const;

/** A nudge as it was said, on its nearest step within its range; undefined for anything not a number. */
export function cleanSoundNudge(v: unknown): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  const { least, most, step } = SOUND_NUDGE;
  return Math.min(most, Math.max(least, Math.round(v / step) * step)) || 0;
}

const level = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 100) / 100 : undefined);

/** A thing carried through a door, as a link says it: its coordinate and its colours. Null for anything else. */
function thingThrough(said: unknown): WornThrough | null {
  if (!said || typeof said !== "object" || Array.isArray(said)) return null;
  const from = said as Record<string, unknown>;
  const item = itemCoordinate(from.item);
  if (!item || item.length > 160) return null;
  const out: WornThrough = { item };
  if (from.tints && typeof from.tints === "object" && !Array.isArray(from.tints)) {
    const tints = Object.fromEntries(
      Object.entries(from.tints as Record<string, unknown>)
        .filter((pair): pair is [string, string] => TINT_SLOT.test(pair[0]) && typeof pair[1] === "string" && TINT_COLOR.test(pair[1].toLowerCase()))
        .slice(0, 6)
        .map(([slot, color]) => [slot, color.toLowerCase()]),
    );
    if (Object.keys(tints).length) out.tints = tints;
  }
  return out;
}

/** Settings as they were said, with everything unknown or out of range left out. Never throws. */
export function cleanSettings(input: unknown): TravelSettings {
  const out: TravelSettings = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  const s = input as Record<string, unknown>;
  if (s.sound && typeof s.sound === "object" && !Array.isArray(s.sound)) {
    const from = s.sound as Record<string, unknown>;
    const sound: NonNullable<TravelSettings["sound"]> = {};
    if (typeof from.off === "boolean") sound.off = from.off;
    for (const k of ["effects", "music", "voices"] as const) {
      const v = level(from[k]);
      if (v !== undefined) sound[k] = v;
    }
    if (typeof from.hum === "boolean") sound.hum = from.hum;
    if (typeof from.echo === "boolean") sound.echo = from.echo;
    if (typeof from.words === "boolean") sound.words = from.words;
    const nudge = cleanSoundNudge(from.nudge);
    if (nudge !== undefined) sound.nudge = nudge;
    if (Object.keys(sound).length) out.sound = sound;
  }
  if (typeof s.text === "number" && Number.isFinite(s.text)) out.text = Math.round(Math.min(1.5, Math.max(0.85, s.text)) * 100) / 100;
  if (typeof s.motion === "boolean") out.motion = s.motion;
  if (s.wrist === "left" || s.wrist === "right" || s.wrist === "off") out.wrist = s.wrist;
  if (s.turn === 30 || s.turn === 45 || s.turn === 90) out.turn = s.turn;
  if (s.hand === "left" || s.hand === "right") out.hand = s.hand;
  if (typeof s.narrow === "boolean") out.narrow = s.narrow;
  if (typeof s.fade === "boolean") out.fade = s.fade;
  if (typeof s.full === "boolean") out.full = s.full;
  if (typeof s.intense === "boolean") out.intense = s.intense;
  if (s.headset === "casual" || s.headset === "intense") out.headset = s.headset;
  if (typeof s.look === "number" && Number.isFinite(s.look)) out.look = Math.round(Math.min(LOOK_RANGE[1], Math.max(LOOK_RANGE[0], s.look)) * 100) / 100;
  if (typeof s.fov === "number" && Number.isFinite(s.fov)) out.fov = Math.round(Math.min(FOV_RANGE[1], Math.max(FOV_RANGE[0], s.fov)));
  if (typeof s.pictures === "boolean") out.pictures = s.pictures;
  if (typeof s.models === "boolean") out.models = s.models;
  if (typeof s.chat === "boolean") out.chat = s.chat;
  if (typeof s.items === "boolean") out.items = s.items;
  // Only off travels: on is the visitor's own press, in each place (protocol/11-the-visitors-console.md).
  if (s.filesAnywhere === false) out.filesAnywhere = false;
  // Only the stricter choice travels: a link or a client can keep files to the visitor's own hosts, never loosen it.
  if (s.filesOwnHosts === true) out.filesOwnHosts = true;
  // Only on travels, as with files: a link may give the visitor their own look, never take it from them.
  if (s.ownLook === true) out.ownLook = true;
  if (Array.isArray(s.pins)) out.pins = [...new Set(s.pins.filter((name): name is string => typeof name === "string" && PIN_NAME.test(name)))].slice(0, PINS_MOST);
  if (Array.isArray(s.pinnedItems)) out.pinnedItems = [...new Set(s.pinnedItems.map((i) => itemCoordinate(i)).filter((i) => i && i.length <= 160))].slice(0, PINNED_ITEMS_MOST);
  if (s.holding === "") out.holding = "";
  else {
    const held = thingThrough(s.holding);
    if (held) {
      const script = (s.holding as Record<string, unknown>).script;
      out.holding = typeof script === "string" && /^[0-9a-f]{64}$/.test(script) ? { ...held, script } : held;
    }
  }
  if (s.size === "") out.size = "";
  else {
    const size = cleanPlayerSize(s.size);
    if (size) out.size = size;
  }
  if (typeof s.ownSize === "boolean") out.ownSize = s.ownSize;
  if (typeof s.unseen === "boolean") out.unseen = s.unseen;
  if (s.doors === "through" || s.doors === "ask") out.doors = s.doors;
  if (s.doorsNoted === true) out.doorsNoted = true;
  if (s.mouseNoted === true) out.mouseNoted = true;
  if (typeof s.faultLog === "boolean") out.faultLog = s.faultLog;
  if (s.wearing === "") out.wearing = "";
  else {
    const worn = thingThrough(s.wearing);
    if (worn) out.wearing = worn;
  }
  return out;
}

/** Whether there is anything in them. */
export const hasSettings = (s: TravelSettings | undefined): s is TravelSettings => !!s && Object.keys(s).length > 0;

const toBase64Url = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (text: string): string => {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Settings as they go on a link: "" when there are none, or they would be too long to send. */
export function encodeSettings(settings: TravelSettings | undefined): string {
  // A body's measurements are never on a link: anyone can write one, and anyone it is sent to can read it.
  const { size: _body, ...kept } = cleanSettings(settings);
  const clean: TravelSettings = kept;
  if (!hasSettings(clean)) return "";
  const text = toBase64Url(JSON.stringify(clean));
  if (text.length <= SETTINGS_LINK_LIMIT) return text;
  // Too long to send whole: what is on their bar is the least of it, and goes first, so the rest still travels:
  // the things they keep there (each a long address), then the tabs.
  if (clean.pinnedItems) {
    const { pinnedItems: _things, ...rest } = clean;
    return encodeSettings(rest);
  }
  if (clean.pins) {
    const { pins: _left, ...rest } = clean;
    return encodeSettings(rest);
  }
  // Then what was in their hand, then what was on their head: the rest are how they like things, and matter more.
  if (clean.holding !== undefined) {
    const { holding: _put, ...rest } = clean;
    return encodeSettings(rest);
  }
  if (clean.wearing !== undefined) {
    const { wearing: _off, ...rest } = clean;
    return encodeSettings(rest);
  }
  return "";
}

/** Settings read off a link. Anything unreadable is no settings at all. */
export function decodeSettings(text: unknown): TravelSettings {
  if (typeof text !== "string" || !text || text.length > SETTINGS_LINK_LIMIT || !/^[A-Za-z0-9_-]+$/.test(text)) return {};
  try {
    // Nor taken from one: a link is anyone's to write.
    const { size: _body, ...said } = cleanSettings(JSON.parse(fromBase64Url(text)));
    return said;
  } catch {
    return {};
  }
}
