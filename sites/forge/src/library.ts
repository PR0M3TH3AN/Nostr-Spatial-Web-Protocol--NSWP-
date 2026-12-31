import { begunAt, dayName, drawnFrom, type From } from "./day-names.js";
import { cleanFileName, fitsInSave, isHex64 } from "@nswp/core";
import { UNREACHED, UNREAD } from "./streamed.js";
import { keepsNames, MADE_BYTES, MADE_FORMAT, madeOf, worldText, type Made, type Table } from "./lasting-table.js";
import { DEFAULTS, newerWords, normalize, stateRoot, type Recipe } from "./voxel/recipe.js";
import { contains, isStrip, knots, rail, worldPoint } from "./voxel/sketch.js";
import { toPlan } from "./voxel/frame.js";
import { readBudget, MAX_BYTES } from "./voxel/sculpt-budget.js";
export { checkBudget, countWork, MAX_BYTES, READ_BUDGET, SCULPT_BUDGET, SCULPT_LIMIT, strokeWork, sculptBudget, sculptWork } from "./voxel/sculpt-budget.js";

export const indexSlot = "forge-library-v1";
export const id = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
export const title = (s: unknown) => Array.from(cleanFileName(s)).slice(0, 36).join("");
export type Revision = {
  world: string;
  name: string;
  root: string;
  date: number;
  seed: number;
  count: number;
  parent: string | null;
  thumb: string;
};
export type Entry = Revision & { event?: string; address?: string };
/** `made`: the names of its pieces and who made them, where it has any. Only `privateFile` and this device keep them. */
export type Document = { info: Revision; recipe: Recipe } & Table;
/**
 * What was last decided about a whole world, and when: deleted (the name it had), or brought back (no name). The latest
 * decision wins on every device. A deleted world leaves My Worlds, but not its own save, so it can be brought back.
 */
export type Mark = { world: string; at: number; name: string | null };
const MOST_MARKS = 256;
export const slot = (world: string) => "fg-h-" + world;
export const validId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
export const localPrefix = (who: string | null) => (who ? "forge:user:" + who + ":" : "forge:");

export function metadata(o: Entry): Entry {
  if (
    !o ||
    !validId(o.world) ||
    !isHex64(o.root) ||
    (o.parent !== null && !isHex64(o.parent)) ||
    !Number.isSafeInteger(o.date) ||
    o.date < 0 ||
    o.date > 8640000000000000 ||
    !title(o.name) ||
    !Number.isInteger(o.seed) ||
    o.seed < 0 ||
    o.seed > 0xffffffff ||
    !Number.isInteger(o.count) ||
    o.count < 0 ||
    o.count > 8192 ||
    typeof o.thumb !== "string" ||
    !/^[a-zA-Z0-9+/]{192}$/.test(o.thumb) ||
    (o.event !== undefined && !isHex64(o.event)) ||
    (o.address !== undefined && !isHex64(o.address))
  )
    throw Error("Damaged world entry.");
  return {
    world: o.world,
    name: title(o.name),
    root: o.root,
    parent: o.parent,
    date: o.date,
    seed: o.seed,
    count: o.count,
    thumb: o.thumb,
    ...(o.event ? { event: o.event } : {}),
    ...(o.address ? { address: o.address } : {}),
  };
}

// Limit work before making any chunks. A valid recipe for a future generator may be far too large for this alpha.
export function checked(input: unknown): Recipe {
  const r = normalize(input);
  if (r.studio?.backdrop) {
    if (r.studio.backdrop.source.boundsMm[3]>32000) throw Error("Choose a 64 m world for the miniature skybox.");
    readBudget(r.studio.backdrop.source);
  }
  readBudget(r);
  return r;
}
export async function verify(info: Revision, input: unknown): Promise<Document> {
  const recipe = checked(input);
  if (info.seed !== recipe.seed || info.count !== recipe.edits.length || (await stateRoot(recipe)) !== info.root)
    throw Error("The world does not match its saved hash.");
  return { info: metadata(info), recipe };
}
/** `verify` for what was kept privately: with the names beside it. */
export async function verifyMade(info: Revision, input: unknown): Promise<Document> {
  const doc = await verify(info, input);
  return { ...doc, ...madeOf(input, doc.recipe, info.world) };
}

