/**
 * Signing from inside a world (protocol/10-identity.md, "Signing from a
 * world"): the pure parts.
 *
 * A world never holds its visitor's key. It asks a hidden signer served by
 * the visitor's own client, embedded in the world's page, and that signer
 * answers with a signed note or a refusal. This file is what both sides
 * agree on: where a client's signer and its sign-in window are, what the
 * messages between a world and the signer look like, which kinds of note a
 * world may have signed, and how a note is tidied and marked before it is
 * signed.
 *
 * Nothing here signs anything, and nothing here is a secret.
 */
import type { EventTemplate, NostrEvent } from "./event.js";
import { cleanLine } from "./chat.js";
import { cleanOrigin } from "./destination.js";
import { hasEventShape, isHex64 } from "./event.js";
import { cleanVr, cleanVrFile, readVrConfirm, readVrWallet, VR_CONFIRM, type VrConfirm, type VrFile, type VrPart, type VrWallet } from "./vr-way.js";
import { cleanAbout, cleanPicture } from "./pass.js";
import { cleanSlot, fitsInSave } from "./save.js";
import { COMMENT_SESSION_REFUSALS, COMMENT_TO_SESSION, isCommentId, isCommentSession, readCommentSessions, readCommentStanding, SESSION_KINDS, type CommentSessionRefusal, type CommentSessions, type CommentStanding, type SessionKind } from "./comment-to-session.js";
import { readSpatialComment, type SpatialComment } from "./spatial-comment.js";
import { cleanMessage, cleanRead, type Message, type SealedMessage } from "./message.js";
import { cleanChallenge, cleanSessionsText, type SessionsRumor } from "./sessions.js";
import { worldCoordinate } from "./rating.js";
import { BAG_ADD_REFUSALS, itemCoordinate, type BagAddRefusal } from "./bag.js";
import { LOOK_REFUSALS, type LookAskModel, type LookAskParts, type LookRefusal } from "./make-look.js";
import { ITEM_REFUSALS, type ItemAskBody, type ItemRefusal } from "./item-ask.js";
import { cleanBoard, cleanScore, SCORE_LIMITS } from "./score.js";
import { ACHIEVEMENT_LIMITS, cleanAchievementId } from "./achievement.js";
import { cleanInvoice } from "./invoice.js";
import { cleanBatchTitle, cleanFileBytes, cleanFileName, cleanFileType, cleanFileUrl, FILE_BATCH, FILE_BATCH_REASONS, type FileBatchReason } from "./files.js";
import { OWN_FILES_REFUSALS, readOwnFilesReply, readOwnFilesRequest, readOwnRefusal, type OwnFilesRefusal, type OwnFilesReply, type OwnFilesRequest, type OwnRefusalSays } from "./own-files.js";
import { cleanListing, cleanThingSold, cleanTip } from "./receipt.js";
import { parseProofWord } from "./proof.js";

export const SIGNER_PROTOCOL = "nswp-signer";
export const SIGNER_VERSION = 1;

export const SIGN_LIMITS = {
  /** The longest a note's content may be, in characters. */
  contentChars: 8000,
  tags: 60,
  tagItems: 8,
  tagChars: 400,
  /** How long an unlocked signer stays unlocked for a world, at most. Closing the world's page ends it sooner. */
  grantSec: 4 * 3600,
  /** No more than this many notes for one world in `perMs`: the pace of a person, not of a script. */
  burst: 3,
  perMs: 60_000,
  /** And no more than this many in an hour. */
  hourly: 20,
  /**
   * A pass is counted apart from notes, so signing in doesn't use up a post: no more than this many passes for
   * one world in `perMs`, and in an hour. A reader asks once per sign-in and once when a pass runs out.
   */
  passBurst: 2,
  passHourly: 10,
} as const;

/**
 * How a kind of note is treated when a world asks for it.
 *
 * - "ordinary": allowed once the visitor has unlocked the signer for that world.
 * - "careful": only with the visitor's say each time, on a surface their client draws. Not built yet: refused.
 * - "never": refused, whatever anyone says.
 */
export type SignClass = "ordinary" | "careful" | "never";

/** What a world may have signed once the visitor has said yes to it: a note, and a reaction to one. */
export const ORDINARY_KINDS: readonly number[] = [1, 7];

/**
 * What is never signed for a world: private messages and their wrappings,
 * passes and room signals (a world would be signing itself in), anything
 * that proves who someone is to a server or a relay, wallet and remote-signer
 * traffic, and application data, which is where a client keeps its own.
 */
export const NEVER_KINDS: readonly number[] = [4, 13, 14, 15, 1059, 1060, 13194, 22242, 23194, 23195, 24133, 27235, 27300, 27301, 30078];

export function signClass(kind: unknown): SignClass {
  if (typeof kind !== "number" || !Number.isInteger(kind) || kind < 0 || kind > 65535) return "never";
  if (NEVER_KINDS.includes(kind)) return "never";
  // Anything a relay keeps only the newest of (a profile, a follow list, a relay list) rewrites what the visitor
  // already has, and deleting undoes it: those are never "ordinary".
  if (ORDINARY_KINDS.includes(kind)) return "ordinary";
  return "careful";
}

/** The tag a signer puts on every note it signs for a world: which world asked. A world can't leave it off. */
export const WORLD_TAG = "nswp:world";

/**
 * What a world asked to have signed, as it may be signed for that world: an
 * ordinary kind, its words within the limit, its tags tidied, and marked with
 * the world that asked. The time is the signer's own, never the world's.
 * Null for anything else.
 */
export function prepareForWorld(input: unknown, world: string, now: number): EventTemplate | null {
  const origin = cleanOrigin(world);
  if (!origin || !input || typeof input !== "object") return null;
  const e = input as { kind?: unknown; content?: unknown; tags?: unknown };
  if (signClass(e.kind) !== "ordinary") return null;
  if (typeof e.content !== "string" || [...e.content].length > SIGN_LIMITS.contentChars) return null;
  if (!Array.isArray(e.tags) || e.tags.length > SIGN_LIMITS.tags) return null;
  const tags: string[][] = [];
  for (const tag of e.tags) {
    if (!Array.isArray(tag) || tag.length === 0 || tag.length > SIGN_LIMITS.tagItems) return null;
    if (!tag.every((item) => typeof item === "string" && item.length <= SIGN_LIMITS.tagChars)) return null;
    // The mark is the signer's to write. A world's own is dropped, whatever it says.
    if (tag[0] === WORLD_TAG) continue;
    tags.push([...(tag as string[])]);
  }
  tags.push([WORLD_TAG, origin]);
  return { kind: e.kind as number, created_at: Math.floor(now), tags, content: e.content };
}

/** Whether a signed note is the one that was asked for: the same kind, words and tags, plus the signer's mark. */
export function isWhatWasAsked(asked: { kind: number; content: string; tags: string[][] }, signed: NostrEvent): boolean {
  if (signed.kind !== asked.kind || signed.content !== asked.content) return false;
  const mine = asked.tags.filter((t) => t[0] !== WORLD_TAG);
  const theirs = signed.tags.filter((t) => t[0] !== WORLD_TAG);
  return JSON.stringify(mine) === JSON.stringify(theirs);
}

