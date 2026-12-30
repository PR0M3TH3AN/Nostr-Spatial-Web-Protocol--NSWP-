import { writingModels } from "./library-switch.js";
import {detailTags, type DoorDetails} from "./door-details.js";
import {verifyDoorMedia} from "./release.js";
import type { Address } from "./atlas-editor.js";
import { assetId } from "./studio-assets.js";
import { decodeDraft, type Model } from "./studio-model.js";
import { cleanName } from "./studio-names.js";
const studioSlot = "forge-studio-lantern-v1";
import { decode as decodeFile, LAYERED, TREE, SPATIAL, TILED, RELEASE, readRelease, type Pin } from "./release-codec.js";
import { openRelease, readPublicPin, releaseOf } from "./release.js";
import { policyTag, type Policy } from "./policy.js";
import {
  fileAt,
  hintProblem,
  BITRELAY,
  cleanRelayUrl,
  DEFAULT_RELAYS,
  SAVE_KIND,
  SAVE_LIMITS,
  prepareForWorld,
  encodeNaddr,
  getTagValue,
  verifyEvent,
  isWhatWasAsked,
  isHex64,
  fitsInSave,
  queryRelays,
  publishEvent,
  RELAY_PICK,
  type Filter,
  type NostrEvent,
} from "@nswp/core";
import { sha256Hex } from "./voxel/canonical.js";
import { covers, holds, numberOf, type Made } from "./lasting-table.js";
import { needsNewer } from "./voxel/recipe.js";
import { editsSlot, inOrder, packEdits, readEdits, readSlotHead, type Slot } from "./stream-edits.js";
import { maySign, ONLY_FOLDER, publishes } from "./saving-test.js";
import { guessedBytes, savedBytes } from "./room.js";
import { streamed } from "./streamed.js";
import type { EditRecord } from "./workshop-records.js";
import { Late, Signings, type Sending, type Unsent, Full, saysAllowance, saysFull, saysMine, saysRoom, saysToday, Stuck, Today, Newer, Since, Unsigned, UNREACHED, Untabled } from "./sending.js";
import { earlierMayGo, allThatMayGo, ASKS, fitting, FULL_FOR, goneFrom, keptName, keptSlot, LOOK, mayGo, mergeKept, none, olderSlot, packKept, packOlder, SETTLED, takeOver, unpackKept, unpackOlder, withNames, withoutGone, type Free, type Kept, type Older } from "./older.js";
import { decode, neventEncode } from "nostr-tools/nip19";
import type { WorldSigner } from "nswp-sdk/three";
import { Missing, TakenDown, takenDown, within } from "./taken-down.js";
import { askOwn, relaysOf, sendWell } from "../../../packages/sdk/src/relay-book.js";
import { publishWithRoom, savesOwed } from "../../../packages/sdk/src/relay-room.js";
import type { SavedHere } from "./saved-here.js";
import { copy, inTwoPlaces, onlyOnce, type Piece, type Refusals, Rests } from "./copies.js";
import {
  beginning,
  id,
  fileOf,
  fromPrivate,
  PRIVATE_BYTES,
  PACKED_BYTES,
  PACKED_FORMAT,
  countsPacked,
  privateFile,
  indexSlot,
  merge,
  pack,
  packIndex,
  slot,
  unpack,
  unpackShelf,
  mergeMarks,
  living,
  deleted,
  type Mark,
  validId,
  verify,
  metadata,
  type Document,
  type Entry,
} from "./library.js";

type Signer = Pick<WorldSigner, "state" | "pubkey" | "guest" | "device" | "open" | "find" | "save" | "sign">;
export function account(s: Signer) {
  return s.state === "unlocked" && !s.guest && !s.device ? s.pubkey : null;
}
export const eventRef = (id: string, author: string, kind = SAVE_KIND) => neventEncode({ id, author, kind });
export const headRef = (address: string, pubkey: string) => encodeNaddr({ identifier: address, pubkey, kind: SAVE_KIND });
type Dated = Pick<NostrEvent, "id" | "created_at">;
/** Another device wrote the same record while this one waited for its signature: nothing was sent, it is joined and signed anew. */
class Moved extends Error {}
/** A world has versions the question before its deletion didn't name. `rows`: all it has now. */
export class Changed extends Newer {
  constructor(readonly rows: Entry[]) { super("This world was changed on another device since you asked."); }
}
/** Two lists so close in time (s) may have been written over each other. Then both count, not only the later one. */
const SAME_TIME = 600;
/** The list of versions let go may have dropped its oldest from about here on (`packOlder`). */
const GONE_SURE = 300;
/** The account's lists, opened, by the id of their record. */
export type Lists = Map<string, { slot: string; data: string }>;
/** A deletion that didn't hold. Deleted on this device: a save came `during` or `after` it. `saving`: another device deleted it while this one saved. */
export type Crossed = { world: string; how: "during" | "after" | "saving" };
type Seen = { rows: Entry[]; marks: Mark[]; older?: Older; listed: boolean; tip?: NostrEvent; edits?: NostrEvent; bitrelay: boolean; most: boolean };
export const newest = (a: Dated, b: Dated) => b.created_at - a.created_at || a.id.localeCompare(b.id);

export function pointer(input: string) {
  let value = input.trim();
  if (value.startsWith("https://")) value = new URL(value).searchParams.get("open") ?? "";
  value = value.replace(/^nostr:/i, "");
  if (!/^(nevent|naddr)1[a-z0-9]{20,480}$/.test(value)) throw Error("Paste a Forge nevent or naddr.");
  const ref = decode(value);
  if (ref.type === "nevent" || ref.type === "naddr") return ref;
  throw Error("Unknown reference.");
}

// NSWP-12. The signer alone knows the account's save addresses and encryption keys.
// Immutable revision slots, a moving per-world head, and a compact index for clean devices.
// Relays can acknowledge an event before it is visible to readers. Retry
// observation only. Never silently sign or send a second version.
async function confirmRead<T>(read: () => Promise<T>, ok: (result: T) => boolean) {
  for (const delay of [0, 320, 1000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const result = await read();
      if (ok(result)) return result;
    } catch (error) {
      if (delay === 1000) throw error;
    }
  }
  throw Error("Relay confirmation pending. Refresh before retrying.");
}
/** How a save is going: how many of its pieces are in the account, and for how many seconds it waits before the next. */
export type Going = { done: number; of: number; wait?: number };
// Pieces signed on this page that no relay has shown yet: sent again as they are, never signed twice.
const signedHere = new Map<string, { event: NostrEvent; data: string }>();
// When saves were last signed, by account. The signer takes `SAVE_LIMITS.burst` in `perMs`, and `hourly` in an hour.
const signedAt = new Map<string, Signings>();
/** What a world's own save says: its newest version; and once deleted, when, and the versions the list had. */
type Tip = { event: string; root: string; world: string; gone?: number; rows?: string };
// A world's own save is about 700 characters once encrypted; a piece of a world is thousands.
/** How far a look for missing worlds has come: the relays left to ask, and what was seen. */
export type Look = { walks: string[][]; asked: string[][]; until?: number; heads: Map<string, Dated>; seen: Set<string>; silent: Set<string> };
/** `sure`: enough relays answered to say that nothing else is missing. `own`: on the owner's own relays, the usual ones weren't asked. */
export type Looked = { rows: Entry[]; found: Entry[]; broken: number; newer: number; read: number; stopped: boolean; sure: boolean; own: boolean; next?: Look };
/** The worlds whose edits were asked for together with the list, and those of them that have some. */
export type Beside = { asked: Set<string>; found: Set<string> };
/** So many of them with one look at the list. */
const BESIDE = 24;
const HEAD_CHARS = 2000,
  PAGE = 50,
  MOST_PAGES = 40;
/** Not a piece that was written over with nearly nothing. */
const holdsMuch = (e?: NostrEvent) => !!e && e.content.length > 400;
/** One way to send for each signer: made anew for every Cloud, each would look after an earlier visit's saves again. */
const rooms = new WeakMap<object, typeof publishEvent>();
const roomFor = (signer: Signer) => {
  let send = rooms.get(signer);
  if (!send) rooms.set(signer, (send = publishWithRoom(() => signer as unknown as WorldSigner)));
  return send;
};