// A tiny topographic thumbnail. Sample the surface vertices already in memory, never render another scene.
export function thumbnail(geometry: Iterable<ArrayLike<number>>, recipe?: Recipe): string {
  const pixels = new Uint8Array(144);
  const [west,,north,east,,south] = recipe?.boundsMm ?? DEFAULTS.boundsMm;
  const span = east-west;
  const tile = (mm: number, offset=west) => Math.max(0, Math.min(11, Math.floor((mm-offset)*12/span)));
  for (const points of geometry) {
    for (let i = 0; i + 2 < points.length; i += 9) {
      const x = tile(1000*points[i]), z = tile(1000*points[i+2],north);
      const ix = z * 12 + x;
      pixels[ix] = Math.max(pixels[ix], Math.min(255, Math.round((points[i + 1] + 8) * 7.9)));
    }
  }
  for (const p of recipe?.studio?.plants ?? []) pixels[tile(p.z,north)*12+tile(p.x)]=252;
  for (const block of recipe?.studio?.blocks ?? []) {
    if (block.sketch) {
      const strip=isStrip(block);
      const rim=(strip ? rail(block) : knots(block)).map(q=>worldPoint(block,q));
      const color=block.finish==="orange"?255:254;
      for (let i=0;i<rim.length-Number(strip);i++) {
        const [x,z]=rim[i], [u,v]=rim[(i+1)%rim.length];
        const n=Math.ceil(Math.hypot(u-x,v-z)/2500) || 1;
        for (let k=0;k<=n;k++) pixels[tile(z+(v-z)*k/n,north)*12+tile(x+(u-x)*k/n)]=color;
      }
      if (!strip) for (let i=0;i<144;i++) {
        if (contains(rim,west+(i%12+.5)*span/12,north+(Math.floor(i/12)+.5)*(south-north)/12)) pixels[i]=color;
      }
      continue;
    }
    const corners = [block.x,block.x+block.w].flatMap(x => [block.z,block.z+block.d].map(z => toPlan(block.frame,x,z)));
    const xs = corners.map(p => tile(p.x)), zs = corners.map(p => tile(p.z,north));
    for (let z = Math.min(...zs); z <= Math.max(...zs); z++)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
        const i = z * 12 + x;
        pixels[i] = block.finish === "orange" ? 255 : 254;
      }
  }
  for (const lamp of recipe?.studio?.lights ?? []) pixels[tile(lamp.z,north) * 12 + tile(lamp.x)] = 253;
  return btoa(String.fromCharCode(...pixels));
}

export function picture(info: Revision) {
  const c = document.createElement("canvas");
  c.width = c.height = 120;
  const ctx = c.getContext("2d")!;
  const heights = atob(info.thumb);
  ctx.fillStyle = "#1b2330";
  ctx.fillRect(0, 0, 120, 120);
  for (let z = 0; z < 12; z++)
    for (let x = 0; x < 12; x++) {
      const h = heights.charCodeAt(z * 12 + x);
      const offset = h >= 253 ? 19 : Math.min(31, Math.max(0, (h - 60) * 0.47));
      const u = 55 + (x - z) * 4.9,
        v = 31 + (x + z) * 3 - offset;
      ctx.fillStyle = h === 255 ? "#924321" : "#344453";
      ctx.fillRect(u, v, 10, offset + 8);
      ctx.fillStyle = h === 255 ? "#ee8f4e" : h === 254 ? "#bac8d3" : h === 253 ? "#fff1b0" : h===252 ? "#86b875" : "hsl(211 14% " + (24 + offset * 1.7) + "%)";
      ctx.fillRect(u, v, 10, 4);
    }
  return c;
}