export interface SignGate {
  /** Whether another note may be signed for this world now. Counts it if so. `now` is in milliseconds. */
  take(now: number): boolean;
}

/** One world's notes, counted: a world the visitor said yes to still can't pour notes out under their name. */
export function createSignGate(limits: { burst: number; perMs: number; hourly: number } = SIGN_LIMITS): SignGate {
  let times: number[] = [];
  return {
    take(now) {
      times = times.filter((t) => now - t < 3_600_000);
      if (times.length >= limits.hourly) return false;
      if (times.filter((t) => now - t < limits.perMs).length >= limits.burst) return false;
      times.push(now);
      return true;
    },
  };
}

/**
 * Where a client's signer and its sign-in window are: beside its Airlock.
 * A client whose Airlock is at `https://client.example/go/` serves them at
 * `/signer/` and `/connect/`. Null for an Airlock that isn't an https address.
 */
export function signerAddresses(airlock: string | null | undefined): { origin: string; signer: string; window: string } | null {
  if (!airlock) return null;
  try {
    const base = new URL(airlock);
    if (base.protocol !== "https:") return null;
    return { origin: base.origin, signer: new URL("../signer/", base).href, window: new URL("../connect/", base).href };
  } catch {
    return null;
  }
}

/**
 * Where a signer and its sign-in window are, for a client that keeps them
 * somewhere of their own and says where in the arrival (`signer`): at
 * `signer/` and `connect/` under that address. Null for anything that isn't
 * an https address.
 */
export function signerAt(base: string | null | undefined): { origin: string; signer: string; window: string } | null {
  if (!base || base.length > 300) return null;
  try {
    const at = new URL(base);
    if (at.protocol !== "https:" || at.username || at.password) return null;
    // A base names a place, not a page: "https://sign.example" and "https://sign.example/" are the same place.
    if (!at.pathname.endsWith("/")) at.pathname += "/";
    at.search = "";
    at.hash = "";
    return { origin: at.origin, signer: new URL("signer/", at).href, window: new URL("connect/", at).href };
  } catch {
    return null;
  }
}

// ---- What a world and the signer say to each other. Every message is `{ nswp: "nswp-signer", v: 1, t, ... }`.

