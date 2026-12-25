/**
 * Peer-to-peer rooms (spec §9.4) — the Phase 4b SPIKE.
 *
 * Guests only: each visitor gets a throwaway session key, rooms are named by
 * a string, and there are no room events, passes, access rules or moderation
 * yet. Browsers connect directly with WebRTC; Nostr relays carry only the
 * encrypted handshake.
 *
 * Joining a room shows your IP address to the other members. Callers must
 * get the user's consent first (the reference worlds use a Join button).
 */
import { schnorr } from "@noble/curves/secp256k1.js";
import {
  buildHello,
  isLocalHost,
  buildSay,
  buildSignal,
  CHAT_LIMITS,
  createChatGate,
  emojiOnly,
  parseSay,
  type ChatGate,
  liveRelays,
  ROOM_RELAYS,
  getPublicKey,
  guestColor,
  guestName,
  openSignal,
  packPose,
  ROOM_LIMITS,
  ROOM_SIGNAL_KIND,
  lobbyName,
  roomTopic,
  shouldInitiate,
  unpackPose,
  type NostrEvent,
  type Pose,
  claimsKey,
  decodeLook,
  generatedLook,
  markFor,
  PASS_LIMITS,
  DEVICE_GRANT_KIND,
  DEVICE_LIMITS,
  hasEventShape,
  shortNpub,
  verifyRoomPass,
  type Look,
  type VerifiedPass,
  createRate,
  itemCoordinate,
  isTryingItem,
  buildTints,
  buildWear,
  parseWear,
  parseProofWord,
  buildSize,
  parseSize,
  buildHands,
  handsClosedAny,
  parseHands,
  type HandsClosed,
  type PlayerSize,
  AVATAR_KIND,
  LOOK_NOTE_LIMIT,
  readLookModel,
  verifyEvent,
  type LookModel,
} from "@nswp/core";
import type { DevicesOut } from "./devices-out.js";
import { noteWorld } from "./noted.js";
import { readValueWord, VALUE_NAMES_PER_MEMBER, VALUE_SAID } from "./room-values.js";

export interface Member {
  /** Session public key: a throwaway, new each visit. */
  pubkey: string;
  /** True until their pass has checked out (protocol/10-identity.md). */
  guest: boolean;
  /** The identity key behind them, once their pass has checked out. Never taken on their say-so. */
  identity?: string;
  /**
   * Their pass is a guest account's (`VerifiedPass.guest`): a key their sign-in address made for them, not yet
   * secured, the same in every world of its family. They are proven by it (`guest` is false), and named by it
   * (`guestName` of that key, where the pass gives no name). Left out for anyone else.
   */
  guestAccount?: true;
  /**
   * The device key that made their pass, where a headset's own key made it with a grant from their phone
   * (`VerifiedPass.device`, protocol/10-identity.md, "A device's own key"). They are still `identity`. Left out
   * where the identity signed the pass itself.
   */
  device?: string;
  /** A proven member's own name, or the short form of their key. A guest is "Guest" and four digits. */
  name: string;
  /** Where a proven member's picture is, as their pass says. Never there for a guest. */
  picture?: string;
  /** Where a proven member's banner is, as their pass says (the Docent's chest). Never there for a guest. */
  banner?: string;
  /** What a proven member wrote about themselves, as their pass says. Their own words. Never there for a guest. */
  about?: string;
  color: number;
  /** How they look (spec §4.2). What their session key generates, until they say otherwise. */
  look: Look;
  /**
   * The model of their own they wear (protocol/05-looks.md, "A model of your own"), from the look note they handed
   * the room: only once their pass has checked out, and only if that note is really signed by the key the pass
   * names. Left out for a guest, and for someone who wears none.
   */
  model?: LookModel;
  /** They have said they are recording what they see (spec §9). */
  recording: boolean;
  /** The item they say they are holding, by its coordinate (protocol/17-items.md). Left out when they hold nothing. */
  holding?: string;
  /** The hand they hold it in, where they said it is their left (`hand:left`). Left out for the right, as nothing said is. */
  heldSide?: "left";
  /** The emoji they show on their face until they change it (`/face`, the room word `face`). Left out for none. */
  face?: string;
  /**
   * The hat they say they wear on their head, by its coordinate, and the colours they chose for it (the room word
   * `wear`, protocol/17-items.md, "Worn things"). Left out when they wear none.
   */
  wearing?: { item: string; tints: Record<string, string> };
  /**
   * The proofs they show beside a paid thing held or worn (the room word `proof`; protocol/10-identity.md, "A proof's
   * form"), as said: `<end>.<mark>.<signature>`, the newest two (one held, one worn). Only their form is checked here:
   * whoever draws the thing checks each against the thing, their checked pass and the cancelled list, or draws nothing.
   * Left out where they have shown none.
   */
  proofs?: readonly string[];
  /**
   * Their size as their headset read it (the room word `size`, docs/plans/docent-figure.md, phase 2): their standing
   * eye height and reach in metres, and whether they are seated. Left out for none: a flat screen, or "Drawn at my own
   * size" off. Each viewer fits its figure to it within what that figure can draw.
   */
  size?: PlayerSize;
  /**
   * How closed their hands are, as their headset read them (the room word `hands`, docs/plans/docent-figure.md,
   * phase 2, slice 3): left out while both are open.
   */
  hands?: HandsClosed;
  /**
   * They joined after this visitor did: their joining hello was signed after this visitor joined. Such a person is
   * the one arriving, and steps aside themselves if they find themselves inside this visitor (protocol/01-worlds.md,
   * "Places to arrive"): this visitor is never moved for them.
   */
  joinedAfterYou?: boolean;
  /** They are offering their screen to the room. It is sent only to members who ask to watch. */
  sharing?: boolean;
  /** They are offering their music to people near them. It is sent only to members who ask to hear it. */
  music?: boolean;
}

export interface JoinOptions {
  /** Room name. People who share a world URL and a name share a room. Default "lobby". */
  name?: string;
  /**
   * A room by name that is open to everyone in the place (protocol/06-rooms.md, "Open rooms by name"): it fills one
   * lobby at a time as the default room does ("cyberspace", "cyberspace-2", …), and is no secret. Left out, a room by
   * name is one room. A name `OPEN_ROOM_NAME` refuses is one room whatever this says.
   */
  open?: boolean;
  /** The world this room is in. Default: this page, without query or fragment. */
  world?: string;
  /** The relays its handshake goes through. Default `ROOM_RELAYS`, eight; a world that names its own uses those. */
  relays?: string[];
  maxMembers?: number;
  iceServers?: RTCIceServer[];
  /**
   * Where to ask for TURN servers (a relay for connections, for two people who can't reach each other directly):
   * an address that answers `{ iceServers, ttl }`, as bitblocks-ice does (services/ice/). Asked once as the room is
   * joined, waited for at most 3 seconds, and asked again before what it gave runs out. Default `ICE_FROM`; null asks
   * nowhere. Where it doesn't answer, the room has STUN alone, as before.
   */
  iceFrom?: string | null;
  /**
   * Your look, in its inline form (spec §4.2), to be drawn as by the others.
   * It is sent to each member directly, once connected, never to a relay.
   * Left out, you are drawn as your session key generates: new every visit.
   */
  look?: string;
  /**
   * Who you are, if you chose to go by name: the pass your own client signed
   * and the session key it names, usually from `arrival.identity()`. It is
   * checked here, and shown to each member directly, never to a relay. Where a headset's own key made the pass,
   * `device` is the grant behind it (protocol/10-identity.md, "A device's own key"), said just before it.
   */
  identity?: { pass: NostrEvent; sessionKey: string; device?: NostrEvent };
  /**
   * Where each identity's list of devices signed out is read (protocol/10-identity.md, "Signing a device out"):
   * a member whose pass a headset's own key made is checked against what is known, and their list is asked for,
   * at most once a day. Left out, only the grant's own expiry stops a device. The kit's own rooms read it.
   */
  devicesOut?: DevicesOut;
  /**
   * Your look note (kind 37301), signed by your own key, where it names a model of your own: handed to each member
   * directly, never to a relay, so nobody has to ask one for it (NSWP-06, the `avatar` message). Only sent when you
   * came by name, and only if it is signed by the key your pass names. At most `LOOK_NOTE_LIMIT` bytes.
   */
  avatar?: NostrEvent | null;
  /**
   * Keys this visitor has blocked: the identity keys of people who came by
   * name, or session keys from this visit. Nobody on it is connected to.
   */
  blocked?: Iterable<string>;
  /**
   * Identity keys the world's owner keeps out (protocol/10-identity.md, "A world's own lists"): someone whose pass
   * names one is not shown, heard or answered here. Kept apart from `blocked`, which is the visitor's own: this is
   * never kept, never reported and never carried on to another world.
   */
  ownerBlocked?: Iterable<string>;
  /**
   * This world's rooms show only people whose pass checks out (its manifest's `named_only`): a member is shown and
   * heard only once their pass has checked out, and one who shows none within a few seconds is let go.
   */
  namedOnly?: boolean;
  /**
   * Where the world is by invitation: the identity keys that may be in its rooms (the people its owner invited,
   * and the keepers). A member is shown and heard only once their pass names one of them, as for `namedOnly`, and
   * anyone else is let go. Left out or null, the world isn't by invitation.
   */
  invited?: Iterable<string> | null;
  /**
   * False where the world takes no guests (its announcement's `"guests": false`, protocol/10-identity.md, "A
   * guest"): someone whose pass is a guest account's is let go, as someone not invited is. Left out, guests may come.
   */
  takesGuests?: boolean;
  /**
   * `signed-in` where only people who are signed in are heard and read (a Home's `talk`, protocol/07-homes.md):
   * someone with no pass, or with a guest account's, is seen moving, and what they say, write and share stays out.
   * Left out or null, everybody may talk. Changed later with `setTalk`.
   */
  talk?: "signed-in" | null;
}

/** Said to a guest who joins, or tries to talk, where only people who are signed in may (protocol/07-homes.md, `talk`). */
export const GUESTS_LOOK = "Guests can visit and look here, but not talk.";

/** How long a few words are kept for someone whose pass is still being checked, in a room only signed-in people talk in. */
export const TALK_WAIT_MS = 5000;
/** The most of them. */
const TALK_WAITING = 5;

export type RoomStatus = "connecting" | "open" | "no-relays" | "closed";

interface Events {
  member: (member: Member) => void;
  leave: (member: Member) => void;
  pose: (member: Member, pose: Pose) => void;
  /** A member said how they look. Arrives shortly after `member`. */
  look: (member: Member, look: Look) => void;
  /** A member's pass checked out, or ran out: `member.guest`, `identity` and `name` have changed. */
  identity: (member: Member) => void;
  /** A member started or stopped recording what they see. */
  recording: (member: Member, on: boolean) => void;
  /** A member took an item in hand, or put it away: its coordinate, or "". */
  holding: (member: Member, item: string) => void;
  /** A member said which hand they hold things in (`hand`): "left" or "right". */
  hand: (member: Member, side: "left" | "right") => void;
  /** A member put a hat on, changed its colours, or took it off: its coordinate ("" for none) and its colours. */
  wearing: (member: Member, worn: { item: string; tints: Record<string, string> }) => void;
  /** A member said their size, or that they have none now: the size, or null. */
  size: (member: Member, size: PlayerSize | null) => void;
  /** A member's hands closed or opened (`hands`): how closed each is now. */
  hands: (member: Member, hands: HandsClosed) => void;
  /** A member set the emoji on their face (`face`), or cleared it: the emoji, or "". */
  face: (member: Member, emoji: string) => void;
  /** A member showed a proof beside a paid thing (`proof`): their newest two, as `member.proofs`. */
  proofs: (member: Member, proofs: readonly string[]) => void;
  /** A member said something of an item in play (protocol/17-items.md): a thing sent out, a hit, a sound, their state. */
  play: (member: Member, said: string) => void;
  /** A member said something of the room's jukebox (`juke:`, NSWP-18, "A jukebox"): their ask, or what plays. */
  juke: (member: Member, said: string) => void;
  /**
   * A member said a value of the world's own (`val:`, protocol/06-rooms.md, "A world's own values"; room-values.ts):
   * its name and what it is now, `null` where they hold it no more. Only a newer one of theirs than the last is told.
   */
  value: (member: Member, name: string, value: unknown) => void;
  audio: (member: Member, stream: MediaStream) => void;
  /** A member started or stopped offering their screen. */
  screen: (member: Member, on: boolean) => void;
  /** A member started or stopped offering their music. */
  tune: (member: Member, on: boolean) => void;
  /** The line a member's music arrives on. It carries sound only while they share and this visitor listens. */
  music: (member: Member, stream: MediaStream) => void;
  /** The line a member's screen arrives on. It carries pictures only while they share and this visitor watches. */
  video: (member: Member, stream: MediaStream) => void;
  /**
   * Someone wrote a few words to the room (protocol/06-rooms.md, "Words"): another member, or this visitor
   * themselves (`member` is then `self`). The words are tidied and safe to show as text. Nothing keeps them.
   */
  said: (member: Member, line: SaidLine) => void;
  status: (status: RoomStatus) => void;
  /**
   * Someone is here, and finding each other worked, but no connection to them opened: it was tried twice (the second
   * time afresh), and each try failed or never opened. Their session key; nothing else of them is known before a
   * connection. Said again each time a later try fails, while they are still here, so a page can tell they are; the
   * room goes on trying at each hello. Gone from these once they connect (`member`).
   */
  unreached: (pubkey: string) => void;
}

