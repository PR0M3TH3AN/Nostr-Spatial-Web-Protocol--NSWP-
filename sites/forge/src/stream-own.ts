/**
 * A world's versions in the person's own folder, where each is one file and names the earlier files it needs (stream-parts.ts).
 * BitLogin keeps the folder and says which version is the newest: by where each came from, never by a clock. Here they are only
 * read; stream-outbox.ts writes them.
 *
 * Nobody there, no yes for the folder, or nothing in it: nothing. Nobody could say: `Late`, and then nothing may be told or
 * saved as if there were nothing. A form this Forge doesn't know: `NewerForm`.
 */
import type { OwnFiles, OwnRefused, OwnUnknown } from "nswp-sdk/three";
import { metadata, thumbnail, validId, type Entry } from "./library.js";
import { hash as isHash, type Made } from "./lasting-table.js";
import { Late } from "./sending.js";
import { dayEnds } from "./stream-pace.js";
import { hashOf, type Written } from "./stream-pack.js";
import { readFront, readVersion } from "./stream-parts.js";
import { NewerForm } from "./streamed.js";
import { stateRoot, type Recipe } from "./voxel/recipe.js";
import type { EditRecord } from "./workshop-records.js";

export type Folder = Pick<OwnFiles, "allowed" | "list" | "get">;
/** The newest version of a world there, by the list in front of its file: enough to say whether it has anything new. */
export type Front = { world: string; name: string; file: string; sha256: string; at: number; uses: readonly string[]; bytes: Uint8Array; written: Written };
export type Filed = { info: Entry; recipe: Recipe; made: Made; edits: EditRecord[]; front: Front };

/** The larger storage holds 25 MB of files, the first one 5. */
const LARGE = 20_000_000;
const SILENT = "Your files can't be read just now.";
function said<T>(got: ({ is: "done" } & T) | OwnRefused | OwnUnknown): T | undefined {
  if (got.is === "done") return got;
  // Theirs to give: without their yes nothing is known of the folder, and nothing is said against it.
  if (got.is === "refused" && (got.why === "not-found" || got.why === "not-allowed" || got.why === "signed-out")) return;
  throw new Late(SILENT, got.is === "refused" && got.after ? Date.now() + got.after * 1000 : undefined);
}
/** A version is several files, and one of them is nowhere. */
const torn = () => Error("One part of the save is missing.");

