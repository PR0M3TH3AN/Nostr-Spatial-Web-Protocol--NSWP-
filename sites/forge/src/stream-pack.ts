/**
 * A version as a list of parts. Each save makes one file: the list in front, then only the parts that are new. What didn't
 * change stays in the files of before, and the list says where. It knows nothing of a Forge or of worlds, and nothing of
 * sealing: files go in and come out as bytes.
 *
 *   "FGPK" · form number (1 byte) · length of the list (4 bytes, big-endian) · the list · the parts, one after the other
 *
 * The list is JSON and each part is packed by itself, both with "deflate-raw", which writes no date and no name of a system.
 * The same content after the same version gives the same bytes in one browser. Another browser may pack the same content
 * into other bytes, so a file that has to be sent again must be kept as it was, never made anew.
 */
export const FORM = 1;
export const MOST_FILES = 10;
/** Its name, the hash of its content, the file (0: this one), where it begins and how long it is there, and which key opens it. No key: the person's own. */
export type Part = [name: string, hash: string, file: number, start: number, size: number, key?: string];
export type List = {
  /** The version this makes, by its own name for itself, and the ones it was made from. */
  is: string;
  from: string[];
  /** Up to which edit of each author it holds. */
  holds: Record<string, number>;
  /** What a reader has to know to open what is in the parts: a number of whoever packs them. */
  needs?: number;
  /** The other files it needs: hash and length. `file` 1 is the first of them. */
  files: [hash: string, size: number][];
  /** In the order of their names. In file 0, `start` counts from the end of the list; elsewhere from the start of the file. */
  parts: Part[];
};
export type Piece = { name: string; bytes: Uint8Array; key?: string };
/** A version that was written: its list, and its file's own hash, length, and where the parts begin in it. */
export type Written = { list: List; hash: string; size: number; body: number };

export class UnknownForm extends Error {
  constructor(readonly form: number) { super("This version was saved in a newer form (" + form + "). Reload to get the newest Forge."); }
}
const damaged = (what: string) => Error("Damaged version: " + what + ".");
const MAGIC = [0x46, 0x47, 0x50, 0x4b], FRONT = 9, LIST_BYTES = 4_194_304, PART_BYTES = 8_388_608;
export async function hashOf(bytes: Uint8Array) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource)), (b) => b.toString(16).padStart(2, "0")).join(""); }
async function through(bytes: Uint8Array, by: CompressionStream | DecompressionStream, most: number) {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(by).getReader(), all: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((n += value.length) > most) { await reader.cancel(); throw damaged("a part is too large"); }
    all.push(value);
  }
  return joined(all);
}
function joined(all: Uint8Array[]) {
  const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of all) { out.set(a, at); at += a.length; }
  return out;
}
const packed = (b: Uint8Array) => through(b, new CompressionStream("deflate-raw"), Infinity);
const plain = (b: Uint8Array, most: number) => through(b, new DecompressionStream("deflate-raw"), most).catch((e) => { throw /^Damaged/.test(e?.message) ? e : damaged("it can't be unpacked"); });

/**
 * The next file. `before`: the version on this device it is made after, whose files are all still there. A list never needs
 * more than ten files, and never files that are mostly out of use: then every part goes into the new one.
 * `seal`: closes a part that has a key of its own.
 */
