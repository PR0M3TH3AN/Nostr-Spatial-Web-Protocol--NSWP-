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
import { Late, Signings, type Sending, type Unsent, Full, saysFull } from "./sending.js";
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
    const d = await this.address(indexSlot);
    const latest = (await this.read({ "#d": [d], limit: 4 }))[0];
    this.marks = [];
    if (!latest) return [];
    const { rows, marks } = await unpackShelf((await this.opened(latest, indexSlot)).data);
    if (rows.some((r) => !r.event || !r.address)) throw Error("The account library is incomplete.");
    this.marks = marks;
    return living(rows, marks);
  }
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
    const mineOf = (rows: Entry[]) => merge(known.filter((r) => r.event && r.address), rows).filter((r) => r.world === world);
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
    return this.list(rest, { world, at, name: mine[0].name });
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
    const all = merge(rows, now);
    // Would it fit? Asked before anything is written.
    await packIndex(all, mergeMarks(this.marks, [mark]));
    if (tip.gone) await this.put(slot(world), JSON.stringify({ event: tip.event, root: tip.root, world }));
    return this.list(all, mark);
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
  private async put(name: string, data: string) {
    if (!fitsInSave(data)) throw Error("Too large for account sync. Use Save to Files.");
    const d = await this.address(name);
    this.check();
    // Only a world's pieces have a slot of their own. An older pointer or list must never be sent after a newer one.
    const mine = this.owner + "/" + name, piece = name.startsWith("fg-v-"), kept = piece ? signedHere.get(mine) : undefined;
    const e = kept?.data === data ? kept.event : await this.signed(name, data);
    if (!e || !verifyEvent(e) || e.kind !== SAVE_KIND || e.pubkey !== this.owner || getTagValue(e, "d") !== d)
      throw Error("Account save unavailable. Wait a minute and try again.");
    if (piece) signedHere.set(mine, { event: e, data });
    // Relays can say they took it before they show it. Ask again, and send the same one again. Never sign a second.
    let took = false;
    const heard: string[] = [], publish: typeof publishEvent = async (...a) => {
      const got = await this.publish(...a);
      heard.push(...Object.values(got.relays));
      return got;
    };
    for (const [n, wait] of this.waits.entries()) {
      if (wait) await this.rest(wait);
      this.check();
      if (!took || n > 2) took = (await sendWell(e, { own: this.own, usual: DEFAULT_RELAYS, publish, query: this.query })).took > 0 || took;
      if (!took && heard.some(saysFull)) throw new Full();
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
  async save(doc: Document, known: Entry[], over: string[] = []) {
    const { world, root } = doc.info;
    // Begun before: it goes on as the same version, with the date it had, so that its pieces are the same.
    const begun = this.unsent?.of(world), before = begun?.info;
    const same = before && before.root === root && before.name === doc.info.name && before.parent === doc.info.parent ? begun : undefined;
    if (same) doc = { ...doc, info: same.info };
    const ours = new Set([root, doc.info.parent, ...over, ...(same?.over ?? [])]);
    const { event: _, address: __, ...info } = doc.info as Entry;
    let state: Sending = { info, over: [...new Set([...over, ...(same?.over ?? [])])].slice(0, 64), ids: same?.ids ?? [], ...(same?.base ? { sum: same.sum, base: same.base } : {}) };
    const note = (more: Partial<Sending> = {}) => this.unsent?.put((state = { ...state, ...more }));
    const packed = await pack(fileOf(doc));
    const parts: string[] = [];
    for (let i = 0, { chars } = this.most; i < packed.length; i += chars) parts.push(packed.slice(i, i + chars));
    if (!parts.length || parts.length > this.most.parts) throw Error("Too large for your account. Save to Files keeps it.");
    note();
    this.told((this.going = { done: 0, of: parts.length }));
    const remote = await this.index();
    const cached = living(known.filter((row) => row.event && row.address), this.marks);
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
    if (!whole) {
      // Every version has slots of its own. The first piece is written last: with it, all of them can be read.
      const sum = await sha256Hex(packed);
      const { base, ids } = state.sum === sum && state.base ? { base: state.base, ids: [...state.ids] } : { base: "fg-v-" + id(), ids: [] };
      note({ sum, base, ids });
      const done = () => this.told((this.going = { done: ids.filter(Boolean).length, of: parts.length }));
      const send = async (n: number, name: string, data: string) => {
        const got = ids[n];
        if (!got || !await this.there(got, name, data)) {
          ids[n] = null;
          ids[n] = (await this.put(name, data)).id;
          note({ ids: Array.from({ length: parts.length }, (_, i) => ids[i] ?? null) });
        }
        done();
      };
      for (let n = 1; n < parts.length; n++) await send(n, base + "-" + n, parts[n]);
      await send(0, base, JSON.stringify({ format: "forge-chunks/1", first: parts[0], ids: ids.slice(1) }));
      whole = ids[0]!;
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
    const rows = merge(all, fresh, [row]);
    const data = await packIndex(rows, this.marks);
    if (!listOnly) await this.put(slot(world), JSON.stringify({ event, root, world }));
    await this.put(indexSlot, data);
    const confirmed = await this.index();
    if (confirmed.find((r) => r.world === world)?.event !== event) throw new Late("Your list of worlds doesn't show this version yet.");
    this.unsent?.drop(world);
    return confirmed;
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
  MAX_PARTS = 16,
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