type Shelf = { rows: Entry[]; marks: Mark[] };
export function readShelf(text: string | null): Shelf {
  if (text === null) return { rows: [], marks: [] };
  const o = JSON.parse(text);
  if (o?.format !== "forge-library/1" || !Array.isArray(o.rows) || o.rows.length > 512) throw Error("Unreadable library. Kept unchanged.");
  const marks = (Array.isArray(o.marks) ? o.marks : [])
    .filter((m: unknown[]) => Array.isArray(m) && validId(m[0]) && Number.isSafeInteger(m[1]) && (m[1] as number) >= 0 && (m[1] as number) <= 8640000000000000)
    .slice(0, MOST_MARKS)
    .map(([world, at, name]: [string, number, unknown]) => ({ world, at, name: name === null ? null : title(name) || "World" }));
  return { rows: o.rows.map(metadata), marks };
}
export const readList = (text: string | null): Entry[] => readShelf(text).rows;
/** An older Forge reads the rows and leaves the marks out when it saves. */
export function writeList(rows: Entry[], marks: Mark[] = []) {
  const kept = mergeMarks(marks).slice(0, MOST_MARKS).map((m) => [m.world, m.at, m.name]);
  return JSON.stringify({ format: "forge-library/1", rows, ...(kept.length ? { marks: kept } : {}) });
}

/** The latest decision for each world, newest first. */
export function mergeMarks(...sets: Mark[][]): Mark[] {
  const seen = new Map<string, Mark>();
  for (const m of sets.flat()) {
    const old = seen.get(m.world);
    if (!old || m.at > old.at) seen.set(m.world, m);
  }
  return [...seen.values()].sort((a, b) => b.at - a.at || a.world.localeCompare(b.world));
}
/** The deleted worlds among these. A version saved after its world was deleted keeps the world. */
export function deleted(rows: Entry[], marks: Mark[]): Mark[] {
  const last = new Map<string, number>();
  for (const r of rows) last.set(r.world, Math.max(last.get(r.world) ?? 0, r.date));
  return mergeMarks(marks).filter((m) => m.name !== null && m.at >= (last.get(m.world) ?? 0));
}
export const plural = (n: number, word: string) => n.toLocaleString("en-US") + " " + word + (n === 1 ? "" : "s");
/** What a look for missing worlds came to. */
export function lookedWords(got: { found: Entry[]; broken: number; newer?: number; read: number; stopped: boolean; sure: boolean; own: boolean; next?: unknown }) {
  const names = [...new Set(got.found.map((r) => r.name))], n = names.length, cut = !!got.next && !got.stopped && !got.own;
  return [
    got.stopped ? "Stopped after " + plural(got.read, "save") + "." : cut ? "Looked at your newest " + plural(got.read, "save") + "." : "",
    n ? "Put back " + (n > 3 ? plural(n, "world") : names.join(", ")) + "." : "",
    got.stopped || cut ? (n ? "" : "Nothing missing so far.")
      : !got.sure ? "Some of your relays didn't answer. Try again."
      : n ? "" : "Nothing is missing" + (got.own ? " on your own relays" : "") + ". " + plural(got.read, "save") + " read.",
    got.broken ? plural(got.broken, "world") + (got.broken === 1 ? " is" : " are") + " missing a part and can't be opened now." : "",
    got.newer ? newerWords(got.newer) : "",
    got.next ? got.own ? "Keep looking asks Forge's usual relays too." : "Keep looking goes on from here." : "",
  ].filter(Boolean).join(" ");
}
/** What a save in this browser alone means, said where it is one. */
export const ONLY_HERE = "Only in this browser. Clearing its site data deletes it.";
/** Without an account: `n` worlds are kept here. */
export const guestWords = (n: number) => (n ? ONLY_HERE + " Sign in with BitLogin to keep your worlds in your account." : "Local only · Sign in with BitLogin to sync.");
/** Signed in, and the newest version of `n` worlds isn't in the account. */
export const behindWords = (n: number) => n === 1 ? "1 world isn't in your account yet. " + ONLY_HERE
  : n + " worlds aren't in your account yet. Only in this browser. Clearing its site data deletes them.";