/** From a world: "what state are you in?", "sign this", or "lock": the visitor's own way to end it from the world's menu. */
export type SignerRequest =
  | { t: "state"; id: string }
  | { t: "lock"; id: string }
  /**
   * "Not now", pressed in the world's own menu: put the question that stands on the sign-in address's page away. Its page
   * decides, since only it knows whether Pay was just pressed. Answered `putAway`; an older signer says nothing.
   */
  | { t: "notNow"; id: string }
  | { t: "sign"; id: string; event: { kind: number; content: string; tags: string[][] } }
  /**
   * A room pass for this world, for the session key named (protocol/10-identity.md, "A pass from the signer").
   * The world gives the session's public key and nothing else: the signer writes the rest.
   */
  | { t: "pass"; id: string; session: string }
  /**
   * Keep this for me (protocol/12-saves.md). The world gives a slot's name and the words to keep, and nothing
   * else: the signer works out where it is kept from the world's own address, encrypts it, and signs it.
   */
  | { t: "save"; id: string; slot: string; data: string }
  /** Where is my save in this slot kept? So the world can ask a relay for it. */
  | { t: "find"; id: string; slot: string }
  /** Open this save, which a relay gave me. Opened only if it is this world's. */
  | { t: "open"; id: string; event: NostrEvent }
  /**
   * This world would like to be let do more than a note and a reaction (protocol/10-identity.md, "Asking for
   * more"). It approves nothing: the signer remembers it for its own window, where the visitor is shown it.
   * `family` asks, before the first sign-in, that it be for the world's whole family: `"https://*.<registrable
   * domain>"`, the world's own, so one sign-in carries to every world under that domain. BitLogin's word, carried
   * unchanged; a signer honours it only for a family it knows, judged by the browser's own origin, and says so in
   * its state (`familyTaken`). One that doesn't know the word says nothing of it.
   * `guest`, with `family`, asks that a visitor nobody is signed in as be given a guest account for the family, made
   * and kept by the signer, the same guest in every world of it (BitLogin's word, carried unchanged; its
   * docs/guest-accounts.md, G3). It asks for one, never for a second; the signer says in its state that it is one.
   */
  | { t: "want"; id: string; more?: SignerMore[]; family?: string; guest?: true }
  /**
   * Follow or unfollow one person (protocol/14-people-and-messages.md). The world hands over the newest follow
   * list it found for the visitor, or null where they have none, and the one change. The signer makes the change.
   */
  | { t: "follow"; id: string; list: NostrEvent | null; add?: string; remove?: string }
  /**
   * Send a private message (protocol/14-people-and-messages.md). The world gives who it is to and the words, and
   * nothing else. The signer writes it and seals it, to its reader and to the visitor; the world wraps and sends.
   */
  | { t: "seal"; id: string; to: string; text: string }
  /** Open this wrapped message, which a relay gave me. The signer opens both layers and checks who wrote it. */
  | { t: "unwrap"; id: string; event: NostrEvent }
  /** Sign where the visitor's private messages reach them: a few relays (kind 10050). */
  | { t: "reach"; id: string; relays: string[] }
  /**
   * Sign my visitor's score (protocol/15-scores.md). The world gives its own coordinate, the board and the score,
   * and nothing else: the signer writes the note and marks it with the site that asked.
   */
  | { t: "score"; id: string; world: string; board: string; score: number; title?: string; format?: "number" | "time" }
  /**
   * Sign that my visitor holds one of my achievements (protocol/16-achievements.md). The world gives its own
   * coordinate, the achievement's name and what it is called: the signer writes the note and marks it.
   */
  | { t: "achieve"; id: string; world: string; achievement: string; title: string }
  /**
   * Put one thing this world offers in my visitor's bag (BitLogin's `bagAdd`, docs/bag-add.md): the item's coordinate,
   * and the bag as the world found it, weighed only as a newer bag than any relay gave. The signer finds the newest
   * bag, puts the item last, keeps everything else and signs. Never a removal, never more than one item.
   */
  | { t: "bagAdd"; id: string; item: string; bag?: NostrEvent }
  /**
   * Put this to the person themselves (protocol/10-identity.md, "Asking the person"): a note of a careful kind,
   * which the signer never signs on a world's word. The sign-in address shows it to them in words, on a page of
   * its own, and it is signed only at their press there.
   */
  | { t: "propose"; id: string; event: { kind: number; content: string; tags: string[][] } }
  /**
   * A look, by its parts and a model of their own (NSWP-05, "Changing a look"): the signer builds the note, shows it in
   * words, and signs it at their press. Answered `asking`, then `signed` or `refused` with `why` (`LookRefusal`).
   */
  | { t: "look"; id: string; look: LookAskParts; model?: LookAskModel }
  /**
   * An item the visitor made here, with its files' bytes (`itemAskOf`): the signer saves them where the person keeps
   * theirs, builds the note naming them, shows it in words and signs it at one press. Answered `asking`, then
   * `signed` or `refused` with `why` (`ItemRefusal`).
   */
  | ({ t: "item"; id: string } & ItemAskBody)
  /** Ask the person for a wallet connection for this world, the same way: on the sign-in address's own page. */
  | { t: "wallet"; id: string }
  /**
   * Ask the person to pay this Lightning invoice, the same way. The world made the invoice; the sign-in address
   * shows them the amount and pays at their press. The world is told it was paid and nothing about their wallet.
   */
  | { t: "pay"; id: string; invoice: string }
  /**
   * Offer the person a file to keep among their own files, the same way: the sign-in address shows them where it
   * would go, and it is saved only at their press there. `private` (the default) is sealed so only they can read it.
   */
  | { t: "file-save"; id: string; name: string; type: string; bytes: Uint8Array; private: boolean }
  /**
   * Public files saved at one press (protocol/10-identity.md, "Many files at one press"), for a signer whose state
   * says `supportsFileBatch`: the sign-in address shows the title, how many files and how much, where they go, and
   * "then one post" where `post` is set; at the person's press it saves every one. Answered `asking`, then
   * `files-saving` after each file, then `files-saved` (whole, or `partial` with a reason) or `refused`. Public only:
   * a private file goes through `file-save`, one at a time.
   */
  | { t: "file-save-batch"; id: string; title: string; files: { name: string; type: string; bytes: Uint8Array }[]; post?: true }
  /** Ask the person to hand this world one of their files, the same way: they choose it, and say yes. */
  | { t: "file-pick"; id: string }
  /**
   * Ask the person to tip someone, the same way: a person, by their key, or (with no `to`) this world itself. The
   * world names who and how much and nothing else: the sign-in address finds where the money goes and shows it.
   */
  | { t: "tip"; id: string; to?: string; sats: number }
  /**
   * Ask the person to buy a listing, the same way. The sign-in address reads the listing, shows what it is and
   * what it costs, pays, and keeps the receipt. The world never signs as the buyer and never sees the wallet.
   */
  | { t: "buy"; id: string; listing: string }
  /**
   * Does my visitor hold a receipt for this listing? Answered at once, with no question put to them, and only
   * for a listing that is this world's own or was bought through it.
   */
  | { t: "have"; id: string; listing: string }
  /**
   * Change one person on this world's own lists (protocol/10-identity.md, "The owner's screen"), the same way: on the
   * sign-in address's own page, every time, with no standing say-so. The world hands over its coordinate, the newest
   * list it found for the signed-in keeper (or null, with `none` where it has looked and there is none), and the one
   * change. The sign-in address checks that the account is one of the world's keepers, builds the new list itself
   * and signs it; the world sends it to relays.
   */
  | { t: "guests"; id: string; world: string; list: NostrEvent | null; change: "allow" | "unallow" | "block" | "unblock"; key: string; none?: true }
  /**
   * The VR way (vr-way.ts): the visitor's press on a question the signer put as a `confirm`, by that question's own
   * id. `file` is the one file pressed, for a pick. For an Allow, `answer` says it again in BitLogin's words
   * (docs/vr-sign-in.md) and `account` is the account chosen, by its number. What it did is the answer to this.
   */
  | { t: "confirmed"; id: string; confirm: string; yes: boolean; file?: string; answer?: "allow" | "no"; account?: number }
  /** The VR way off for this world, at once, from the visitor's press in it. On again only at a pairing. */
  | { t: "vrOff"; id: string }
  /**
   * Allow in VR (protocol/10-identity.md, "The VR way"): put this world's Allow, as `want` last said it, to the
   * visitor inside VR, from their press there, where the signer's state said `allowInVr`. Answered by `confirm`
   * (`what: "allow"`), to be drawn, or by `refused` at once, and then the world opens the signer's own window.
   */
  | { t: "allow"; id: string }
  /**
   * The VR way's wallet and files (vr-way.ts; BitLogin's docs/vr-way.md, "What the frame answers"), for the kit to
   * draw: the wallet's state, an invoice to receive by and its claim, and the visitor's files. Sending, taking a
   * token and saving a file come back as a `confirm` first.
   */
  | { t: "walletState"; id: string }
  | { t: "walletReceive"; id: string; sats: number; mint?: string }
  | { t: "walletClaim"; id: string; quote: string }
  | { t: "walletSend"; id: string; invoice: string }
  | { t: "walletTake"; id: string; token: string }
  | { t: "filesList"; id: string }
  | { t: "fileOpen"; id: string; file: string }
  | { t: "fileSave"; id: string; name: string; type: string; bytes: Uint8Array; private: boolean }
  /**
   * The owner's Sessions relay (BitLogin's `docs/sessions-relay.md`, R5a; sessions.ts), for a page served from the
   * relay's own address and nothing else. The signer makes each event itself: the relay's sign-in for that relay and
   * challenge (answered `signed`), a message to a session it has seen announce itself, sealed to it and to the
   * visitor (answered `sessionsSealed`; this page wraps and sends), and a wrap of the threads opened (answered
   * `sessionsMessage`, or `refused` with `why: "not-sessions"` for one that isn't of them).
   */
  | { t: "sessionsAuth"; id: string; relay: string; challenge: string }
  | { t: "sessionsSeal"; id: string; to: string; text: string; replyTo?: string }
  | { t: "sessionsOpen"; id: string; event: NostrEvent }
  /** This site's own folder among its visitor's files, once they allowed `own-files` (own-files.ts). */
  | OwnFilesRequest
  /**
   * A record of the visitor's, signed for this page a moment ago, to be sent to BitRelay by the signer, signed in there
   * as them: only so does it count towards the room their account has. Asked only of a signer whose state says
   * `supportsRelayPublish`, and with no question put to anyone. Answered by `relayPublished`, or `refused`.
   */
  | { t: "relayPublish"; id: string; event: NostrEvent }
  /**
   * A comment made here, straight to one of the visitor's own agent sessions (comment-to-session.ts), where the signer's
   * state said `agents`: the sessions it can go to; the visitor's yes to it, asked on the sign-in address's own page, from a
   * press; the comment, to a session by the signer's own name for it; and where some of them stand. The comment's id is the
   * comment's and not the press's: the same one never arrives twice. `build` is leave to build here, given with it at the
   * person's own press: read here as it came, and by the signer whole (`readCommentBuild`), which refuses a wrong one.
   * `start` with `agentsAllow`: that this world may start a session for a comment too (`CommentStart.ask`).
   * `check` with `agents`: look again whether that agent can be started, at the person's press on "Try again" and no other time.
   * `after`, with a comment that starts a session: the one it goes on from (`CommentStart.after`), at their press for that.
   */
  | { t: "agents"; id: string; check?: SessionKind }
  | { t: "agentsAllow"; id: string; start?: true }
  | { t: "agentsSend"; id: string; to: string; comment: SpatialComment; points?: number; build?: unknown; after?: string }
  | { t: "agentsComments"; id: string; ids: string[] };

