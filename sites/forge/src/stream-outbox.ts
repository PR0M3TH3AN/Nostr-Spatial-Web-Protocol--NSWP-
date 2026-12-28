/**
 * Versions on their way into the person's own folder, one file at a time for each world.
 *
 * The very bytes stand on this device until BitLogin has them on its list and the folder gives them back. So whatever stops a
 * save, the next try hands over the same file made from the same version, and BitLogin tells that from a new one. What the file
 * holds is on this device besides, as the version and its edits: giving a file up never gives work up.
 */
import type { OwnFiles } from "nswp-sdk/three";
import { covers, holds, numberOf, stampOf, type Made } from "./lasting-table.js";
import { Late } from "./sending.js";
import type { Files, Front } from "./stream-own.js";
import { hashOf, type Written } from "./stream-pack.js";
import { writeVersion, type About } from "./stream-parts.js";
import { placeOf } from "./saving-test.js";
import { NewerForm, streamed } from "./streamed.js";
import type { Recipe } from "./voxel/recipe.js";
import type { EditRecord } from "./workshop-records.js";

/** A world as it is to be saved. `edits`: all this device has of it. `also`: versions without names that are in it. */
export type Version = { world: string; recipe: Recipe; made: Made; edits: readonly EditRecord[]; info: About; also?: readonly string[] };
/** How it ended. Only "saved" says that the folder has it. */
export type Handed =
  | { is: "saved"; front: Front }
  /** Not now. `after`: when to go on, where somebody said so. `today`: the day's files are used up. */
  | { is: "wait"; why: "silent" | "today" | "busy"; after?: number }
  /** Another device's version is there, and this one doesn't have all of it. */
  | { is: "newer" }
  | { is: "full" }
  /** No yes for the folder, or nobody is signed in. */
  | { is: "no" }
  /** What is there can't be read by this Forge, or not whole: nothing goes over it. */
  | { is: "shut" }
  | { is: "large" };