export class Files {
  /** The files read last, by their hash: a list is asked for with every opening and every save, and mostly names the same one. */
  private had = new Map<string, Uint8Array>();
  /** BitLogin's id for each file this page knows of, by what is in it. */
  private known = new Map<string, string>();
  constructor(private folder: () => Folder | null | undefined) {}
  private get own() { const own = this.folder(); return own?.allowed ? own : undefined; }
  /** Whether there is a folder to look in. */
  get here() { return !!this.own; }
  /** The worlds in it, and when each was last saved, in ms. */
  async worlds(): Promise<{ world: string; name: string; at: number }[]> {
    const got = this.own && said(await this.own.list());
    return (got?.worlds ?? []).filter((w) => validId(w.key) && w.versions > 0).map((w) => ({ world: w.key, name: w.name, at: w.at * 1000 }));
  }
  private keep(sha256: string, bytes: Uint8Array) {
    this.had.delete(sha256);
    this.had.set(sha256, bytes);
    for (const old of this.had.keys()) if (this.had.size > 24) this.had.delete(old); else break;
    return bytes;
  }
  private async read(file: string): Promise<Uint8Array | undefined> {
    const own = this.own;
    if (!own) throw new Late(SILENT);
    const got = await own.get(file);
    // A yes taken back meanwhile says nothing of the file.
    if (got.is === "refused" && got.why !== "not-found") throw new Late(SILENT);
    return said(got)?.bytes;
  }
  /** How many files went into the folder today, and how many may, as the last list said; and until when that holds. */
  today?: { used: number; of: number; until: number };
  /** Whether they have the larger storage. Nobody said: no. */
  large = false;
  /** The ids of these files, for a version that needs them. One that nobody can name: nothing, and the version goes whole. */
  async ids(front: Front, hashes: readonly string[]): Promise<string[] | undefined> {
    if (hashes.some((hash) => !this.known.has(hash))) await this.learn(front);
    const all = hashes.map((hash) => this.known.get(hash));
    return all.every((id): id is string => !!id) ? all : undefined;
  }
  /** The id of one version's file. */
  async idOf(world: string, sha256: string): Promise<string | undefined> {
    if (!this.known.has(sha256)) await this.newest(world);
    return this.known.get(sha256);
  }
  private async learn(front: Front) {
    const all = new Map<string, Uint8Array>();
    await Promise.all(front.uses.map(async (file) => { const bytes = await this.read(file); if (!bytes) return; const hash = await hashOf(bytes); this.known.set(hash, file); all.set(hash, bytes); }));
    return all;
  }
  async newest(world: string): Promise<Front | undefined> {
    const got = this.own && said(await this.own.list(world));
    if (!got?.versions.length) return;
    if (got.today) this.today = { ...got.today, until: dayEnds(Date.now()) };
    if (got.room) this.large = got.room.of >= LARGE;
    for (const v of got.versions) this.known.set(v.sha256, v.file);
    const v = got.versions.find((v) => v.file === got.newest);
    // It has some, and nobody says which one counts. The latest by its time could be the older one.
    if (!v) throw new Late(SILENT);
    // Sealed for a project of several people: a key this Forge doesn't know of.
    if (v.sealed) throw new NewerForm();
    const bytes = this.had.get(v.sha256) ?? await this.read(v.file);
    if (!bytes) throw torn();
    if (await hashOf(bytes) !== v.sha256) throw Error("Damaged version: it isn't the file it says.");
    return { world, name: got.name, file: v.file, sha256: v.sha256, at: v.at * 1000, uses: v.uses ?? [], bytes: this.keep(v.sha256, bytes), written: await readFront(bytes) };
  }
  /** All of it. The files it needs are found by what is in them: BitLogin knows them by its ids, and the list by their hashes. */
  async open(front: Front): Promise<Filed> {
    const wants = new Set(front.written.list.files.map(([hash]) => hash));
    const lacks = [...wants].some((hash) => !this.had.has(hash)), got = new Map([...wants].flatMap((hash) => (this.had.has(hash) ? [[hash, this.had.get(hash)!] as const] : [])));
    if (lacks) for (const [hash, bytes] of await this.learn(front)) got.set(hash, bytes);
    const { recipe, made, edits, info } = await readVersion(front.bytes, async (hash) => { const bytes = got.get(hash); if (!bytes) throw torn(); return bytes; });
    for (const hash of wants) if (got.has(hash)) this.keep(hash, got.get(hash)!);
    if (made.world !== front.world) throw Error("Damaged version: it is another world's.");
    return { front, recipe, made, edits, info: metadata({
      world: front.world, name: info?.name || front.name || "World", root: await stateRoot(recipe), date: info?.date ?? front.at,
      thumb: info?.thumb ?? thumbnail([], recipe), parent: info?.parent ?? null, seed: recipe.seed, count: recipe.edits.length,
    }) };
  }
}

/** Versions this device knows to be in the folder: what the page says of where a world is. By world and content, the latest first. */
export type InFolder = [world: string, root: string, sha256: string, at: number];
const MOST = 512;
export function readInFolder(text: string | null): InFolder[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(all) ? all.filter((f): f is InFolder => Array.isArray(f) && f.length === 4 && validId(f[0]) && isHash(f[1]) && isHash(f[2]) && Number.isSafeInteger(f[3])).slice(0, MOST) : [];
  } catch {
    return [];
  }
}
export const withInFolder = (all: InFolder[], it: InFolder) => [it, ...all.filter(([world, root]) => world !== it[0] || root !== it[1])].slice(0, MOST);