const sameFree = (a: Free, b: Free) => a.base === b.base && a.event === b.event && a.by === b.by && a.at === b.at;
export class Cloud {
  private owner: string;
  private own: string[] = [];
  constructor(
    private signer: Signer,
    private query = queryRelays,
    private publish: typeof publishEvent = roomFor(signer),
  ) {
    this.owner = account(signer) ?? "";
    this.check();
  }
  /** Where an unfinished save is remembered, and who is told how it goes. */
  unsent?: Pick<Unsent, "of" | "put" | "drop">;
  told: (going: Going) => void = () => {};
  /** A world is written in this many pieces at most, each this long. */
  most = { parts: MAX_PARTS, chars: PART_CHARS };
  /** The saves signed in the last hour, kept from page to page. */
  signings?: Signings;
  /** Whether BitLogin's last no was only "not so fast", where it says so. */
  slow: () => boolean = () => false;
  /** What goes by itself: once BitLogin gave no signature, nothing more is asked of it here. */
  asksOnce = false;
  /** A signature was asked for and not given, and no limit was the reason. */
  unsigned = false;
  /** What was let go and what is kept by hand, as the last look at the list had it. Unknown: nothing goes, nothing is written over. */
  older?: Older;
  /**
   * This device, by a random number, and the slots it began to use again: slots that are free belong to one device at a
   * time, and are used once. Without this none are.
   */
  device?: { id: string; used: () => string[]; use: (slots: string) => void; forget: (slots: string) => void; emptied: () => string | undefined; keepEmpty: (base: string) => void };
  /** The versions kept by hand that this device knows of. */
  kept: Kept[] = [];
  /** Told of each record that goes out: an account has so many a day. */
  wrote?: () => void;
  /** The versions in use here, by hash. Asked each time: another may be opened while a save is on its way. */
  open: () => ReadonlySet<string> = () => new Set();
  /** The saves BitRelay didn't take for want of room, and what it said. */
  private missed = new Map<string, "full" | "relay" | "today" | "allowance">();
  /** BitRelay took something after it had asked for a sign-in to go on: it was the room that ran out, not the day's saves, which count every save. */
  private tookMore = false;
  /** Saved, but not on BitRelay: the account is full there, or the relay itself is, or it takes no more today. */
  get bitrelay(): "full" | "relay" | "today" | "later" | undefined {
    const why = this.lacks;
    if (why && !(why === "today" && this.asksSignIn)) return why;
    // It hasn't said yet that it has all of it: the kit goes on handing it over, also at the next visit.
    const owed = this.took.size ? savesOwed(this.owner) : undefined;
    if (owed && [...this.took.keys()].some((id) => owed.has(id))) return (this.handed = true, "later");
    // All that was still to go is settled. One that only wanted a sign-in then has a newer one in its place: the list, once another world was saved.
    return this.handed ? undefined : why;
  }
  /** BitLogin was still handing some of the last save over when it was looked at. */
  private handed = false;
  private get lacks(): "full" | "relay" | "today" | undefined {
    const said = [...this.missed.values()].map((m) => (m === "allowance" ? (this.tookMore ? "full" as const : "today" as const) : m));
    return said.includes("full") ? "full" : said[0];
  }
  /** BitRelay asked for a sign-in, which isn't given yet: that says nothing of how much it would take. */
  get asksSignIn() {
    return this.lacks === "today" && ![...this.missed.values()].includes("today");
  }
  /** The records this save is made of, and which relays said they took each. None for one that was sent on an earlier visit. */
  private took = new Map<string, { address: string; at: Set<string>; before?: boolean }>();
  /** Those records of the last save that aren't known to be in two places. Nothing: it was there already, and nothing new is known. */
  thin: Piece[] | undefined;
  /** The last save found all of it there already: nothing was sent, so nothing new is known of who has it. */
  already = false;
  /** Where the next round of `askAgain` begins: one record that gets no answer doesn't hold up the others for good. */
  private turn = 0;
  /**
   * BitRelay lacks records of the last save, and nobody said why: they are handed over once more, signed as they are, until one
   * doesn't get through. Only while this is the world's newest version in the account: another device may have deleted it, or saved since.
   */
  async askAgain(of: { world: string; root: string }) {
    const owed = savesOwed(this.owner), left = [...this.took.keys()].filter((id) => owed.has(id));
    if (this.bitrelay !== "later" || !left.length) return;
    const now = living(await this.index(), this.marks).filter((r) => r.world === of.world).sort((a, b) => b.date - a.date)[0];
    this.check();
    if (now?.root !== of.root) return;
    const from = this.turn++ % left.length;
    for (const id of [...left.slice(from), ...left.slice(0, from)]) {
      const e = (await this.read({ ids: [id] }))[0];
      this.check();
      // A newer one stands in its place, the list's say, or no relay shows it now.
      if (!e) continue;
      const said = (await this.publish([BITRELAY], e)).relays[BITRELAY];
      this.check();
      if (said && saysFull(said)) {
        this.missed.set(id, saysMine(said) ? "full" : "relay");
        this.roomSize = saysRoom(said) ?? this.roomSize;
      } else if (said && saysToday(said)) this.missed.set(id, "today");
      if (said !== "ok") return;
      this.missed.delete(id);
      this.taken.add(id);
    }
  }
  /** What relays refuse with is noted here. */
  refusals: Refusals | undefined;
  /** The account's own relays and the usual ones. */
  private async whereto() {
    this.check();
    const own = await relaysOf(this.owner, { usual: DEFAULT_RELAYS, mine: true, query: this.query, publish: this.publish });
    this.check();
    return [...new Set([...own.map(cleanRelayUrl).filter(Boolean).slice(0, 6), ...DEFAULT_RELAYS])];
  }
  /** Another place for one record of this version: see `copy`. `rest`: relays that are left alone for now. */
  async copy(piece: Piece, of: { world: string; root: string; since?: number }, rest: Rests, heard?: (relay: string, said: string) => void) {
    // The list as the account has it now, not as this page read it: another device may have deleted the version since.
    const still = async () => (await this.index()).some((r) => r.world === of.world && r.root === of.root);
    return copy(piece, { owner: this.owner, since: of.since, relays: await this.whereto(), query: this.query, publish: this.publish, rest, no: this.refusals, still, heard });
  }
  /** Those records of a version in the account that aren't in two places. Nothing: it can't be told now. `newest`: the world's own record names it, too. */
  async onlyOnce(r: Entry, rest: Rests, newest: boolean): Promise<Piece[] | undefined> {
    const o = { owner: this.owner, relays: await this.whereto(), query: this.query, rest }, head = await onlyOnce([r.event!], o), e = head.found.get(r.event!);
    this.check();
    if (!e) return;
    const { slot: name, data } = await this.opened(e), ids: string[] = JSON.parse(data).ids;
    if (!Array.isArray(ids) || !ids.every(isHex64) || ids.length >= READ_PARTS) return;
    const { left } = await onlyOnce(ids, o), thin: Piece[] = [];
    this.check();
    for (const id of [...head.left, ...left]) thin.push([id, await this.address(id === r.event ? name : name + "-" + (ids.indexOf(id) + 1))]);
    if (newest) {
      const address = await this.address(slot(r.world)), tip = (await this.standing(o.relays, [address])).at(address);
      if (tip && JSON.parse((await this.opened(tip)).data).event === r.event && (await onlyOnce([tip.id], o)).left.length) thin.push([tip.id, address]);
      this.check();
    }
    return thin;
  }
  /**
   * The records of a version for BitRelay: the parts, then its own, which names them, so that a version there is never without its
   * parts. `newest`: the world's record after that, if it names this version. Nothing: it can't be told now.
   */
  async records(r: Entry, newest: boolean): Promise<string[] | undefined> {
    const relays = await this.whereto(), e = (await onlyOnce([r.event!], { owner: this.owner, relays, query: this.query, rest: new Rests() })).found.get(r.event!);
    this.check();
    if (!e) return;
    const ids: unknown = JSON.parse((await this.opened(e)).data).ids;
    if (!Array.isArray(ids) || !ids.every(isHex64) || ids.length >= READ_PARTS) return;
    const tip = newest ? (await this.standing(relays, [await this.address(slot(r.world))])).at(await this.address(slot(r.world))) : undefined;
    return [...ids, r.event!, ...(tip && JSON.parse((await this.opened(tip)).data).event === r.event ? [tip.id] : [])];
  }
  /** Every record of a version in the account. */
  private async piecesOf(event: string): Promise<Piece[]> {
    const e = (await this.read({ ids: [event] }))[0];
    if (!e) throw new Late("The save can't be read just now.");
    const { slot: name, data } = await this.opened(e), ids: unknown = JSON.parse(data).ids;
    return Promise.all([event, ...(Array.isArray(ids) ? ids.filter(isHex64) : [])].map(async (id, n) => [id, await this.address(n ? name + "-" + n : name)] as Piece));
  }
  /** How many bytes BitRelay said the account has there, while it is full. */
  roomSize: number | undefined;
  /** Whether the last save stands in the place of an older one. */
  get inPlace() {
    return !!this.held;
  }
  /** What BitRelay hasn't answered yet, though others have it. */
  private unheard = new Set<Promise<void>>();
  /** BitRelay had its time during this save and said nothing. It is still sent everything, but nothing waits for it. The next save asks as usual. */
  private mute = false;
  /** BitRelay's late answers are in, or it had its time. */
  private async settled() {
    if (!this.unheard.size || this.mute) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(this.unheard), new Promise((done) => (timer = setTimeout(done, this.patience)))]);
    clearTimeout(timer);
    this.check();
  }
  /** So long BitRelay may take at the end of a save. */
  patience = 4000;
  /** So long a second relay may take to say that it has the last records (ms). */
  lateYes = 2000;
  /** The page knows that BitRelay is full, from a save before. */
  private isFull = false;
  /** What BitRelay took of this save. */
  private taken = new Set<string>();
  /** An older version had made way before this save. */
  private hadPlace = false;
  /** It had, and still BitRelay took no more: that alone doesn't make enough room there. */
  get inVain() {
    return this.hadPlace && this.bitrelay === "full";
  }
  /** Whether an older version makes room for the next save. */
  madeWay = false;
  private halted = new AbortController();
  /** Ends a save where it is. What has arrived is remembered, and it can go on later. */
  stop() {
    this.halted.abort();
  }
  private rest(ms: number) {
    const { signal } = this.halted;
    return new Promise<void>((resolve) => {
      const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); };
      const timer = setTimeout(done, signal.aborted ? 0 : ms);
      signal.addEventListener("abort", done);
    });
  }
  /** How long to wait before each look for what was sent, in ms. From the fourth look on it is sent once more too. */
  waits = [0, 320, 1000, 3000, 6000];
  private check() {
    if (this.halted.signal.aborted) throw new Late("Paused.");
    if (!this.owner || this.owner !== account(this.signer)) throw Error("Sign in to the same BitLogin account first.");
  }
  /** The versions its list names, each time the account has shown one, and when that list was written (s; 0: there is none). A slower relay's may be older or newer. */
  heard: ((rows: Entry[], at: number) => void) | undefined;
  /** `later`: what a slower relay still brought, where it is newer. */
  private async read(filter: Filter, later?: (events: NostrEvent[]) => void) {
    this.check();
    const got = await askOwn({ ...filter, kinds: [SAVE_KIND], authors: [this.owner] }, this.owner, {
      usual: DEFAULT_RELAYS,
      query: this.query,
      publish: this.publish,
      // These are the owner's own saves: ask all their relays before calling one missing, and put a missing copy back.
      mine: { kept: null },
      ...(later ? { onNewer: (more: { events: NostrEvent[] }) => later(this.fitting(more.events, filter)) } : {}),
    });
    this.check();
    if (got.state === "unreached") throw new Late(UNREACHED);
    this.own = got.own;
    return this.fitting(got.events, filter);
  }
  private fitting(events: NostrEvent[], filter: Filter) {
    return events
      .filter(
        (e) =>
          e.pubkey === this.owner &&
          e.kind === SAVE_KIND &&
          verifyEvent(e) &&
          (!filter.ids || filter.ids.includes(e.id)) &&
          (!filter["#d"] || filter["#d"].includes(getTagValue(e, "d") ?? "")),
      )
      .sort(newest);
  }
  /**
   * Those that were opened here. A record never changes, every look at the account brings the same ones again from several
   * relays, and the sign-in address opens one after the other. A page keeps them from one save to the next.
   */
  lists: Lists = new Map();
  private async opened(e: NostrEvent, expected?: string) {
    this.check();
    const list = expected === indexSlot || expected === olderSlot || expected === keptSlot, result = (list && this.lists.get(e.id)) || await this.signer.open(e);
    this.check();
    if (!result || (expected && result.slot !== expected)) throw Error("This save could not be opened here.");
    if (list) {
      this.lists.delete(e.id);
      this.lists.set(e.id, { slot: result.slot, data: result.data });
      if (this.lists.size > 32) this.lists.delete(this.lists.keys().next().value!);
    }
    return result;
  }
  private async address(name: string) {
    this.check();
    const d = await this.signer.find(name);
    this.check();
    if (!isHex64(d)) throw Error("BitLogin could not locate this save.");
    return d;
  }
  // The private review index and drawing parts never share slots with the world library.
  async reviewRead(name: string) {
    if (name !== "forge-reviews-v1" && name !== "forge-reviewer-v1" && !/^fg-r-[a-f0-9]{24}-[012]$/.test(name))
      throw Error("Invalid review slot.");
    const d = await this.address(name);
    const latest = (await this.read({ "#d": [d], limit: 4 }))[0];
    if (!latest) return null;
    return { id: latest.id, data: (await this.opened(latest, name)).data };
  }
  async reviewWrite(name: string, data: string, expected: string | null) {
    if (name === "forge-reviews-v1" || name === "forge-reviewer-v1") {
      if (((await this.reviewRead(name))?.id ?? null) !== expected) throw Error("Reviews changed. Refresh and retry.");
    } else if (!/^fg-r-[a-f0-9]{24}-[012]$/.test(name) || expected !== null) throw Error("Invalid review slot.");
    // Drawing slots get fresh random names, including retries.
    await this.put(name, data);
  }
  // Private model batches are immutable. No shared, replaceable list can
  // erase a second writer. As in lookForMissing, the slots are opaque.
  async modelRecords() {
    const records=new Map<string,string>(), seen=new Set<string>();
    let until:number|undefined;
    for(let n=0;n<this.stretch;n++){
      const page=await this.read({limit:PAGE,...(until===undefined?{}:{until})});
      let fresh=0;
      for(const event of page){
        if(seen.has(event.id))continue;
        seen.add(event.id);
        fresh++;
        const opened=await this.signer.open(event);
        this.check();
        if(opened && /^fg-m-[0-9a-f]{24}-\d{1,2}$/.test(opened.slot) && !records.has(opened.slot))
          records.set(opened.slot,opened.data);
      }
      if(page.length<PAGE)return records;
      if(!fresh)throw Error("Could not finish reading Mine.");
      until=page[page.length-1].created_at;
    }
    throw Error("Could not finish reading Mine.");
  }
  async modelWrite(slot:string,data:string) {
    if(!writingModels || !/^fg-m-[0-9a-f]{24}-\d{1,2}$/.test(slot))throw Error("Invalid model slot.");
    await this.put(slot,data);
  }
  // Private account draft. Only deliberate world placements enter a public recipe.
  async studioRead() {
    const d = await this.address(studioSlot);
    const e = (await this.read({ "#d": [d], limit: 4 }))[0];
    if (!e) return null;
    const data = JSON.parse((await this.opened(e, studioSlot)).data);
    const model = decodeDraft(JSON.stringify(data.model));
    if (data.format !== "forge-studio/1" || data.hash !== assetId(model)) throw Error("The private model failed verification.");
    return { id: e.id, model, hash: data.hash as string, name: cleanName(data.name) };
  }
  /** The name goes beside the model: an older Forge opens the draft and passes over it. */
  async studioSave(model: Model, expected: string | null, name = "") {
    const copy = decodeDraft(JSON.stringify(model)),
      hash = assetId(copy);
    const latest = await this.studioRead();
    if (latest?.hash === hash && latest.name === name) return latest;
    if ((latest?.id ?? null) !== expected)
      throw Error("Another draft is saved. Save your copy on this device, then open the account draft first.");
    const data = JSON.stringify({ format: "forge-studio/1", hash, model: copy, ...(name ? { name } : {}) });
    const e = await this.put(studioSlot, data);
    return { id: e.id, model: copy, hash, name };
  }
  /** The most pages one look reads. */
  stretch = MOST_PAGES;
  /** The worlds that were deleted or brought back, as the last look at the list had them. */
  marks: Mark[] = [];
  beside: Beside = { asked: new Set(), found: new Set() };
  /** `worlds`: look with the same question whether these have edits after their version. */
  async index(worlds: readonly string[] = []) {
    return withoutGone(await this.listed(worlds), this.older);
  }
  /** The newest save of the list. With other addresses in the question a relay may give only those: then it is asked for alone. */
  private async newestList(d: string, worlds: readonly string[]) {
    const some = worlds.slice(0, BESIDE), later = (events: NostrEvent[]) => void this.heardLate(events.find((e) => getTagValue(e, "d") === d));
    const alone = async () => (await this.read({ "#d": [d], limit: 4 }, later))[0];
    if (!some.length) return alone();
    try {
      const at = await Promise.all(some.map((w) => this.address(editsSlot(w)))), got = await this.read({ "#d": [d, ...at], limit: 4 + 2 * at.length }, later);
      const list = got.find((e) => getTagValue(e, "d") === d);
      if (list) for (const [i, w] of some.entries()) {
        this.beside.asked.add(w);
        if (got.some((e) => getTagValue(e, "d") === at[i])) this.beside.found.add(w);
      }
      return list ?? (await alone());
    } catch (e) {
      this.check();
      // Nobody answered. The list was in that question, and asking for it alone would only wait as long again.
      if (e instanceof Late) throw e;
      return alone();
    }
  }
  private async heardLate(list?: NostrEvent) {
    if (!list || !this.heard) return;
    try {
      const { rows, marks } = await unpackShelf((await this.opened(list, indexSlot)).data);
      this.heard(living(rows, marks), list.created_at);
    } catch {
      /* The account has gone, or it can't be read: nothing more is known. */
    }
  }
  /** The list as it stands, with versions let go that an older Forge put back. */
  private async listed(worlds: readonly string[] = []) {
    const d = await this.address(indexSlot);
    // Two questions, never one for both: a look ends once something was found, and a missing list reads as an empty account.
    const [latest, older] = await Promise.all([this.newestList(d, worlds), this.readOlder().catch(() => undefined)]);
    this.check();
    this.older = older;
    this.marks = [];
    if (!latest) return this.heard?.([], 0), [];
    const { rows, marks } = await this.shelfOf([latest]);
    this.marks = marks;
    const all = living(rows, marks);
    for (const r of rows) this.known.add(r.event!);
    this.heard?.(all, latest.created_at);
    return all;
  }
  /** Every version that any list has shown here. Whatever is new to this has been written by another device meanwhile. */
  private known = new Set<string>();
  /** The list of these records together, the newest first. Another device may have written one of them over the other. */
  private async shelfOf(lists: NostrEvent[]): Promise<{ rows: Entry[]; marks: Mark[] }> {
    const all: { rows: Entry[]; marks: Mark[] }[] = [];
    for (const [n, e] of lists.entries())
      try {
        const got = await unpackShelf((await this.opened(e, indexSlot)).data);
        if (got.rows.some((r) => !r.event || !r.address)) throw Error("The account library is incomplete.");
        this.listsRead.add(e.id);
        all.push(got);
      } catch (error) {
        this.check();
        if (!n) throw error;
      }
    return { rows: merge(...all.map((s) => s.rows).reverse()), marks: mergeMarks(...all.map((s) => s.marks)) };
  }
  /** Relays that let the whole time pass: they aren't waited for again. */
  private silent = new Set<string>();
  /** Lists that came after a look had ended (`mend`). */
  private lateLists: NostrEvent[] = [];
  /** Lists that were read here already. Several relays send the same one, and most late ones say nothing new. */
  private listsRead = new Set<string>();
  /**
   * What all relays have at these slots, newest first. Not the first answer counts: it goes on once BitRelay and most of the
   * others have answered, and after `patience` at the latest. One that is silent the whole time is waited for only once.
   */
  private async everywhere(slots: string[]) {
    const at = await Promise.all(slots.map((s) => this.address(s))), others = [...new Set([...this.own, ...DEFAULT_RELAYS])].filter((r) => r !== BITRELAY).slice(0, 8);
    const found = new Map<string, NostrEvent>(), said = new Set<string>(), ended = new Set<string>(), filter = { kinds: [SAVE_KIND], authors: [this.owner], "#d": at };
    let over = false;
    await new Promise<void>((done) => {
      const enough = () => {
        const waited = others.filter((r) => !this.silent.has(r) || said.has(r)), some = others.filter((r) => said.has(r)).length;
        const all = [BITRELAY, ...others].every((r) => ended.has(r) || this.silent.has(r));
        if (all || ((ended.has(BITRELAY) || this.silent.has(BITRELAY)) && some > 0 && some * 2 >= waited.length)) end();
      };
      const end = () => { clearTimeout(timer); over = true; done(); };
      const timer = setTimeout(() => {
        for (const r of [BITRELAY, ...others]) if (!ended.has(r)) this.silent.add(r);
        this.mute ||= !ended.has(BITRELAY);
        end();
      }, this.patience);
      for (const r of [BITRELAY, ...others])
        void this.query([r], filter, 15000).catch(() => null).then((got) => {
          const events = this.fitting(got?.events ?? [], filter);
          ended.add(r);
          if (got?.relays[r] === "eose" || events.length) said.add(r);
          for (const e of events) if (over) { if (getTagValue(e, "d") === at[slots.indexOf(indexSlot)]) this.lateLists.push(e); } else found.set(e.id, e);
          if (!over) enough();
        });
    });
    this.check();
    const some = others.filter((r) => said.has(r)).length;
    if (!said.size) throw new Late(UNREACHED);
    return {
      /** BitRelay itself answered. `most`: and so did at least half of the others. */
      bitrelay: said.has(BITRELAY), most: said.has(BITRELAY) && some * 2 >= others.length,
      at: (slot: string) => [...found.values()].filter((e) => getTagValue(e, "d") === at[slots.indexOf(slot)]).sort(newest),
    };
  }
  /** How things stand in the account now, by the word of all relays. `world`: with its own save and its edits. */
  private async see(world?: string): Promise<Seen> {
    const got = await this.everywhere([indexSlot, olderSlot, keptSlot, ...(world ? [slot(world), editsSlot(world)] : [])]);
    const near = (name: string) => got.at(name).filter((e, _, all) => all[0]!.created_at - e.created_at <= SAME_TIME);
    const lists = near(indexSlot), { rows, marks } = await this.shelfOf(lists);
    const [book] = got.at(olderSlot), names = near(keptSlot);
    let older = this.older;
    if (book || names.length)
      try {
        const kept = await Promise.all(names.map(async (e) => unpackKept((await this.opened(e, keptSlot)).data)));
        older = withNames(book ? await unpackOlder((await this.opened(book, olderSlot)).data) : none(), ...kept, this.kept);
      } catch {
        this.check();
      }
    return { rows, marks, older, listed: lists.length > 0, tip: world ? got.at(slot(world))[0] : undefined, edits: world ? got.at(editsSlot(world))[0] : undefined, bitrelay: got.bitrelay, most: got.most };
  }
  private async readOlder(): Promise<Older> {
    const [book, names] = await Promise.all([olderSlot, keptSlot].map(async (s) => (await this.read({ "#d": [await this.address(s)], limit: 4 }))[0]));
    return this.olderFrom(book, names);
  }
  private async olderFrom(book?: NostrEvent, names?: NostrEvent): Promise<Older> {
    return withNames(book ? await unpackOlder((await this.opened(book, olderSlot)).data) : none(), names ? await unpackKept((await this.opened(names, keptSlot)).data) : [], this.kept);
  }
  /**
   * The newest save in each of these slots, as BitRelay and most other relays have them. A single relay may be behind, or
   * silent, and something written after a look at that one would undo what another device did.
   */
  private async surely(slots: string[]) {
    // Which relays are the owner's own.
    if (!this.own.length) await this.listed();
    const at = await Promise.all(slots.map((s) => this.address(s))), { here, there, enough } = await this.sides(at);
    if (!enough) throw new Late("BitRelay can't be reached. Older versions stay as they are. Try again later.");
    return at.map((d) => [here.at(d), there.at(d)].filter((e) => !!e).sort(newest)[0]);
  }
  private async sides(addresses: string[]) {
    const others = [...new Set([...this.own, ...DEFAULT_RELAYS])].filter((r) => r !== BITRELAY).slice(0, 8);
    const [here, there] = await Promise.all([this.standing([BITRELAY], addresses), this.standing(others, addresses)]);
    return { here, there, enough: here.answered > 0 && there.answered * 2 > others.length };
  }
  private async writeOlder(change: (now: Older) => Older) {
    for (let n = 0; ; n++) {
      const [book, names] = await this.surely([olderSlot, keptSlot]), o = await this.olderFrom(book, names);
      const next = change(this.device ? takeOver(o, this.device.id) : o);
      // What this device has begun to use is out of the list, also where another device wrote it back.
      next.free = next.free.filter((f) => !this.wasUsed(f));
      try {
        this.record = (await this.put(olderSlot, await packOlder(next), false, false, async () => {
          // A version named while this was being signed must not go.
          const now = await this.surely([olderSlot, keptSlot]);
          if (now[0]?.id !== book?.id || now[1]?.id !== names?.id) throw new Moved();
        })).id;
        this.older = next;
        return;
      } catch (e) {
        if (!(e instanceof Moved)) throw e;
        if (n === 2) throw new Late("Another device is changing the older versions at the same moment. Try again in a moment.");
      }
    }
  }
  /** The list of older versions, as last written. */
  private record = "";
  /** The owner was told how long a deleted world can be brought back. From the first time on the days count, for all its devices. */
  async startDays() {
    if (this.older && !this.older.limit) await this.writeOlder((o) => (o.limit ? o : { ...o, limit: Date.now() }));
  }
  /** Keep a version by hand under this name, or (no name) no longer. */
  async keep(event: string, name: string | null) {
    const look = async () => {
      const [book, names] = await this.surely([olderSlot, keptSlot]), o = await this.olderFrom(book, names);
      if (name !== null && goneFrom(o)(event)) throw Error("This version has just made room for a newer one.");
      return o;
    };
    let o = await look();
    for (let n = 0; ; n++) {
      const had = o.kept.find((k) => k.event === event);
      if ((had?.name ?? null) === name) break;
      const kept = mergeKept(o.kept, [{ event, name, at: Math.max(Date.now(), had ? had.at + 1 : 0) }]), was = JSON.stringify(o.kept);
      try {
        await this.put(keptSlot, await packKept(kept), false, false, async () => {
          o = await look();
          // Another device named one while this was being signed: both names stand.
          if (JSON.stringify(o.kept) !== was) throw new Moved();
        });
        o = withNames(o, kept);
        break;
      } catch (e) {
        if (!(e instanceof Moved)) throw e;
        if (n === 2) throw new Late("Another device is changing names at the same moment. Try again in a moment.");
      }
    }
    this.kept = o.kept;
    this.older = o;
    // Said to be kept is only what can be found.
    if (name !== null && (await this.index()).every((r) => r.event !== event)) throw new Late("Your list of worlds doesn't show this version just now. Try again in a moment.");
  }
  /** How many bytes the version last saved here takes at BitRelay. */
  size = 0;
  /** The same for one that is there already, as far as its first piece tells. */
  async sizeOf(event: string): Promise<number | undefined> {
    const e = (await this.read({ ids: [event] }))[0];
    if (!e) return;
    const { data } = await this.opened(e), o = JSON.parse(data) as { first?: unknown; ids?: unknown };
    return typeof o?.first === "string" && Array.isArray(o.ids) ? guessedBytes(o.first.length, o.ids.length, PART_CHARS) : savedBytes([data.length]);
  }
  /** The versions that would go now, in all worlds. */
  async wouldGo() {
    const rows = await this.index();
    return this.older ? allThatMayGo(rows, this.older, this.open()) : [];
  }
  /**
   * The owner said yes: these go, now and from here on by themselves. Only ones that were shown (`asked`, by their saves)
   * go now. First it is written down which they are, then they leave the list, and only later are their slots used.
   * `full`: BitRelay is, at so many bytes if that is known, so that one of the earlier days goes now where nothing else did.
   */
  async makeRoom(asked: ReadonlySet<string>, full: boolean | number = false) {
    const before = await this.index(), going = this.older ? allThatMayGo(before, this.older, this.open()).filter((r) => asked.has(r.event!)) : [];
    if (!this.older) throw new Late("The list of older versions couldn't be read. Nothing was let go.");
    this.isFull = !!full;
    if (typeof full === "number" && full > 1) this.roomSize = full;
    try {
      await this.release(before, going, true);
    } finally {
      this.isFull = false;
    }
    if (full) {
      const rows = await this.index(), last = [...rows].sort((a, b) => b.date - a.date)[0];
      const n = last ? (await this.slotsOf(last))[0]?.n ?? 1 : 1;
      await this.giveWay(rows, n, this.open());
      return before.length - (await this.index()).length;
    }
    return going.length;
  }
  /** Write down that these go, and then the list without them. */
  private async release(before: Entry[], going: Entry[], agreed = false) {
    try {
      await this.letGo(going, agreed);
    } catch (e) {
      if (!(e instanceof Full) || !going.length) throw e;
      // No relay has room for anything new. The list gets shorter first, then: nothing is written over by that.
      await this.clearList(before, going);
      try {
        await this.letGo(going, agreed);
      } catch (e) {
        await this.list(merge(going, await this.index())).catch(() => {});
        throw e;
      }
    }
    // They are hidden everywhere by now. Where this can't be written, the next save does it.
    await this.clearList(before).catch(() => this.check());
    await this.settled();
    // A full BitRelay didn't take what is new to it. The list is shorter now, so there is room for this one.
    if (this.missed.delete(this.record)) await this.writeOlder((o) => o).catch(() => this.check());
  }
  /**
   * The account is full on BitRelay, and the owner agreed that the earlier days go too then: one of them makes room for
   * the next save, the oldest it fits in. Never one of a world's newest, a named one or one in use, and only one that
   * takes up as much room on BitRelay: no other makes room there. Whether there is room for the next save.
   */
  private async giveWay(all: Entry[], pieces: number, open: ReadonlySet<string>) {
    const { device } = this;
    if (!earlierMayGo(this.older, this.roomSize) || !device) return (this.madeWay = false);
    const waiting = (least: number) => this.older!.free.filter((f) => f.by === device.id && !this.wasUsed(f) && f.n >= least);
    // A world grows a little from save to save. For one piece more there may be room.
    const least = Math.max(1, pieces - 1);
    if (!waiting(least).length) await this.letOneGo(all, least, pieces, open);
    return (this.madeWay = waiting(least).length > 0);
  }
  /** The oldest that takes up `pieces` on BitRelay. Else the one with the most, if it has `least`. */
  private async letOneGo(rows: Entry[], least: number, pieces: number, open: ReadonlySet<string>) {
    const could = allThatMayGo(rows, this.older!, open, 0).sort((a, b) => a.date - b.date);
    let best: { row: Entry; n: number } | undefined;
    for (let i = 0; i < could.length && !(best && best.n >= pieces); i += 8) {
      const some = could.slice(i, i + 8), slots = (await Promise.all(some.map((r) => this.slotsOf(r)))).flat();
      if (!slots.length) continue;
      const at = await Promise.all(slots.map((f) => this.places(f))), here = await this.standing([BITRELAY], at.flat());
      for (const [k, f] of slots.entries()) {
        // Whatever stands there now: it is replaced.
        const n = at[k]!.filter((d) => holdsMuch(here.at(d))).length;
        if (n >= least && (!best || (best.n < pieces && n > best.n))) best = { row: some.find((r) => r.event === f.event)!, n };
      }
    }
    if (!best) return;
    this.takes.set(best.row.event!, best.n);
    await this.release(rows, [best.row]);
  }
  private places = (f: Free) => Promise.all(Array.from({ length: f.n }, (_, n) => this.address("fg-v-" + f.base + (n ? "-" + n : ""))));
  /** How many of a version's pieces BitRelay has, where that was looked at. */
  private takes = new Map<string, number>();
  /** Write the list without the versions let go, and without these. Whether there were any in it. */
  private async clearList(known: Entry[] = [], going: Entry[] = []) {
    const [e] = await this.surely([indexSlot]);
    if (!e) return false;
    const { rows: listed, marks } = await unpackShelf((await this.opened(e, indexSlot)).data);
    this.marks = marks;
    const without = (rows: Entry[]) => withoutGone(rows, this.older).filter((r) => !going.some((g) => g.event === r.event));
    if (without(listed).length === listed.length) return false;
    await this.list(without(living(merge(known, listed), marks)));
    return true;
  }
  private async letGo(going: Entry[], agreed = false) {
    if (!this.older || (!agreed && !this.older.agreed)) return;
    const free: Free[] = [];
    for (let i = 0; i < going.length; i += 8) free.push(...(await Promise.all(going.slice(i, i + 8).map((r) => this.slotsOf(r)))).flat());
    await this.writeOlder((o) => {
      if (!agreed && !o.agreed) throw Error("Nobody agreed to this.");
      // Named on another device meanwhile: it stays.
      const at = Date.now(), go = new Set(going.map((r) => r.event!).filter((e) => !keptName(o, e))), was = goneFrom(o);
      const mine = free.filter((f) => go.has(f.event)).map((f) => ({ ...f, at })), bases = new Set(mine.map((f) => f.base));
      return {
        ...o,
        agreed: o.agreed || at,
        // Agreed to while it is full: for a room of this size.
        ...(agreed && this.isFull ? { earlier: at, room: this.roomSize ?? 1 } : { room: o.room && Math.max(o.room, this.roomSize ?? 0) }),
        full: this.isFull || this.bitrelay === "full" ? at : o.full,
        gone: [...[...go].filter((e) => !was(e)).map((event) => ({ event, at })), ...o.gone],
        free: [...mine, ...o.free.filter((f) => !bases.has(f.base))],
      };
    });
  }
  /** Where a version stands. One no relay has any more leaves nothing to use. */
  private async slotsOf(r: Entry): Promise<Free[]> {
    const e = (await this.read({ ids: [r.event!] }))[0];
    if (!e || !this.device) return [];
    const { slot: name, data } = await this.opened(e), ids = JSON.parse(data)?.ids;
    if (!/^fg-v-[0-9a-f]{24}$/.test(name) || !Array.isArray(ids)) return [];
    return [{ event: r.event!, base: name.slice(5), n: Math.min(ids.length + 1, this.takes.get(r.event!) ?? Infinity), by: this.device.id, at: Date.now() }];
  }
  /** Slots that turned out to hold something else. */
  private spent = new Set<string>();
  private wasUsed = (f: Free) => this.spent.has(f.base + f.event) || !!this.device?.used().includes(f.base + f.event);
  /** Until when slots used again may be written without another look, and which they are. `first`: what this device put in the first of them. */
  private until = 0;
  private held?: { base: string; event: string; first: string | null };
  /** What these relays hold at these addresses, newest first, and how many of them answered to the end. */
  private async standing(relays: string[], addresses: string[]) {
    const got = relays.length ? await this.query(relays, { kinds: [SAVE_KIND], authors: [this.owner], "#d": addresses }, 15000).catch(() => null) : null;
    this.check();
    const events = (got?.events ?? []).filter((e) => e.pubkey === this.owner && e.kind === SAVE_KIND && verifyEvent(e)).sort(newest);
    return { answered: relays.filter((r) => got?.relays[r] === "eose").length, at: (d: string) => events.find((e) => getTagValue(e, "d") === d) };
  }
  /**
   * What stands at these slots, and what everyone says about them, for `room` and `holds`. BitRelay itself must have the
   * list, and the newest list of older versions too before anything is used again (`behind`: it hasn't). No answer:
   * nothing is known. And most of the other relays must answer: a full BitRelay may have missed the newest saves.
   */
  private async look(bases: string[]) {
    const from = Date.now(), at = await Promise.all([indexSlot, olderSlot, keptSlot, ...bases.map((b) => "fg-v-" + b)].map((s) => this.address(s)));
    const { here, there, enough } = await this.sides(at), [list, book] = [here.at(at[0]!), here.at(at[1]!)];
    const newer = there.at(at[1]!), behind = !book || (!!newer && newer.created_at > book.created_at);
    if (!enough || !list || !(book ?? newer)) return;
    const listed = new Set<string | undefined>(), books: Free[][] = [], names: Kept[][] = [this.kept];
    for (const side of [here, there]) {
      // An older copy than BitRelay's has been replaced, and says nothing any more. A name counts wherever it stands.
      const l = side.at(at[0]!), b = side.at(at[1]!), n = side.at(at[2]!);
      if (l && l.created_at >= list.created_at) for (const r of (await unpackShelf((await this.opened(l, indexSlot)).data)).rows) listed.add(r.event);
      if (b && b.created_at >= (behind ? newer! : book).created_at) books.push((await unpackOlder((await this.opened(b, olderSlot)).data)).free);
      if (n) names.push(await unpackKept((await this.opened(n, keptSlot)).data));
    }
    const named = new Set(mergeKept(...names).filter((k) => k.name !== null).map((k) => k.event));
    return {
      from, books, behind, wanted: (event: string) => listed.has(event) || named.has(event),
      /** Whether nothing but these stands in the first slot: BitRelay has one of them, the others that or nothing. */
      only: (i: number, ids: (string | null)[]) => {
        const [mine, theirs] = [here, there].map((side) => side.at(at[3 + i]!)?.id);
        return !!mine && ids.includes(mine) && (!theirs || ids.includes(theirs));
      },
    };
  }
  /** BitRelay's word that the account is full is old, and slots wait for this save: it asks before it takes them. */
  private asksAgain(pieces: number) {
    const { older, device } = this;
    return !!older?.agreed && older.full > 0 && Date.now() - older.full >= FULL_FOR && pieces <= ASKS && !!device && fitting(older, device.id, pieces).some((f) => !this.wasUsed(f));
  }
  /** BitRelay had no room for a piece of this save. */
  private get refused() {
    return [...this.missed.values()].some((m) => m === "full" || m === "allowance");
  }
  /** Slots of a version let go that this device may take now: they are its own, no list has that version, no one named it, and it still stands there. */
  private async room(pieces: number): Promise<Free | undefined> {
    const older = this.older, mine = this.device?.id;
    if (!older?.agreed || !mine) return;
    const tries = fitting(older, mine, pieces).filter((f) => !this.wasUsed(f)).slice(0, 3);
    if (!tries.length) return;
    try {
      let got = await this.look(tries.map((f) => f.base));
      // An account full to the brim: BitRelay couldn't even take the last list of older versions.
      if (got?.behind) got = await this.shrink(tries.slice(-1)) ? await this.look(tries.map((f) => f.base)) : undefined;
      if (!got || got.behind) return;
      for (const [i, f] of tries.entries()) {
        if (!got.only(i, [f.event])) this.spent.add(f.base + f.event);
        else if (!got.wanted(f.event) && got.books.every((all) => all.some((x) => sameFree(x, f)))) return f;
      }
    } catch {
      this.check();
    }
  }
  /**
   * One piece of a version let go becomes nearly nothing: that frees room in the account, where another in its place
   * wouldn't. The same must hold as before its slots are used. Whether it was done.
   */
  private async shrink(free: Free[]): Promise<boolean> {
    const got = free.length ? await this.look(free.map((f) => f.base)) : undefined;
    const i = got ? free.findIndex((f, i) => got.only(i, [f.event]) && !got.wanted(f.event) && got.books.every((all) => all.some((x) => sameFree(x, f)))) : -1;
    if (i < 0) return false;
    const f = free[i]!, at = await this.places(f), here = await this.standing([BITRELAY], at), last = at.map((d) => holdsMuch(here.at(d))).lastIndexOf(true);
    if (last >= 0) await this.put("fg-v-" + f.base + (last ? "-" + last : ""), "-", false, true);
    await this.writeOlder((o) => ({ ...o, free: o.free.flatMap((x) => (!sameFree(x, f) ? [x] : last > 0 ? [{ ...x, n: last }] : [])) }));
    return last >= 0;
  }
  /**
   * Take these slots out of the list before anything is written there: from then on no device is given them. Whether it
   * worked. A device that can't note it down (it is full) takes none.
   */
  private async claim(f: Free): Promise<boolean> {
    const name = f.base + f.event;
    try {
      this.device!.use(name);
    } catch {
      return false;
    }
    try {
      await this.writeOlder((o) => {
        if (!o.free.some((x) => sameFree(x, f))) throw Error("Another device has these.");
        return { ...o, full: this.isFull ? Date.now() : o.full, free: o.free.filter((x) => x.base !== f.base) };
      });
      this.held = { base: f.base, event: f.event, first: null };
      this.until = 0;
      return true;
    } catch {
      this.device!.forget(name);
      this.check();
      return false;
    }
  }
  /**
   * Whether the slots this device writes in are still its own. Asked again at least every `LOOK`: another device may have
   * written the list of older versions at the same moment as this one, and it waits longer than that before it uses any.
   */
  private async holds(): Promise<boolean> {
    const { held, device } = this;
    if (!held || !device) return false;
    try {
      const got = await this.look([held.base]);
      if (!got || got.behind || !got.only(0, [held.event, held.first]) || got.wanted(held.event) || got.books.some((all) => all.some((f) => f.base === held.base && f.by !== device.id))) return false;
      this.until = got.from + LOOK;
      return true;
    } catch {
      this.check();
      return false;
    }
  }
  /** What a version before this one left over in the slots used again shrinks to nearly nothing. No harm if it can't. */
  async tidy() {
    const left = this.over, asked = this.askedIn;
    this.over = [];
    this.askedIn = "";
    try {
      for (const name of left) {
        if ((this.signings?.all().length ?? 0) > SAVE_LIMITS.hourly / 2) return;
        await this.put(name, "-", true);
      }
      // Only now, that no save holds them any more and nothing stands in them.
      if (asked) this.device?.keepEmpty(asked);
    } catch {
      /* It takes a little room. */
    }
  }
  private over: string[] = [];
  /** The slots in which this save asked for room and was refused. */
  private askedIn = "";
  private async tip(e: NostrEvent, world?: string): Promise<Tip> {
    const { slot: name, data } = await this.opened(e, world && slot(world));
    const tip = JSON.parse(data) as Tip;
    if (!validId(tip?.world) || name !== slot(tip.world) || !isHex64(tip.event) || !isHex64(tip.root)) throw Error("Not a Forge world address.");
    return tip;
  }
  /**
   * Take a world out of the list. Its own save stays, says when it was deleted, and keeps the whole history, so that
   * `restore` can bring everything back. Its own save is written first: if the list can't be, the world is still there.
   */
  async remove(world: string, known: Entry[]) {
    // The question also named what only this device has.
    const named = known.filter((r) => r.world === world), asked = named.filter((r) => r.event && r.address);
    const unreached = () => new Late("BitRelay can't be reached. Nothing was deleted. Try again later.");
    const mineOf = (rows: Entry[]) => withoutGone(merge(asked, rows), this.older).filter((r) => r.world === world);
    const early = await this.index().catch((e) => { throw e instanceof Late && e.message === UNREACHED ? unreached() : e; }), address = await this.address(slot(world));
    // Only what the question was about goes. Anything newer: nothing is deleted, and they are asked again.
    const look = async () => {
      const now = await this.see(world);
      if (!now.bitrelay) throw unreached();
      let mine = mineOf(merge(early, now.rows));
      const tip = now.tip && await this.tip(now.tip, world);
      if (tip && !tip.gone && mine.length && !mine.some((r) => r.event === tip.event)) mine = merge(mine, [await this.row(tip, address, mine)]);
      if (named.length && mine.some((r) => !named.some((a) => a.event === r.event || a.root === r.root))) throw new Changed(mine);
      return { mine, tip };
    };
    const first = await look(), { mine } = first;
    if (!mine.length) throw Error("This world isn't in your account.");
    const tip = first.tip ?? { event: mine[0].event!, root: mine[0].root, world };
    // Later than whatever was decided about it before, also where that device's clock was ahead.
    const at = Math.max(Date.now(), mine[0].date, ...this.marks.filter((m) => m.world === world).map((m) => m.at + 1));
    // Nearly always all of it. A history too long for one save loses its oldest versions, never the newest.
    let kept = mine, data = "";
    for (;;) {
      const rows = await packIndex(kept).catch(() => "");
      data = JSON.stringify({ event: tip.event, root: tip.root, world, gone: at, ...(rows ? { rows } : {}) });
      if (rows && fitsInSave(data)) break;
      kept = kept.slice(0, Math.floor(kept.length * 0.8));
      if (!kept.length) break;
    }
    await this.put(slot(world), data, false, false, async () => {
      const now = await look();
      if (now.tip?.event !== first.tip?.event || now.tip?.gone !== first.tip?.gone) throw new Changed(now.mine);
    });
    const rest = (await this.index()).filter((r) => r.world !== world), mark = { world, at, name: mine[0].name };
    let now: Entry[];
    try {
      now = await this.list(rest, [mark], (news) => { if (news.some((r) => r.world === world)) throw new Changed(news); });
    } catch (e) {
      if (!(e instanceof Changed)) throw e;
      // Saved elsewhere while it was being deleted: it stays, with all it had.
      now = await this.undo(mark, merge(mine, e.rows), rest);
      this.crossed.push({ world, how: "during" });
      return now;
    }
    this.here?.deleted({ world, at });
    // The question said for how long. Where that can't be noted, the days begin later.
    await this.startDays().catch(() => this.check());
    return now;
  }
  /** A deletion that somebody's save crossed doesn't hold. The time says to the device that deleted it which of the two it was. */
  private async undo(mark: Mark, mine: Entry[], rest: Entry[]) {
    const { world } = mark, last = mine.filter((r) => r.world === world).sort((a, b) => b.date - a.date)[0]!;
    await this.put(slot(world), JSON.stringify({ event: last.event, root: last.root, world }));
    return this.list(merge(rest, mine), [{ world, at: mark.at + 1, name: null }], undefined, world);
  }
  /** Somebody has pressed Save: a look that has written nothing yet makes way for it, and is made again another time. */
  yields: () => boolean = () => false;
  /**
   * What this device saved, named or deleted and the account doesn't show like that any more, because another device wrote
   * the list at the same moment. `rows`: the list as just read, `named`: what is kept by name here. A version goes back in
   * once on each visit, and never one that somebody took away: let go for room, or deleted by someone who saw it. Nothing is
   * done unless BitRelay and at least half of the others say how things stand. The list afterwards.
   */
  async mend(rows: Entry[]): Promise<Entry[]> {
    const { here } = this;
    if (!here) return rows;
    for (const g of here.gone) {
      const mark = this.marks.find((m) => m.world === g.world);
      if (!mark || mark.at < g.at || !rows.some((r) => r.world === g.world)) continue;
      // Brought back by a press of theirs, there is nothing to say. A save that crossed the deletion has the time right after it.
      if (mark.name !== null || mark.at === g.at + 1) this.crossed.push({ world: g.world, how: mark.name === null ? "during" : "after" });
      here.forget([], [g.world]);
    }
    const lost = here.saved.filter((s) => !here.once.has(s.event) && !rows.some((r) => r.event === s.event));
    const late = [...new Map(this.lateLists.splice(0).map((e) => [e.id, e])).values()].filter((e) => !this.listsRead.has(e.id)), unnamed = this.kept.filter((k) => k.name !== null && !here.once.has(k.event + "/name") && !this.older?.kept.some((o) => o.event === k.event && o !== k && o.at === k.at));
    if (!lost.length && !late.length && !unnamed.length) return rows;
    const now = await this.see();
    if (!now.most || !now.older || !now.listed) return rows;
    const tried: string[] = [], makesWay = () => {
      if (!this.yields()) return false;
      for (const event of tried) here.once.delete(event);
      this.lateLists.push(...late);
      for (const e of late) this.listsRead.delete(e.id);
      return true;
    };
    if (makesWay()) return rows;
    const back: Entry[] = [], away: string[] = [], alive = new Map<string, Mark>(), gone = goneFrom(now.older);
    // So many are remembered. Beyond that nobody can say any more what was let go, and an old one stays away.
    const oldest = now.older.gone.length >= GONE_SURE ? Math.min(...now.older.gone.map((g) => g.at)) : 0;
    const there = (e: string) => now.rows.some((r) => r.event === e);
    // Another device's, from a list that came too late to be joined when this one was written.
    const theirs = late.length ? (await this.shelfOf(late.sort(newest)).catch(() => (this.check(), { rows: [] as Entry[] }))).rows.map((r) => ({ world: r.world, event: r.event!, at: r.date })) : [];
    const wanted = [...lost, ...theirs.filter((t) => !here.once.has(t.event) && !rows.some((r) => r.event === t.event) && !lost.some((l) => l.event === t.event))].filter((s) => !there(s.event));
    for (const world of [...new Set(wanted.map((s) => s.world))].slice(0, 8)) {
      const seen = await this.see(world), tip = seen.tip && await this.tip(seen.tip, world).catch(() => undefined), mark = mergeMarks(now.marks, seen.marks).find((m) => m.world === world && m.name !== null);
      if (!seen.most) continue;
      const kept = tip?.gone && tip.rows ? (await unpackShelf(tip.rows)).rows : [], dead = deleted(merge(now.rows, seen.rows), mark ? [mark] : []).length > 0;
      for (const s of wanted.filter((s) => s.world === world)) {
        if (makesWay()) return rows;
        tried.push(s.event);
        here.once.add(s.event);
        if (gone(s.event) || s.at < oldest || kept.some((r) => r.event === s.event)) { away.push(s.event); continue; }
        const info = await this.exact(s.event).then((d) => d.info, () => undefined);
        this.check();
        if (!info || info.world !== world) continue;
        // Deleted by a device that had the version before it, and not this one: the two crossed. Anything else stays deleted.
        const crossed = tip?.gone ? kept.some((r) => r.root === info.parent) : tip?.event === s.event;
        if ((dead || tip?.gone) && !crossed) { away.push(s.event); continue; }
        back.push({ ...info, date: s.at, address: await this.address(slot(world)), event: s.event }, ...kept.filter((r) => r.event && r.address && !gone(r.event)));
        if (dead || tip?.gone) alive.set(world, mark ?? { world, at: tip!.gone!, name: info.name });
      }
    }
    if (makesWay()) return rows;
    here.forget(away);
    if (back.length) {
      for (const [world, mark] of alive) {
        const last = back.filter((r) => r.world === world).sort((a, b) => b.date - a.date)[0]!;
        await this.put(slot(world), JSON.stringify({ event: last.event, root: last.root, world }));
        this.crossed.push({ world, how: "saving" });
        this.marks = mergeMarks(this.marks, [{ world, at: mark.at + 1, name: null }]);
      }
      const all = await this.index();
      rows = await this.list(merge(back, all), [...alive.values()].map((m) => ({ world: m.world, at: m.at + 1, name: null })));
    }
    await this.mendNames(now.older).catch(() => this.check());
    return rows;
  }
  /** Names given on this device that another one wrote over at the same moment. One that was changed or taken off since is left as it is. */
  private async mendNames(older: Older) {
    const { here } = this;
    if (!here) return;
    const [, names] = await this.surely([olderSlot, keptSlot]), stand = names ? await unpackKept((await this.opened(names, keptSlot)).data) : [];
    const off = stand.filter((k) => k.name === null), oldest = off.length >= 50 ? Math.min(...off.map((k) => k.at)) : 0;
    const lost = this.kept.filter((k) => k.name !== null && k.at >= oldest && !here.once.has(k.event + "/name") && !stand.some((s) => s.event === k.event) && !goneFrom(older)(k.event));
    if (!lost.length) return;
    for (const k of lost) here.once.add(k.event + "/name");
    await this.put(keptSlot, await packKept(mergeKept(stand, lost)), false, false, async () => {
      const [, again] = await this.surely([olderSlot, keptSlot]);
      if (again?.id !== names?.id) throw new Late("Another device is changing names at the same moment.");
    });
  }
  /** Bring a deleted world back, with the history its own save kept. */
  async restore(world: string) {
    const address = await this.address(slot(world));
    const head = (await this.read({ "#d": [address], limit: 4 }))[0];
    if (!head) throw Error("This world's own save could not be found. Try again later.");
    const tip = await this.tip(head, world);
    const old = tip.rows ? (await unpackShelf(tip.rows)).rows.filter((r) => r.world === world && r.event && r.address) : [];
    const rows = old.some((r) => r.event === tip.event) ? old : merge(old, [await this.row(tip, address, old)]);
    const now = await this.index();
    const mark = { world, at: Math.max(Date.now(), ...this.marks.filter((m) => m.world === world).map((m) => m.at + 1)), name: null };
    const all = withoutGone(merge(rows, now), this.older);
    // Would it fit? Asked before anything is written.
    await packIndex(all, mergeMarks(this.marks, [mark]));
    // The history stays in there: should the list not get written, the next try still finds it. The next save writes over it.
    if (tip.gone) await this.put(slot(world), JSON.stringify({ event: tip.event, root: tip.root, world, ...(tip.rows ? { rows: tip.rows } : {}) }));
    this.here?.forget([], [world]);
    return this.list(all, [mark], undefined, world);
  }
  /**
   * Write the list. Signing can take a while, so the account is looked at once more right before it goes out: what another
   * device wrote meanwhile is joined in, and it is signed again. `look`: told of versions no list had shown before.
   * `stays`: a world that is in it whatever another device decided meanwhile, because it was saved or brought back just now.
   */
  private async list(rows: Entry[], own: Mark[] = [], look?: (news: Entry[]) => void, stays?: string) {
    let marks = mergeMarks(this.marks, own);
    const joined = (all: Entry[], decided: Mark[], older = this.older) => {
      const m = stays && deleted(all, decided).find((m) => m.world === stays);
      marks = m ? mergeMarks(decided, [{ world: m.world, at: m.at + 1, name: null }]) : mergeMarks(decided);
      return withoutGone(living(all, marks), older);
    };
    rows = joined(rows, marks);
    for (let n = 0; ; n++)
      try {
        await this.put(indexSlot, await packIndex(rows, marks), false, false, async () => {
          const now = await this.see(), had = new Set([...this.known, ...rows.map((r) => r.event)]), was = JSON.stringify([rows, marks]);
          const news = now.rows.filter((r) => !had.has(r.event!));
          if (news.length) look?.(news);
          rows = joined(merge(rows, news), mergeMarks(marks, now.marks), now.older);
          if (JSON.stringify([rows, marks]) !== was) throw new Moved();
        });
        return await this.index();
      } catch (e) {
        if (!(e instanceof Moved)) throw e;
        if (n === 2) throw new Late("Another device is saving at the same moment. Try again in a moment.");
      }
  }
  private async row(tip: Tip, address: string, others: Entry[]): Promise<Entry> {
    const { info } = await this.exact(tip.event);
    if (info.root !== tip.root || info.world !== tip.world) throw Error("Wrong revision.");
    return { ...info, date: Math.max(info.date, ...others.map((r) => r.date + 1)), address, event: tip.event };
  }
  /**
   * Look for worlds the list has lost. A relay can't say which save is whose world (the address is made from the
   * owner's key), so all of the account's saves are read and opened, but for the versions the list has. A world whose
   * newest version the list lacks is put back, and so is an older version that is whole. Not one that was deleted or let go.
   *
   * Every relay sends the same large pieces, so the owner's own relays are asked first, and the usual ones only when
   * some of those didn't answer, or in the next stretch. One look reads at most `stretch` pages: pass `next` to go on.
   */
  async lookForMissing(told: (looked: number, found: number) => void = () => {}, stopped: () => boolean = () => false, from?: Look): Promise<Looked> {
    const rows = await this.index();
    const own = this.own.slice(0, 8), usual = DEFAULT_RELAYS.filter((r) => !own.includes(r)).slice(0, 8 - own.length);
    const at: Look = from ?? { walks: (own.length ? [own, usual] : [usual]).filter((w) => w.length), heads: new Map(), seen: new Set(), silent: new Set(), asked: [] };
    const deletedNow = new Set(this.marks.filter((m) => m.name !== null && !rows.some((r) => r.world === m.world)).map((m) => m.world));
    const found: Entry[] = [];
    let broken = 0, newer = 0;
    // First pieces of versions the list doesn't have, and the worlds whose own save says they were deleted.
    const alone: string[] = [], dead = new Set<string>(), letGone = this.older && goneFrom(this.older), listed = new Set(rows.map((r) => r.event));
    const surelyKept = (event: string, at: number) => !!letGone && !letGone(event) && !(this.older!.gone.length >= GONE_SURE && at < Math.min(...this.older!.gone.map((g) => g.at)));
    const most = () => at.asked.every((w) => w.filter((r) => !at.silent.has(r)).length * 2 > w.length);
    const all = () => at.asked.flat().every((r) => !at.silent.has(r));
    for (let n = 0; n < this.stretch && at.walks.length && !stopped(); n++) {
      const walk = at.walks[0], answering = walk.filter((r) => !at.silent.has(r));
      // One that ran out of time isn't waited for again on every page. A page can be 2 MB from each relay.
      const relays = answering.length ? answering : walk;
      if (!at.asked.includes(walk)) at.asked.push(walk);
      const got = await this.query(relays, { kinds: [SAVE_KIND], authors: [this.owner], limit: PAGE, ...(at.until === undefined ? {} : { until: at.until }) }, 15000);
      this.check();
      for (const r of relays) if (got.relays[r] !== "eose") at.silent.add(r);
      // A relay that doesn't keep to `until` would send the same page for ever.
      const page = got.events.filter((e) => e.kind === SAVE_KIND && e.pubkey === this.owner && (at.until === undefined || e.created_at <= at.until)).sort(newest);
      let fresh = 0;
      for (const e of page) {
        if (stopped()) break;
        if (at.seen.has(e.id)) continue;
        at.seen.add(e.id);
        fresh++;
        const d = getTagValue(e, "d") ?? "", old = at.heads.get(d);
        if ((!old || newest(e, old) < 0) && verifyEvent(e)) {
          at.heads.set(d, { id: e.id, created_at: e.created_at });
          // Another site's save opens to nothing here.
          const opened = listed.has(e.id) || letGone?.(e.id) ? null : await this.signer.open(e);
          this.check();
          if (opened && /^fg-v-[0-9a-f]{24}$/.test(opened.slot) && surelyKept(e.id, e.created_at * 1000)) alone.push(e.id);
          if (opened && /^fg-h-[0-9a-f]{24}$/.test(opened.slot))
            try {
              const tip = await this.tip(e), here = rows.filter((r) => r.world === tip.world);
              if (tip.gone) dead.add(tip.world);
              if (!tip.gone && !deletedNow.has(tip.world) && !here.some((r) => r.event === tip.event || r.root === tip.root)) found.push(await this.lost(tip, d, here));
            } catch (e) {
              this.check();
              if (/newer Forge/.test(String(e))) newer++;
              else broken++;
            }
        }
        told(at.seen.size, found.length);
      }
      // Stopped in the middle of a page: that page is read again when the look goes on.
      if (stopped()) break;
      if (page.length) {
        // Each relay sent its newest `PAGE` at most, so down to the `PAGE`th newest of all nothing was left out by any.
        const next = page[Math.min(page.length, PAGE) - 1].created_at;
        at.until = fresh && next !== at.until ? next : next - 1;
      } else {
        at.until = undefined;
        at.walks.shift();
        // The owner's own relays all answered: the usual ones are for whoever wants to go on.
        if (all()) break;
      }
    }
    // The deletion of a world is newer than its versions, so by now it has been seen.
    for (const event of alone) {
      if (found.some((r) => r.event === event)) continue;
      // A save that was broken off is no version: nothing is said about it.
      const info = await this.exact(event).then((d) => d.info, () => undefined);
      this.check();
      if (!info || dead.has(info.world) || deletedNow.has(info.world) || [...rows, ...found].some((r) => r.world === info.world && r.root === info.root)) continue;
      found.push({ ...info, address: await this.address(slot(info.world)), event });
      told(at.seen.size, found.length);
    }
    const list = found.length ? await this.list(merge(await this.index(), found)) : rows;
    const between = at.walks.length > 0 && at.until === undefined && !stopped();
    return { rows: list, found, broken, newer, read: at.seen.size, stopped: at.walks.length > 0 && stopped(), sure: (between || !at.walks.length) && most(),
      own: between, next: at.walks.length ? at : undefined };
  }
  /** A found version keeps its own date, so an older one never takes a newer one's place. Unless it says it came next. */
  private async lost(tip: Tip, address: string, here: Entry[]): Promise<Entry> {
    const row = await this.row(tip, address, []);
    return here[0] && row.parent === here[0].root ? { ...row, date: Math.max(row.date, here[0].date + 1) } : row;
  }
  /**
   * `reused`: into slots used again, which must still be this device's. `smaller`: over a piece let go, to free its room.
   * `still`: asked once it is signed, right before it is sent. If it throws, nothing goes out.
   */
  private async put(name: string, data: string, reused = false, smaller = false, still?: () => Promise<unknown>) {
    if (!fitsInSave(data)) throw Error("Too large for account sync. Use Save to Files.");
    const d = await this.address(name);
    this.check();
    // Only a world's pieces have a slot of their own. An older pointer or list must never be sent after a newer one.
    const mine = this.owner + "/" + name, piece = name.startsWith("fg-v-"), kept = piece ? signedHere.get(mine) : undefined;
    const e = kept?.data === data ? kept.event : await this.signed(name, data);
    if (!e || !verifyEvent(e) || e.kind !== SAVE_KIND || e.pubkey !== this.owner || getTagValue(e, "d") !== d) {
      this.unsigned = true;
      throw new Unsigned();
    }
    if (piece) signedHere.set(mine, { event: e, data });
    if (reused && this.held && name === "fg-v-" + this.held.base) this.held.first = e.id;
    await still?.();
    this.check();
    this.wrote?.();
    // Relays can say they took it before they show it. Ask again, and send the same one again. Never sign a second.
    let took = false;
    const { at } = this.took.get(e.id) ?? this.took.set(e.id, { address: d, at: new Set() }).get(e.id)!;
    const heard: string[] = [], hear = (relays: Record<string, string>) => {
      heard.push(...Object.values(relays));
      for (const [r, s] of Object.entries(relays)) if (s === "ok") at.add(r); else this.refusals?.add(r, e.id, s);
      const said = relays[BITRELAY];
      if (said) this.mute = said === "timeout";
      if (said === "ok") {
        this.missed.delete(e.id);
        this.taken.add(e.id);
        this.tookMore ||= [...this.missed.values()].includes("allowance");
      } else if (said && saysFull(said)) {
        this.missed.set(e.id, saysMine(said) ? "full" : "relay");
        this.roomSize = saysRoom(said) ?? this.roomSize;
      }
      else if (said && saysAllowance(said)) this.missed.set(e.id, "allowance");
      else if (said && saysToday(said)) this.missed.set(e.id, "today");
    };
    // Once another relay has it, BitRelay is waited for only half a second more. What it says after that counts as well.
    const publish: typeof publishEvent = async (relays, event, ms, o) => {
      let told!: () => void;
      const late = new Promise<void>((done) => (told = done));
      const got = await this.publish(relays, event, ms, { ...o, onLate: (l) => { hear(l); o?.onLate?.(l); if (BITRELAY in l) told(); } });
      hear(got.relays);
      if (relays.includes(BITRELAY) && !(BITRELAY in got.relays)) {
        this.unheard.add(late);
        void late.then(() => this.unheard.delete(late));
      }
      return got;
    };
    // It said so for a piece before this one. What it still took of a version it can't have whole would only use up the room.
    const without = piece && !reused && !smaller && this.bitrelay === "full", usual = without ? DEFAULT_RELAYS.filter((r) => r !== BITRELAY) : DEFAULT_RELAYS;
    if (without) this.missed.set(e.id, "full");
    for (const [n, wait] of this.waits.entries()) {
      if (wait) await this.rest(wait);
      this.check();
      // Signing may have taken a while, or this page slept, and another device was given these slots.
      if (reused && Date.now() > this.until && !await this.holds()) throw new Late("Paused.");
      if (!took || n > 2) {
        const sent = await sendWell(e, { own: without ? this.own.filter((r) => r !== BITRELAY) : this.own, usual, publish, query: this.query });
        took = sent.took > 0 || took;
        // Once it was full, the relay book leaves it out for a while. But it takes what stands in the place of an older save.
        // Another relay has it by now: then BitRelay gets half a second here too, and none where it is silent. What it says later counts.
        if (!without && !sent.relays.includes(BITRELAY)) {
          const alone = publish([BITRELAY], e).then((got) => got.relays[BITRELAY] === "ok", () => false);
          if (!took) took = await alone;
          else {
            const over = alone.then(() => {});
            this.unheard.add(over);
            void over.then(() => this.unheard.delete(over));
            if (!this.mute) await Promise.race([over, this.rest(RELAY_PICK.oneMoreMs)]);
          }
        }
      }
      if (!took && heard.some(saysFull)) throw new Full();
      if (!took && heard.some(saysToday)) throw new Today();
      if (!took) continue;
      const back = await this.read({ "#d": [d], limit: 4 }).then((all) => all[0], () => undefined);
      this.check();
      if (back?.id !== e.id) continue;
      if ((await this.opened(back, name)).data !== data) throw Error("Could not confirm this revision. Refresh and retry.");
      signedHere.delete(mine);
      return e;
    }
    throw new Late(took ? "Your relays haven't shown the save yet." : "No relay confirmed the save.");
  }
  /**
   * Signed by BitLogin. Refused because this page asked too often this minute: it waits, and asks once more. BitLogin gives
   * no reason for a no (or says "slow", from some version on), so its limits are told by what was signed here: with that many
   * in the minute or the hour it is the limit, and nobody was asked. Else nothing: the signature wasn't given.
   */
  private async signed(name: string, data: string) {
    if (!maySign(name)) throw new Stuck(ONLY_FOLDER);
    if (this.asksOnce && this.unsigned) return null;
    for (let again = false; ; again = true) {
      const e = await this.signer.save(name, data), slow = !e && this.slow();
      this.check();
      const times = this.signings ?? signedAt.get(this.owner) ?? new Signings(), now = Date.now();
      if (!this.signings) signedAt.set(this.owner, times);
      if (e) {
        times.add(now);
        return e;
      }
      const hour = times.all(now), lately = hour.filter((t) => now - t < SAVE_LIMITS.perMs);
      if (hour.length >= SAVE_LIMITS.hourly - 1)
        throw new Late("BitLogin takes no more saves this hour.", hour[Math.max(0, hour.length - SAVE_LIMITS.hourly)] + 3600_000 + 1500);
      if (!slow && lately.length < SAVE_LIMITS.burst - 1) return null;
      if (again) throw new Late("BitLogin takes no more saves right now.");
      const free = (lately[Math.max(0, lately.length - SAVE_LIMITS.burst)] ?? now) + SAVE_LIMITS.perMs + 1500 - now;
      this.told({ ...this.going, wait: Math.ceil(free / 1000) });
      await this.rest(free);
      this.check();
      this.told(this.going);
    }
  }
  private going: Going = { done: 0, of: 0 };
  /** The last save brought a world back that had been deleted elsewhere, with so many versions. */
  revived: { world: string; versions: number } | undefined;
  /** What this device saved and deleted in the account. Without it nothing is put back. */
  here: SavedHere | undefined;
  /** Worlds that are still here though they were deleted: `during`, another device saved one at that moment, or `after` it. */
  crossed: Crossed[] = [];
  /** Whether this piece is in the account as it should be. */
  private async there(event: string, name: string, data: string) {
    const e = (await this.read({ ids: [event] }))[0];
    if (!e || (await this.opened(e, name)).data !== data) return false;
    if (!this.took.has(event)) this.took.set(event, { address: getTagValue(e, "d")!, at: new Set(), before: true });
    return true;
  }
  /**
   * Save a version into the account. `over`: versions made here on the way to this one that were never confirmed
   * (`unconfirmed`); one of them may have got as far as the world's own save, and is no other device's work.
   */
  async save(doc: Document, known: Entry[], over: string[] = []): Promise<Entry[]> {
    this.missed.clear();
    this.taken.clear();
    this.took.clear();
    this.thin = undefined;
    this.tookMore = this.madeWay = this.isFull = this.mute = this.already = this.handed = false;
    this.revived = undefined;
    try {
      return await this.write(doc, known, over);
    } catch (e) {
      if (e instanceof Full && await this.makeWay(doc.info.world).catch(() => (this.check(), false))) throw new Full(Date.now() + SETTLED + 10_000);
      throw e;
    }
  }
  /** Full, and older versions were let go: the next try begins in their place. Whether there is any. */
  private async makeWay(world: string) {
    const mine = this.device?.id, state = this.unsent?.of(world);
    if (!mine || !this.older?.agreed || state?.reused) return false;
    // Let go, but still in the list: their places can be used once it is written without them.
    if (await this.clearList()) return true;
    // There was one, and it couldn't be used: nothing changes by asking again soon.
    if (fitting(this.older, mine, 1).some((f) => !this.wasUsed(f))) return false;
    const could = (o: Older) => takeOver(o, mine).free.some((f) => f.by === mine && !this.wasUsed(f));
    if (!could(this.older) && !(this.bitrelay === "full" && await this.giveWay(await this.index(), this.going.of, this.open()))) return false;
    if (this.older.free.some((f) => f.by !== mine)) await this.writeOlder((o) => o);
    if (state) this.unsent!.put({ info: state.info, over: state.over, ids: [] });
    return true;
  }
  /** Whether this version is known to have no table. Asked for a save without one, which would drop it. */
  plain: (r: { world: string; root: string; event: string }) => Promise<boolean> = async () => true;
  /** Up to where the newest version in the person's own folder goes, where there is one. */
  filed: (world: string) => Promise<Record<string, number> | undefined> = async () => undefined;
  /** Whether this save may bring its world back, deleted at `at`. `during`: while the save was on its way. */
  undoes: (at: number, during: boolean) => boolean = () => true;
  private async write(doc: Document, known: Entry[], over: string[]): Promise<Entry[]> {
    const { world, root } = doc.info;
    // Begun before: it goes on as the same version, with the date it had, so that its pieces are the same.
    const begun = this.unsent?.of(world), before = begun?.info;
    const same = before && before.root === root && before.name === doc.info.name && before.parent === doc.info.parent ? begun : undefined;
    if (same) doc = { ...doc, info: same.info };
    const ours = new Set([root, doc.info.parent, ...over, ...(same?.over ?? [])]);
    const { event: _, address: __, ...info } = doc.info as Entry;
    let state: Sending = { info, over: [...new Set([...over, ...(same?.over ?? [])])].slice(0, 64), ids: same?.ids ?? [], ...(same?.base ? { sum: same.sum, base: same.base, reused: same.reused } : {}) };
    const note = (more: Partial<Sending> = {}) => this.unsent?.put((state = { ...state, ...more }));
    // One with names never goes without them: the edits made on it speak of those names, and nobody could put them onto it again.
    const packed = await pack(privateFile(doc), PRIVATE_BYTES), parts = cutUp(packed, this.most.chars);
    this.size = savedBytes(parts.map((p) => p.length));
    // Looked at before anything is sent: the first piece goes last, and the others would lie there for nothing.
    if (!parts.length || parts.length > this.most.parts || !fitsInSave(firstOf(parts[0]!, parts.slice(1).map(() => "0".repeat(64))))) throw new Stuck("Too large for your account. Save to Files keeps it.", true, Date.now() + 3600_000);
    note();
    this.told((this.going = { done: 0, of: parts.length }));
    const remote = await this.index();
    this.hadPlace = !!this.older?.agreed && !!this.device && fitting(this.older, this.device.id, 1).some((f) => !this.wasUsed(f));
    const cached = withoutGone(living(known.filter((row) => row.event && row.address), this.marks), this.older);
    let all = merge(cached, remote);
    const conflict = remote.find((r) => r.world === world);
    if (
      conflict &&
      !ours.has(conflict.root) &&
      !cached.some((r) => r.event === conflict.event)
    )
      throw new Newer("Another device saved changes. Refresh, then open them or use Save As.");
    const [address, beside] = await Promise.all([this.address(slot(world)), this.address(editsSlot(world))]);
    const [current, edits] = await this.tops(address, beside);
    const stopFor = (at: number, during: boolean) => {
      if (this.undoes(at, during)) return;
      if (!this.marks.some((m) => m.world === world && m.at >= at)) this.marks = mergeMarks(this.marks, [{ world, at, name: doc.info.name }]);
      throw new Since(at);
    };
    /** Deleted elsewhere: this save brings it back, with every version its own save kept. That one is about to be written over. */
    const revive = async (tip: Tip) => {
      const old = tip.rows ? (await unpackShelf(tip.rows)).rows.filter((r) => r.world === world && r.event && r.address) : [];
      const back = withoutGone(old.some((r) => r.event === tip.event) ? old : merge(old, [await this.row(tip, address, old)]), this.older);
      all = merge(all, back);
      this.revived = { world, versions: back.length };
    };
    /** Whether these edits are all in what is saved here. Else nothing goes over them. */
    const allIn = async (e: NostrEvent) => { if (!covers(holds(doc.made), readSlotHead((await this.opened(e, editsSlot(world))).data).upTo)) throw new Newer("This world has newer changes in your account. Open it again, or Save As a copy."); };
    /** The same for a version in their own folder: none of its work is left out by this save. */
    const allFiled = async () => { const there = await this.filed(world); this.check(); if (there && !covers(holds(doc.made), there)) throw new Newer("This world has newer changes in your account. Open it again, or Save As a copy."); };
    let currentEvent: string | undefined, currentRoot: string | undefined, whole: string | undefined;
    // The list alone can say it, too: a slow relay may still give the world's own save of before.
    const mark = conflict ? undefined : this.marks.find((m) => m.world === world && m.name !== null);
    if (mark) stopFor(mark.at, false);
    if (current) {
      const tip = JSON.parse((await this.opened(current, slot(world))).data) as Tip;
      currentEvent = tip.event;
      currentRoot = tip.root;
      // Two versions that came apart are both in the list. Who goes on from the newer one doesn't write over anything unseen.
      const apart = conflict && ours.has(conflict.root) && remote.some((r) => r.event === tip.event);
      if (!tip.gone && !ours.has(tip.root) && !apart) throw new Newer("Newer version available. Open it or Save As a copy.");
      if (tip.gone) {
        stopFor(tip.gone, false);
        await revive(tip);
      }
      // All of it but the list got there last time.
      if (tip.root === root && !tip.gone && await this.exact(tip.event).then((d) => d.info.root === root, () => false)) whole = tip.event;
      // The same for a version before this one: the list has it from now on.
      const lost = tip.root !== root && !tip.gone && !all.some((r) => r.event === tip.event) && known.find((r) => r.world === world && r.root === tip.root);
      if (lost) all = merge(all, [{ ...lost, event: tip.event, address }]);
    }
    // What this save goes over: by the world's own save, else by the list.
    const under = currentEvent ? { root: currentRoot!, event: currentEvent } : all.find((r) => r.world === world && r.event);
    if (!doc.made && under?.event && !await this.plain({ world, root: under.root, event: under.event })) throw new Untabled(under.event);
    if (edits) await allIn(edits);
    await allFiled();
    const prior = all.find((r) => r.world === world && r.root === root);
    // Nothing to do where all of it is there. A piece of it is gone: it is sent anew, which makes the world whole again.
    if (prior && conflict?.root === root && currentEvent === prior.event && !this.revived && await this.exact(prior.event!).then(() => true, (e) => { if (e instanceof Late) throw e; return false; })) {
      this.already = true;
      this.unsent?.drop(world);
      return all;
    }
    const listOnly = !!whole;
    /** The pieces, and those that were sent as new ones. */
    let anew: (string | null)[] = [], parted: (string | null)[] = [];
    if (!whole) {
      // Every version has slots of its own. The first piece is written last: with it, all of them can be read.
      const sum = await sha256Hex(packed);
      let from = state.sum === sum && state.base ? { base: state.base, ids: [...state.ids], reused: state.reused } : undefined;
      // Slots used again, on a later visit: only while they are still this device's.
      if (from?.reused) {
        const base = from.base.slice(5), event = this.device?.used().find((s) => s.startsWith(base))?.slice(base.length);
        this.held = event ? { base, event, first: from.ids[0] ?? null } : undefined;
        if (!await this.holds()) from = undefined;
      }
      const place = async () => {
        const free = await this.room(parts.length);
        return free && await this.claim(free) ? { base: "fg-v-" + free.base, ids: [], reused: free.n } : undefined;
      };
      let asks = !from?.reused && this.asksAgain(parts.length), left: string[] = [];
      from ??= (asks ? undefined : await place()) ?? { base: "fg-v-" + ((asks && this.device!.emptied()) || id()), ids: [], reused: undefined };
      let { base, ids, reused }: { base: string; ids: (string | null)[]; reused?: number } = from;
      if (!reused) this.held = undefined;
      const done = () => this.told((this.going = { done: ids.filter(Boolean).length, of: parts.length }));
      const send = async (n: number, name: string, data: string) => {
        const got = ids[n];
        if (!got || !await this.there(got, name, data)) {
          ids[n] = null;
          ids[n] = (await this.put(name, data, !!reused)).id;
          note({ ids: Array.from({ length: parts.length }, (_, i) => ids[i] ?? null) });
        }
        done();
      };
      const sendAll = async () => {
        note({ sum, base, ids, reused });
        for (let i = 1; i <= parts.length; i++) {
          const n = i % parts.length;
          try {
            await send(n, n ? base + "-" + n : base, n ? parts[n] : firstOf(parts[0]!, ids.slice(1)));
          } catch (e) {
            if (!asks || !(e instanceof Full)) throw e;
          }
          if (asks && !n) await this.settled();
          if (asks && (!ids[n] || this.refused)) return false;
        }
        return true;
      };
      if (!await sendAll()) {
        // Still full. What did fit there shrinks again afterwards, and the save stands where an older one stood.
        asks = false;
        this.isFull = true;
        const to = await place();
        if (to) {
          await this.settled();
          left = ids.flatMap((e, n) => (e && this.taken.has(e) ? [n ? base + "-" + n : base] : []));
          this.askedIn = base.slice(5);
          this.missed.clear();
          ({ base, ids, reused } = to);
        }
        await sendAll();
      }
      whole = ids[0]!;
      if (reused) left.push(...Array.from({ length: Math.max(0, reused - parts.length) }, (_, i) => base + "-" + (parts.length + i)));
      this.over = left;
      parted = ids;
      if (!reused) anew = ids;
    }
    const event = whole;
    // Look again once the world's own save is signed, right before it goes out. Never silently replace another device's newer head.
    const look = async () => {
      const now = await this.see(world), tip = living(now.rows, now.marks).find((r) => r.world === world);
      // A slow relay may show one look what it hides from the other. Only a version that wasn't made here is another device's.
      const slow = () => new Late("Your relays don't agree on this world's last version yet.");
      if (tip && tip.event !== conflict?.event && tip.root !== root && (!conflict || tip.date > conflict.date)) throw ours.has(tip.root) ? slow() : new Newer("World changed while saving. Refresh or Save As.");
      const { tip: last, edits: lastEdits } = now;
      if (last?.id !== current?.id) {
        const its = last && (!current || newest(last, current) < 0) ? await this.tip(last, world) : undefined;
        if (!its || (ours.has(its.root) && !its.gone)) throw slow();
        if (!its.gone) throw new Newer("Another device saved during upload. Refresh or Save As.");
        stopFor(its.gone, true);
        await revive(its);
      }
      // A slow relay may give the edits one time and not the other. Only ones that weren't looked at yet say anything.
      if (lastEdits && lastEdits.id !== edits?.id) await allIn(lastEdits);
      await allFiled();
      all = merge(all, now.rows);
      this.marks = mergeMarks(this.marks, now.marks);
      if (now.older) this.older = now.older;
    };
    let tipId: string | undefined;
    if (listOnly) {
      await look();
      tipId = currentEvent && current!.id;
    } else tipId = (await this.put(slot(world), JSON.stringify({ event, root, world }), false, false, look)).id;
    // Later than the version before it, and than a deletion: a world saved after it was deleted is kept.
    const after = Math.max(0, ...(conflict ? [conflict.date + 1] : []), ...(this.revived ? all.filter((r) => r.world === world).map((r) => r.date + 1) : []), ...this.marks.filter((m) => m.world === world).map((m) => m.at + 1));
    const row = { ...doc.info, date: Math.max(doc.info.date, after), address, event };
    const confirmed = await this.list(merge(all, [row]), [], undefined, world);
    if (confirmed.find((r) => r.world === world)?.event !== event) throw new Late("Your list of worlds doesn't show this version yet.");
    // A relay can lose a piece between the look at it and the list. Said to be saved is only what can be opened again, whole.
    const again = await this.exact(event).catch((e) => { this.check(); if (e instanceof Late) throw e; });
    if (again?.info.root !== root || again.info.world !== world) throw new Late("Your relays don't show all of this save yet.");
    this.unsent?.drop(world);
    this.here?.add({ world, event, at: confirmed.find((r) => r.event === event)!.date });
    await this.settled();
    // Sent on an earlier visit: then nobody here heard who took it, and it is looked at like one that is missing.
    const made: Piece[] = listOnly ? await this.piecesOf(event).catch(() => []) : parted.flatMap((id) => (id && this.took.has(id) ? [[id, this.took.get(id)!.address] as Piece] : []));
    const thin = () => [...made, ...(tipId ? [[tipId, address] as Piece] : [])].filter(([id]) => !inTwoPlaces(this.took.get(id)?.at ?? []));
    // The second yes often comes a moment after the first: nobody has to read of it. What went out on an earlier visit gets none any more.
    for (let n = 0; n < 10 && !listOnly && thin().some(([id]) => !this.took.get(id)?.before) && this.lateYes; n++) await new Promise((done) => setTimeout(done, this.lateYes / 10));
    this.check();
    this.thin = thin();
    // Older ones go by themselves once the owner has agreed, a few at a time: it takes a signature. Only now that the new one is there.
    const going = this.older?.agreed ? mayGo(confirmed.filter((r) => r.world === world), this.older, new Set([...this.open(), ...ours].filter((r): r is string => !!r))) : [];
    if (going.length >= 3) await this.letGo(going.filter((r) => confirmed.filter((o) => o.event === r.event).length === 1)).catch(() => {});
    // Full, or it was not long ago: the next save needs a place, too.
    if (this.older?.full && !this.missed.size && anew.length && anew.every((e) => !!e && this.taken.has(e)))
      // There is room again: nothing more goes for the sake of the next save.
      await this.writeOlder((o) => ({ ...o, full: 0 })).catch(() => this.check());
    else if (this.bitrelay === "full" || (this.older && Date.now() - this.older.full < FULL_FOR))
      await this.giveWay(withoutGone(confirmed, this.older), parts.length, new Set([...this.open(), ...ours].filter((r): r is string => !!r))).catch(() => this.check());
    return withoutGone(confirmed, this.older);
  }
  async exact(event: string) {
    if (!isHex64(event)) throw Error("Invalid revision.");
    const e = (await this.read({ ids: [event] }))[0];
    if (!e) throw Error("Missing account revision.");
    const { slot: name, data } = await this.opened(e);
    const o = JSON.parse(data);
    if (
      !/^fg-v-[a-f0-9]{24}$/.test(name) ||
      o?.format !== "forge-chunks/1" ||
      typeof o.first !== "string" ||
      !Array.isArray(o.ids) ||
      o.ids.length >= READ_PARTS ||
      !o.ids.every(isHex64)
    )
      throw Error("This is not an editable Forge revision.");
    const ids: string[] = o.ids, tail: (NostrEvent | undefined)[] = [];
    // A relay answers only so many questions at once.
    for (let i = 0; i < ids.length; i += 15) tail.push(...(await Promise.all(ids.slice(i, i + 15).map(async (id) => (await this.read({ ids: [id] }))[0]))));
    let packed = o.first;
    for (const i of ids.keys()) {
      const part = tail[i];
      if (!part) throw Error("One part of the save is missing.");
      packed += (await this.opened(part, name + "-" + (i + 1))).data;
    }

    return fromPrivate(await unpack(packed, await countsPacked(o.first) ? PACKED_BYTES : PRIVATE_BYTES));
  }
  /**
   * What can be said of a version that didn't come whole: it has a table (`there`), it is of a newer Forge (`newer`), or
   * there is none that a save could lose (`none`): its first piece says so, or it is nowhere any more. Nobody can say: `Late`.
   */
  async tableOf(event: string): Promise<"there" | "newer" | "none"> {
    let e: NostrEvent | undefined = (await this.read({ ids: [event] }))[0];
    if (!e) {
      // BitRelay's silence counts for nothing in a look. Before a version is given up it has to say so itself.
      const got = await this.query([BITRELAY], { kinds: [SAVE_KIND], authors: [this.owner], ids: [event] }, 15000).catch(() => null);
      this.check();
      if (got?.relays[BITRELAY] !== "eose") throw new Late("BitRelay didn't answer.");
      e = got.events.find((x) => x.id === event && x.pubkey === this.owner && verifyEvent(x));
      if (!e) return "none";
    }
    const o = JSON.parse((await this.opened(e)).data);
    if (o?.format !== "forge-chunks/1" || typeof o.first !== "string") return "newer";
    // The table is told by its own word, never by the recipe's format: a world without one can need a later format too.
    // A name can't look like either, because its quotes are written with a backslash.
    const table = /^\{"format":"[^"]*","table":(\d+),/, recipe = /"recipe":\{"schema":"[^"]*",(?:"format":(\d+),|"[^f])/;
    const start = await beginning(o.first, (s) => table.test(s) || recipe.test(s)).catch(() => ""), made = table.exec(start), at = made ?? recipe.exec(start);
    // Not to be made out: then it isn't said that there is none.
    if (!at) return "there";
    return Number(at[1]) !== PACKED_FORMAT && needsNewer({format:Number(at[1] ?? 0)}) ? "newer" : made ? "there" : "none";
  }
  /** What stands at two of the account's addresses, with one question. */
  private async tops(a: string, b: string): Promise<(NostrEvent | undefined)[]> {
    const got = await this.read({ "#d": [a, b], limit: 8 }), at = (d: string) => got.find((e) => getTagValue(e, "d") === d);
    // A look ends with the first that is found: the more important one is then asked for alone.
    return [at(a) ?? (got.length ? (await this.read({ "#d": [a], limit: 4 }))[0] : undefined), at(b)];
  }
  /** The edits after a world's newest version. None: nothing. In a form this Forge doesn't know: `NewerForm`. */
  async edits(world: string): Promise<Slot | undefined> {
    const d = await this.address(editsSlot(world)), e = (await this.read({ "#d": [d], limit: 4 }))[0];
    return e && readEdits((await this.opened(e, editsSlot(world))).data);
  }
  /**
   * Writes the edits after a version (`on`, with its names `made`), together with those another device left there. Give it
   * all this device has: if two write at the same moment one is written over, and brings its own again the next time.
   * What doesn't fit has to go into a version first: then nothing is written, and `fits` says so. `others`: there are some
   * from another device among them, which this one didn't give. Off in this Forge: see streamed.ts.
   */
  async keepEdits(world: string, on: string, made: Made, edits: readonly EditRecord[]): Promise<{ length: number; fits: boolean; upTo: Record<string, number>; others: boolean }> {
    if (!streamed.open) throw Error("Edits aren't written by this Forge.");
    const had = await this.edits(world), has = holds(made);
    // Those made on a version this one comes from go onto this one, too.
    const goOn = !!had && (had.on === on || made.from.includes(had.on));
    if (had && !goOn && !covers(has, had.upTo)) throw new Newer("Another device saved a newer version. Open it first.");
    const left = inOrder(goOn ? had.edits : [], [...edits]).filter((e) => !covers(has, { [e.by]: numberOf(e.n).n }));
    const data = await packEdits(on, left), { upTo } = readSlotHead(data), mine = new Set(edits.map((e) => e.n)), said = { length: data.length, fits: fitsInSave(data), upTo, others: left.some((e) => !mine.has(e.n)) };
    // All of it is there already, as after an answer that got lost.
    const there = had?.on === on && covers(had.upTo, upTo) && covers(upTo, had.upTo) && had.edits.length === left.length;
    if (said.fits && !there) await this.put(editsSlot(world), data);
    return said;
  }
  /**
   * A world that only their own folder has is deleted, or brought back, by its mark in the account's list alone: its files stay
   * where they are, and no device shows it from here on. Every device reads that list.
   */
  async decide(mark: Mark) {
    const rows = await this.index();
    return this.list(rows, [mark]);
  }
  async latest(address: string) {
    if (!isHex64(address)) throw Error("Invalid address.");
    const e = (await this.read({ "#d": [address], limit: 4 }))[0];
    if (!e) throw Error("World not found.");
    const tip = await this.tip(e);
    const doc = await this.exact(tip.event);
    if (doc.info.root !== tip.root || doc.info.world !== tip.world) throw Error("Wrong revision.");
    return doc;
  }
}

// A voluntary public post is separate from the encrypted library. BitLogin permits
// ordinary notes, not an arbitrary addressable kind. File hints are checked separately, only on open.
const origin = "https://forge.bitblocks.network";
const PART_CHARS = 30500,
  // The largest worlds tried take up to seven. Forge 5626bc68 (24 December 2026) and later can read this many.
  MAX_PARTS = 48,
  // What a world of the full file size takes at worst, where nothing in it packs: 35. Read from this version on, written by a later one.
  READ_PARTS = 48;
/** What the first piece's save holds: its part of the world, and which saves hold the others. */
const firstOf = (first: string, ids: (string | null)[]) => JSON.stringify({ format: "forge-chunks/1", first, ids });
/**
 * A packed world in pieces of `chars`. From 35 pieces on the first one is shorter, or the names of the others wouldn't
 * fit beside it. Every Forge puts them together whatever their length. Up to 34 they are cut as they always were.
 */
export function cutUp(all: string, chars = PART_CHARS): string[] {
  let n = Math.ceil(all.length / chars), first = chars;
  // One more piece is one more name: at most a few rounds.
  for (; n > 1; n++) {
    first = Math.min(chars, SAVE_LIMITS.dataBytes - firstOf("", Array(n - 1).fill("0".repeat(64))).length);
    if (first <= 0 || first + (n - 1) * chars >= all.length) break;
  }
  // So many names that they alone are too long: `save` says so before anything is sent.
  if (first <= 0) first = chars;
  return Array.from({ length: n }, (_, i) => (i ? all.slice(first + (i - 1) * chars, first + i * chars) : all.slice(0, first)));
}
export const POST_CHARS = 20800;
function note(doc: Document, data: string, policy?: Policy) {
  const saved = doc.recipe.studio?.visitors;
  if (saved && policy && JSON.stringify(policyTag(saved)) !== JSON.stringify(policyTag(policy)))
    throw Error("Review visitor settings again before listing.");
  if (data.length > POST_CHARS) throw Error("Too large for one public post. Use Files.");
  return {
    kind: 1,
    content: "The Forge · " + doc.info.name + "\nAn editable landscape for " + origin + "\n#forge",
    tags: [
      ["t", "forge"],
      ...(policy ? [policyTag(policy)] : []),
      ["d", "forge-" + doc.info.world],
      ["x", doc.info.root],
      ...data.match(/.{1,400}/g)!.map((s) => ["forge-v1", s]),
    ],
  };
}
export async function publicNote(doc: Document, policy?: Policy, pins?: Pin[], details?:DoorDetails) {
  const bytes = pins ? new TextEncoder().encode(JSON.stringify(releaseOf(doc, pins))) : fileOf(doc);
  const post=note(doc, await pack(bytes), policy);
  if(details){
    if(!policy) throw Error("Choose visitor settings first.");
    post.tags.push(...detailTags(details));
    if(post.tags.length>59) throw Error("Use public Blossom files to make space for the gallery.");
  }
  return post;
}

// On demand only. Keys, IDs and Schnorr signatures are fixed-width hex. Size the entire
// UTF-8 relay message, including the signer's origin tag, without requesting a signature.
export async function storageSize(doc: Document, policy?: Policy) {
  const file = fileOf(doc);
  const data = await pack(file);
  const parts = cutUp(data).length;
  const prepared = data.length <= POST_CHARS && prepareForWorld(note(doc, data, policy), origin, Math.floor(Date.now() / 1000));
  const message = prepared
    ? new TextEncoder().encode(
        JSON.stringify([
          "EVENT",
          {
            ...prepared,
            id: "0".repeat(64),
            pubkey: "0".repeat(64),
            sig: "0".repeat(128),
          },
        ]),
      ).length
    : null;
  return { file: file.length, encoded: data.length, message, parts: parts <= MAX_PARTS ? parts : null };
}
// Search reads the signed index only. Never follow a stranger's file hint just to display a result.
export async function inspectPost(e: NostrEvent) {
  if (
    e.kind !== 1 ||
    e.tags.length > 60 ||
    !verifyEvent(e) ||
    getTagValue(e, "nswp:world") !== origin ||
    ["nswp:world", "d", "x"].some((key) => e.tags.filter((t) => t[0] === key).length !== 1)
  )
    throw Error("Not a signed Forge post.");
  const data = e.tags
    .filter((t) => t[0] === "forge-v1")
    .map((t) => t[1])
    .join("");
  if (!data || data.length > POST_CHARS) throw Error("Unsupported shared world.");
  const raw = decodeFile(await unpack(data));
  if (raw?.format !== RELEASE && raw?.format !== TILED && raw?.format !== SPATIAL && raw?.format !== TREE && raw?.format !== LAYERED && raw?.format !== "forge-terrain/1") throw Error("Unsupported shared world.");
  const info = metadata(raw.info);
  if ("forge-" + info.world !== getTagValue(e, "d") || info.root !== getTagValue(e, "x")) throw Error("Wrong shared revision.");
  if (raw.format === RELEASE || raw.format === TILED || raw.format === SPATIAL || raw.format === TREE || raw.format === LAYERED) {
    const release = readRelease(raw);
    return { info, release, recipe: undefined, tiles: release.format!==RELEASE?release:undefined, read: () => openRelease(release) };
  }
  const doc = await verify(info, raw.recipe);
  return { ...doc, release:undefined, tiles:undefined, read: async () => doc };
}
export async function openPost(e: NostrEvent) {
  return (await inspectPost(e)).read();
}
export async function share(doc: Document, signer: Signer, policy?: Policy, pins?: Pin[], current: () => boolean = () => true, published?: (event:NostrEvent)=>void, details?:DoorDetails) {
  publishes();
  const author = account(signer);
  if (!author) throw Error("Sign in to publish.");
  const note = await publicNote(doc, policy, pins,details);
  if(details)await verifyDoorMedia(details,()=>{
    if(!current()||account(signer)!==author)throw Error("Review the current door again.");
  });
  // Re-read every dependency immediately before signing. Files can disappear during review.
  if (pins) await openRelease(releaseOf(doc, pins), undefined, readPublicPin);
  if (!current() || account(signer) !== author) throw Error("World or account changed.");
  const e = await signer.sign(note);
  if (
    !e ||
    !current() ||
    !isWhatWasAsked(note, e) ||
    e.pubkey !== author ||
    account(signer) !== author ||
    !e.tags.some((t) => t[0] === "t" && t[1] === "forge") ||
    (policy && !e.tags.some((t) => JSON.stringify(t) === JSON.stringify(policyTag(policy)))) ||
    (await inspectPost(e)).info.root !== doc.info.root
  )
    throw Error("Post cancelled or unavailable.");
  const { own } = await askOwn({ authors: [author], kinds: [1], ids: [e.id] }, author, { usual: DEFAULT_RELAYS });
  if (!current() || account(signer) !== author) throw Error("World or account changed.");
  const sent = await sendWell(e, { own, usual: DEFAULT_RELAYS });
  if (!sent.took) throw Error("No relay confirmed the post.");
  const ref = eventRef(e.id, author, 1);
  await confirmRead(
    () => resolveWorld(ref, signer),
    () => true,
  );
  if(current() && account(signer)===author)published?.(e);
  return ref;
}

export async function exactPublicEvent(input:string, owner?:string){
  const ref=pointer(input);
  if(ref.type!=="nevent"||ref.data.kind!==1||!ref.data.author||(owner && ref.data.author!==owner))
    throw Error("Choose an exact public Forge post.");
  const {id,author}=ref.data;
  const got=await askOwn({ids:[id],authors:[author],kinds:[1]},author,{usual:DEFAULT_RELAYS});
  const e=got.events.find(e=>e.id===id&&e.pubkey===author&&e.kind===1&&verifyEvent(e));
  if(!e)throw Error("Cannot verify the public Forge post.");
  return e;
}

export type AtlasLink = { root: string; url: string; at: Address };
export function atlasLink(root:string,url:string,x:string,z:string): AtlasLink {
  const at:Address=[Number(x),Number(z)];
  if (!isHex64(root) || typeof url!=="string" || url.length>400 || hintProblem(url,root) ||
      new URL(url).hostname.endsWith(".invalid") || atlasSibling(url,root)!==url ||
      !at.every((n,i)=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647&&String(n)===[x,z][i]))
    throw Error("Invalid district atlas link.");
  return {root,url,at};
}
export function atlasNote({root,url,at}:AtlasLink){
  atlasLink(root,url,String(at[0]),String(at[1]));
  return {kind:1 as const,content:"The Forge · Public district atlas",
    tags:[["t","forge-atlas"],["forge-atlas-v1",root,url,String(at[0]),String(at[1])]]};
}
export function signedAtlas(e:NostrEvent){
  const tags=e.tags.filter(t=>t[0]==="forge-atlas-v1");
  const marks=e.tags.filter(t=>t[0]==="nswp:world");
  if(e.kind!==1||e.tags.length>60||tags.length!==1||tags[0].length!==5||
    marks.length!==1||marks[0].length!==2||marks[0][1]!==origin||!verifyEvent(e))
    throw Error("Choose a signed Forge atlas.");
  const [,root,url,x,z]=tags[0];
  return atlasLink(root,url,x,z);
}
export function atlasSibling(url:string,hash:string){
  return fileAt(new URL(".",url).href,hash,url);
}

// The atlas has its own post, separate from listings and ordinary world updates.
export async function postAtlas(note:{kind:1;content:string;tags:string[][]},signer:Signer,current:()=>boolean){
  publishes();
  const author=account(signer);
  if(!author||!current())throw Error("Atlas or account changed.");
  // Keep the reviewed payload separate from the signer's mutable arguments.
  const reviewed=structuredClone(note);
  const signed=structuredClone(await signer.sign(note));
  if(!signed || signed.pubkey!==author || !isWhatWasAsked(reviewed,signed) ||
    !current() || author!==account(signer))
    throw Error("Atlas signing cancelled or invalid.");
  signedAtlas(signed);
  const {own}=await askOwn({authors:[author],kinds:[1],ids:[signed.id]},author,{usual:DEFAULT_RELAYS});
  if(!current() || author!==account(signer))throw Error("Account changed.");
  if(!(await sendWell(signed,{own,usual:DEFAULT_RELAYS})).took)throw Error("No relay confirmed the atlas.");
  const ref=eventRef(signed.id,author,1);
  signedAtlas(await confirmRead(()=>exactPublicEvent(ref,author),e=>e.id===signed.id));
  if(!current() || author!==account(signer))throw Error("Account changed.");
  return ref;
}

export async function resolveWorld(input: string, signer: Signer, latest = false) {
  const ref = pointer(input);
  if (ref.type === "naddr") {
    if (ref.data.kind !== SAVE_KIND || ref.data.pubkey !== account(signer)) throw Error("Use your own account’s Forge address.");
    return new Cloud(signer).latest(ref.data.identifier);
  }
  const { author, id, kind } = ref.data;
  if (kind === SAVE_KIND) {
    if (author && author !== account(signer)) throw Error("Sign in to the original account first.");
    return new Cloud(signer).exact(id);
  }
  if (kind !== undefined && kind !== 1) throw Error("Not a Forge reference.");
  const filter = { ids: [id], kinds: [1], ...(author ? { authors: [author] } : {}) };
  const asking = author ? askOwn(filter, author, { usual: DEFAULT_RELAYS }) : queryRelays(DEFAULT_RELAYS, filter);
  // Whether its maker took it down is asked beside it: that way it costs next to nothing.
  const early = author ? takenDown([{ id, pubkey: author }]) : undefined;
  const got = await asking;
  const e = got.events.find((e) => e.id === id && (!author || e.pubkey === author));
  if (!e && kind === undefined && account(signer)) return new Cloud(signer).exact(id);
  if (!e) {
    if (early && (await within(early)).has(id)) throw new TakenDown(author!, id);
    throw new Missing(id);
  }
  const gone = within(early ?? takenDown([e]));
  const original = await inspectPost(e);
  if (!latest) {
    // It begins to load meanwhile, and is shown only after the answer.
    const doc = original.read();
    doc.catch(() => {});
    if ((await gone).has(id)) throw new TakenDown(e.pubkey, id, e);
    return doc;
  }
  const d = "forge-" + original.info.world;
  const updates = askOwn({ authors: [e.pubkey], kinds: [1], "#d": [d], limit: 8 }, e.pubkey, { usual: DEFAULT_RELAYS });
  updates.catch(() => {});
  if ((await gone).has(id)) throw new TakenDown(e.pubkey, id, e);
  const posts = await updates;
  const next = posts.events
    .filter(
      (p) =>
        p.pubkey === e.pubkey &&
        p.id !== e.id &&
        p.created_at <= Date.now() / 1000 + 60 &&
        newest(p, e) < 0 &&
        getTagValue(p, "d") === d &&
        verifyEvent(p),
    )
    .sort(newest);
  // Bound network work. A broken update must leave the pinned release usable.
  if (next.length) {
    const first = openPost(next[0]);
    first.catch(() => {});
    const old = await within(takenDown(next)), last = next.find((p) => !old.has(p.id));
    if (last) try {
      return await (last === next[0] ? first : openPost(last));
    } catch {
      /* use the pinned revision */
    }
  }
  return original.read();
}