/**
 * The careful kinds a world may put to its visitor, to be signed at their own press on the sign-in address's page:
 * their profile (0), a deletion (5), their relay list (10002). A closed list. Not who they follow (3): a whole
 * list signed for a world could unfollow everyone, so following is one person at a time (`follow`).
 */
export const PROPOSE_KINDS: readonly number[] = [0, 5, 10002];
/** A deletion (NIP-09): a request, signed by whoever wrote a note, that relays drop it. */
export const DELETION_KIND = 5;

/** The most text a purchase may release to a world: room for a key, not for the goods. */
export const DELIVERY_LIMIT = 20_000;

/** A wallet connection as it may be handed to a world: a Nostr Wallet Connect address, and not too long. */
export function cleanWalletUri(input: unknown): string {
  return typeof input === "string" && input.length <= 2000 && /^nostr\+walletconnect:\/\/[0-9a-f]{64}\?[\x21-\x7e]+$/.test(input) ? input : "";
}

/**
 * What a world may ask its visitor to let it do, beyond a note and a reaction. A closed list: each is a thing a
 * visitor can be asked in a few plain words, and none is "sign whatever I hand you".
 *
 * - "follows": follow and unfollow people for them, one at a time (the `follow` message).
 * - "messages": send private messages as them, and read the ones sent to them (`seal`, `unwrap`, `reach`).
 * - "items": put things this world offers in their bag, one at a time (`bagAdd`; BitLogin's words: "Let this world
 *   put things it offers in your bag."). A guest's signer adds without asking.
 * - "own-files": keep private files in a folder of this site's own (own-files.ts). Asked only of a signer that offers it.
 */
export const SIGNER_MORE = ["follows", "messages", "items", "own-files"] as const;
export type SignerMore = (typeof SIGNER_MORE)[number];

/** What was asked for or allowed, as it may be used: only names on the list, each once. */
export function cleanMore(input: unknown): SignerMore[] {
  if (!Array.isArray(input)) return [];
  return SIGNER_MORE.filter((name) => input.includes(name));
}

/**
 * From the signer. `ready` is said once, unasked, when it has loaded. `state`
 * answers a request and is said again whenever it changes. A refusal never
 * says why.
 */
export type SignerReply =
  | { t: "ready" }
  | { t: "state"; id?: string; unlocked: boolean; pubkey?: string; name?: string; picture?: string; about?: string; until?: number; remembered?: boolean; more?: SignerMore[]; offers?: SignerMore[]; familyTaken?: boolean; guest?: boolean; device?: boolean; vr?: VrPart[]; allowInVr?: boolean; supportsFileBatch?: boolean; agents?: boolean; supportsRelayPublish?: boolean }
  | { t: "signed"; id: string; event: NostrEvent; device?: NostrEvent }
  /** Answers `find`: the `d` of this world's save in that slot. */
  | { t: "found"; id: string; d: string }
  /** Answers `open`: what was kept, in which slot, and when. */
  | { t: "opened"; id: string; slot: string; data: string; at: number }
  /** Answers `seal`: the message as written, and its two seals. */
  | { t: "sealed"; id: string; message: SealedMessage["message"]; seals: SealedMessage["seals"] }
  /** Answers `unwrap`: the message that was inside. */
  | { t: "message"; id: string; message: Message }
  /**
   * Answers `propose` and `wallet`, at once: the person is to be asked. The world has the sign-in address's page
   * shown (its panel, or its window), and the real answer comes later under the same `id`.
   */
  | { t: "asking"; id: string }
  /** Answers `wallet`, once the person has said yes: the connection, for this world. */
  | { t: "wallet"; id: string; uri: string }
  /** Answers `pay`, once the person has paid: with the payment's proof, where their wallet was given one. */
  | { t: "paid"; id: string; preimage?: string }
  /**
   * Answers `file-save`, once the person has saved it: under what name, how big, and whether privately. `url` is
   * where it is kept, only if they kept it public. Never a folder, never a server for a private file, never a key.
   */
  | { t: "file-saved"; id: string; name: string; size: number; private: boolean; url?: string }
  /** Answers `file-save-batch` while it saves: how many of how many are done. Not the answer: that comes after. */
  | { t: "files-saving"; id: string; done: number; total: number }
  /**
   * Answers `file-save-batch`: each file saved, in the order asked, by the sha256 of what was stored, where
   * (`url`), its size, and `already` where the person's files held it before. `partial`, with why, where only some
   * were saved: those listed. Each is checked against what was asked by whoever asked (signer.ts `saveFiles`).
   */
  | { t: "files-saved"; id: string; files: { sha256: string; url: string; size: number; already?: true }[]; partial?: true; reason?: FileBatchReason }
  /** Answers `file-pick`, once the person has chosen one: the file itself, already opened if it was private. */
  | { t: "file"; id: string; name: string; type: string; bytes: Uint8Array; url?: string }
  /**
   * Answers `buy`, once it is bought: the receipt, whole and as the selling service signed it, and what the
   * purchase released where the listing releases something (a key for a sealed world), as text. And the receipt's
   * `proof`, where the service signed one (`<end>.<mark>.<signature>`, protocol/10-identity.md, "A proof's form"):
   * what others are shown beside the thing, never the receipt.
   */
  | { t: "bought"; id: string; receipt: NostrEvent; delivery?: string; proof?: string }
  /**
   * Answers `buy` where money went and there is no receipt this world can be given yet: a part was paid, or all of it
   * with the selling service not answering. Never a no: whoever reads it must not say nothing was charged. `order` is
   * the service's name for it, where the signer knows it.
   */
  | { t: "unconfirmed"; id: string; order?: string }
  /** Answers `have`: the visitor's receipt for that listing, and its `proof` where there is one. */
  | { t: "receipt"; id: string; receipt: NostrEvent; proof?: string }
  /** Answers `have`: they hold none that this world may be told of. */
  | { t: "none"; id: string }
  /**
   * Answers `notNow`. `closed`: put away, and the question itself is answered under its own id, before this. `paying`: it
   * stays, since money may be on its way. `none`: no question stood.
   */
  | { t: "putAway"; id: string; how: PutAwayHow }
  /**
   * It said no. Never why, except where it may say in `words` what to do instead: a signer holding only a device key
   * (NSWP-10, "A device's own key": "Do this from your phone"), and the VR way ("Do this on BitLogin's own page.").
   * To a `buy`, a no with no `why` may also mean the question ran out, so it doesn't prove nothing was paid; `declined`
   * does: the person said no, before any payment.
   * To a `sign` or a `pass`, `slow`: this site has asked for more in a minute or an hour than it gets, and the same
   * ask may be answered later. To a question put to the person, as the first answer: they were never asked, so nothing
   * was paid.
   * To a question put to the person: `open`, it wasn't put to them, since an earlier one of this page's is still open
   * and goes on, answered under its own id; `unclear`, they said yes and how it ended isn't known: never read as a no;
   * `failed`, they said yes and it came to nothing: certain that nothing was done, and not their no. Never said of money.
   */
  | ({ t: "refused"; id: string; words?: string; why?: BagAddRefusal | LookRefusal | ItemRefusal | CommentSessionRefusal | OwnFilesRefusal | "not-sessions" | "declined" | "open" | "unclear" | "failed" } & OwnRefusalSays)
  /**
   * Answers `bagAdd`: the visitor's bag with the item in it, signed, for the world to publish; `had` where it was in
   * it already, and this is their bag as it is.
   */
  | { t: "bagAdded"; id: string; event: NostrEvent; had?: true }
  /** The VR way: a careful ask put to the kit to draw, in BitLogin's own words and amounts (vr-way.ts), answered by `confirmed`. */
  | ({ t: "confirm"; id: string } & VrConfirm)
  /** The VR way: what the wallet holds (`walletState`, and `walletClaim` with `claimed`). */
  | ({ t: "wallet-state"; id: string } & VrWallet)
  /** The VR way: an invoice for the visitor's own wallet to be paid by, and its quote to claim it with. */
  | { t: "invoice"; id: string; invoice: string; quote: string; sats: number }
  /** The VR way: the visitor's files, as BitLogin lists them. */
  | { t: "files"; id: string; files: VrFile[] }
  /** Answers `sessionsSeal`: the message as written (never signed), and its two seals, for the session and then for the visitor. */
  | { t: "sessionsSealed"; id: string; message: SessionsRumor; seals: [NostrEvent, NostrEvent] }
  /** Answers `sessionsOpen`: a message of the threads, whole. */
  | { t: "sessionsMessage"; id: string; message: SessionsRumor }
  /** Of this site's own folder (own-files.ts). A `refused` to one of its asks may carry `room`, `today`, `after`, `limit` and `files`. */
  | OwnFilesReply
  /** Answers `relayPublish`. */
  | ({ t: "relayPublished"; id: string } & RelayPublished)
  /** Answers `agents`, `agentsAllow`, `agentsSend` and `agentsComments`. An id nothing is known of is left out. */
  | ({ t: "agents"; id: string } & CommentSessions)
  | { t: "agents-allowed"; id: string }
  | { t: "agents-sent"; id: string; comment: CommentStanding }
  | { t: "agents-comments"; id: string; comments: CommentStanding[] }
  /** Said by itself: the sessions, or where a comment stands, have changed. It says nothing else: ask again. */
  | { t: "agents-changed" };