/** So many days a world deleted from the account can be brought back. */
export const BACK_DAYS = 30;
/** Asked once more, because versions came in that the first question didn't name. */
export const deleteAgain = (name: string, local = false) => name + (local ? " changed in another tab." : " was changed on another device since you asked.") + " Delete it anyway?";
/** A deletion that didn't hold. `saving`: it was another device's, and this one saved. */
export const undoneWords = (name: string, how: "during" | "after" | "saving") =>
  how === "during" ? name + " was changed on another device while it was being deleted, so it's still here."
    : how === "after" ? name + " was changed on another device after you deleted it, so it's back."
      : name + " was deleted on another device while you were saving it here, so it's still here.";
/** What stands under My Worlds: how much the account has, and what this device has besides. */
export const countWords = (there: number, here: number) =>
  (there ? there + (there === 1 ? " version" : " versions") + " in your account" : "Nothing in your account yet") + (here ? " · " + here + " only on this device" : "");
/** A save that waited, and its world was deleted meanwhile. */
export const sinceWords = (name: string, elsewhere = false) => (elsewhere ? name + " was deleted on another device." : "You've deleted " + name + " since.") + " Bring it back?";
/** A save brought a deleted world back, with `versions` older ones. */
export const backWords = (name: string, versions: number) =>
  "You deleted " + name + " on another device. This save brought it back" + (versions ? ", with " + versions + " earlier version" + (versions === 1 ? "" : "s") : "") + ".";
/** What the owner is asked. `door`: the name of its public door, null for none, undefined when that isn't known. */
export function deleteQuestion(name: string, inAccount: boolean, door?: string | null, open = false) {
  const what = "Delete " + name + "?";
  // Never in the account: nothing but this browser has it.
  if (!inAccount) return what + " It's only on this device. You can bring it back from Deleted worlds, as long as this browser keeps its data." + (open ? " " + name + " is still public. Take it down too?" : "");
  return what + " It leaves My Worlds on all your devices. You can bring it back for " + BACK_DAYS + " days." +
    (door ? " Its public door “" + door + "” stays open to visitors." : door === null ? "" : " If it has a public door, that stays open.") +
    (open ? " " + name + " is still public. Take it down too?" : "");
}
export function living(rows: Entry[], marks: Mark[]): Entry[] {
  const gone = new Set(deleted(rows, marks).map((m) => m.world));
  return gone.size ? rows.filter((r) => !gone.has(r.world)) : rows;
}

export function released(rows: Entry[], events: ReadonlySet<string>, roots: ReadonlySet<string>): Entry[] {
  return rows.flatMap((r) => {
    if (!r.event || !events.has(r.event)) return [r];
    const { event, address, ...here } = r;
    return roots.has(r.root) ? [here] : [];
  });
}
export function merge(...sets: Entry[][]): Entry[] {
  const seen = new Map<string, Entry>();
  for (const row of sets.flat()) {
    const key = row.world + "/" + row.root;
    const old = seen.get(key);
    if (!old || row.event || (!old.event && row.date > old.date)) seen.set(key, row);
  }
  return [...seen.values()].sort((a, b) => b.date - a.date || a.root.localeCompare(b.root));
}