/** A few words someone wrote to the room. */
export interface SaidLine {
  /** Tells this line from any other of theirs. */
  id: string;
  text: string;
  /** When it was read here, in milliseconds. A line carries no time of its own. */
  at: number;
}

interface Peer {
  member: Member;
  pc: RTCPeerConnection;
  /** Until when their last "I am recording" holds. */
  recordingUntil?: number;
  /** Until when their last "I am sharing my screen" holds. */
  sharingUntil?: number;
  /** Until when their last "I am watching your screen" holds. */
  watchingUntil?: number;
  /** Whether this visitor's screen is going to them now. */
  fed?: boolean;
  /** Until when their last "I am sharing my music" holds. */
  tuneUntil?: number;
  /** Until when their last "I am listening to your music" holds. */
  hearingUntil?: number;
  /** Whether this visitor's music is going to them now. */
  tuned?: boolean;
  /** What they last said about how they look, as it was read. */
  said?: { look: Look; seed: string };
  /** The look note they last handed the room, word for word: believed only once their pass names its author. */
  avatar?: string;
  /** When a new look note was last taken from them, in milliseconds: no oftener than `AVATAR_EVERY_MS`. */
  avatarAt?: number;
  /** When their face's emoji last changed here: a new one is taken no oftener than every two seconds. */
  faceAt?: number;
  /** How many new proofs may still be taken from them: two at once (one held, one worn), then one every two seconds. */
  proofsLeft?: { left: number; at: number };
  /** When their size was last taken. */
  sizeAt?: number;
  /** When how closed their hands are was last taken. */
  handsAt?: number;
  /** When the hand they hold things in was last taken: a change no oftener than `HAND_SAID_MS`. */
  handAt?: number;
  /** What that note came to, checked once for the key their pass names: its signature isn't checked again at every redraw. */
  avatarRead?: { text: string; author: string; model: LookModel | undefined };
  /** The last pass they showed, word for word, so the same one isn't checked twice. */
  shown?: string;
  /** How many passes of theirs have failed. Past a few, they are not checked any more. */
  refused: number;
  /** The grant they said, read, for the pass a headset's own key made (`device:`): their next pass is checked with it. */
  grant?: NostrEvent;
  /** That grant, word for word, so the same one isn't read twice. */
  grantText?: string;
  /** What they have written lately, counted: a repeat is taken once, and nobody floods the room. */
  words: ChatGate;
  /** How much this member may say of items in play: a burst, and then so many a second. */
  plays: { take(nowMs: number): boolean };
  /** How much this member may say of the jukebox: a few, and then one a second; and of its time, apart. */
  jukes: { take(nowMs: number): boolean };
  jukeTimes: { take(nowMs: number): boolean };
  /** The world's own values they said, by name: their count for each, and how many more may be taken. */
  values?: Map<string, { seq: number; gate: { take(nowMs: number): boolean } }>;
  /** In a room that shows only named people, the latest of each value they said before their pass checked out. */
  valuesWaiting?: Map<string, unknown>;
  /** What they wrote before it was known that they may talk here (`TALK_WAIT_MS`). */
  linesWaiting?: SaidLine[];
  /** When their pass stops, in seconds. */
  passUntil?: number;
  pose?: RTCDataChannel;
  open: boolean;
  /** When their channel opened, in milliseconds. */
  openedAt?: number;
  lastSeen: number;
  startedAt: number;
  /** Which try at connecting to them this is, since they were last connected: the first, or a later one. */
  attempt: number;
}

/** What may be said of an item in play, and how much of it one member may say. */
const PLAY_WORD = /^(shot|hit|did|st|tint):/;
const PLAY_SAID = { burst: 40, perSecond: 30 } as const;
/** What may be said of the room's jukebox (NSWP-18, "A jukebox"), and how much of it one member may say. */
const JUKE_WORD = /^juke:(here|now|ping|pong):/;
export const JUKE_SAID = { burst: 8, perSecond: 1, longest: 200 } as const;
/** Of those, asking the host's time and its answers: counted apart, so they never take the place of an ask or a start. */
const JUKE_TIME_WORD = /^juke:(ping|pong):/;
export const JUKE_TIME_SAID = { burst: 4, perSecond: 1 } as const;

const DEFAULT_ICE: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
/**
 * The kit's own place to ask for TURN servers (`JoinOptions.iceFrom`): the owner's bitblocks-ice (services/ice/),
 * deployed 2026-11-25. It answers pages of bitportal.network and bitblocks.network only; any other page gets a refusal at once, and its
 * rooms go on with STUN alone, as before. A world with a TURN service of its own names it in `iceFrom`.
 */
export const ICE_FROM: string | null = "https://bitblocks-ice.bitunlock.workers.dev/";
/**
 * A sealed trial on the maker's own machine may say a room asks nowhere for TURN servers, so nothing leaves the page
 * for them: `window.__nswpTrial = { iceFrom: null }`, set before the page's own scripts. Read only on a local address
 * (localhost, a loopback or a private one) or a name under `.test`, which never resolves on the public internet (RFC
 * 6761) and is where most trials serve a world by route; never by a link, and all it can do is turn the lookup off.
 */
function trialAsksNoIce(): boolean {
  if (typeof window === "undefined" || typeof location === "undefined") return false;
  const host = String(location.hostname ?? "").toLowerCase();
  return (window as { __nswpTrial?: { iceFrom?: unknown } }).__nswpTrial?.iceFrom === null && (isLocalHost(host) || host.endsWith(".test"));
}
/** How long a room waits for its TURN servers as it is joined, in milliseconds, before going on with STUN alone. */
const ICE_FROM_WAIT_MS = 3000;

/**
 * Ask `url` for ICE servers: `{ iceServers, ttl }`. Only well-formed STUN and TURN entries are taken; a TURN entry
 * needs its username and credential. Null where nothing usable came back in time.
 */
async function askIce(url: string): Promise<{ servers: RTCIceServer[]; ttl: number } | null> {
  try {
    const res = await fetch(url, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(ICE_FROM_WAIT_MS) });
    if (!res.ok) return null;
    const got = (await res.json()) as { iceServers?: unknown; ttl?: unknown };
    if (!Array.isArray(got.iceServers) || typeof got.ttl !== "number" || !(got.ttl >= 60)) return null;
    const servers: RTCIceServer[] = [];
    for (const s of got.iceServers.slice(0, 8) as { urls?: unknown; username?: unknown; credential?: unknown }[]) {
      const urls = (Array.isArray(s?.urls) ? s.urls : []).filter((u): u is string => typeof u === "string" && u.length < 200 && /^(stun|turns?):[^\s]+$/.test(u)).slice(0, 8);
      if (!urls.length) continue;
      const turn = urls.some((u) => u.startsWith("turn"));
      if (turn && (typeof s.username !== "string" || typeof s.credential !== "string")) continue;
      servers.push(turn ? { urls, username: s.username as string, credential: s.credential as string } : { urls });
    }
    return servers.length ? { servers, ttl: Math.min(got.ttl, 86_400) } : null;
  } catch {
    return null;
  }
}
const HELLO_EVERY_MS = 20_000;
/** How long one "I am recording" keeps the light on. It is repeated every two seconds. */
const RECORDING_HOLD_MS = 6000;
const CONNECT_TIMEOUT_MS = 25_000;
/**
 * A first try at connecting that hasn't opened by now is started again at once, by the one who makes the offer
 * (a fresh offer: new candidates, new paths). Most first tries that will ever open have long opened by now.
 */
const RETRY_AT_MS = 15_000;
/**
 * How long after joining a lobby a visitor may be told it is full, in seconds. Long enough for every member's answer
 * and for two who joined together to be settled; past it, a "full" is ignored, so nobody settled in a lobby can be
 * sent on by anyone. It is also how recent a member's joining must be for a newcomer who joined earlier to take
 * their place.
 */
const FULL_WINDOW_S = 15;
const SILENT_TIMEOUT_MS = 8_000;
/**
 * How long a member has to show a pass in a room that shows only named people. A pass is said as the channel
 * opens and three more times, a second and a half apart, so a member who has one has shown it well before this.
 */
export const NAMED_WAIT_MS = 7_000;
const GATHER_TIMEOUT_MS = 2_500;

const hexToBytes = (hex: string): Uint8Array => {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("not a key");
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
};

/**
 * How a member is drawn (protocol/10-identity.md, "The mark"). A proven
 * member wears their identity key's mark whatever their look says. A look
 * whose seed is a key is a claim to it, and without a pass the claim isn't
 * honoured: the mark is the session key's.
 */
/**
 * How often a new look note is taken from one member, at most, in milliseconds. A note doesn't change during a
 * visit as a rule; a member who sends new ones faster is heard this often and no more.
 */
export const AVATAR_EVERY_MS = 3000;
/** The least time between two changes of one member's face (`face`) that are taken: the rest are dropped. */
const FACE_EVERY_MS = 2000;
/**
 * Proofs taken from one member (the room word `proof`): the newest two are kept (one held, one worn), two new ones are
 * taken at once, as a person arrives holding one paid thing and wearing another, then one every two seconds.
 */
export const PROOFS_SAID = { kept: 2, burst: 2, everyMs: 2000 } as const;
/** A change of a member's size is taken no oftener than this. */
const SIZE_EVERY_MS = 1000;
/**
 * How closed a visitor's hands are is said on a change, no oftener than this (ten times a second), and again this
 * often while either is closed at all, as a channel doesn't retry; both open is said once more, this long after. A
 * receiver takes a change twice as often at most.
 */
export const HANDS_SAID = { everyMs: 100, againMs: 2000 } as const;
/**
 * A change of the hand a member holds things in (`hand`) is taken no oftener than this. A swap is a press, and a word
 * dropped for coming too soon is said again (three times, 700 ms apart), so the last one said is the one drawn.
 */
export const HAND_SAID_MS = 250;

/** The model a look note names, if it is really a look note signed by `author`. */
function modelOf(note: unknown, author: string): LookModel | undefined {
  if (!verifyEvent(note) || note.kind !== AVATAR_KIND || note.pubkey !== author) return undefined;
  return readLookModel(note) ?? undefined;
}
function modelFrom(text: string, author: string): LookModel | undefined {
  try {
    return modelOf(JSON.parse(text), author);
  } catch {
    return undefined;
  }
}