/**
 * How a record handed to the signer for BitRelay went. `said`: BitRelay's own words where it didn't take it. `why`: it
 * wasn't sent. "unclaimed", their account has no larger room there; "not-ours", not a record signed for this page
 * lately; "limited", no more goes today (or the same record was asked more than three times); "offline", BitRelay couldn't
 * be reached; "full", their storage there has no room for a record that adds to it, `said` beside it where BitRelay said so.
 * `room`, with an `ok`: about how full their room for worlds' records is by now, in percent and in steps of five, rounded
 * down. Left out where the signer doesn't know, or doesn't say.
 */
export interface RelayPublished {
  ok: boolean;
  room?: number;
  said?: string;
  why?: (typeof RELAY_NOT_SENT)[number];
}
export const RELAY_NOT_SENT = ["offline", "limited", "unclaimed", "not-ours", "full"] as const;
/** The most of a relay's words that is passed on. */
export const RELAY_SAID = 160;

const ID = /^[0-9a-z-]{1,40}$/i;
const wrapped = (data: unknown): Record<string, unknown> | null => {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  return d.nswp === SIGNER_PROTOCOL && d.v === SIGNER_VERSION && typeof d.t === "string" ? d : null;
};

export const signerMessage = <T extends SignerRequest | SignerReply>(message: T): T & { nswp: string; v: number } => ({ nswp: SIGNER_PROTOCOL, v: SIGNER_VERSION, ...message });