/** The flat ground the Forge begins with, and nothing done to it. */
export const untouched = (r: Recipe) => !r.studio && !r.edits.length && r.terrain.heightMm === 0 && r.seed === 1;
/** The day of a drawing that is opened again, if one was written down for just this state of it: strokes, a heightmap or a sky. The empty map is a new beginning. */
export const begunBefore = (store: { getItem(key: string): string | null }, prefix: string, root: string | null, r: Recipe) => root && !untouched(r) ? begunAt(store.getItem(prefix + "begun"), root) : undefined;
export class Library {
  constructor(
    private store: Pick<Storage, "getItem" | "setItem"> | typeof import("./device.js").device,
    readonly who: string | null,
  ) {}
  get prefix() {
    return localPrefix(this.who);
  }
  private shelf() {
    return readShelf(this.store.getItem(this.prefix + "library"));
  }
  /** Every version on this device, those of deleted worlds too. `living` leaves these out. */
  list() {
    return this.shelf().rows;
  }
  marks() {
    return this.shelf().marks;
  }
  /**
   * Changes the list as it stands on the device at that moment. Two pages of one browser each know the list from when they
   * last wrote it: a page that wrote its own over it would drop what the other one saved.
   */
  private async relist(next: (now: Shelf) => string) {
    const key = this.prefix + "library", change = (now: string | null) => next(readShelf(now));
    if ("write" in this.store) await this.store.write(this.prefix, [[key, change]]);
    else this.store.setItem(key, change(this.store.getItem(key)));
  }
  /** Versions that left the account: one whose drawing is here (`roots`) stays as a copy on this device, the others go. */
  async release(events: ReadonlySet<string>, roots: ReadonlySet<string>) {
    const shelf = this.shelf(), rows = released(shelf.rows, events, roots);
    if (rows.length === shelf.rows.length && rows.every((r, i) => r === shelf.rows[i])) return;
    await this.relist((now) => writeList(released(now.rows, events, roots), now.marks));
  }
  /** These versions of a world saved themselves, a later one has all that is in them, and their own folder has them: they leave the list here. */
  async letGo(world: string, roots: ReadonlySet<string>) {
    const goes = (r: Entry) => r.world === world && !r.event && roots.has(r.root);
    if (this.list().some(goes)) await this.relist((now) => writeList(now.rows.filter((r) => !goes(r)), now.marks));
  }
  // Compare inside the same device write that records the decision. A
  // second tab can save between the question and this transaction.
  async decideHere(mark: Mark, previous: number, confirmed?: Entry[]) {
    let changed = false;
    const known = new Map(confirmed?.map(r => [r.root, r]));
    await this.relist(now => {
      const prior = now.marks.find(m => m.world === mark.world);
      changed = !!prior && prior.at > previous || !!confirmed && now.rows.some(r => {
        if (r.world !== mark.world) return false;
        const old = known.get(r.root);
        return !old || r.date > old.date || !!r.event && r.event !== old.event;
      });
      return writeList(now.rows, changed ? now.marks : mergeMarks(now.marks, [mark]));
    });
    return !changed;
  }
  async mark(...marks: Mark[]) {
    const shelf = this.shelf(), text = writeList(shelf.rows, mergeMarks(shelf.marks, marks));
    if (text === writeList(shelf.rows, shelf.marks)) return;
    await this.relist((now) => writeList(now.rows, mergeMarks(now.marks, marks)));
  }
  put(info: Entry, recipe?: Recipe, last=false, made?: Made, claim?: (rows: Entry[]) => void) {
    const row = metadata(info), withIt = (now: Shelf) => {
      claim?.(living(now.rows, now.marks));
      let rows = merge(now.rows, [row]);
      if (claim && rows.length > 512) throw Error("Library full. Existing saves preserved.");
      // Full: the oldest versions of deleted worlds make room, those that are nowhere else last of all. Nothing of a world that lives does.
      if (rows.length > 512) {
        const kept = living(rows, now.marks), gone = rows.filter((r) => !kept.includes(r)).sort((a, b) => Number(!!a.event) - Number(!!b.event));
        rows = merge(kept, gone.slice(0, Math.max(0, 512 - kept.length)));
      }
      if (rows.length > 512) throw Error("Library full. Existing saves preserved.");
      return writeList(rows, now.marks);
    };
    const key = this.prefix + "library", list = withIt(this.shelf()), own = made?.world === info.world ? made : undefined, text = recipe && worldText(recipe, own), at = own ? this.own(info) : this.prefix + info.root, stands = (now: string | null) => (own ? keepsNames(now, text!) : text!), end: [string, string][] = last ? [[this.prefix + "last", info.root]] : [];
    // It has an entry with a name from now on.
    if (!claim && begunAt(this.store.getItem(this.prefix + "begun"), info.root)) end.push([this.prefix + "begun", ""]);
    // As it stands on the device at that moment: see `relist`.
    if ("write" in this.store) return this.store.write(this.prefix, [...(text ? [[at, stands] as [string, (now: string | null) => string]] : []), [key, (now) => withIt(readShelf(now))], ...end]);
    for (const [k, v] of [...(text ? [[at, stands(this.store.getItem(at))]] : []), [key, list], ...end]) this.store.setItem(k!, v!);
  }
  /** Where a version with a table stands: two worlds of the same content have a place each. One without stands under its hash alone. */
  private own(info: Pick<Revision, "world" | "root">) { return this.prefix + info.root + ":" + info.world; }
  /** Whether what stands under this hash without a table is this very version, and not another world of the same content. */
  has(info: Entry) { const row = this.list().find((r) => r.world === info.world && r.root === info.root); return !!row && (row.event === info.event || (!row.event && row.date === info.date)); }
  /** Whether the small store has this content on its own, as a version without a table is kept. The large store may still have more. */
  bare(info: Pick<Entry, "root">) { return this.store.getItem(this.prefix + info.root) !== null; }
  /** Whether this device knows that this version has no table: it was opened or saved here, and has no place of its own. */
  async plain(info: Pick<Entry, "world" | "root" | "event">) {
    return this.has(info as Entry) && await Promise.resolve(this.body(this.own(info))).then((text) => text === null, () => false);
  }
  private body(key:string){
    return "body" in this.store?this.store.body(key):this.store.getItem(key);
  }
  // Keep an unnamed autosave reachable before the next drawing moves the last pointer.
  /**
   * A drawing that nobody saved gets its place in the list. Bare ground doesn't, as an address or a sample makes it: nobody built it.
   * One that goes on from a saved world on this list comes back under that world's name, as a version that was never sent: that one
   * is returned. Where that world or its version is gone, or can't be read, the drawing is a world of its own. `table`: the names
   * for one that goes on from a version with names (`tableFrom` in stream-open.ts). Without them it is a world of its own, too.
   */
  async recoverDraft(current?:string|null, table?:(before:Document,drawing:Recipe,knew?:From["knew"])=>Promise<Made|undefined>): Promise<Entry | undefined> {
    const root=this.store.getItem(this.prefix+"last");
    if(!root || root===current || !isHex64(root) || this.list().some(r=>r.root===root) || this.openedLast())return;
    const text=await this.body(this.prefix+root);
    if(!text)return;
    const recipe=checked(JSON.parse(text));
    if(await stateRoot(recipe)!==root) throw Error("Draft does not match its hash.");
    if(untouched(recipe) || (!recipe.edits.length && !recipe.studio && !begunAt(this.store.getItem(this.prefix+"begun"),root)))return;
    const day=this.store.getItem(this.prefix+"begun"),from=drawnFrom(day,root),before=from&&living(this.list(),this.marks()).find(r=>r.world===from.world&&r.root===from.root);
    // Read whole. The drawing itself was written down without a table of names, and would drop the one there is.
    const kept=before&&await this.get(before).then(d=>d&&!d.lacks?d:undefined,()=>undefined),made=kept?.made&&await table?.(kept,recipe,from!.knew).catch(()=>undefined);
    const whole=!!kept&&(made?made.world===before!.world:!kept.made&&!from!.knew);
    if(this.list().some(r=>r.root===root))return;
    if(from&&before&&whole){
      const row:Entry={world:before.world,root,name:before.name,date:Math.max(from.at,before.date+1),thumb:thumbnail([],recipe),seed:recipe.seed,count:recipe.edits.length,parent:from.parent};
      await (made ? this.put(row,recipe,false,made) : this.put(row));
      return row;
    }
    await this.put({world:id(),root,name:dayName(begunAt(day,root)??Date.now(),(name)=>this.list().some(r=>r.name===name)),date:Date.now(),thumb:thumbnail([],recipe),seed:recipe.seed,count:recipe.edits.length,parent:null});
  }
  /** The version that was open last with edits beside it, where nobody drew on it since: what is kept as the last drawing is both together, and in no list. */
  openedLast(): Entry | undefined {
    const root = this.store.getItem(this.prefix + "last"), from = root ? drawnFrom(this.store.getItem(this.prefix + "begun"), root) : undefined;
    return from?.opened ? this.list().find((r) => r.world === from.world && r.root === from.root) : undefined;
  }
  private async found(info: Pick<Entry, "world" | "root">) {
    let closed: unknown;
    // Its own place first. That may fail while the content is here all the same, under its hash.
    const at = async (key: string) => { try { return await this.body(key); } catch (e) { closed ??= e; } };
    const own = await at(this.own(info)), text = own ?? (await at(this.prefix + info.root));
    // Nothing is only said where everything was read.
    if (!text && closed) throw closed;
    return { own, text };
  }
  /** What stands here for a version, read but not checked against its hash: that takes twenty times as long. Null: nothing, or not whole. */
  async peek(info: Pick<Entry, "world" | "root">): Promise<unknown> {
    const { text } = await this.found(info);
    try { return JSON.parse(text ?? "null"); } catch { return null; }
  }
  async get(info: Entry) {
    const { own, text } = await this.found(info);
    if (!text) return null;
    const doc = await verifyMade(info, JSON.parse(text));
    if (own === undefined && !doc.made && !doc.lacks) return { ...doc, lacks: UNREAD };
    // The table here is damaged. The account's may not be.
    return own && !doc.made && !doc.lacks && info.event ? { ...doc, lacks: UNREACHED } : doc;
  }
}