type Left = { v: 1; name: string; is: string; base?: string; uses: string[]; sha256: string; bytes: string };
type Store = { body(key: string): Promise<string | null>; keep(entries: [string, string][]): Promise<void>; drop(keys: string[]): Promise<void> };
/** What a file may weigh. */
export const FILE_MOST = 2_000_000;
const TYPE = "application/octet-stream";
const place = (who: string, world: string) => "forge-file:" + placeOf(who) + ":" + world;
const text = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const bytesOf = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class Outbox {
  constructor(private folder: () => Pick<OwnFiles, "allowed" | "put"> | null | undefined, private files: Files, private store: Store, private who: string) {}
  private async left(world: string): Promise<Left | undefined> {
    try {
      const o = JSON.parse((await this.store.body(place(this.who, world))) ?? "null") as Left | null;
      return o?.v === 1 && typeof o.bytes === "string" && Array.isArray(o.uses) ? o : undefined;
    } catch {
      return;
    }
  }
  /** The world was deleted here. */
  async forget(world: string) { await this.store.drop([place(this.who, world)]).catch(() => {}); }
  /** All of this. What an earlier try left goes first: the same bytes, from the same version. */
  async send(v: Version): Promise<Handed> {
    if (!streamed.open) throw Error("Versions in parts aren't written by this Forge.");
    if (!this.folder()?.allowed) return { is: "no" };
    try {
      const left = await this.left(v.world);
      if (left) {
        const got = await this.hand(v.world, left);
        if (got.is !== "saved" && got.is !== "newer" && got.is !== "large") return got;
      }
      return await this.fresh(v);
    } catch (e) {
      if (e instanceof Late) return { is: "wait", why: "silent", ...(e.after ? { after: e.after } : {}) };
      if (e instanceof NewerForm || /^Damaged version|^One part of the save/.test((e as Error)?.message ?? "")) return { is: "shut" };
      throw e;
    }
  }
  private async fresh(v: Version, whole = false): Promise<Handed> {
    // Always looked at first: a file that names no version it was made from guards nothing.
    const front = await this.files.newest(v.world), is = await stampOf(v.recipe, v.made);
    if (front?.written.list.is === is) return { is: "saved", front };
    if (front && !covers(holds(v.made), front.written.list.holds)) return { is: "newer" };
    const before = whole ? undefined : front?.written;
    let made = await this.pack(v, front, before), uses = made.list.files.length ? await this.files.ids(front!, made.list.files.map(([hash]) => hash)) : [];
    if (!uses) made = await this.pack(v, front), uses = [];
    if (made.size > FILE_MOST) return { is: "large" };
    const left: Left = { v: 1, name: v.info.name, is, ...(front ? { base: front.file } : {}), uses, sha256: made.hash, bytes: text(made.file) };
    // No room for it here: it goes out all the same, from this page. Its work is on this device already.
    await this.store.keep([[place(this.who, v.world), JSON.stringify(left)]]).catch(() => {});
    return this.hand(v.world, left, whole ? undefined : () => this.fresh(v, true));
  }
  /** `has`: the versions that are in the one there. The edits since that one go along: another device may have to put them onto its own. */
  private async pack(v: Version, front?: Front, before?: Written) {
    const had = front?.written.list.holds ?? {}, all = holds(v.made), in_ = (e: EditRecord) => ({ [e.by]: numberOf(e.n).n });
    const edits = v.edits.filter((e) => !covers(had, in_(e)) && covers(all, in_(e))), more = { info: v.info, also: [...(v.also ?? []), ...(front ? [front.written.list.is, ...front.written.list.from] : [])] };
    try {
      return await writeVersion(v.recipe, v.made, edits, before, more);
    } catch (e) {
      // The world itself is whole, whatever is wrong with the way there.
      if (!edits.length) throw e;
      console.warn("Forge: this version goes without the changes that led to it.", e);
      return writeVersion(v.recipe, v.made, [], before, more);
    }
  }
  /** `whole`: the way on where files it needs are gone. */
  private async hand(world: string, left: Left, whole?: () => Promise<Handed>): Promise<Handed> {
    const own = this.folder(), forget = () => this.store.drop([place(this.who, world)]).catch(() => {});
    if (!own?.allowed) return { is: "no" };
    const bytes = bytesOf(left.bytes);
    // Bent on this device: nothing is lost by making it again.
    if (await hashOf(bytes) !== left.sha256) { await forget(); return whole ? whole() : { is: "newer" }; }
    const got = await own.put({ key: world, name: left.name, bytes, type: TYPE, ...(left.uses.length ? { uses: left.uses } : {}), ...(left.base ? { base: left.base, open: left.base } : {}) });
    if (got.is === "saved") {
      // Listed means that another device can find it. Until then the file stays, and is handed over once more.
      if (!got.listed) return { is: "wait", why: "busy" };
      const front = await this.files.newest(world);
      if (!front) return { is: "wait", why: "silent" };
      if (front.sha256 !== left.sha256) { await forget(); return { is: "newer" }; }
      await forget();
      return { is: "saved", front };
    }
    if (got.is === "unknown") return { is: "wait", why: "silent" };
    const after = got.after ? Date.now() + got.after * 1000 : undefined;
    switch (got.why) {
      case "newer": await forget(); return { is: "newer" };
      case "missing": await forget(); return whole ? whole() : { is: "newer" };
      case "full": case "folders-full": return { is: "full" };
      case "too-big": await forget(); return { is: "large" };
      case "too-many-today": return { is: "wait", why: "today", ...(after ? { after } : {}) };
      case "slow": return { is: "wait", why: "busy", ...(after ? { after } : {}) };
      case "not-allowed": case "signed-out": return { is: "no" };
      default: return { is: "wait", why: "silent", ...(after ? { after } : {}) };
    }
  }
}