/** Read what a world sent the signer. Null for anything else. The event is checked later, by `prepareForWorld`. */
export function readSignerRequest(data: unknown): SignerRequest | null {
  const d = wrapped(data);
  if (!d || typeof d.id !== "string" || !ID.test(d.id)) return null;
  if (d.t === "state") return { t: "state", id: d.id };
  if (d.t === "lock") return { t: "lock", id: d.id };
  if (d.t === "notNow") return { t: "notNow", id: d.id };
  if (d.t === "sign" && d.event && typeof d.event === "object") return { t: "sign", id: d.id, event: d.event as { kind: number; content: string; tags: string[][] } };
  if (d.t === "pass" && isHex64(d.session)) return { t: "pass", id: d.id, session: d.session };
  if (d.t === "save" && cleanSlot(d.slot) && fitsInSave(d.data)) return { t: "save", id: d.id, slot: cleanSlot(d.slot), data: d.data };
  if (d.t === "find" && cleanSlot(d.slot)) return { t: "find", id: d.id, slot: cleanSlot(d.slot) };
  if (d.t === "open" && d.event && typeof d.event === "object") return { t: "open", id: d.id, event: d.event as NostrEvent };
  if (d.t === "want" && (Array.isArray(d.more) || cleanFamily(d.family))) return { t: "want", id: d.id, ...(Array.isArray(d.more) ? { more: cleanMore(d.more) } : {}), ...(cleanFamily(d.family) ? { family: cleanFamily(d.family), ...(d.guest === true ? { guest: true as const } : {}) } : {}) };
  if (d.t === "score" && worldCoordinate(d.world) && cleanBoard(d.board) && cleanScore(d.score) !== null) {
    const title = cleanLine(d.title, SCORE_LIMITS.title);
    return { t: "score", id: d.id, world: worldCoordinate(d.world), board: cleanBoard(d.board), score: cleanScore(d.score)!, ...(title ? { title } : {}), ...(d.format === "time" ? { format: "time" as const } : {}) };
  }
  if (d.t === "achieve" && worldCoordinate(d.world) && cleanAchievementId(d.achievement) && cleanLine(d.title, ACHIEVEMENT_LIMITS.title)) {
    return { t: "achieve", id: d.id, world: worldCoordinate(d.world), achievement: cleanAchievementId(d.achievement), title: cleanLine(d.title, ACHIEVEMENT_LIMITS.title) };
  }
  if (d.t === "bagAdd" && itemCoordinate(d.item)) return { t: "bagAdd", id: d.id, item: itemCoordinate(d.item), ...(hasEventShape(d.bag) ? { bag: d.bag } : {}) };
  if (d.t === "seal" && isHex64(d.to) && cleanMessage(d.text)) return { t: "seal", id: d.id, to: d.to, text: cleanMessage(d.text) };
  if (d.t === "unwrap" && d.event && typeof d.event === "object") return { t: "unwrap", id: d.id, event: d.event as NostrEvent };
  if (d.t === "reach" && Array.isArray(d.relays) && d.relays.length <= 8 && d.relays.every((r) => typeof r === "string" && r.length <= 200)) return { t: "reach", id: d.id, relays: d.relays as string[] };
  if (d.t === "propose" && d.event && typeof d.event === "object" && PROPOSE_KINDS.includes((d.event as { kind?: unknown }).kind as number)) return { t: "propose", id: d.id, event: d.event as { kind: number; content: string; tags: string[][] } };
  if (d.t === "wallet") return { t: "wallet", id: d.id };
  if (d.t === "pay" && cleanInvoice(d.invoice)) return { t: "pay", id: d.id, invoice: cleanInvoice(d.invoice) };
  if (d.t === "file-pick") return { t: "file-pick", id: d.id };
  if (d.t === "allow") return { t: "allow", id: d.id };
  if (d.t === "tip" && cleanTip(d.sats) !== null && (d.to === undefined || isHex64(d.to))) return { t: "tip", id: d.id, sats: cleanTip(d.sats)!, ...(isHex64(d.to) ? { to: d.to } : {}) };
  // A listing: a seller's own (30078), or a thing's own note sold through a platform (its own kind; protocol/10, "A
  // maker's own note as the listing").
  const listing = d.t === "buy" || d.t === "have" ? cleanListing(d.listing) || cleanThingSold(d.listing) : "";
  if ((d.t === "buy" || d.t === "have") && listing) return { t: d.t, id: d.id, listing };
  if (d.t === "file-save-batch") {
    // Every file sound, public, and within the limits, or the whole batch is nothing: never a part of it asked.
    const title = cleanBatchTitle(d.title);
    const asked = Array.isArray(d.files) ? (d.files as unknown[]) : [];
    if (!title || !asked.length || asked.length > FILE_BATCH.files) return null;
    const files: { name: string; type: string; bytes: Uint8Array }[] = [];
    for (const f of asked) {
      const o = f && typeof f === "object" ? (f as Record<string, unknown>) : {};
      const name = cleanFileName(o.name);
      const bytes = cleanFileBytes(o.bytes);
      if (!name || !bytes || o.private === true) return null;
      files.push({ name, type: cleanFileType(o.type), bytes });
    }
    if (files.reduce((sum, f) => sum + f.bytes.length, 0) > FILE_BATCH.bytes) return null;
    return { t: "file-save-batch", id: d.id, title, files, ...(d.post === true ? { post: true as const } : {}) };
  }
  if (d.t === "file-save" && cleanFileName(d.name) && cleanFileBytes(d.bytes)) return { t: "file-save", id: d.id, name: cleanFileName(d.name), type: cleanFileType(d.type), bytes: cleanFileBytes(d.bytes)!, private: d.private !== false };
  if (d.t === "sessionsAuth" && typeof d.relay === "string" && d.relay.length <= 300 && cleanChallenge(d.challenge)) return { t: "sessionsAuth", id: d.id, relay: d.relay, challenge: d.challenge as string };
  if (d.t === "sessionsSeal" && isHex64(d.to) && cleanSessionsText(d.text) && (d.replyTo === undefined || isHex64(d.replyTo))) return { t: "sessionsSeal", id: d.id, to: d.to, text: cleanSessionsText(d.text), ...(isHex64(d.replyTo) ? { replyTo: d.replyTo } : {}) };
  if ((d.t as string).startsWith("own-")) return readOwnFilesRequest(d, d.id);
  if (d.t === "sessionsOpen" && hasEventShape(d.event)) return { t: "sessionsOpen", id: d.id, event: d.event };
  if (d.t === "relayPublish" && hasEventShape(d.event)) return { t: "relayPublish", id: d.id, event: d.event };
  if (d.t === "agents") return { t: "agents", id: d.id, ...(SESSION_KINDS.includes(d.check as SessionKind) ? { check: d.check as SessionKind } : {}) };
  if (d.t === "agentsAllow") return { t: "agentsAllow", id: d.id, ...(d.start === true ? { start: true as const } : {}) };
  // An `after` that is no session's handle is never dropped in silence: the new session wouldn't know what they were promised.
  if (d.t === "agentsSend" && isCommentSession(d.to) && (d.after === undefined || isCommentSession(d.after))) {
    const comment = readSpatialComment(d.comment);
    return comment && { t: "agentsSend", id: d.id, to: d.to, comment, ...(Number.isSafeInteger(d.points) && (d.points as number) > 0 ? { points: d.points as number } : {}), ...(d.build !== undefined ? { build: d.build } : {}), ...(d.after !== undefined ? { after: d.after as string } : {}) };
  }
  if (d.t === "agentsComments" && Array.isArray(d.ids) && d.ids.length <= COMMENT_TO_SESSION.asked && d.ids.every(isCommentId)) return { t: "agentsComments", id: d.id, ids: d.ids };
  if (d.t === "follow" && (d.list === null || (d.list && typeof d.list === "object")) && isHex64(d.add) !== isHex64(d.remove)) {
    return { t: "follow", id: d.id, list: d.list as NostrEvent | null, ...(isHex64(d.add) ? { add: d.add } : { remove: d.remove as string }) };
  }
  return null;
}

/** Read what the signer sent a world. Null for anything else. A signed note is checked by the caller. */
/** A world's family as BitLogin's word has it: exactly `"https://*.<registrable domain>"`, lower case; anything else "". */
function cleanFamily(value: unknown): string {
  return typeof value === "string" && value.length <= 260 && /^https:\/\/\*\.[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) ? value : "";
}

/** What became of a "Not now" pressed in the world's menu (`putAway`). */
export type PutAwayHow = "closed" | "paying" | "none";

/** The most a refusal's `words` may say: one line. Long enough for what a sign-in address says of a part-paid purchase. */
export const REFUSED_WORDS = 360;

