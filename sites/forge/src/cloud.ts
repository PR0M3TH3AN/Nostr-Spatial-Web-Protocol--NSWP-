import {detailTags, type DoorDetails} from "./door-details.js";
import {verifyDoorMedia} from "./release.js";
import type { Address } from "./atlas-editor.js";
import { assetId } from "./studio-assets.js";
import { decodeDraft, type Model } from "./studio-model.js";
const studioSlot = "forge-studio-lantern-v1";
import { decode as decodeFile, LAYERED, TREE, SPATIAL, TILED, RELEASE, readRelease, type Pin } from "./release-codec.js";
import { openRelease, readPublicPin, releaseOf } from "./release.js";
import { policyTag, type Policy } from "./policy.js";
import {
  fileAt,
  hintProblem,
  BITRELAY,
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
  type Filter,
  type NostrEvent,
} from "@nswp/core";
import { sha256Hex } from "./voxel/canonical.js";
import { Late, Signings, type Sending, type Unsent, Full, saysAllowance, saysFull, saysMine, saysToday, Today } from "./sending.js";
import { allThatMayGo, ASKS, endedOf, fitting, FULL_FOR, goneAt, goneFrom, keptName, keptSlot, LOOK, mayGo, mergeKept, none, olderSlot, packKept, packOlder, SETTLED, takeOver, unpackKept, unpackOlder, withEnded, withNames, withoutGone, type Free, type Kept, type Older } from "./older.js";
import { decode, neventEncode } from "nostr-tools/nip19";
import type { WorldSigner } from "nswp-sdk/three";
import { askOwn, sendWell } from "../../../packages/sdk/src/relay-book.js";
import {
  id,
  fileOf,
  fromFile,
  indexSlot,
  merge,
  pack,
  packIndex,
  slot,
  unpack,
  unpackShelf,
  mergeMarks,
  living,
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
const HEAD_CHARS = 2000,
  PAGE = 50,
  MOST_PAGES = 40;
/** Not a piece that was written over with nearly nothing. */
const holdsMuch = (e?: NostrEvent) => !!e && e.content.length > 400;
const sameFree = (a: Free, b: Free) => a.base === b.base && a.event === b.event && a.by === b.by && a.at === b.at;
export class Cloud {
  private owner: string;
  private own: string[] = [];
  constructor(
    private signer: Signer,
    private query = queryRelays,
    private publish = publishEvent,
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
  /** What was let go and what is kept by hand, as the last look at the list had it. Unknown: nothing goes, nothing is written over. */
  older?: Older;
  /**
   * This device, by a random number, and the slots it began to use again: slots that are free belong to one device at a
   * time, and are used once. Without this none are.
   */
  device?: { id: string; used: () => string[]; use: (slots: string) => void; forget: (slots: string) => void; emptied: () => string | undefined; keepEmpty: (base: string) => void };
  /** The versions kept by hand that this device knows of. */
  kept: Kept[] = [];
  /** The versions in use here, by hash. Asked each time: another may be opened while a save is on its way. */
  open: () => ReadonlySet<string> = () => new Set();
  /** The saves BitRelay didn't take for want of room, and what it said. */
  private missed = new Map<string, "full" | "relay" | "today" | "allowance">();
  /** BitRelay took something after it had asked for a sign-in to go on: it was the room that ran out, not the day's saves, which count every save. */
  private tookMore = false;
  /** Saved, but not on BitRelay: the account is full there, or the relay itself is, or it takes no more today. */
  get bitrelay(): "full" | "relay" | "today" | undefined {
    const said = [...this.missed.values()].map((m) => (m === "allowance" ? (this.tookMore ? "full" as const : "today" as const) : m));
    return said.includes("full") ? "full" : said[0];
  }
  /** Whether the last save stands in the place of an older one. */
  get inPlace() {
    return !!this.held;
  }
  /** What BitRelay hasn't answered yet, though others have it. */
  private unheard = new Set<Promise<void>>();
  /** BitRelay's late answers are in, or it had its time. */
  private async settled() {
    if (!this.unheard.size) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(this.unheard), new Promise((done) => (timer = setTimeout(done, this.patience)))]);
    clearTimeout(timer);
    this.check();
  }
  /** So long BitRelay may take at the end of a save. */
  patience = 4000;
  /** The page knows that BitRelay is full, from a save before. */
  private isFull = false;
  /** What BitRelay took of this save. */
  private taken = new Set<string>();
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
  private async read(filter: Filter) {
    this.check();
    const got = await askOwn({ ...filter, kinds: [SAVE_KIND], authors: [this.owner] }, this.owner, {
      usual: DEFAULT_RELAYS,
      query: this.query,
      publish: this.publish,
      // These are the owner's own saves: ask all their relays before calling one missing, and put a missing copy back.
      mine: { kept: null },
    });
    this.check();
    if (got.state === "unreached") throw new Late("Account relays unavailable. Try Refresh.");
    this.own = got.own;
    return got.events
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
  private async opened(e: NostrEvent, expected?: string) {
    this.check();
    const result = await this.signer.open(e);
    this.check();
    if (!result || (expected && result.slot !== expected)) throw Error("This save could not be opened here.");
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
  // Private account draft. Only deliberate world placements enter a public recipe.
  async studioRead() {
    const d = await this.address(studioSlot);
    const e = (await this.read({ "#d": [d], limit: 4 }))[0];
    if (!e) return null;
    const data = JSON.parse((await this.opened(e, studioSlot)).data);
    const model = decodeDraft(JSON.stringify(data.model));
    if (data.format !== "forge-studio/1" || data.hash !== assetId(model)) throw Error("The private model failed verification.");
    return { id: e.id, model, hash: data.hash as string };
  }
  async studioSave(model: Model, expected: string | null) {
    const copy = decodeDraft(JSON.stringify(model)),
      hash = assetId(copy);
    const latest = await this.studioRead();
    if (latest?.hash === hash) return latest;
    if ((latest?.id ?? null) !== expected)
      throw Error("Another draft is saved. Save your copy on this device, then open the account draft first.");
    const data = JSON.stringify({ format: "forge-studio/1", hash, model: copy });
    const e = await this.put(studioSlot, data);
    return { id: e.id, model: copy, hash };
  }
  /** The most pages one look reads. */
  stretch = MOST_PAGES;
  /** The worlds that were deleted or brought back, as the last look at the list had them. */
  marks: Mark[] = [];
  async index() {
    return withoutGone(await this.listed(), this.older);
  }
  /** The list as it stands, with versions let go that an older Forge put back. */
  private async listed() {
    const d = await this.address(indexSlot);
    // Two questions, never one for both: a look ends once something was found, and a missing list reads as an empty account.
    const [latest, older] = await Promise.all([this.read({ "#d": [d], limit: 4 }).then((all) => all[0]), this.readOlder().catch(() => undefined)]);
    this.check();
    this.older = older;
    this.marks = [];
    if (!latest) return [];
    const { rows, marks } = await unpackShelf((await this.opened(latest, indexSlot)).data);
    if (rows.some((r) => !r.event || !r.address)) throw Error("The account library is incomplete.");
    this.marks = marks;
    return living(rows, marks);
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
    const [book, names] = await this.surely([olderSlot, keptSlot]), o = await this.olderFrom(book, names);
    const next = change(this.device ? takeOver(o, this.device.id) : o);
    // What this device has begun to use is out of the list, also where another device wrote it back.
    next.free = next.free.filter((f) => !this.wasUsed(f));
    this.record = (await this.put(olderSlot, await packOlder(next))).id;
    this.older = next;
  }
  /** The list of older versions, as last written. */
  private record = "";
  /** The owner was told how long a deleted world can be brought back. From the first time on the days count, for all its devices. */
  async startDays() {
    if (this.older && !this.older.limit) await this.writeOlder((o) => (o.limit ? o : { ...o, limit: Date.now() }));
  }
  /** Keep a version by hand under this name, or (no name) no longer. */
  async keep(event: string, name: string | null) {
    const [book, names] = await this.surely([olderSlot, keptSlot]), o = await this.olderFrom(book, names);
    if (name !== null && goneFrom(o)(event)) throw Error("This version has just made room for a newer one.");
    const kept = mergeKept(o.kept, [{ event, name, at: Math.max(Date.now(), ...o.kept.filter((k) => k.event === event).map((k) => k.at + 1)) }]);
    await this.put(keptSlot, await packKept(kept));
    this.kept = kept;
    this.older = withNames(o, kept);
  }
  /** The versions that would go now, in all worlds. */
  async wouldGo() {
    const rows = await this.index();
    return this.older ? allThatMayGo(rows, this.older, this.open()) : [];
  }
  /**
   * The owner said yes: these go, now and from here on by themselves. Only ones that were shown (`asked`, by their saves)
   * go now. First it is written down which they are, then they leave the list, and only later are their slots used.
   * `full`: BitRelay is, so that one of the earlier days goes now where nothing else did.
   */
  async makeRoom(asked: ReadonlySet<string>, full = false) {
    const before = await this.index(), going = this.older ? allThatMayGo(before, this.older, this.open()).filter((r) => asked.has(r.event!)) : [];
    if (!this.older) throw new Late("The list of older versions couldn't be read. Nothing was let go.");
    this.isFull = full;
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
    if (!this.older?.earlier || !device) return (this.madeWay = false);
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
        earlier: o.earlier || (agreed ? at : 0),
        full: this.isFull || this.bitrelay === "full" ? at : o.full,
        gone: [...[...go].filter((e) => !was(e)).map((event) => ({ event, at })), ...o.gone],
        free: [...mine, ...o.free.filter((f) => !bases.has(f.base))],
      };
    });
  }
  /** Where a version stands. One no relay has any more leaves nothing to use. */
  private async slotsOf(r: Entry): Promise<Free[]> {
    const e = this.device && (await this.read({ ids: [r.event!] }))[0], at = e && await this.slotsIn(e);
    return at ? [{ event: r.event!, base: at.base, n: Math.min(at.n, this.takes.get(r.event!) ?? Infinity), by: this.device!.id, at: Date.now() }] : [];
  }
  /** The slots of the version whose first piece this is. */
  private async slotsIn(e: NostrEvent) {
    const { slot: name, data } = await this.opened(e), ids = JSON.parse(data)?.ids;
    return /^fg-v-[0-9a-f]{24}$/.test(name) && Array.isArray(ids) ? { base: name.slice(5), n: ids.length + 1 } : undefined;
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
      /** Whether nothing but this version, whole or emptied, stands in the first slot on either side. */
      still: (i: number, event: string) => [here, there].every((side) => { const e = side.at(at[3 + i]!); return !e || e.id === event || !holdsMuch(e); }),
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
    const mineOf = (rows: Entry[]) => withoutGone(merge(known.filter((r) => r.event && r.address), rows), this.older).filter((r) => r.world === world);
    const mine = mineOf(await this.index());
    if (!mine.length) throw Error("This world isn't in your account.");
    const address = await this.address(slot(world));
    const head = (await this.read({ "#d": [address], limit: 4 }))[0];
    const tip = head ? await this.tip(head, world) : { event: mine[0].event!, root: mine[0].root, world };
    const at = Math.max(Date.now(), mine[0].date);
    // Nearly always all of it. A history too long for one save loses its oldest versions, never the newest.
    let kept = mine, data = "";
    for (;;) {
      const rows = await packIndex(kept).catch(() => "");
      data = JSON.stringify({ event: tip.event, root: tip.root, world, gone: at, ...(rows ? { rows } : {}) });
      if (rows && fitsInSave(data)) break;
      kept = kept.slice(0, Math.floor(kept.length * 0.8));
      if (!kept.length) break;
    }
    await this.put(slot(world), data);
    const rest = (await this.index()).filter((r) => r.world !== world);
    const now = await this.list(rest, { world, at, name: mine[0].name });
    // The question said for how long. Where that can't be noted, the days begin later.
    await this.startDays().catch(() => this.check());
    return now;
  }
  /** Bring a deleted world back, with the history its own save kept. */
  async restore(world: string) {
    const address = await this.address(slot(world));
    const head = (await this.read({ "#d": [address], limit: 4 }))[0];
    if (!head) throw Error("This world's own save could not be found. Try again later.");
    const tip = await this.tip(head, world);
    const now = await this.index();
    if (tip.gone) {
      // Versions that were let go or deleted for good must not come back in pieces.
      if (!this.older) throw new Late("The list of older versions couldn't be read. Try again later.");
      const ended = endedOf(this.older, world, tip.gone);
      if (ended) throw Error(ended.done ? "This world was deleted for good." : "This world is being deleted for good.");
    }
    const old = await this.history(tip);
    const rows = old.some((r) => r.event === tip.event) ? old : merge(old, [await this.row(tip, address, old)]);
    const mark = { world, at: Math.max(Date.now(), ...this.marks.filter((m) => m.world === world).map((m) => m.at + 1)), name: null };
    const all = withoutGone(merge(rows, now), this.older);
    // Would it fit? Asked before anything is written.
    await packIndex(all, mergeMarks(this.marks, [mark]));
    if (tip.gone) await this.put(slot(world), JSON.stringify({ event: tip.event, root: tip.root, world }));
    return this.list(all, mark);
  }
  /** The versions a deleted world's own save kept. */
  private async history(tip: Tip): Promise<Entry[]> {
    return tip.rows ? (await unpackShelf(tip.rows)).rows.filter((r) => r.world === tip.world && r.event && r.address) : [];
  }
  /**
   * A world as BitRelay and most other relays have it, if it is still deleted: by its own save, and by the list, where an
   * older Forge may have put it back without a word. `listed`: its versions in the list, those let go too.
   */
  private async stillDeleted(world: string) {
    await this.index();
    if (!this.older) throw new Late("The list of older versions couldn't be read. Try again later.");
    const [head, list] = await this.surely([slot(world), indexSlot]);
    const shelf = list && await unpackShelf((await this.opened(list, indexSlot)).data), tip = head && await this.tip(head, world);
    const listed = (shelf?.rows ?? []).filter((r) => r.world === world), back = shelf ? living(listed, shelf.marks).length > 0 : false;
    if (!head || !tip?.gone || back) return { listed };
    const old = await this.history(tip);
    // Its newest version wasn't in the list. Emptied already, there is nothing to know about it.
    const rows = old.some((r) => r.event === tip.event) ? old : merge(old, await this.row(tip, getTagValue(head, "d")!, old).then((r) => [r], (e) => { this.check(); if (e instanceof Late) throw e; return []; }));
    return { listed, head, tip, rows };
  }
  /** What a deleted world still has in the account: its versions, the newest first, and about how many bytes each takes up. */
  async leftOf(world: string): Promise<{ row: Entry; bytes: number; name: string | null }[]> {
    const { rows } = await this.stillDeleted(world), was = goneFrom(this.older), out: { row: Entry; bytes: number; name: string | null }[] = [];
    if (!rows) throw Error("This world is back in My Worlds. Refresh to see it.");
    const mine = rows.filter((r) => !was(r.event)).sort((a, b) => b.date - a.date);
    for (let i = 0; i < mine.length; i += 8)
      out.push(...await Promise.all(mine.slice(i, i + 8).map(async (row) => {
        const e = (await this.read({ ids: [row.event!] }))[0], at = e && await this.slotsIn(e);
        // All pieces are as long as the first, but the last.
        return { row, bytes: at ? Math.round((at.n > 1 ? at.n - 0.5 : 1) * JSON.stringify(e).length) : 0, name: keptName(this.older, row.event) };
      })));
    return out;
  }
  /**
   * The owner said yes to deleting these versions (`asked`, by their saves) of a deleted world for good. First it is written
   * down that they go: from then on no device brings them back. Only then, after another look, their pieces are emptied.
   * `named`: the one version kept by this name, asked about by it. No other named one ever goes.
   */
  async endWorld(world: string, asked: ReadonlySet<string>, named?: string) {
    const { tip, rows } = await this.stillDeleted(world);
    if (!tip) throw Error("This world is back in My Worlds. Nothing was deleted.");
    if (this.older!.ended.some((e) => e.world === world && !e.done)) return this.goOnEnding(world);
    if (named !== undefined) {
      const [event] = asked;
      if (asked.size !== 1 || keptName(this.older, event) !== named) throw Error("This version has another name now. Nothing was deleted.");
      await this.keep(event!, null);
    }
    let mine: string[] = [];
    await this.writeOlder((o) => {
      const was = goneFrom(o), at = Math.max(Date.now(), tip.gone!, ...[...this.marks, ...o.ended].filter((m) => m.world === world).map((m) => m.at + 1));
      // Named on another device meanwhile: it stays.
      mine = rows.map((r) => r.event!).filter((e) => asked.has(e) && !keptName(o, e) && !was(e));
      if (!mine.length) throw Error("Nothing was deleted. Look again.");
      return { ...o, gone: [...mine.map((event) => ({ event, at, ended: true as const })), ...o.gone], ended: withEnded(o, world, { at, done: false }) };
    });
    return this.goOnEnding(world, mine);
  }
  /**
   * Empty what is left of a world deleted for good, the oldest version first, each from its last piece to its first: as
   * long as the first one stands, the others can be found. Broken off anywhere, this goes on from there.
   * `mine`: what was just written down as going. The world is back meanwhile: then that is taken back, and nothing goes.
   * Whether it is done.
   */
  async goOnEnding(world: string, mine: string[] = []): Promise<boolean> {
    const { head, tip, rows, listed } = await this.stillDeleted(world);
    // Only what went with the world: a version that made room has its slots given away, maybe to a save under way right now.
    const ended = this.older!.ended.find((e) => e.world === world);
    if (!ended || ended.done) return !!ended;
    const was = goneAt(this.older, ended.at);
    if (!tip) {
      const whole: string[] = [];
      for (const event of new Set([...mine, ...listed.map((r) => r.event!).filter(was)])) if (await this.exact(event).then(() => true, (e) => { this.check(); if (e instanceof Late) throw e; return false; })) whole.push(event);
      const back = goneFrom({ ...none(), gone: whole.map((event) => ({ event, at: 0 })) });
      await this.writeOlder((o) => ({ ...o, gone: o.gone.filter((g) => !back(g.event)), ended: withEnded(o, world) }));
      return false;
    }
    const going = rows.filter((r) => was(r.event)).sort((a, b) => a.date - b.date);
    for (const [done, r] of going.entries()) {
      this.told((this.going = { done, of: going.length }));
      await this.emptyVersion(r.event!);
    }
    const end = await this.stillDeleted(world), left = (end.rows ?? []).filter((r) => !goneFrom(this.older)(r.event)).sort((a, b) => b.date - a.date);
    // Its own save goes on saying that it is deleted, so that no look for missing worlds puts it back. What is named stays with it.
    if (end.head?.id === head.id) {
      const last = left[0] ?? tip;
      await this.put(slot(world), JSON.stringify({ event: last.event, root: last.root, world, gone: tip.gone, ...(left.length ? { rows: await packIndex(left) } : {}) }));
    }
    // There is room again: no earlier day goes for the next save.
    await this.writeOlder((o) => { const at = o.ended.find((e) => e.world === world)?.at; return { ...o, full: going.length ? 0 : o.full, ended: withEnded(o, world, end.tip && !left.length && at ? { at, done: true } : undefined) }; });
    return true;
  }
  /** Every piece of a version let go becomes nearly nothing. Never one whose slots hold something else by now, or that is wanted. */
  private async emptyVersion(event: string) {
    const others = [...new Set([...this.own, ...DEFAULT_RELAYS])].filter((r) => r !== BITRELAY).slice(0, 8);
    const found = await Promise.all([[BITRELAY], others].map((relays) => this.query(relays, { ids: [event], kinds: [SAVE_KIND], authors: [this.owner] }, 15000).catch(() => null)));
    this.check();
    const answered = (n: number, relays: string[]) => relays.filter((r) => found[n]?.relays[r] === "eose").length;
    if (!answered(0, [BITRELAY]) || answered(1, others) * 2 <= others.length) throw new Late("BitRelay can't be reached.");
    const e = found.flatMap((f) => f?.events ?? []).find((e) => e.id === event && e.pubkey === this.owner && e.kind === SAVE_KIND && verifyEvent(e));
    const at = e && await this.slotsIn(e);
    if (!at) return;
    const got = await this.look([at.base]);
    if (!got) throw new Late("BitRelay can't be reached.");
    if (!got.still(0, event) || got.wanted(event) || got.books.some((all) => all.some((f) => f.base === at.base))) return;
    const places = await this.places({ ...at, event, by: "", at: 0 }), here = await this.standing([BITRELAY], places);
    if (!here.answered) throw new Late("BitRelay can't be reached.");
    for (let n = at.n - 1; n >= 0; n--) {
      const now = here.at(places[n]!);
      if (now && !holdsMuch(now)) continue;
      // The owner's own saves come first: they can always sign a third of what an hour allows.
      const signed = this.signings?.all() ?? [], most = Math.floor((SAVE_LIMITS.hourly * 2) / 3);
      if (signed.length >= most) throw new Late("The rest follows later.", signed[signed.length - most]! + 3600_000 + 1500);
      const { id } = await this.put("fg-v-" + at.base + (n ? "-" + n : ""), "-", false, true);
      await this.settled();
      // Others took it, BitRelay didn't: there the piece still takes up its room.
      const no = this.missed.get(id);
      if (no) throw no === "today" || no === "allowance" ? new Today() : new Late("BitRelay didn't take it.");
    }
  }
  private async list(rows: Entry[], ...marks: Mark[]) {
    await this.put(indexSlot, await packIndex(rows, mergeMarks(this.marks, marks)));
    return this.index();
  }
  private async row(tip: Tip, address: string, others: Entry[]): Promise<Entry> {
    const { info } = await this.exact(tip.event);
    if (info.root !== tip.root || info.world !== tip.world) throw Error("Wrong revision.");
    return { ...info, date: Math.max(info.date, ...others.map((r) => r.date + 1)), address, event: tip.event };
  }
  /**
   * Look for worlds the list has lost. A relay can't say which save is whose world (the address is made from the
   * owner's key), so all of the account's saves are read. A world's own save is small, so only the small ones are
   * opened. One whose newest version the list lacks is put back; a deleted one is not.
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
          // Longer: a piece of a world, or a deleted world with its history. Another site's save opens to nothing here.
          const opened = e.content.length > HEAD_CHARS ? null : await this.signer.open(e);
          this.check();
          if (opened && /^fg-h-[0-9a-f]{24}$/.test(opened.slot))
            try {
              const tip = await this.tip(e), here = rows.filter((r) => r.world === tip.world);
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
    const list = found.length ? await this.list(merge(found, await this.index())) : rows;
    const between = at.walks.length > 0 && at.until === undefined && !stopped();
    return { rows: list, found, broken, newer, read: at.seen.size, stopped: at.walks.length > 0 && stopped(), sure: (between || !at.walks.length) && most(),
      own: between, next: at.walks.length ? at : undefined };
  }
  /** A found version keeps its own date, so an older one never takes a newer one's place. Unless it says it came next. */
  private async lost(tip: Tip, address: string, here: Entry[]): Promise<Entry> {
    const row = await this.row(tip, address, []);
    return here[0] && row.parent === here[0].root ? { ...row, date: Math.max(row.date, here[0].date + 1) } : row;
  }
  /** `reused`: into slots used again, which must still be this device's. `smaller`: over a piece let go, to free its room. */
  private async put(name: string, data: string, reused = false, smaller = false) {
    if (!fitsInSave(data)) throw Error("Too large for account sync. Use Save to Files.");
    const d = await this.address(name);
    this.check();
    // Only a world's pieces have a slot of their own. An older pointer or list must never be sent after a newer one.
    const mine = this.owner + "/" + name, piece = name.startsWith("fg-v-"), kept = piece ? signedHere.get(mine) : undefined;
    const e = kept?.data === data ? kept.event : await this.signed(name, data);
    if (!e || !verifyEvent(e) || e.kind !== SAVE_KIND || e.pubkey !== this.owner || getTagValue(e, "d") !== d)
      throw Error("Account save unavailable. Wait a minute and try again.");
    if (piece) signedHere.set(mine, { event: e, data });
    if (reused && this.held && name === "fg-v-" + this.held.base) this.held.first = e.id;
    // Relays can say they took it before they show it. Ask again, and send the same one again. Never sign a second.
    let took = false;
    const heard: string[] = [], hear = (relays: Record<string, string>) => {
      heard.push(...Object.values(relays));
      const said = relays[BITRELAY];
      if (said === "ok") {
        this.missed.delete(e.id);
        this.taken.add(e.id);
        this.tookMore ||= [...this.missed.values()].includes("allowance");
      } else if (said && saysFull(said)) this.missed.set(e.id, saysMine(said) ? "full" : "relay");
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
        if (!without && !sent.relays.includes(BITRELAY)) took = (await publish([BITRELAY], e).catch(() => null))?.relays[BITRELAY] === "ok" || took;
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
  /** Signed by BitLogin. Refused because this page asked too often this minute: it waits, and asks once more. */
  private async signed(name: string, data: string) {
    for (let again = false; ; again = true) {
      const e = await this.signer.save(name, data);
      this.check();
      const times = this.signings ?? signedAt.get(this.owner) ?? new Signings();
      if (!this.signings) signedAt.set(this.owner, times);
      if (e) {
        times.add();
        return e;
      }
      const hour = times.all(), lately = hour.filter((t) => Date.now() - t < SAVE_LIMITS.perMs);
      if (hour.length >= SAVE_LIMITS.hourly - 1)
        throw new Late("BitLogin takes no more saves this hour.", hour[Math.max(0, hour.length - SAVE_LIMITS.hourly)] + 3600_000 + 1500);
      if (lately.length < SAVE_LIMITS.burst - 1) return null;
      if (again) throw new Late("BitLogin takes no more saves right now.");
      const free = lately[Math.max(0, lately.length - SAVE_LIMITS.burst)] + SAVE_LIMITS.perMs + 1500 - Date.now();
      this.told({ ...this.going, wait: Math.ceil(free / 1000) });
      await this.rest(free);
      this.check();
      this.told(this.going);
    }
  }
  private going: Going = { done: 0, of: 0 };
  /** Whether this piece is in the account as it should be. */
  private async there(event: string, name: string, data: string) {
    const e = (await this.read({ ids: [event] }))[0];
    return !!e && (await this.opened(e, name)).data === data;
  }
  /**
   * Save a version into the account. `over`: versions made here on the way to this one that were never confirmed
   * (`unconfirmed`); one of them may have got as far as the world's own save, and is no other device's work.
   */
  async save(doc: Document, known: Entry[], over: string[] = []): Promise<Entry[]> {
    this.missed.clear();
    this.taken.clear();
    this.tookMore = this.madeWay = this.isFull = false;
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
    const packed = await pack(fileOf(doc));
    const parts: string[] = [];
    for (let i = 0, { chars } = this.most; i < packed.length; i += chars) parts.push(packed.slice(i, i + chars));
    if (!parts.length || parts.length > this.most.parts) throw Error("Too large for your account. Save to Files keeps it.");
    note();
    this.told((this.going = { done: 0, of: parts.length }));
    const remote = await this.index();
    const cached = withoutGone(living(known.filter((row) => row.event && row.address), this.marks), this.older);
    let all = merge(cached, remote);
    const conflict = remote.find((r) => r.world === world);
    if (
      conflict &&
      !ours.has(conflict.root) &&
      !cached.some((r) => r.event === conflict.event)
    )
      throw Error("Another device saved changes. Refresh, then open them or use Save As.");
    const address = await this.address(slot(world));
    const current = (await this.read({ "#d": [address], limit: 4 }))[0];
    let currentEvent: string | undefined, whole: string | undefined;
    if (current) {
      const tip = JSON.parse((await this.opened(current, slot(world))).data) as Tip;
      currentEvent = tip.event;
      if (!ours.has(tip.root)) throw Error("Newer version available. Open it or Save As a copy.");
      // All of it but the list got there last time.
      if (tip.root === root && !tip.gone && await this.exact(tip.event).then((d) => d.info.root === root, () => false)) whole = tip.event;
      // The same for a version before this one: the list has it from now on.
      const lost = tip.root !== root && !tip.gone && !all.some((r) => r.event === tip.event) && known.find((r) => r.world === world && r.root === tip.root);
      if (lost) all = merge(all, [{ ...lost, event: tip.event, address }]);
    }
    const prior = all.find((r) => r.world === world && r.root === root);
    if (prior && conflict?.root === root && currentEvent === prior.event) {
      await this.exact(prior.event!);
      this.unsent?.drop(world);
      return all;
    }
    const listOnly = !!whole;
    /** The pieces, where they were sent as new ones. */
    let anew: (string | null)[] = [];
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
            await send(n, n ? base + "-" + n : base, n ? parts[n] : JSON.stringify({ format: "forge-chunks/1", first: parts[0], ids: ids.slice(1) }));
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
      if (!reused) anew = ids;
    }
    const event = whole;
    // Later than the version before it, and than a deletion: a world saved after it was deleted is kept.
    const after = Math.max(0, ...(conflict ? [conflict.date + 1] : []), ...this.marks.filter((m) => m.world === world).map((m) => m.at + 1));
    const row = { ...doc.info, date: Math.max(doc.info.date, after), address, event };
    // Re-read the index after uploading chunks. Never silently replace another device's newer head.
    const fresh = await this.index();
    const tip = fresh.find((r) => r.world === world);
    if (tip && tip.event !== conflict?.event && tip.root !== root) throw Error("World changed while saving. Refresh or Save As.");
    const last = (await this.read({ "#d": [address], limit: 4 }))[0];
    if (last?.id !== current?.id) throw Error("Another device saved during upload. Refresh or Save As.");
    const data = await packIndex(withoutGone(merge(all, fresh, [row]), this.older), this.marks);
    if (!listOnly) await this.put(slot(world), JSON.stringify({ event, root, world }));
    await this.put(indexSlot, data);
    const confirmed = await this.index();
    if (confirmed.find((r) => r.world === world)?.event !== event) throw new Late("Your list of worlds doesn't show this version yet.");
    this.unsent?.drop(world);
    await this.settled();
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

    return fromFile(await unpack(packed));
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
  const parts = Math.ceil(data.length / PART_CHARS);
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
  const got = author ? await askOwn(filter, author, { usual: DEFAULT_RELAYS }) : await queryRelays(DEFAULT_RELAYS, filter);
  const e = got.events.find((e) => e.id === id && (!author || e.pubkey === author));
  if (!e && kind === undefined && account(signer)) return new Cloud(signer).exact(id);
  if (!e) throw Error("Could not find this Forge post.");
  const original = await inspectPost(e);
  if (!latest) return original.read();
  const d = "forge-" + original.info.world;
  const posts = await askOwn({ authors: [e.pubkey], kinds: [1], "#d": [d], limit: 8 }, e.pubkey, { usual: DEFAULT_RELAYS });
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
    try {
      return await openPost(next[0]);
    } catch {
      /* use the pinned revision */
    }
  }
  return original.read();
}