function seenLook(member: Pick<Member, "pubkey" | "identity">, said?: { look: Look; seed: string }): Look {
  const look = said?.look ?? generatedLook(member.pubkey);
  if (member.identity) return { ...look, mark: markFor(member.identity) };
  if (said && claimsKey(said.seed)) return { ...look, mark: markFor(member.pubkey) };
  return look;
}

/** How many passes that fail are checked from one member before they are ignored. */
const PASS_TRIES = 4;

export class RoomSession {
  readonly self: Member;
  /** The room's name. For the default room it changes as a full lobby sends this visitor on: "lobby", "lobby-2", … */
  name: string;
  /** Where its handshake happens (`roomTopic`): changes with the name. */
  topic: string;
  status: RoomStatus = "connecting";

  private readonly key: Uint8Array;
  /** The relays this room's handshake goes through: the world's own, or `ROOM_RELAYS`. */
  readonly relays: string[];
  /** Keys this visitor won't be in a room with: session keys, and the identity keys behind names. */
  private readonly blocked = new Set<string>();
  /** Identity keys the world's owner keeps out. Never the visitor's own: never kept or carried on. */
  private ownerBlocked = new Set<string>();
  /** Session keys let go this visit for the world's rules (the owner's list, or no pass where one is needed): not answered again. */
  private readonly turnedAway = new Set<string>();
  /** Whether this room shows only people whose pass checks out: so where it is by invitation, too. */
  readonly namedOnly: boolean;
  /** Whether guest accounts may be in this room (`JoinOptions.takesGuests`). */
  private readonly takesGuests: boolean;
  private talk: "signed-in" | null = null;
  private readonly devicesOut: DevicesOut | null;
  /** Where the world is by invitation, who may be in its rooms; null where it isn't. */
  private invited: Set<string> | null = null;
  /** In a room that shows only named people: the members shown, by session key, and what arrived for each before. */
  private readonly announced = new Set<string>();
  private readonly waiting = new Map<string, { kind: "audio" | "music" | "video"; stream: MediaStream }[]>();
  private readonly maxMembers: number;
  private iceServers: RTCIceServer[];
  /** Where TURN servers are asked for (`JoinOptions.iceFrom`), or null. */
  private readonly iceFrom: string | null;
  private iceTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly sockets = new Map<string, WebSocket>();
  private readonly peers = new Map<string, Peer>();
  private readonly seen = new Set<string>();
  private readonly listeners: { [K in keyof Events]: Set<Events[K]> } = {
    member: new Set(),
    leave: new Set(),
    pose: new Set(),
    look: new Set(),
    identity: new Set(),
    recording: new Set(),
    holding: new Set(),
    hand: new Set(),
    wearing: new Set(),
    size: new Set(),
    hands: new Set(),
    face: new Set(),
    proofs: new Set(),
    play: new Set(),
    juke: new Set(),
    value: new Set(),
    screen: new Set(),
    video: new Set(),
    tune: new Set(),
    music: new Set(),
    audio: new Set(),
    said: new Set(),
    status: new Set(),
    unreached: new Set(),
  };
  private look: string | null;
  /** The world's origin: the only place a pass shown here may have been made for. */
  private readonly origin: string;
  /** The world's address, which the room's topic is made from. */
  private readonly world: string;
  /** Which lobby this is, where it is the world's default room ("lobby" is 1); null for a room by name. */
  private lobby: number | null = null;
  /** The name its lobbies are counted from: "lobby", or an open room's own name. */
  private base = "lobby";
  /** Whose hello this visitor has heard in this lobby: a "full" is taken only from one of them. */
  private readonly heardHello = new Set<string>();
  /** Who said "full" before their hello was heard: taken if their hello comes while it still may be. */
  private readonly fullBefore = new Set<string>();
  /** When each member's joining hello was signed, in seconds: who joined before whom, for a full lobby. */
  private readonly joinedAtOf = new Map<string, number>();
  /** This visitor's own pass, as it is said to the others, and when it stops. */
  private pass: string | null = null;
  /** The grant behind it, as it is said to the others, where a headset's own key made the pass. */
  private grant: string | null = null;
  /** This visitor's own look note, as it is handed to each member: only where it is their pass's key's. */
  private avatar: string | null = null;
  /** The item this visitor says they are holding, by its coordinate, or "". */
  private held = "";
  /** The hand this visitor holds things in, as said: the right unless they said otherwise. */
  private heldSide: "left" | "right" = "right";
  /** The emoji this visitor shows on their face until they change it, or "". */
  private face = "";
  /** What this visitor wears on their head, as it is said ("wear:…"), or "" for nothing said yet. */
  private worn = "";
  /** The proofs this visitor shows beside paid things held or worn, as said ("proof:…"): two at most. */
  private proofs: readonly string[] = [];
  /** This visitor's size, as it is said ("size:…"), or "" for nothing said yet. */
  private sized = "";
  /** How closed this visitor's hands are: as last said ("hands:…", or "" for nothing yet), as wanted, and when. */
  private handsSaid = "";
  private handsWant = "";
  private handsSaidAt = 0;
  private handsSoon: ReturnType<typeof setTimeout> | undefined;
  private handsAgain: ReturnType<typeof setInterval> | undefined;
  /** The colours this visitor chose for what they hold, as they are said ("tint:…"), or "". */
  private tints = "";
  private passUntil = 0;
  private recordingTimer: ReturnType<typeof setInterval> | undefined;
  /** This visitor's shared screen, while they share one. */
  private screen: MediaStreamTrack | null = null;
  private screenTimer: ReturnType<typeof setInterval> | undefined;
  /** This visitor's music, while they share it. */
  private tune: MediaStreamTrack | null = null;
  private tuneTimer: ReturnType<typeof setInterval> | undefined;
  /** Whose music this visitor is listening to. */
  private readonly heard = new Set<string>();
  private hearTimer: ReturnType<typeof setInterval> | undefined;
  /** Whose screens this visitor is watching. */
  private readonly watched = new Set<string>();
  private watchTimer: ReturnType<typeof setInterval> | undefined;
  private mic: MediaStreamTrack | null = null;
  /** This visitor's own words, counted as everyone's are. */
  private readonly words = createChatGate();
  private timers: ReturnType<typeof setInterval>[] = [];
  private closed = false;
  /** When this visitor joined, in unix seconds, and who has joined since (by a joining hello signed after it). */
  private joinedAt = Math.floor(Date.now() / 1000);
  private readonly newer = new Set<string>();
  /** How many tries at connecting to each member there have been since they were last connected (`Peer.attempt`). */
  private readonly attempts = new Map<string, number>();

  constructor(opts: JoinOptions = {}) {
    const world = opts.world ?? `${location.origin}${location.pathname}`;
    this.origin = new URL(world).origin;
    // Going by name: the session key is the one the pass names. Anything that doesn't check out is a guest.
    let key: Uint8Array = schnorr.utils.randomSecretKey();
    let proven: VerifiedPass | null = null;
    if (opts.identity) {
      try {
        const named = hexToBytes(opts.identity.sessionKey);
        const device = opts.identity.device;
        const checked = verifyRoomPass(opts.identity.pass, { origin: this.origin, session: getPublicKey(named), ...(device ? { device } : {}) });
        const text = JSON.stringify(opts.identity.pass);
        const grant = device ? JSON.stringify(device) : null;
        if (checked.ok && text.length <= PASS_LIMITS.chars && (!grant || grant.length <= DEVICE_LIMITS.chars)) {
          key = named;
          proven = checked.value;
          this.pass = text;
          this.grant = grant;
          this.passUntil = checked.value.expiresAt;
        }
      } catch {
        /* not a usable key: a guest */
      }
    }
    this.key = key;
    const pubkey = getPublicKey(this.key);
    const mine = opts.look ? decodeLook(opts.look) : null;
    this.look = mine?.ok ? opts.look! : null;
    this.self = { pubkey, guest: true, name: guestName(pubkey), color: guestColor(pubkey), look: generatedLook(pubkey), recording: false };
    if (proven) Object.assign(this.self, { guest: false, identity: proven.pubkey, name: proven.name || (proven.guest ? guestName(proven.pubkey) : shortNpub(proven.pubkey)), ...(proven.guest ? { guestAccount: true as const } : {}), ...(proven.picture ? { picture: proven.picture } : {}), ...(proven.banner ? { banner: proven.banner } : {}), ...(proven.about ? { about: proven.about } : {}) });
    this.self.look = seenLook(this.self, mine?.ok ? mine.value : undefined);
    // A model of their own goes only with a name: a guest has no key it could be tied to.
    if (proven && opts.avatar) {
      const text = JSON.stringify(opts.avatar);
      const model = text.length <= LOOK_NOTE_LIMIT ? modelOf(opts.avatar, proven.pubkey) : undefined;
      if (model) {
        this.avatar = text;
        this.self.model = model;
      }
    }
    this.name = (opts.name ?? "lobby").slice(0, ROOM_LIMITS.maxNameChars);
    this.base = this.name;
    this.world = world;
    // The default room fills a lobby at a time, and so does an open room by name: always from the first, so the first
    // fills back up first.
    this.lobby = this.name === "lobby" || (opts.open === true && lobbyName(1, this.name) !== null) ? 1 : null;
    this.topic = roomTopic(world, this.name);
    this.relays = liveRelays(opts.relays, ROOM_RELAYS);
    this.maxMembers = opts.maxMembers ?? ROOM_LIMITS.defaultMaxMembers;
    this.iceServers = opts.iceServers ?? DEFAULT_ICE;
    this.iceFrom = trialAsksNoIce() ? null : opts.iceFrom === undefined ? ICE_FROM : opts.iceFrom;
    for (const k of opts.blocked ?? []) if (/^[0-9a-f]{64}$/.test(k)) this.blocked.add(k);
    for (const k of opts.ownerBlocked ?? []) if (/^[0-9a-f]{64}$/.test(k)) this.ownerBlocked.add(k);
    this.invited = opts.invited ? new Set([...opts.invited].filter((k) => /^[0-9a-f]{64}$/.test(k))) : null;
    this.namedOnly = opts.namedOnly === true || this.invited !== null;
    this.takesGuests = opts.takesGuests !== false;
    this.talk = opts.talk === "signed-in" ? "signed-in" : null;
    this.devicesOut = opts.devicesOut ?? null;
  }

  /** Whether a member may talk here, or, with nobody named, this visitor: everybody, or only someone who is signed in. */
  mayTalk(member: Member = this.self): boolean {
    return this.talk === null || (!!member.identity && !member.guestAccount);
  }

  /** Who may talk here has changed (its owner turned the switch): it holds for everyone here at once. */
  setTalk(rule: "signed-in" | null): void {
    const next = rule === "signed-in" ? "signed-in" : null;
    if (next === this.talk) return;
    this.talk = next;
    for (const peer of this.peers.values()) this.tendTalk(peer);
  }

  /** What a member says, writes and shares, let in or kept out as they may talk now. */
  private tendTalk(peer: Peer): void {
    const may = this.mayTalk(peer.member);
    // Their voice, music and screen come on lines that stay: silent and dark while they may not.
    for (const t of peer.pc.getTransceivers()) if (t.receiver?.track) t.receiver.track.enabled = may;
    this.markSharing(peer);
    this.markTune(peer);
    const lines = peer.linesWaiting ?? [];
    // A guest account is known not to talk. Someone with no pass yet may still show one.
    if (may || peer.member.identity) delete peer.linesWaiting;
    if (!may || !peer.open || (this.namedOnly && !this.announced.has(peer.member.pubkey))) return;
    for (const [name, value] of peer.valuesWaiting ?? []) if (value !== null) this.emit("value", peer.member, name, value);
    delete peer.valuesWaiting;
    for (const line of lines) if (Date.now() - line.at < TALK_WAIT_MS) this.emit("said", peer.member, line);
  }

  /** Who may be in this world's rooms, as its gate last read the owner's allow list. Anyone here not on it is let go at once. */
  setInvited(keys: Iterable<string> | null): void {
    if (keys === null || this.invited === null) return;
    this.invited = new Set([...keys].filter((k) => /^[0-9a-f]{64}$/.test(k)));
    for (const peer of [...this.peers.values()]) if (peer.member.identity && !this.invited.has(peer.member.identity)) this.turnAway(peer.member.pubkey);
  }