/** A world as anybody may have it: what is published, downloaded or exported. Never the names of who made what. */
export function fileOf(doc: Document) {
  const { event, address, ...info } = metadata(doc.info);
  const bytes = new TextEncoder().encode(JSON.stringify({ format: "forge-terrain/1", info, recipe: doc.recipe }));
  if (bytes.length > MAX_BYTES) throw Error("This terrain exceeds the file budget.");
  return bytes;
}
const withoutFormat = ({ schema: _, format: __, ...rest }: Recipe) => rest;
/**
 * For the account only, where nobody else reads it: with the names. They take nothing of the room a world has. `table`
 * stands at the beginning, so the first part of a save alone says whether there is one, and its format (`Cloud.tableOf`).
 */
export function privateFile(doc: Document) {
  if (doc.lacks) throw Error(doc.lacks);
  const bytes = fileOf(doc), { made } = doc;
  if (made?.world !== doc.info.world) return bytes;
  const { format, info, recipe } = JSON.parse(new TextDecoder().decode(bytes));
  const table = Math.max(MADE_FORMAT, recipe.format ?? 0);
  return new TextEncoder().encode(JSON.stringify({ format, table, info, recipe: { schema: recipe.schema, format: table, ...withoutFormat(recipe), made } }));
}
export const PRIVATE_BYTES = MAX_BYTES + MADE_BYTES;
/**
 * A world that is held to its packed size, and may be larger than `MAX_BYTES` unpacked. Its private file says so in the number
 * at its beginning, where every Forge looks first: those from before refuse 26 by name. The recipe's own number is another
 * matter, and says which of its features a Forge has to know. Read from this version on, and written by none yet.
 */