export async function packVersion(pieces: readonly Piece[], about: Pick<List, "is" | "from" | "holds" | "needs">, before?: Written, seal?: (bytes: Uint8Array, key: string) => Promise<Uint8Array>): Promise<{ file: Uint8Array } & Written> {
  const sorted = [...pieces].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)), hashes = await Promise.all(sorted.map((p) => hashOf(p.bytes)));
  if (sorted.some((p, i) => i > 0 && p.name === sorted[i - 1].name)) throw Error("Two parts have one name.");
  const id = (hash: string, key?: string) => hash + (key ?? "");
  const there = new Map<string, { file: string; start: number; size: number }>(), sizes = new Map<string, number>();
  if (before) {
    sizes.set(before.hash, before.size);
    for (const [hash, size] of before.list.files) sizes.set(hash, size);
    for (const [, hash, f, start, size, key] of before.list.parts) there.set(id(hash, key), { file: f ? before.list.files[f - 1][0] : before.hash, start: f ? start : before.body + start, size });
  }
  const fresh = new Map<string, Uint8Array>();
  const make = async (i: number) => { const p = sorted[i], k = id(hashes[i], p.key); if (!fresh.has(k)) { const b = await packed(p.bytes); fresh.set(k, p.key ? await seal!(b, p.key) : b); } };
  const build = async (reuse: boolean) => {
    const files: string[] = [], bodies: Uint8Array[] = [], mine = new Map<string, [number, number]>(), used = new Map<string, number>();
    let at = 0;
    const parts: Part[] = [];
    for (const [i, p] of sorted.entries()) {
      const k = id(hashes[i], p.key), old = reuse ? there.get(k) : undefined;
      let place: [number, number, number];
      if (old) {
        if (!files.includes(old.file)) files.push(old.file);
        place = [files.indexOf(old.file) + 1, old.start, old.size];
        used.set(k, old.size);
      } else {
        if (!mine.has(k)) { await make(i); const b = fresh.get(k)!; mine.set(k, [at, b.length]); bodies.push(b); at += b.length; }
        place = [0, ...mine.get(k)!];
      }
      parts.push([p.name, hashes[i], ...place, ...(p.key ? [p.key] : [])] as Part);
    }
    return { files, bodies, parts, live: [...used.values()].reduce((n, s) => n + s, 0), held: files.reduce((n, f) => n + sizes.get(f)!, 0) };
  };
  let got = await build(true);
  if (got.files.length >= MOST_FILES || got.live < got.held / 2) got = await build(false);
  const sortedHolds = Object.fromEntries(Object.entries(about.holds).sort(([a], [b]) => (a < b ? -1 : 1)));
  const list: List = { is: about.is, from: [...about.from], holds: sortedHolds, ...(about.needs === undefined ? {} : { needs: about.needs }), files: got.files.map((f) => [f, sizes.get(f)!]), parts: got.parts };
  const head = await packed(new TextEncoder().encode(JSON.stringify(list))), front = new Uint8Array(FRONT);
  front.set(MAGIC);
  front[4] = FORM;
  new DataView(front.buffer).setUint32(5, head.length);
  const file = joined([front, head, ...got.bodies]);
  return { file, list, hash: await hashOf(file), size: file.length, body: FRONT + head.length };
}

const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0, hex = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
/** The list at the front of a file, checked in full: afterwards nothing in it points outside a file. */
export async function readList(file: Uint8Array): Promise<Written> {
  if (file.length < FRONT || MAGIC.some((b, i) => file[i] !== b)) throw damaged("this isn't one");
  if (file[4] !== FORM) throw new UnknownForm(file[4]);
  const body = FRONT + new DataView(file.buffer, file.byteOffset, file.length).getUint32(5);
  if (body > file.length) throw damaged("it ends too early");
  let list: List;
  try { list = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await plain(file.subarray(FRONT, body), LIST_BYTES))); } catch { throw damaged("its list can't be read"); }
  const { is, from, holds, needs, files, parts } = list ?? {};
  if (!hex(is) || !Array.isArray(from) || !from.every(hex) || !holds || typeof holds !== "object" || !Object.values(holds).every(count) || (needs !== undefined && !count(needs)) || !Array.isArray(files) || files.length >= MOST_FILES || !Array.isArray(parts)) throw damaged("its list can't be read");
  if (!files.every((f) => Array.isArray(f) && hex(f[0]) && count(f[1])) || new Set(files.map((f) => f[0])).size !== files.length) throw damaged("its files");
  let last = "";
  for (const p of parts) {
    if (!Array.isArray(p) || typeof p[0] !== "string" || !(p[0] > last) || !hex(p[1]) || ![p[2], p[3], p[4]].every(count) || (p[5] !== undefined && typeof p[5] !== "string")) throw damaged("its list can't be read");
    last = p[0];
    const room = p[2] === 0 ? file.length - body : files[p[2] - 1]?.[1];
    if (room === undefined || p[3] + p[4] > room) throw damaged("a part lies outside its file");
  }
  return { list, hash: await hashOf(file), size: file.length, body };
}
/**
 * The contents of the parts, each checked against its hash. `get`: another file, by its hash. `open`: a part with a key of
 * its own, null where this person hasn't got it; those are named in `closed`.
 */
export async function readParts(file: Uint8Array, { list, body }: Written, get: (hash: string) => Promise<Uint8Array>, open: (bytes: Uint8Array, key: string) => Promise<Uint8Array | null> = async () => null): Promise<{ parts: Map<string, Uint8Array>; closed: string[] }> {
  const files = await Promise.all(list.files.map(async ([hash, size], i) => {
    if (!list.parts.some((p) => p[2] === i + 1)) return file;
    const got = await get(hash);
    if (got.length !== size) throw damaged("a file isn't as long as it should be");
    return got;
  }));
  const closed: string[] = [];
  const parts = await Promise.all(list.parts.map(async ([name, hash, f, start, size, key]) => {
    const from = f ? start : body + start, kept = (f ? files[f - 1] : file).subarray(from, from + size), bytes = key ? await open(kept, key) : kept;
    if (!bytes) { closed.push(name); return; }
    const all = await plain(bytes, PART_BYTES);
    if (await hashOf(all) !== hash) throw damaged("a part isn't what the list says");
    return [name, all] as const;
  }));
  return { parts: new Map(parts.filter((p) => !!p)), closed: closed.sort() };
}