export function readSignerReply(data: unknown): SignerReply | null {
  const d = wrapped(data);
  if (!d) return null;
  if (d.t === "ready") return { t: "ready" };
  if (d.t === "agents-changed") return { t: "agents-changed" };
  if (d.t === "putAway") return typeof d.id === "string" && ID.test(d.id) && (d.how === "closed" || d.how === "paying" || d.how === "none") ? { t: "putAway", id: d.id, how: d.how } : null;
  if (d.t === "state" && typeof d.unlocked === "boolean") {
    const pubkey = typeof d.pubkey === "string" && /^[0-9a-f]{64}$/.test(d.pubkey) ? d.pubkey : undefined;
    return {
      t: "state",
      ...(typeof d.id === "string" && ID.test(d.id) ? { id: d.id } : {}),
      unlocked: d.unlocked && !!pubkey,
      ...(pubkey ? { pubkey } : {}),
      ...(typeof d.name === "string" && cleanLine(d.name, 48) ? { name: cleanLine(d.name, 48) } : {}),
      // Their own picture and words, as their sign-in address read them from their profile: cleaned as a pass's are.
      ...(pubkey && cleanPicture(d.picture) ? { picture: cleanPicture(d.picture) } : {}),
      ...(pubkey && cleanAbout(d.about) ? { about: cleanAbout(d.about) } : {}),
      ...(typeof d.until === "number" && Number.isFinite(d.until) ? { until: d.until } : {}),
      // Whether the signer will still be unlocked for this world on their next visit, where it says.
      ...(pubkey && d.unlocked && typeof d.remembered === "boolean" ? { remembered: d.remembered } : {}),
      // What the visitor let this world do beyond a note and a reaction. Nothing, from a signer that doesn't say.
      ...(pubkey && d.unlocked && cleanMore(d.more).length ? { more: cleanMore(d.more) } : {}),
      // What this signer can be asked for at all, locked or not. Left out by one that doesn't say: then it is asked.
      ...(Array.isArray(d.offers) ? { offers: cleanMore(d.offers) } : {}),
      // Whether it took the world's whole family at the sign-in (`family`, asked with `want`). Left out by one that
      // doesn't know the word, which is "not offered".
      ...(typeof d.familyTaken === "boolean" ? { familyTaken: d.familyTaken } : {}),
      // Whether who it is unlocked as is a guest account it made (`guest`, asked with `want`), not yet secured.
      ...(pubkey && d.unlocked && typeof d.guest === "boolean" ? { guest: d.guest } : {}),
      // Whether it holds only a device key, the identity's key staying on their phone (NSWP-10, "A device's own key").
      ...(pubkey && d.unlocked && d.device === true ? { device: true } : {}),
      // The VR way: the parts of BitLogin the kit may draw in VR, where the visitor chose it at the pairing.
      ...(pubkey && d.unlocked && cleanVr(d.vr).length ? { vr: cleanVr(d.vr) } : {}),
      // That this world's Allow may be asked inside VR, at the visitor's press (`allow`), locked or not.
      ...(d.allowInVr === true ? { allowInVr: true } : {}),
      // That it saves many public files at one press (`file-save-batch`). Left out by one that doesn't: one at a time.
      ...(pubkey && d.unlocked && d.supportsFileBatch === true ? { supportsFileBatch: true } : {}),
      // That it sends their records to BitRelay as them (`relayPublish`). Left out by one that doesn't, and for a guest.
      ...(pubkey && d.unlocked && d.supportsRelayPublish === true ? { supportsRelayPublish: true } : {}),
      // That a comment made here can go straight to a session of theirs. Left out for a guest and at any other address.
      ...(pubkey && d.unlocked && d.agents === true ? { agents: true } : {}),
    };
  }
  if (typeof d.id !== "string" || !ID.test(d.id)) return null;
  if ((d.t as string).startsWith("own-")) return readOwnFilesReply(d, d.id);
  if (d.t === "wallet-state") {
    const wallet = readVrWallet(d);
    return wallet ? { t: "wallet-state", id: d.id, ...wallet } : null;
  }
  if (d.t === "invoice" && cleanInvoice(d.invoice) && typeof d.quote === "string" && d.quote.length > 0 && d.quote.length <= 200 && Number.isSafeInteger(d.sats) && (d.sats as number) > 0) return { t: "invoice", id: d.id, invoice: cleanInvoice(d.invoice), quote: d.quote, sats: d.sats as number };
  if (d.t === "files" && Array.isArray(d.files)) return { t: "files", id: d.id, files: d.files.slice(0, VR_CONFIRM.files * 10).map(cleanVrFile).filter((f): f is VrFile => !!f) };
  if (d.t === "confirm") {
    const asked = readVrConfirm(d);
    return asked ? { t: "confirm", id: d.id, ...asked } : null;
  }
  if (d.t === "refused") return { t: "refused", id: d.id, ...(cleanLine(d.words, REFUSED_WORDS) ? { words: cleanLine(d.words, REFUSED_WORDS) } : {}), ...((BAG_ADD_REFUSALS as readonly unknown[]).includes(d.why) ? { why: d.why as BagAddRefusal } : (LOOK_REFUSALS as readonly unknown[]).includes(d.why) ? { why: d.why as LookRefusal } : (ITEM_REFUSALS as readonly unknown[]).includes(d.why) ? { why: d.why as ItemRefusal } : (COMMENT_SESSION_REFUSALS as readonly unknown[]).includes(d.why) ? { why: d.why as CommentSessionRefusal } : (OWN_FILES_REFUSALS as readonly unknown[]).includes(d.why) ? { why: d.why as OwnFilesRefusal } : d.why === "not-sessions" || d.why === "declined" || d.why === "open" || d.why === "unclear" || d.why === "failed" ? { why: d.why } : {}), ...readOwnRefusal(d) };
  // A bag is taken as a signed note and nothing more here: whoever asked checks it (`isBagAdded`).
  if (d.t === "bagAdded" && hasEventShape(d.event)) return { t: "bagAdded", id: d.id, event: d.event, ...(d.had === true ? { had: true as const } : {}) };
  if (d.t === "asking") return { t: "asking", id: d.id };
  if (d.t === "agents") {
    const sessions = readCommentSessions(d);
    return sessions && { t: "agents", id: d.id, ...sessions };
  }
  if (d.t === "agents-allowed") return { t: "agents-allowed", id: d.id };
  if (d.t === "agents-sent") {
    const comment = readCommentStanding(d.comment);
    return comment && { t: "agents-sent", id: d.id, comment };
  }
  if (d.t === "agents-comments" && Array.isArray(d.comments)) return { t: "agents-comments", id: d.id, comments: d.comments.slice(0, COMMENT_TO_SESSION.asked).map(readCommentStanding).filter((c): c is CommentStanding => !!c) };
  if (d.t === "wallet" && cleanWalletUri(d.uri)) return { t: "wallet", id: d.id, uri: cleanWalletUri(d.uri) };
  if (d.t === "paid") return { t: "paid", id: d.id, ...(isHex64(d.preimage) ? { preimage: d.preimage } : {}) };
  if (d.t === "none") return { t: "none", id: d.id };
  if (d.t === "unconfirmed") return { t: "unconfirmed", id: d.id, ...(typeof d.order === "string" && /^[\w-]{1,100}$/.test(d.order) ? { order: d.order } : {}) };
  // A receipt is taken as a signed note and nothing more here: whoever asked checks it (`readReceipt`).
  if ((d.t === "bought" || d.t === "receipt") && d.receipt && typeof d.receipt === "object") {
    const delivery = d.t === "bought" && typeof d.delivery === "string" && d.delivery.length > 0 && d.delivery.length <= DELIVERY_LIMIT ? d.delivery : undefined;
    // A proof is taken only in its one exact form; whoever shows it, everyone who draws the thing checks it.
    const proof = parseProofWord(d.proof) ? { proof: d.proof as string } : {};
    return d.t === "bought" ? { t: "bought", id: d.id, receipt: d.receipt as NostrEvent, ...(delivery !== undefined ? { delivery } : {}), ...proof } : { t: "receipt", id: d.id, receipt: d.receipt as NostrEvent, ...proof };
  }
  if (d.t === "files-saving" && Number.isSafeInteger(d.done) && Number.isSafeInteger(d.total) && (d.done as number) >= 0 && (d.done as number) <= (d.total as number) && (d.total as number) <= FILE_BATCH.files) {
    return { t: "files-saving", id: d.id, done: d.done as number, total: d.total as number };
  }
  if (d.t === "files-saved" && Array.isArray(d.files) && d.files.length <= FILE_BATCH.files) {
    const files: { sha256: string; url: string; size: number; already?: true }[] = [];
    for (const f of d.files as unknown[]) {
      const o = f && typeof f === "object" ? (f as Record<string, unknown>) : {};
      const url = cleanFileUrl(o.url);
      if (!isHex64(o.sha256) || !url || !Number.isSafeInteger(o.size) || (o.size as number) < 0) return null;
      files.push({ sha256: o.sha256 as string, url, size: o.size as number, ...(o.already === true ? { already: true as const } : {}) });
    }
    const reason = (FILE_BATCH_REASONS as readonly unknown[]).includes(d.reason) ? { reason: d.reason as FileBatchReason } : {};
    return { t: "files-saved", id: d.id, files, ...(d.partial === true ? { partial: true as const, ...reason } : {}) };
  }
  if (d.t === "file-saved" && cleanFileName(d.name) && typeof d.size === "number" && Number.isSafeInteger(d.size) && d.size >= 0) {
    // Private unless it says otherwise, and an address only for a public one.
    const kept = d.private !== false;
    return { t: "file-saved", id: d.id, name: cleanFileName(d.name), size: d.size, private: kept, ...(!kept && cleanFileUrl(d.url) ? { url: cleanFileUrl(d.url) } : {}) };
  }
  if (d.t === "file" && cleanFileName(d.name) && cleanFileBytes(d.bytes)) return { t: "file", id: d.id, name: cleanFileName(d.name), type: cleanFileType(d.type), bytes: cleanFileBytes(d.bytes)!, ...(cleanFileUrl(d.url) ? { url: cleanFileUrl(d.url) } : {}) };
  // A pass made by a device key comes with the grant behind it: checked, with the pass, by the caller.
  if (d.t === "signed" && d.event && typeof d.event === "object") return { t: "signed", id: d.id, event: d.event as NostrEvent, ...(hasEventShape(d.device) ? { device: d.device } : {}) };
  if (d.t === "found" && isHex64(d.d)) return { t: "found", id: d.id, d: d.d };
  if (d.t === "sealed" && d.message && typeof d.message === "object" && Array.isArray(d.seals) && d.seals.length === 2) return { t: "sealed", id: d.id, message: d.message as SealedMessage["message"], seals: d.seals as SealedMessage["seals"] };
  if (d.t === "sessionsSealed" && d.message && typeof d.message === "object" && Array.isArray(d.seals) && d.seals.length === 2 && d.seals.every(hasEventShape)) return { t: "sessionsSealed", id: d.id, message: d.message as SessionsRumor, seals: d.seals as [NostrEvent, NostrEvent] };
  if (d.t === "sessionsMessage" && d.message && typeof d.message === "object") return { t: "sessionsMessage", id: d.id, message: d.message as SessionsRumor };
  if (d.t === "relayPublished" && typeof d.ok === "boolean") {
    // Only ever in steps of five: a world hears no finer figure, whatever it was sent.
    const room = typeof d.room === "number" && d.room >= 0 && d.room <= 100 ? Math.floor(d.room / 5) * 5 : undefined;
    if (d.ok) return { t: "relayPublished", id: d.id, ok: true, ...(room === undefined ? {} : { room }) };
    const said = cleanLine(d.said, RELAY_SAID);
    const why = RELAY_NOT_SENT.find((w) => w === d.why);
    return { t: "relayPublished", id: d.id, ok: false, ...(said ? { said } : {}), ...(why ? { why } : {}) };
  }
  if (d.t === "message" && cleanRead(d.message)) return { t: "message", id: d.id, message: cleanRead(d.message)! };
  if (d.t === "opened" && cleanSlot(d.slot) && fitsInSave(d.data) && typeof d.at === "number" && Number.isFinite(d.at)) return { t: "opened", id: d.id, slot: cleanSlot(d.slot), data: d.data, at: d.at };
  return null;
}

