import { hintProblem, isHex64 } from "@nswp/core";
import { fileOf, MAX_BYTES, metadata, transform, verify, type Document, type Revision } from "./library.js";
import { sha256Hex } from "./voxel/canonical.js";

export const RELEASE = "forge-release/1";
export const MANIFEST_BYTES = 4096;
type Part = { slot: "terrain" | "studio"; hash: string; bytes: number; decoded: number };
export type Pin = Part & { url: string };
export type Release = { format: typeof RELEASE; info: Revision; parts: Pin[] };
export type Pending = Part & { body: Uint8Array };
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
export const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

// Only two known, non-recursive parts. Neither a URL nor a file name supplies a parser.
export function readRelease(input: unknown): Release {
  const r = input as Release;
  if (
    r?.format !== RELEASE ||
    encode(r).length > MANIFEST_BYTES ||
    !Array.isArray(r.parts) ||
    !r.parts.length ||
    r.parts.length > 2
  )
    throw Error("Unsupported game release.");
  const info = metadata(r.info);
  if (info.event || info.address || info.name !== r.info.name) throw Error("Invalid public release.");
  let packed = 0,
    decoded = 0;
  const parts = r.parts.map((p, i) => {
    if (
      p?.slot !== (i ? "studio" : "terrain") ||
      !isHex64(p.hash) ||
      !Number.isSafeInteger(p.bytes) ||
      p.bytes < 1 ||
      (packed += p.bytes) > MAX_BYTES ||
      !Number.isSafeInteger(p.decoded) ||
      p.decoded < 1 ||
      (decoded += p.decoded) > MAX_BYTES ||
      typeof p.url !== "string" ||
      p.url.length > 500 ||
      hintProblem(p.url, p.hash)
    )
      throw Error("Invalid Forge file reference.");
    const { slot, hash, bytes, decoded: size, url } = p;
    return { slot, hash, bytes, decoded: size, url };
  });
  return { format: RELEASE, info, parts };
}

export async function split(doc: Document): Promise<Pending[]> {
  const { recipe } = await verify(doc.info, doc.recipe);
  fileOf({ info: doc.info, recipe });
  const { studio, ...terrain } = recipe;
  const parts: Pending[] = [];
  for (const slot of ["terrain", "studio"] as const) {
    if (slot === "studio" && !studio) break;
    const raw = encode(slot === "terrain" ? terrain : studio);
    const body = await transform(raw, true);
    parts.push({ slot, hash: await sha256Hex(body), bytes: body.length, decoded: raw.length, body });
  }
  return parts;
}

export async function assemble(release: Release, bodies: Uint8Array[]): Promise<Document> {
  const { info, parts } = readRelease(release);
  if (parts.length !== bodies.length) throw Error("Missing game data.");
  const values = [];
  for (const [i, p] of parts.entries()) {
    const body = bodies[i];
    if (body.length !== p.bytes || (await sha256Hex(body)) !== p.hash)
      throw Error("Game file does not match its hash.");
    const raw = await transform(body, false, p.decoded);
    if (raw.length !== p.decoded) throw Error("Game file size mismatch.");
    values.push(decode(raw));
  }
  const [terrain, studio] = values;
  if (!terrain || typeof terrain !== "object" || Array.isArray(terrain) || "studio" in terrain)
    throw Error("Invalid terrain part.");
  const doc = await verify(info, studio === undefined ? terrain : { ...terrain, studio });
  fileOf(doc);
  return doc;
}