  /**
   * The keys the world's owner keeps out, as the world's gate last read them. Anyone here whose pass names one is
   * let go at once: to them, this visitor has left. Nobody is told, and nothing is kept.
   */
  setOwnerBlocked(keys: Iterable<string>): void {
    this.ownerBlocked = new Set([...keys].filter((k) => /^[0-9a-f]{64}$/.test(k)));
    for (const peer of [...this.peers.values()]) if (peer.member.identity && this.ownerBlocked.has(peer.member.identity)) this.turnAway(peer.member.pubkey);
  }

  /** Let someone go for the world's rules, and answer them no more this visit. */
  private turnAway(pubkey: string): void {
    this.turnedAway.add(pubkey);
    try {
      this.publish(buildSignal(this.topic, this.key, pubkey, { t: "bye" }));
    } catch {
      /* the closed connection says it */
    }
    this.drop(pubkey, true);
  }

  /**
   * Stop being in a room with someone. The connection to them is closed and
   * no new one is made, by their session key and, if they came by name, by
   * the key behind the name: so it holds when they come back. It is this
   * visitor's decision alone and nobody else is told; to the blocked person,
   * this visitor has left. Returns what was blocked, or null if they aren't
   * here.
   */
  block(pubkey: string): { session: string; identity?: string; name: string } | null {
    const peer = this.peers.get(pubkey);
    if (!peer) return null;
    const { identity, name } = peer.member;
    this.blocked.add(pubkey);
    if (identity) this.blocked.add(identity);
    try {
      this.publish(buildSignal(this.topic, this.key, pubkey, { t: "bye" }));
    } catch {
      /* they find out when the connection closes */
    }
    this.drop(pubkey, true);
    return { session: pubkey, ...(identity ? { identity } : {}), name };
  }

  /** Let someone back: they are connected to again the next time either side announces itself. */
  unblock(key: string): void {
    this.blocked.delete(key);
  }

  isBlocked(key: string): boolean {
    return this.blocked.has(key);
  }

  on<K extends keyof Events>(event: K, fn: Events[K]): () => void {
    this.listeners[event].add(fn);
    return () => this.listeners[event].delete(fn);
  }