// ---- What the client's window and its own signer say to each other, across the world's page. These are only ever
// delivered between two pages of the client's own origin: the browser sees to that, and each side checks it.

export const HANDOFF_PROTOCOL = "nswp-handoff";

export type HandoffMessage =
  /** Window to every frame of the page that opened it: "is one of you mine?" */
  | { t: "hello"; nonce: string }
  /** Signer to window: which world embeds it (as the browser says), and a throwaway key to seal the hand-off to. */
  | { t: "frame"; nonce: string; world: string; recipient: string }
  /** Window to signer, after the visitor pressed Allow: the sealed hand-off, for that world. */
  | { t: "grant"; nonce: string; world: string; sealed: { senderPublicKey: string; payload: string }; name?: string }
  /** Signer to window: it is unlocked, or it could not be. */
  | { t: "done"; nonce: string; ok: boolean };

export const handoffMessage = <T extends HandoffMessage>(message: T): T & { nswp: string; v: number } => ({ nswp: HANDOFF_PROTOCOL, v: SIGNER_VERSION, ...message });

export function readHandoffMessage(data: unknown): HandoffMessage | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.nswp !== HANDOFF_PROTOCOL || d.v !== SIGNER_VERSION || typeof d.nonce !== "string" || !ID.test(d.nonce)) return null;
  const hex = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
  if (d.t === "hello") return { t: "hello", nonce: d.nonce };
  if (d.t === "frame" && cleanOrigin(d.world) && hex(d.recipient)) return { t: "frame", nonce: d.nonce, world: cleanOrigin(d.world), recipient: d.recipient };
  if (d.t === "grant" && cleanOrigin(d.world) && d.sealed && typeof d.sealed === "object") {
    const s = d.sealed as Record<string, unknown>;
    if (!hex(s.senderPublicKey) || typeof s.payload !== "string" || s.payload.length > 4000) return null;
    return { t: "grant", nonce: d.nonce, world: cleanOrigin(d.world), sealed: { senderPublicKey: s.senderPublicKey, payload: s.payload }, ...(typeof d.name === "string" && cleanLine(d.name, 48) ? { name: cleanLine(d.name, 48) } : {}) };
  }
  if (d.t === "done" && typeof d.ok === "boolean") return { t: "done", nonce: d.nonce, ok: d.ok };
  return null;
}