export const PACKED_FORMAT = 26;
/** Unpacked, such a world is at most this long: what packs smaller than that isn't work anybody did. */
export const PACKED_BYTES = 8 * MAX_BYTES;
/** Whether the first piece of a save says that. */
export const countsPacked = async (first: string) => saysPacked(await beginning(first, (s) => s.length > 200).catch(() => ""));
const saysPacked = (start: string) => Number(/^\{"format":"[^"]*","table":(\d+),/.exec(start)?.[1]) === PACKED_FORMAT;
export const fromFile = (bytes: Uint8Array) => read(bytes, MAX_BYTES, verify);
export const fromPrivate = (bytes: Uint8Array) => read(bytes, saysPacked(new TextDecoder().decode(bytes.subarray(0, 200))) ? PACKED_BYTES : PRIVATE_BYTES, verifyMade);
async function read(bytes: Uint8Array, most: number, verified: typeof verify) {
  if (bytes.length > most) throw Error("Too large for this Forge version.");
  const o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (o?.format !== "forge-terrain/1") throw Error("Choose a Forge terrain file.");
  return verified(metadata(o.info), o.recipe);
}

export async function transform(bytes: Uint8Array, compress: boolean, limit = MAX_BYTES) {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(compress ? new CompressionStream("gzip") : new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((total += value.length) > limit) {
      await reader.cancel();
      throw Error("World exceeds the import budget.");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let n = 0;
  for (const p of parts) {
    out.set(p, n);
    n += p.length;
  }
  return out;
}

/**
 * What the first piece of a packed world begins with, whether the rest is here or not: read on until `enough` says so, the
 * piece ends or it gets longer than anything that may stand before a world's recipe.
 */
export async function beginning(text: string, enough: (start: string) => boolean, most = 65536) {
  const { readable, writable } = new DecompressionStream("gzip"), to = writable.getWriter(), from = readable.getReader(), words = new TextDecoder();
  // In small bites, so that a piece cut off in the middle gives what comes before the cut.
  const bytes = Uint8Array.from(atob(text.slice(0, text.length & ~3)), (c) => c.charCodeAt(0));
  void (async () => { for (let i = 0; i < bytes.length; i += 4096) await to.write(bytes.subarray(i, i + 4096)); await to.close(); })().catch(() => {});
  let start = "";
  while (start.length < most && !enough(start)) {
    const next = await from.read().catch(() => undefined);
    if (!next || next.done) break;
    start += words.decode(next.value, { stream: true });
  }
  void from.cancel().catch(() => {});
  return start;
}
export async function pack(bytes: Uint8Array, most = MAX_BYTES) {
  const data = await transform(bytes, true, most);
  let text = "";
  for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(text);
}
export async function unpack(text: string, most = MAX_BYTES) {
  // Data that packs badly takes a little more room packed than plain.
  if (typeof text !== "string" || text.length > most * 1.1) throw Error("Unsupported world data.");
  return transform(
    Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
    false,
    most,
  );
}

const FULL = "Your account's list of worlds is full. Delete a world you no longer need, then save again. Your local save is safe.";
export async function packIndex(rows: Entry[], marks: Mark[] = []) {
  if (rows.length > 512) throw Error(FULL);
  const data = "fg1:" + (await pack(new TextEncoder().encode(writeList(rows, marks))));
  if (!fitsInSave(data)) throw Error(FULL);
  return data;
}
export async function unpackShelf(data: string) {
  if (typeof data !== "string" || !data.startsWith("fg1:")) throw Error("Unknown library format.");
  return readShelf(new TextDecoder().decode(await unpack(data.slice(4))));
}
export const unpackIndex = async (data: string) => (await unpackShelf(data)).rows;