  private emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>): void {
    // In a room that shows only named people, nothing of a member is passed on until their pass has checked out:
    // not that they are here, not how they look or where they stand, not a word. The lines their sound and pictures
    // come on are kept until then; everything else is let go.
    const about = args[0] as Member | undefined;
    if (this.namedOnly && about && typeof about === "object" && about !== this.self && !this.announced.has(about.pubkey)) {
      if (event === "audio" || event === "music" || event === "video") {
        const kept = this.waiting.get(about.pubkey) ?? [];
        this.waiting.set(about.pubkey, [...kept.filter((w) => w.kind !== event), { kind: event as "audio" | "music" | "video", stream: args[1] as MediaStream }]);
      }
      return;
    }
    for (const fn of this.listeners[event]) {
      try {
        (fn as (...a: Parameters<Events[K]>) => void)(...args);
      } catch (err) {
        console.error("nswp-sdk room listener failed", err);
      }
    }
  }

  get members(): Member[] {
    return [...this.peers.values()].filter((p) => p.open && (!this.namedOnly || this.announced.has(p.member.pubkey))).map((p) => p.member);
  }

  /** How many relays are currently connected. */
  get relayCount(): number {
    return [...this.sockets.values()].filter((s) => s.readyState === WebSocket.OPEN).length;
  }

  start(): void {
    this.joinedAt = Math.floor(Date.now() / 1000);
    for (const url of this.relays) this.connectRelay(url);
    this.timers.push(
      setInterval(() => this.announce(), HELLO_EVERY_MS),
      setInterval(() => this.sweep(), 2000),
    );
    addEventListener("pagehide", this.onPageHide);
    setTimeout(() => {
      if (!this.closed && this.relayCount === 0) this.setStatus("no-relays");
    }, 8000);
  }

  private onPageHide = () => this.leave();

  private setStatus(s: RoomStatus): void {
    if (this.status === s) return;
    this.status = s;
    noteWorld("room", { state: s, people: this.peers.size, ms: Date.now() - this.joinedAt * 1000 });
    this.emit("status", s);
  }

  private connectRelay(url: string): void {
    if (this.closed) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      return;
    }
    this.sockets.set(url, ws);
    ws.onopen = () => {
      ws.send(JSON.stringify(["REQ", "room", { kinds: [ROOM_SIGNAL_KIND], "#x": [this.topic], since: Math.floor(Date.now() / 1000) - 5 }]));
      // The joining hello says it is one (`first`), while it is still the joining: a relay reached late, or again,
      // is not someone joining anew.
      ws.send(JSON.stringify(["EVENT", buildHello(this.topic, this.key, undefined, { first: Math.floor(Date.now() / 1000) - this.joinedAt < 15 })]));
      this.setStatus("open");
    };
    ws.onmessage = (msg) => {
      let data: unknown;
      try {
        data = JSON.parse(String(msg.data));
      } catch {
        return;
      }
      if (Array.isArray(data) && data[0] === "EVENT" && data[1] === "room") void this.onEvent(data[2]);
    };
    ws.onclose = () => {
      if (this.sockets.get(url) === ws) this.sockets.delete(url);
      if (!this.closed) setTimeout(() => this.connectRelay(url), 5000);
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  private publish(event: NostrEvent): void {
    const frame = JSON.stringify(["EVENT", event]);
    for (const ws of this.sockets.values()) if (ws.readyState === WebSocket.OPEN) ws.send(frame);
  }

  private announce(): void {
    if (!this.closed && this.peers.size < this.maxMembers - 1) this.publish(buildHello(this.topic, this.key));
  }

  private async onEvent(raw: unknown): Promise<void> {
    const id = (raw as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || this.seen.has(id)) return;
    this.seen.add(id);
    if (this.seen.size > 2000) this.seen.clear();
    const opened = openSignal(raw, this.key, this.topic);
    if (!opened || this.closed) return;
    const { from, message } = opened;
    // Someone this visitor blocked is not answered, whatever they send; nor anyone let go for the world's rules.
    if (this.blocked.has(from) || this.turnedAway.has(from)) return;
    const existing = this.peers.get(from);
    try {
      switch (message.t) {
        case "hello":
        case "welcome": {
          if (message.t === "hello") {
            if (this.heardHello.size > 500) this.heardHello.clear();
            this.heardHello.add(from);
            if (this.fullBefore.has(from) && this.mayMoveOn()) return this.moveOn(this.lobby! + 1);
          }
          if (existing) return;
          const at = (raw as { created_at?: unknown }).created_at;
          if (message.t === "hello" && message.first === true && typeof at === "number") {
            if (this.joinedAtOf.size > 500) this.joinedAtOf.clear();
            this.joinedAtOf.set(from, at);
          }
          if (this.peers.size >= this.maxMembers - 1) {
            // Full for us. Someone joining is told so, by one member only, so they go on to the next lobby at once.
            if (message.t === "hello" && message.first === true && typeof at === "number" && this.answersForFull()) this.tellFull(from, at);
            if (this.peers.size >= this.maxMembers - 1) return;
          }
          // Someone's joining hello (`first`), signed after this visitor joined: they arrived after them. Those already
          // here answer this visitor's own hello instead, and their hello every 20 seconds isn't marked. Two who
          // joined in the same second are told apart by their session keys, so exactly one is the later.
          if (message.t === "hello" && message.first === true && typeof at === "number" && (at > this.joinedAt || (at === this.joinedAt && from > this.self.pubkey))) this.newer.add(from);
          if (shouldInitiate(this.self.pubkey, from)) await this.offerTo(from);
          else if (message.t === "hello") this.publish(buildSignal(this.topic, this.key, from, { t: "welcome" }));
          return;
        }
        case "offer": {
          if (existing?.open) return;
          if (shouldInitiate(this.self.pubkey, from)) return; // they aren't the initiator for this pair
          if (!existing && this.peers.size >= this.maxMembers - 1) return;
          if (existing) this.drop(from, false);
          await this.answerTo(from, message.sdp);
          return;
        }
        case "answer": {
          if (!existing || existing.pc.signalingState !== "have-local-offer") return;
          await existing.pc.setRemoteDescription({ type: "answer", sdp: message.sdp });
          return;
        }
        case "bye":
          this.attempts.delete(from);
          this.drop(from, true);
          return;
        case "full":
          // The lobby is full: on to the next, where there is one, while this visitor has only just joined it, and only
          // from someone heard here. A room by name is one room, and stays as it is.
          if (!this.mayMoveOn()) return;
          if (this.heardHello.has(from)) {
            noteWorld("room", { state: "full", people: this.peers.size });
            return this.moveOn(this.lobby! + 1);
          }
          if (this.fullBefore.size < 50) this.fullBefore.add(from);
          return;
      }
    } catch (err) {
      console.warn("nswp-sdk room handshake failed", err);
      this.drop(from, false);
    }
  }

  private createPeer(pubkey: string): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer: Peer = {
      member: { pubkey, guest: true, name: guestName(pubkey), color: guestColor(pubkey), look: generatedLook(pubkey), recording: false, ...(this.newer.has(pubkey) ? { joinedAfterYou: true } : {}) },
      pc,
      refused: 0,
      words: createChatGate(),
      plays: createRate(PLAY_SAID.burst, PLAY_SAID.perSecond),
      jukes: createRate(JUKE_SAID.burst, JUKE_SAID.perSecond),
      jukeTimes: createRate(JUKE_TIME_SAID.burst, JUKE_TIME_SAID.perSecond),
      open: false,
      lastSeen: Date.now(),
      startedAt: Date.now(),
      attempt: (this.attempts.get(pubkey) ?? 0) + 1,
    };
    if (this.attempts.size > 500) this.attempts.clear();
    this.attempts.set(pubkey, peer.attempt);
    this.peers.set(pubkey, peer);
    pc.ontrack = (e) => {
      e.track.enabled = this.mayTalk(peer.member);
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      // Three lines to each member: their voice, their screen, and their music. The last two are there from the
      // start and stay empty until they share and this visitor asks. Voice is the first sound line, music the second.
      if (e.track.kind === "video") this.emit("video", peer.member, stream);
      else this.emit(e.transceiver && e.transceiver === this.musicTransceiver(pc) ? "music" : "audio", peer.member, stream);
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(pubkey) !== peer) return;
      if (pc.connectionState === "failed" && !peer.open) this.notOpened(pubkey, peer);
      else if (pc.connectionState === "failed" || pc.connectionState === "closed") this.drop(pubkey, peer.open);
    };
    return peer;
  }

  private wirePoseChannel(peer: Peer, ch: RTCDataChannel): void {
    ch.binaryType = "arraybuffer";
    peer.pose = ch;
    ch.onopen = () => {
      if (peer.open || this.peers.get(peer.member.pubkey) !== peer) return;
      peer.open = true;
      peer.lastSeen = Date.now();
      peer.openedAt = Date.now();
      this.attempts.delete(peer.member.pubkey);
      this.emit("member", peer.member);
      this.introduce(ch);
    };
    ch.onmessage = (e) => {
      if (e.data === "scr:1" || e.data === "scr:0") {
        // Said again every couple of seconds while it is true, as recording is, on a channel that may lose words.
        peer.sharingUntil = e.data === "scr:1" ? Date.now() + RECORDING_HOLD_MS : 0;
        this.markSharing(peer);
        return;
      }
      if (e.data === "mus:1" || e.data === "mus:0") {
        peer.tuneUntil = e.data === "mus:1" ? Date.now() + RECORDING_HOLD_MS : 0;
        this.markTune(peer);
        return;
      }
      if (e.data === "hear:1" || e.data === "hear:0") {
        peer.hearingUntil = e.data === "hear:1" ? Date.now() + RECORDING_HOLD_MS : 0;
        void this.feedTune(peer);
        return;
      }
      if (e.data === "watch:1" || e.data === "watch:0") {
        peer.watchingUntil = e.data === "watch:1" ? Date.now() + RECORDING_HOLD_MS : 0;
        void this.feed(peer);
        return;
      }
      if (e.data === "rec:1" || e.data === "rec:0") {
        // "I am recording" is said again every couple of seconds while it is true, so a lost message can't leave the light stuck either way.
        peer.recordingUntil = e.data === "rec:1" ? Date.now() + RECORDING_HOLD_MS : 0;
        this.markRecording(peer);
        return;
      }
      if (typeof e.data === "string") {
        if (e.data.startsWith("avatar:")) {
          // Their look note, kept as it came: it counts only once their pass names the key that signed it.
          // The same note said again costs nothing. A new one is taken no oftener than every few seconds from each
          // member, so nobody can have everyone here check signatures as fast as they can send.
          const text = e.data.slice(7);
          const now = Date.now();
          if (text.length <= LOOK_NOTE_LIMIT && text !== peer.avatar && now - (peer.avatarAt ?? -AVATAR_EVERY_MS) >= AVATAR_EVERY_MS) {
            peer.avatar = text;
            peer.avatarAt = now;
            this.redraw(peer);
          }
        } else if (e.data.startsWith("look:")) {
          // How this member looks. Nothing after it is plain again (their client said so after they had joined);
          // anything unreadable is ignored.
          if (e.data === "look:") {
            if (peer.said) {
              delete peer.said;
              this.redraw(peer);
            }
          } else {
            const said = decodeLook(e.data.slice(5));
            if (said.ok) {
              peer.said = said.value;
              this.redraw(peer);
            }
          }
        } else if (e.data.startsWith("id:")) this.checkPass(peer, e.data.slice(3));
        else if (e.data.startsWith("device:")) this.takeGrant(peer, e.data.slice(7));
        else if (e.data.startsWith("face:")) {
          // The emoji they show on their face until they change it: one, or "" for none. The same said again costs
          // nothing; a change is taken no oftener than every two seconds from each member.
          const emoji = emojiOnly(e.data.slice(5))?.[0] ?? "";
          const now = Date.now();
          if ((peer.member.face ?? "") !== emoji && now - (peer.faceAt ?? -FACE_EVERY_MS) >= FACE_EVERY_MS) {
            peer.faceAt = now;
            if (emoji) peer.member.face = emoji;
            else delete peer.member.face;
            this.emit("face", peer.member, emoji);
          }
        } else if (e.data.startsWith("size:")) {
          // Their size: anything unreadable is ignored, "size:" alone is none. A change at most once a second.
          const said = parseSize(e.data);
          const now = Date.now();
          const was = peer.member.size;
          const same = said === "" ? !was : !!said && !!was && said.eye === was.eye && said.reach === was.reach && said.sitting === was.sitting;
          if (said !== null && !same && now - (peer.sizeAt ?? -SIZE_EVERY_MS) >= SIZE_EVERY_MS) {
            peer.sizeAt = now;
            if (said) peer.member.size = said;
            else delete peer.member.size;
            this.emit("size", peer.member, said || null);
          }
        } else if (e.data.startsWith("hands:")) {
          // How closed their hands are: anything unreadable is ignored; a change taken twice as often as one is said.
          const said = parseHands(e.data);
          const now = Date.now();
          const was = buildHands(peer.member.hands ?? null);
          if (said && e.data !== was && now - (peer.handsAt ?? -HANDS_SAID.everyMs) >= HANDS_SAID.everyMs / 2) {
            peer.handsAt = now;
            if (handsClosedAny(said)) peer.member.hands = said;
            else delete peer.member.hands;
            this.emit("hands", peer.member, said);
          }
        } else if (e.data.startsWith("wear:")) {
          // The hat on their head and its colours: anything unreadable is ignored, "wear:" alone is none.
          const worn = parseWear(e.data);
          const was = peer.member.wearing;
          if (worn && (worn.item !== (was?.item ?? "") || buildTints(worn.tints) !== buildTints(was?.tints ?? {}))) {
            if (worn.item) peer.member.wearing = worn;
            else delete peer.member.wearing;
            this.emit("wearing", peer.member, worn);
          }
        } else if (e.data.startsWith("proof:")) {
          // A proof beside a paid thing: only its form is read here, and nothing is checked or drawn by it. The newest
          // two are kept; the same one again costs a comparison; a new one is taken two at once, then one each 2 s.
          const word = e.data.slice(6);
          const had = peer.member.proofs ?? [];
          if (!had.includes(word) && parseProofWord(word)) {
            const now = Date.now();
            const gate = (peer.proofsLeft ??= { left: PROOFS_SAID.burst, at: now });
            const steps = Math.floor((now - gate.at) / PROOFS_SAID.everyMs);
            gate.left = Math.min(PROOFS_SAID.burst, gate.left + steps);
            // Time not yet worth a whole proof is kept; a full gate starts counting afresh.
            gate.at = gate.left === PROOFS_SAID.burst ? now : gate.at + steps * PROOFS_SAID.everyMs;
            if (gate.left > 0) {
              gate.left--;
              peer.member.proofs = [word, ...had].slice(0, PROOFS_SAID.kept);
              this.emit("proofs", peer.member, peer.member.proofs);
            }
          }
        } else if (e.data === "hand:left" || e.data === "hand:right") {
          // The hand they hold things in: only these two, and a change no oftener than `HAND_SAID_MS`.
          const side = e.data === "hand:left" ? "left" : "right";
          const now = Date.now();
          if ((peer.member.heldSide ?? "right") !== side && now - (peer.handAt ?? -HAND_SAID_MS) >= HAND_SAID_MS) {
            peer.handAt = now;
            if (side === "left") peer.member.heldSide = "left";
            else delete peer.member.heldSide;
            this.emit("hand", peer.member, side);
          }
        } else if (e.data.startsWith("hold:")) {
          // What they hold, by its coordinate: anything that isn't an item's coordinate is "nothing". So is an
          // unsigned item tried on someone's own machine (`TRYING_MAKER`): only its builder ever sees it, and a
          // coordinate of that maker from anyone else would draw this page's own tried item on them.
          const named = itemCoordinate(e.data.slice(5));
          const item = isTryingItem(named) ? "" : named;
          if ((peer.member.holding ?? "") !== item) {
            if (item) peer.member.holding = item;
            else delete peer.member.holding;
            this.emit("holding", peer.member, item);
          }
        }
        else if (PLAY_WORD.test(e.data)) {
          // Something of an item in play. Passed on as it was said: whoever draws the room reads it, and reads it
          // strictly. No more than so many from one member, whatever their client does.
          if (peer.plays.take(Date.now())) this.emit("play", peer.member, e.data);
        }
        else if (JUKE_WORD.test(e.data)) {
          // Of the room's jukebox: an ask, or what plays. Read strictly by whoever runs one; a few from each member.
          if (e.data.length <= JUKE_SAID.longest && (JUKE_TIME_WORD.test(e.data) ? peer.jukeTimes : peer.jukes).take(Date.now())) this.emit("juke", peer.member, e.data);
        }
        else if (e.data.startsWith("val:")) {
          // A value of the world's own: only a newer one than theirs before, a few names each, and about one a second.
          const got = readValueWord(e.data);
          if (got) {
            const values = (peer.values ??= new Map());
            let had = values.get(got.name);
            if (!had && values.size < VALUE_NAMES_PER_MEMBER) values.set(got.name, (had = { seq: -1, gate: createRate(VALUE_SAID.burst, VALUE_SAID.perSecond) }));
            if (had && got.seq > had.seq && had.gate.take(Date.now())) {
              had.seq = got.seq;
              // Not shown yet: kept, the latest only, and told once their pass checks out (said once, it isn't again).
              // The same for someone who may not talk here; that they hold it no more is always told.
              if ((this.namedOnly && !this.announced.has(peer.member.pubkey)) || (got.value !== null && !this.mayTalk(peer.member))) (peer.valuesWaiting ??= new Map()).set(got.name, got.value);
              else {
                peer.valuesWaiting?.delete(got.name);
                this.emit("value", peer.member, got.name, got.value);
              }
            }
          }
        }
        else if (e.data.startsWith("say:")) {
          // A few words to the room. Each is sent several times; the first is taken, and no more than a few in a while.
          const line = parseSay(e.data);
          const now = Date.now();
          if (!line || !peer.words.take(line.id, now)) return;
          if (this.mayTalk(peer.member)) this.emit("said", peer.member, { ...line, at: now });
          // Their pass may be a moment behind their first words. A guest account's words aren't kept: they may not talk.
          else if (!peer.member.identity) peer.linesWaiting = [...(peer.linesWaiting ?? []), { ...line, at: now }].slice(-TALK_WAITING);
        }
        // Anything else is a message from a newer client, and is not for us.
        return;
      }
      if (!(e.data instanceof ArrayBuffer)) return;
      const pose = unpackPose(e.data);
      if (!pose) return;
      peer.lastSeen = Date.now();
      this.emit("pose", peer.member, pose);
    };
    ch.onclose = () => {
      // An old connection closing must not remove a newer one to the same member.
      if (this.peers.get(peer.member.pubkey) === peer) this.drop(peer.member.pubkey, peer.open);
    };
  }

  /** Draw a member again if what is known about them changes how they look. */
  private redraw(peer: Peer): void {
    const look = seenLook(peer.member, peer.said);
    let model: LookModel | undefined;
    if (peer.member.identity && peer.avatar) {
      // Checked once for this note and this key, and kept: a redraw for any other reason checks no signature.
      if (peer.avatarRead?.text !== peer.avatar || peer.avatarRead.author !== peer.member.identity) peer.avatarRead = { text: peer.avatar, author: peer.member.identity, model: modelFrom(peer.avatar, peer.member.identity) };
      model = peer.avatarRead.model;
    }
    if (JSON.stringify(look) === JSON.stringify(peer.member.look) && JSON.stringify(model) === JSON.stringify(peer.member.model)) return;
    peer.member.look = look;
    if (model) peer.member.model = model;
    else delete peer.member.model;
    this.emit("look", peer.member, look);
  }

  /**
   * A member has shown a pass. It counts only if it checks out for this site
   * and names the session key they are speaking with, which they have already
   * proved they hold: the handshake was signed with it.
   */
  private checkPass(peer: Peer, text: string): void {
    if (text === peer.shown || text.length > PASS_LIMITS.chars || peer.refused >= PASS_TRIES) return;
    peer.shown = text;
    let event: unknown;
    try {
      event = JSON.parse(text);
    } catch {
      peer.refused++;
      return;
    }
    // A pass a headset's own key made is the identity's with the grant they said before it, and a stranger's without.
    // And with what is known of the devices that identity signed out.
    const out = peer.grant ? this.devicesOut?.known(peer.grant.pubkey) : undefined;
    const checked = verifyRoomPass(event, { origin: this.origin, session: peer.member.pubkey, ...(peer.grant ? { device: peer.grant } : {}), ...(out ? { devicesOut: out } : {}) });
    if (!checked.ok) {
      peer.refused++;
      return;
    }
    // Who someone is comes out only once they are connected and show a pass, which they do at once. If this
    // visitor blocked that person before, the connection ends here, a moment after it began.
    if (this.blocked.has(checked.value.pubkey)) {
      this.blocked.add(peer.member.pubkey);
      try {
        this.publish(buildSignal(this.topic, this.key, peer.member.pubkey, { t: "bye" }));
      } catch {
        /* the closed connection says it */
      }
      this.drop(peer.member.pubkey, true);
      return;
    }
    // Someone the world's owner keeps out, or hasn't invited where it is by invitation: let go the moment who they are is known.
    // Not invited, with no grant said yet: the grant may still be on its way on a channel that keeps no order, so
    // they stay unshown, and the wait for a name (`NAMED_WAIT_MS`) lets them go if none comes.
    if (this.invited && !this.invited.has(checked.value.pubkey) && !peer.grant && !this.ownerBlocked.has(checked.value.pubkey)) return;
    if (this.ownerBlocked.has(checked.value.pubkey) || (this.invited && !this.invited.has(checked.value.pubkey))) return this.turnAway(peer.member.pubkey);
    // A guest account, where the world takes none: let go the same way.
    if (checked.value.guest && !this.takesGuests) return this.turnAway(peer.member.pubkey);
    peer.passUntil = checked.value.expiresAt;
    Object.assign(peer.member, { guest: false, identity: checked.value.pubkey, name: checked.value.name || (checked.value.guest ? guestName(checked.value.pubkey) : shortNpub(checked.value.pubkey)) });
    if (checked.value.device) peer.member.device = checked.value.device;
    else delete peer.member.device;
    if (checked.value.device && peer.grant) this.askDevicesOut(peer, peer.grant);
    if (checked.value.guest) peer.member.guestAccount = true;
    else delete peer.member.guestAccount;
    // In a room that shows only named people, they are shown from now: that they are here, then what was kept.
    if (this.namedOnly && !this.announced.has(peer.member.pubkey)) {
      this.announced.add(peer.member.pubkey);
      if (peer.open) this.emit("member", peer.member);
      for (const w of this.waiting.get(peer.member.pubkey) ?? []) this.emit(w.kind, peer.member, w.stream);
      this.waiting.delete(peer.member.pubkey);
    }
    if (checked.value.picture) peer.member.picture = checked.value.picture;
    else delete peer.member.picture;
    if (checked.value.banner) peer.member.banner = checked.value.banner;
    else delete peer.member.banner;
    if (checked.value.about) peer.member.about = checked.value.about;
    else delete peer.member.about;
    this.emit("identity", peer.member);
    this.redraw(peer);
    // What waited for their name, and for whether they may talk here.
    this.tendTalk(peer);
  }

  /** A pass that has run out leaves a guest behind. */
  private expire(now: number): void {
    for (const peer of [...this.peers.values()]) {
      if (!peer.passUntil || now < peer.passUntil) continue;
      // In a room that shows only named people, someone whose pass has run out is let go.
      if (this.namedOnly) {
        this.turnAway(peer.member.pubkey);
        continue;
      }
      delete peer.passUntil;
      delete peer.shown;
      delete peer.member.identity;
      delete peer.member.picture;
      delete peer.member.banner;
      delete peer.member.about;
      delete peer.member.guestAccount;
      delete peer.member.device;
      Object.assign(peer.member, { guest: true, name: guestName(peer.member.pubkey) });
      this.emit("identity", peer.member);
      this.redraw(peer);
      this.tendTalk(peer);
    }
    if (this.pass && now >= this.passUntil) {
      this.pass = null;
      delete this.self.identity;
      delete this.self.picture;
      delete this.self.banner;
      delete this.self.about;
      delete this.self.model;
      delete this.self.guestAccount;
      this.avatar = null;
      Object.assign(this.self, { guest: true, name: guestName(this.self.pubkey) });
      const mine = this.look ? decodeLook(this.look) : null;
      this.self.look = seenLook(this.self, mine?.ok ? mine.value : undefined);
      this.emit("identity", this.self);
    }
  }

  /**
   * Ask for the list of devices this member's identity signed out, at most once a day (`DevicesOut.ask`). Where it
   * names their device from after its grant was made, their pass no longer counts: they are let go in a room that
   * shows only named people, and a guest anywhere else, and their pass isn't read again this visit.
   */
  private askDevicesOut(peer: Peer, grant: NostrEvent): void {
    const reader = this.devicesOut;
    if (!reader) return;
    void reader.ask(grant.pubkey).then((out) => {
      const device = peer.member.device;
      if (this.closed || !out || !device || this.peers.get(peer.member.pubkey) !== peer || peer.grant !== grant) return;
      const before = out.get(device);
      if (before === undefined || grant.created_at >= before) return;
      peer.refused = PASS_TRIES;
      if (this.namedOnly) return this.turnAway(peer.member.pubkey);
      delete peer.passUntil;
      delete peer.member.identity;
      delete peer.member.picture;
      delete peer.member.banner;
      delete peer.member.about;
      delete peer.member.guestAccount;
      delete peer.member.device;
      delete peer.member.model;
      Object.assign(peer.member, { guest: true, name: guestName(peer.member.pubkey) });
      this.emit("identity", peer.member);
      this.redraw(peer);
      this.tendTalk(peer);
    });
  }

  /**
   * A member has said the grant behind their pass (`device:`, NSWP-06): kept to check their pass with. A new one
   * has the pass they showed checked again with it, the next time they say it. Only the pass says who they are.
   */
  private takeGrant(peer: Peer, text: string): void {
    if (text === peer.grantText || text.length > DEVICE_LIMITS.chars || peer.refused >= PASS_TRIES) return;
    peer.grantText = text;
    let event: unknown;
    try {
      event = JSON.parse(text);
    } catch {
      peer.refused++;
      return;
    }
    if (!hasEventShape(event) || event.kind !== DEVICE_GRANT_KIND) {
      peer.refused++;
      return;
    }
    peer.grant = event;
    // The pass they showed before the grant came was read without it: it is read again.
    const shown = peer.shown;
    peer.shown = undefined;
    if (shown) this.checkPass(peer, shown);
  }

  /**
   * Tell one member how you look and, if you came by name, who you are. The
   * channel drops what it can't deliver at once, so each is said a few times
   * over the first seconds.
   */
  private introduce(ch: RTCDataChannel): void {
    if (!this.look && !this.pass && !this.held && this.heldSide === "right" && !this.face && !this.worn && !this.sized && !this.handsSaid && !this.proofs.length) return;
    const avatar = this.pass ? this.avatar : null;
    let left = 4;
    const say = () => {
      if (this.closed || ch.readyState !== "open") return;
      try {
        if (this.look) ch.send(`look:${this.look}`);
        // The grant behind a pass a headset's own key made goes first: the pass is checked with it.
        if (this.pass && this.grant) ch.send(`device:${this.grant}`);
        if (this.pass) ch.send(`id:${this.pass}`);
        if (avatar) ch.send(`avatar:${avatar}`);
        if (this.held) ch.send(`hold:${this.held}`);
        // And the hand it is in, where that isn't the right, which is what nothing said means.
        if (this.heldSide === "left") ch.send("hand:left");
        // And the colours they chose for it, which go with it.
        if (this.held && this.tints) ch.send(this.tints);
        // The emoji on their face, with their look, so someone who comes in later sees it.
        if (this.face) ch.send(`face:${this.face}`);
        // The hat on their head, with its colours.
        if (this.worn && this.worn !== "wear:") ch.send(this.worn);
        // The proofs beside a paid thing held or worn: after the thing, so they are read beside it.
        for (const proof of this.proofs) ch.send(`proof:${proof}`);
        // Their size, so their figure is their size from the first moment.
        if (this.sized && this.sized !== "size:") ch.send(this.sized);
        // And their hands, where either is closed.
        if (this.handsSaid && this.handsSaid !== "hands:0000") ch.send(this.handsSaid);
      } catch {
        /* the channel closed under us */
      }
      if (--left > 0) setTimeout(say, 1500);
    };
    say();
  }

  private async gathered(pc: RTCPeerConnection): Promise<string> {
    if (pc.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, GATHER_TIMEOUT_MS);
        pc.addEventListener("icegatheringstatechange", () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    }
    return pc.localDescription!.sdp;
  }

  private audioTransceiver(pc: RTCPeerConnection): RTCRtpTransceiver | undefined {
    return pc.getTransceivers().find((t) => t.receiver.track.kind === "audio");
  }

  /** The second sound line: music. Voice is the first. */
  private musicTransceiver(pc: RTCPeerConnection): RTCRtpTransceiver | undefined {
    return pc.getTransceivers().filter((t) => t.receiver.track.kind === "audio")[1];
  }

  private videoTransceiver(pc: RTCPeerConnection): RTCRtpTransceiver | undefined {
    return pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
  }

  private async offerTo(pubkey: string): Promise<void> {
    const peer = this.createPeer(pubkey);
    // The audio line is negotiated up front, so turning the microphone on
    // later is just a track swap with no second handshake.
    const audio = peer.pc.addTransceiver("audio", { direction: "sendrecv" });
    if (this.mic) await audio.sender.replaceTrack(this.mic);
    // And a line for a screen, agreed now and left empty, so sharing later needs no second handshake either.
    peer.pc.addTransceiver("video", { direction: "sendrecv" });
    // And one for music shared with people nearby, the same way.
    peer.pc.addTransceiver("audio", { direction: "sendrecv" });
    this.wirePoseChannel(peer, peer.pc.createDataChannel("pose", { ordered: false, maxRetransmits: 0 }));
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    const sdp = await this.gathered(peer.pc);
    if (this.peers.get(pubkey) === peer) this.publish(buildSignal(this.topic, this.key, pubkey, { t: "offer", sdp }));
  }

  private async answerTo(pubkey: string, sdp: string): Promise<void> {
    const peer = this.createPeer(pubkey);
    peer.pc.ondatachannel = (e) => {
      if (e.channel.label === "pose") this.wirePoseChannel(peer, e.channel);
    };
    await peer.pc.setRemoteDescription({ type: "offer", sdp });
    const audio = this.audioTransceiver(peer.pc);
    if (audio) {
      audio.direction = "sendrecv";
      if (this.mic) await audio.sender.replaceTrack(this.mic);
    }
    const video = this.videoTransceiver(peer.pc);
    if (video) video.direction = "sendrecv";
    const music = this.musicTransceiver(peer.pc);
    if (music) music.direction = "sendrecv";
    await peer.pc.setLocalDescription(await peer.pc.createAnswer());
    const answer = await this.gathered(peer.pc);
    if (this.peers.get(pubkey) === peer) this.publish(buildSignal(this.topic, this.key, pubkey, { t: "answer", sdp: answer }));
  }

  private markRecording(peer: Peer): void {
    const on = (peer.recordingUntil ?? 0) > Date.now();
    if (on === peer.member.recording) return;
    peer.member.recording = on;
    this.emit("recording", peer.member, on);
  }

  private markSharing(peer: Peer): void {
    const on = (peer.sharingUntil ?? 0) > Date.now() && this.mayTalk(peer.member);
    if (on === !!peer.member.sharing) return;
    peer.member.sharing = on;
    if (!on) this.watched.delete(peer.member.pubkey);
    this.emit("screen", peer.member, on);
  }

  /** Send this visitor's screen to a member who is watching it, and stop when they aren't or there is none. */
  private async feed(peer: Peer): Promise<void> {
    const wants = !!this.screen && (peer.watchingUntil ?? 0) > Date.now();
    if (wants === !!peer.fed) return;
    peer.fed = wants;
    try {
      const sender = this.videoTransceiver(peer.pc)?.sender;
      await sender?.replaceTrack(wants ? this.screen : null);
      if (wants && sender) {
        // A screen is mostly words: keep them sharp, and let the rate drop instead.
        const params = sender.getParameters();
        params.degradationPreference = "maintain-resolution";
        for (const e of params.encodings ?? []) e.maxBitrate = 2_500_000;
        await sender.setParameters(params).catch(() => {});
      }
    } catch {
      /* that connection is closing */
    }
  }

  private markTune(peer: Peer): void {
    const on = (peer.tuneUntil ?? 0) > Date.now() && this.mayTalk(peer.member);
    if (on === !!peer.member.music) return;
    peer.member.music = on;
    if (!on) this.heard.delete(peer.member.pubkey);
    this.emit("tune", peer.member, on);
  }

  /** Send this visitor's music to a member who is listening to it, and stop when they aren't or there is none. */
  private async feedTune(peer: Peer): Promise<void> {
    const wants = !!this.tune && (peer.hearingUntil ?? 0) > Date.now();
    if (wants === !!peer.tuned) return;
    peer.tuned = wants;
    try {
      await this.musicTransceiver(peer.pc)?.sender.replaceTrack(wants ? this.tune : null);
    } catch {
      /* that connection is closing */
    }
  }

  /**
   * Offer music to the room, or stop. Like a screen, offering sends nothing
   * by itself: it goes only to members who ask to hear it, and they ask only
   * while they are near and have said they want to hear shared music at all.
   */
  async setMusic(track: MediaStreamTrack | null): Promise<void> {
    this.tune = track;
    this.self.music = !!track;
    clearInterval(this.tuneTimer);
    const say = () => this.tellAll(this.tune ? "mus:1" : "mus:0");
    say();
    if (track) this.tuneTimer = setInterval(say, 2000);
    else setTimeout(say, 400);
    await Promise.all(
      [...this.peers.values()].map(async (peer) => {
        peer.tuned = false;
        await this.feedTune(peer).catch(() => {});
        if (!track) await this.musicTransceiver(peer.pc)?.sender.replaceTrack(null).catch(() => {});
      }),
    );
  }

  /** How many members this visitor's music is going to now. */
  get musicListeners(): number {
    return this.tune ? [...this.peers.values()].filter((p) => p.open && p.tuned).length : 0;
  }

  /** Ask to be sent a member's music, or to stop being sent it. Asked again every couple of seconds while listening. */
  listen(pubkey: string, on: boolean): void {
    if (on === this.heard.has(pubkey)) return;
    if (on) this.heard.add(pubkey);
    else this.heard.delete(pubkey);
    const peer = this.peers.get(pubkey);
    if (peer?.open && peer.pose?.readyState === "open") {
      try {
        peer.pose.send(on ? "hear:1" : "hear:0");
      } catch {
        /* that connection is closing */
      }
    }
    clearInterval(this.hearTimer);
    if (this.heard.size) this.hearTimer = setInterval(() => this.tellAll("hear:1", (p) => this.heard.has(p.member.pubkey)), 2000);
  }

  isListening(pubkey: string): boolean {
    return this.heard.has(pubkey);
  }

  private tellAll(word: string, to?: (peer: Peer) => boolean): void {
    for (const peer of this.peers.values()) {
      if (!peer.open || peer.pose?.readyState !== "open" || (to && !to(peer))) continue;
      try {
        peer.pose.send(word);
      } catch {
        /* that connection is closing */
      }
    }
  }

  /**
   * Offer a screen to the room, or stop. Offering sends nothing by itself:
   * each member is told it is there, and it goes only to those who ask to
   * watch. Stopping takes it from everyone at once.
   */
  async setScreen(track: MediaStreamTrack | null): Promise<void> {
    this.screen = track;
    this.self.sharing = !!track;
    clearInterval(this.screenTimer);
    const say = () => this.tellAll(this.screen ? "scr:1" : "scr:0");
    say();
    if (track) this.screenTimer = setInterval(say, 2000);
    else setTimeout(say, 400);
    // Changing what is shared, or stopping, goes to whoever was being sent it.
    await Promise.all(
      [...this.peers.values()].map(async (peer) => {
        peer.fed = false;
        await this.feed(peer).catch(() => {});
        if (!track) await this.videoTransceiver(peer.pc)?.sender.replaceTrack(null).catch(() => {});
      }),
    );
  }

  /** Whether this visitor is offering their screen. */
  get sharing(): boolean {
    return !!this.screen;
  }

  /** How many members this visitor's screen is going to now. */
  get screenViewers(): number {
    return this.screen ? [...this.peers.values()].filter((p) => p.open && p.fed).length : 0;
  }

  /**
   * Ask to be sent a member's screen, or to stop being sent it. Nothing
   * arrives unless they are sharing. It is asked again every couple of
   * seconds while watching, so a member who stops being asked stops sending.
   */
  watch(pubkey: string, on: boolean): void {
    if (on) this.watched.add(pubkey);
    else this.watched.delete(pubkey);
    const peer = this.peers.get(pubkey);
    if (peer?.open && peer.pose?.readyState === "open") {
      try {
        peer.pose.send(on ? "watch:1" : "watch:0");
      } catch {
        /* that connection is closing */
      }
    }
    clearInterval(this.watchTimer);
    if (this.watched.size) this.watchTimer = setInterval(() => this.tellAll("watch:1", (p) => this.watched.has(p.member.pubkey)), 2000);
  }

  isWatching(pubkey: string): boolean {
    return this.watched.has(pubkey);
  }

  /**
   * Say that you are recording what you see, or have stopped. The others are
   * shown a light on your figure while it is true. An honest client says so
   * whenever it records other people; nothing can make a dishonest one.
   */
  /**
   * Say what this visitor is holding, or "" for nothing (protocol/17-items.md). The others are told its
   * coordinate and nothing else: each fetches and checks the item for themselves, or draws nothing.
   */
  setHolding(item: string): void {
    // An unsigned item tried here is never said: to everyone else this visitor holds nothing.
    const named = itemCoordinate(item);
    const next = isTryingItem(named) ? "" : named;
    if (next === this.held) return;
    this.held = next;
    if (next) this.self.holding = next;
    else delete this.self.holding;
    // Said a few times, because the channel doesn't try again.
    let left = 3;
    const say = () => {
      if (this.closed || this.held !== next) return;
      for (const peer of this.peers.values()) {
        if (!peer.open || peer.pose?.readyState !== "open") continue;
        try {
          peer.pose.send(`hold:${next}`);
        } catch {
          /* that connection is closing */
        }
      }
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Say which hand this visitor holds things in (protocol/06-rooms.md, `hand`): the others draw what they hold there.
   * The right is what nothing said means. Said a few times, because the channel doesn't try again, and to anyone who
   * comes in later where it is the left.
   */
  setHeldSide(side: "left" | "right"): void {
    if (side === this.heldSide) return;
    this.heldSide = side;
    let left = 3;
    const say = () => {
      if (this.closed || this.heldSide !== side) return;
      this.tellAll(`hand:${side}`);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Say how this visitor looks now, or null for plain (protocol/05-looks.md, "Your look goes with you"): where their
   * client's word came after they had joined. Said a few times, and to anyone who comes in later. A page from before
   * this kit ignores a plain one, and keeps the look it had until they join again.
   */
  setLook(look: string | null): void {
    const mine = look ? decodeLook(look) : null;
    const next = mine?.ok ? look! : null;
    if (next === this.look) return;
    this.look = next;
    this.self.look = seenLook(this.self, mine?.ok ? mine.value : undefined);
    let left = 3;
    const say = () => {
      if (this.closed || this.look !== next) return;
      this.tellAll(`look:${next ?? ""}`);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Say this visitor's size, or null for none (docs/plans/docent-figure.md, phase 2): their standing eye height, their
   * reach and whether they are seated, and nothing else. Said a few times, and to anyone who comes in later.
   */
  setSize(size: PlayerSize | null): void {
    const next = buildSize(size);
    if (next === this.sized || (next === "size:" && !this.sized)) return;
    this.sized = next;
    const said = parseSize(next);
    if (said) this.self.size = said;
    else delete this.self.size;
    let left = 3;
    const say = () => {
      if (this.closed || this.sized !== next) return;
      this.tellAll(next);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Say how closed this visitor's hands are, or null for none tracked (docs/plans/docent-figure.md, phase 2, slice
   * 3): four numbers in tenths and nothing else. Said on a change, ten times a second at most, again every 2 seconds
   * while either is closed, and to anyone who comes in later.
   */
  setHands(hands: HandsClosed | null): void {
    const next = buildHands(hands);
    // Told every frame: the same word as last time changes nothing (its saying, and saying again, is timed apart).
    if (next === this.handsWant) return;
    this.handsWant = next;
    const said = parseHands(next)!;
    if (handsClosedAny(said)) this.self.hands = said;
    else delete this.self.hands;
    this.sayHands();
  }

  private sayHands(): void {
    if (this.closed || this.handsWant === this.handsSaid || (this.handsWant === "hands:0000" && !this.handsSaid)) return;
    const wait = HANDS_SAID.everyMs - (Date.now() - this.handsSaidAt);
    if (wait > 0) {
      this.handsSoon ??= setTimeout(() => {
        this.handsSoon = undefined;
        this.sayHands();
      }, wait);
      return;
    }
    this.handsSaid = this.handsWant;
    this.handsSaidAt = Date.now();
    this.tellAll(this.handsSaid);
    clearInterval(this.handsAgain);
    clearTimeout(this.handsAgain);
    // Closed: said again every 2 s while it is. Opened: said once more, 2 s on, as a channel doesn't retry and a lost
    // opening would leave a fist drawn until the next change (slice 4).
    this.handsAgain =
      this.handsSaid === "hands:0000"
        ? setTimeout(() => this.handsSaid === "hands:0000" && this.tellAll(this.handsSaid), HANDS_SAID.againMs)
        : setInterval(() => this.tellAll(this.handsSaid), HANDS_SAID.againMs);
  }

  /**
   * Say what this visitor wears on their head, and in which colours, or "" for nothing (protocol/17-items.md, "Worn
   * things"). The others are told its coordinate and its colours and nothing else: each fetches and checks the hat
   * for themselves, or draws none.
   */
  setWearing(item: string, tints: Record<string, string> = {}): void {
    const next = buildWear(item, tints);
    if (next === this.worn || (next === "wear:" && !this.worn)) return;
    this.worn = next;
    const said = parseWear(next);
    if (said?.item) this.self.wearing = said;
    else delete this.self.wearing;
    // Said a few times, because the channel doesn't try again.
    let left = 3;
    const say = () => {
      if (this.closed || this.worn !== next) return;
      this.tellAll(next);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Show the proofs beside the paid things this visitor holds or wears, or none (protocol/10-identity.md, "A proof's
   * form"): `<end>.<mark>.<signature>` each, as the service signed it; two at most, one held and one worn. The others
   * are told nothing more: each checks a proof against the thing, the pass and the cancelled list, or draws the thing
   * on nobody. Said a few times when one is new, and to anyone who comes in later; never otherwise. Anything not in a
   * proof's form is never said.
   */
  setProofs(proofs: readonly string[]): void {
    const next = [...new Set(proofs.filter((p) => parseProofWord(p)))].slice(0, PROOFS_SAID.kept);
    const fresh = next.filter((p) => !this.proofs.includes(p));
    if (!fresh.length && next.length === this.proofs.length) return;
    this.proofs = next;
    if (next.length) this.self.proofs = next;
    else delete this.self.proofs;
    if (!fresh.length) return;
    let left = 3;
    const say = () => {
      if (this.closed) return;
      for (const proof of fresh) if (this.proofs.includes(proof)) this.tellAll(`proof:${proof}`);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Show an emoji on this visitor's face until they change it (the chat's `/face`), or "" to clear it. The others are
   * told the emoji and nothing else, now and as anyone comes in later. Anything that isn't one emoji is "".
   */
  setFace(emoji: string): void {
    const next = emojiOnly(emoji)?.[0] ?? "";
    if (next === this.face) return;
    this.face = next;
    if (next) this.self.face = next;
    else delete this.self.face;
    // Said a few times, because the channel doesn't try again.
    let left = 3;
    const say = () => {
      if (this.closed || this.face !== next) return;
      this.tellAll(`face:${next}`);
      if (--left > 0) setTimeout(say, 700);
    };
    say();
  }

  /**
   * Say something of an item in play to everyone: a thing sent out, a hit, a sound, this visitor's state
   * (`buildShot`, `buildHit`, `buildDid`, `buildState` in the core). Anything that isn't one of those is not sent.
   */
  tellPlay(said: string): void {
    if (this.closed || typeof said !== "string" || said.length > 200 || !PLAY_WORD.test(said)) return;
    // The colours of what they hold are said again to whoever comes in later.
    if (said.startsWith("tint:")) this.tints = said;
    this.tellAll(said);
    // The channel doesn't try again, and a dart nobody else heard of can't reach them. So everything but a sound or
    // an animation (which would be heard twice) is said a second time a moment later; a reader takes the first.
    if (!said.startsWith("did:")) setTimeout(() => !this.closed && this.tellAll(said), 90);
  }

  /**
   * Say something of the room's jukebox (NSWP-18, "A jukebox"): to everyone, or to one member by their key (a newcomer
   * told what plays). Anything that isn't a jukebox's word is not sent. Said twice, as the channel doesn't try again;
   * `once`, said once (the host's time: a copy 90 ms later would only read its round trip wrong).
   */
  tellJuke(said: string, to?: string, o: { once?: boolean } = {}): void {
    if (this.closed || typeof said !== "string" || said.length > JUKE_SAID.longest || !JUKE_WORD.test(said)) return;
    const who = to ? (peer: Peer) => peer.member.pubkey === to : undefined;
    this.tellAll(said, who);
    if (!o.once) setTimeout(() => !this.closed && this.tellAll(said, who), 90);
  }

  /**
   * Say a value of the world's own (`val:`, room-values.ts): a word made by `valueWord`, to everyone, or to one member
   * by their key (a newcomer told what this visitor holds). Said twice to everyone, as the channel doesn't try again;
   * once to a newcomer, whose channel has just opened. Anything that isn't such a word is not sent.
   */
  tellValue(word: string, to?: string): void {
    if (this.closed || typeof word !== "string" || !readValueWord(word)) return;
    const who = to ? (peer: Peer) => peer.member.pubkey === to : undefined;
    this.tellAll(word, who);
    if (!to) setTimeout(() => !this.closed && this.tellAll(word), 90);
  }

  /** When this visitor joined this room (its lobby), in unix seconds, as its joining hello says. */
  get joinedSince(): number {
    return this.joinedAt;
  }

  setRecording(on: boolean): void {
    if (on === this.self.recording) return;
    this.self.recording = on;
    clearInterval(this.recordingTimer);
    const say = () => {
      for (const peer of this.peers.values()) {
        if (!peer.open || peer.pose?.readyState !== "open") continue;
        try {
          peer.pose.send(on ? "rec:1" : "rec:0");
        } catch {
          /* that connection is closing */
        }
      }
    };
    say();
    if (on) this.recordingTimer = setInterval(say, 2000);
    else setTimeout(say, 400);
  }

  private drop(pubkey: string, announce: boolean): void {
    const peer = this.peers.get(pubkey);
    if (!peer) return;
    this.peers.delete(pubkey);
    this.waiting.delete(pubkey);
    try {
      peer.pc.close();
    } catch {
      /* already closed */
    }
    if (announce && peer.open) this.emit("leave", peer.member);
    this.announced.delete(pubkey);
  }

  /**
   * A try at connecting to someone that failed, or never opened. A first try is made again at once, afresh, by the
   * one who makes the offer; the other answers the new offer as it comes. A later one is given up, and said
   * (`unreached`): the room tries again at the next hello.
   */
  private notOpened(pubkey: string, peer: Peer): void {
    if (this.peers.get(pubkey) !== peer || peer.open) return;
    this.drop(pubkey, false);
    if (this.closed) return;
    if (peer.attempt === 1 && shouldInitiate(this.self.pubkey, pubkey)) {
      void this.offerTo(pubkey).catch(() => this.drop(pubkey, false));
      return;
    }
    if (peer.attempt >= 2) this.emit("unreached", pubkey);
  }

  /**
   * Whether this visitor is the one who tells a newcomer that this full room is full: the member with the lowest
   * session key of those it is connected to, so a newcomer hears it once, not from everyone here.
   */
  /** Whether a "full" may still send this visitor on: in a lobby before the last, and only just joined it. */
  private mayMoveOn(): boolean {
    return this.lobby !== null && this.lobby < ROOM_LIMITS.lobbies && Math.floor(Date.now() / 1000) - this.joinedAt <= FULL_WINDOW_S;
  }

  private answersForFull(): boolean {
    for (const p of this.peers.values()) if (p.open && p.member.pubkey < this.self.pubkey) return false;
    return true;
  }

  /**
   * A newcomer (`from`, who signed their joining hello at `at`) finds this room full. Who stays is who joined first,
   * then the lower key: where someone here joined after them, only a moment ago, it is that one who is told to go
   * on, and the newcomer takes their place. Otherwise the newcomer is told.
   */
  private tellFull(from: string, at: number): void {
    const now = Math.floor(Date.now() / 1000);
    const later = (k: string, t: number) => t > at || (t === at && k > from);
    let last: { pubkey: string; at: number } | null = null;
    for (const p of this.peers.values()) {
      const t = this.joinedAtOf.get(p.member.pubkey);
      if (t === undefined || now - t > FULL_WINDOW_S || !later(p.member.pubkey, t)) continue;
      if (!last || t > last.at || (t === last.at && p.member.pubkey > last.pubkey)) last = { pubkey: p.member.pubkey, at: t };
    }
    const go = last ? last.pubkey : from;
    // A hello first, so whoever is told has heard this member here: "full" is taken only from someone heard.
    this.publish(buildHello(this.topic, this.key));
    this.publish(buildSignal(this.topic, this.key, go, { t: "full" }));
    if (last) this.drop(last.pubkey, true);
  }

  /**
   * Told that this lobby is full: say goodbye to anyone here, and go to lobby `n` on the same relays, as someone
   * just joining it. The sockets stay open; only what they listen for changes.
   */
  private moveOn(n: number): void {
    const name = lobbyName(n, this.base);
    if (!name || this.closed) return;
    for (const pubkey of [...this.peers.keys()]) {
      try {
        this.publish(buildSignal(this.topic, this.key, pubkey, { t: "bye" }));
      } catch {
        /* best effort */
      }
      this.drop(pubkey, true);
    }
    this.newer.clear();
    this.attempts.clear();
    this.joinedAtOf.clear();
    this.heardHello.clear();
    this.fullBefore.clear();
    this.lobby = n;
    this.name = name;
    this.topic = roomTopic(this.world, name);
    this.joinedAt = Math.floor(Date.now() / 1000);
    for (const ws of this.sockets.values()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      // The same subscription, asked again: it now listens to the next lobby only.
      ws.send(JSON.stringify(["REQ", "room", { kinds: [ROOM_SIGNAL_KIND], "#x": [this.topic], since: Math.floor(Date.now() / 1000) - 5 }]));
      ws.send(JSON.stringify(["EVENT", buildHello(this.topic, this.key, undefined, { first: true })]));
    }
    // Said again, so a page shows the room's new name.
    this.emit("status", this.status);
  }

  /**
   * Ask for TURN servers (`iceFrom`), and use them beside the room's own STUN: for connections made from now on, and,
   * when they are asked for again before they run out, for those already made (`setConfiguration`). Where none come,
   * what the room had is kept, and nothing more is asked. Asked again at four fifths of what they are good for.
   *
   * @internal Called by `room.join`; not for a world.
   */
  async askForIce(): Promise<void> {
    if (!this.iceFrom || this.closed) return;
    const got = await askIce(this.iceFrom);
    if (this.closed) return;
    if (got) {
      const own = this.iceServers.filter((s) => !s.username);
      const stun = own.length ? own : DEFAULT_ICE;
      this.iceServers = [...stun, ...got.servers.filter((s) => s.username)];
      for (const peer of this.peers.values()) {
        try {
          peer.pc.setConfiguration({ iceServers: this.iceServers });
        } catch {
          /* a connection that won't take it keeps what it had */
        }
      }
    }
    clearTimeout(this.iceTimer);
    if (got) this.iceTimer = setTimeout(() => void this.askForIce(), got.ttl * 800);
  }

  private sweep(): void {
    const now = Date.now();
    for (const [pubkey, peer] of this.peers) {
      this.markRecording(peer);
      this.markSharing(peer);
      void this.feed(peer);
      this.markTune(peer);
      void this.feedTune(peer);
      if (!peer.open && peer.attempt === 1 && now - peer.startedAt > RETRY_AT_MS && shouldInitiate(this.self.pubkey, pubkey)) this.notOpened(pubkey, peer);
      else if (!peer.open && now - peer.startedAt > CONNECT_TIMEOUT_MS) this.notOpened(pubkey, peer);
      // A room that shows only named people lets go of a member who showed no pass in time.
      else if (this.namedOnly && peer.open && !this.announced.has(pubkey) && now - (peer.openedAt ?? now) > NAMED_WAIT_MS) this.turnAway(pubkey);
      else if (peer.open && now - peer.lastSeen > SILENT_TIMEOUT_MS) this.drop(pubkey, true);
    }
    this.expire(Math.floor(now / 1000));
  }

  /** Send your pose to everyone. Call 10–20 times a second, from a timer rather than the render loop. */
  /**
   * Write a few words to the room. They go straight to each member, as poses do: no relay sees them and nothing
   * keeps them. They are sent a few times over, because the channel doesn't try again, and each reader takes the
   * first. Returns "said" (and `said` fires here too, with `self`), "nothing" if there was nothing to say, or
   * "slow" if this visitor has said too much in a short while: nothing is sent then. "guests" where only people who
   * are signed in may talk (`mayTalk`), and nothing is sent either.
   */
  say(text: string): "said" | "nothing" | "slow" | "guests" {
    const word = buildSay(text);
    const line = word ? parseSay(word) : null;
    if (!word || !line || this.closed) return "nothing";
    if (!this.mayTalk()) return "guests";
    const now = Date.now();
    if (!this.words.take(line.id, now)) return "slow";
    this.tellAll(word);
    for (let i = 1; i < CHAT_LIMITS.repeats; i++) setTimeout(() => !this.closed && this.tellAll(word), i * CHAT_LIMITS.repeatGapMs);
    this.emit("said", this.self, { ...line, at: now });
    return "said";
  }

  sendPose(pose: Pose): void {
    if (this.closed) return;
    let packet: ArrayBuffer | undefined;
    for (const peer of this.peers.values()) {
      if (peer.open && peer.pose?.readyState === "open" && peer.pose.bufferedAmount < 4096) {
        packet ??= packPose(pose);
        peer.pose.send(packet);
      }
    }
  }

  /** Start or stop sending a microphone track to everyone. */
  async setMicrophone(track: MediaStreamTrack | null): Promise<void> {
    this.mic = track;
    await Promise.all(
      [...this.peers.values()].map(async (peer) => {
        try {
          await this.audioTransceiver(peer.pc)?.sender.replaceTrack(track);
        } catch {
          /* peer is going away */
        }
      }),
    );
  }

  leave(): void {
    if (this.closed) return;
    for (const pubkey of this.peers.keys()) {
      try {
        this.publish(buildSignal(this.topic, this.key, pubkey, { t: "bye" }));
      } catch {
        /* best effort */
      }
    }
    this.closed = true;
    clearTimeout(this.iceTimer);
    clearInterval(this.screenTimer);
    clearInterval(this.watchTimer);
    clearInterval(this.tuneTimer);
    clearInterval(this.hearTimer);
    clearInterval(this.handsAgain);
    clearTimeout(this.handsSoon);
    for (const t of this.timers) clearInterval(t);
    removeEventListener("pagehide", this.onPageHide);
    for (const pubkey of [...this.peers.keys()]) this.drop(pubkey, true);
    for (const ws of this.sockets.values()) {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
    this.sockets.clear();
    this.setStatus("closed");
  }
}

/** @internal Presence checks the join is still wanted before opening any relay connections. */
export async function prepareRoom(opts: JoinOptions): Promise<RoomSession> {
  if (typeof RTCPeerConnection === "undefined") throw new Error("nswp-sdk: this browser has no WebRTC support");
  const session = new RoomSession(opts);
  // Its TURN servers first, waited for at most 3 seconds: a connection made before them would have STUN alone.
  await session.askForIce();
  return session;
}

export const room = {
  /**
   * Join a peer-to-peer room. Other members will see your IP address, so
   * call this only after the user has agreed.
   */
  async join(opts: JoinOptions = {}): Promise<RoomSession> {
    const session = await prepareRoom(opts);
    session.start();
    return session;
  },
};
