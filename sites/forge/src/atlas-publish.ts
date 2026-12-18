import { isHex64, type NostrEvent } from "@nswp/core";
import { inspectPost, pointer } from "./cloud.js";
import { assembleParts, publicFile, readPins, type readPin } from "./release.js";
import { LAYERED, TREE, treeLeaves, type Pin, type Release } from "./release-codec.js";
import { canonical } from "./voxel/canonical.js";
import type { Recipe } from "./voxel/recipe.js";
import { WorldAtlas, type AtlasChange, type AtlasStore } from "./world-atlas.js";

export type PublicDistrict = {
  at: readonly [number, number];
  ref: string;
  event: NostrEvent;
};

// Release parsing already enforces the public Blossom hint rules, but those
// deliberately accept the non-resolving placeholders used by atlas-document.
// Check all direct pins before any file request, then each district's
// complete set of directory entries before requesting any of its tiles.
function publicPins(parts: Pin[]) {
  for (const p of parts) publicFile(p.url);
}

async function readPublic(release: Release, read: typeof readPin, check: () => void) {
  // A transport may retain its arguments. Never lend it the signed index
  // or transfer ownership of buffers from its file cache to the worker.
  const fetchPart = async (p: Pin, signal?: AbortSignal) => {
    check();
    const bytes = await read(structuredClone(p), signal);
    check();
    if (!(bytes instanceof Uint8Array) || bytes.length !== p.bytes)
      throw Error("Missing public district data.");
    return new Uint8Array(bytes);
  };
  const bodies = await readPins(release.parts, undefined, fetchPart);
  if (release.format === TREE || release.format === LAYERED) {
    const leaves = await treeLeaves(release, bodies);
    publicPins(leaves);
    bodies.push(...await readPins(leaves, undefined, fetchPart));
  }
  // Rechecks every body, the assembled recipe root, seed and edit count.
  return assembleParts(release, bodies);
}

// A staging store for public index nodes only. Never adopt an arbitrary
// WorldAtlas root: its untouched subtrees could contain private descriptors.
// The caller selects exact public posts and supplies the consented reader.
// Signing, upload and promotion of the result are separate decisions.
export class PublicAtlas {
  #atlas: WorldAtlas;
  #author: string;
  #seed?: number;
  #terrain?: Recipe["terrain"];

  constructor(store: AtlasStore, author: string) {
    if (!isHex64(author)) throw Error("Invalid atlas creator.");
    this.#atlas = new WorldAtlas(store, null);
    this.#author = author;
  }

  get root() { return this.#atlas.root; }
  get seed() { return this.#seed; }
  get terrain() { return this.#terrain && { ...this.#terrain }; }

  async update(selected: readonly PublicDistrict[], read: typeof readPin, check: () => void = () => {}): Promise<PublicAtlas> {
    if (!Array.isArray(selected) || !selected.length || selected.length > 256)
      throw Error("Select between 1 and 256 public districts.");

    // Freeze the selection at review time. Check all signatures and direct
    // hints before requesting any files, with no latest or private fallback.
    const seen = new Set<string>();
    const changes: (AtlasChange & { release: Release })[] = [];
    let seed = this.#seed, terrain = this.#terrain;
    for (const { at, ref, event } of structuredClone(selected)) {
      if (!Array.isArray(at) || at.length !== 2 ||
          ![at[0], at[1]].every(n => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647) ||
          seen.has(String(at)))
        throw Error("Invalid or duplicate district address.");
      seen.add(String(at));
      const link = pointer(ref);
      if (link.type !== "nevent" || link.data.kind !== 1 || link.data.author !== this.#author ||
          event.pubkey !== this.#author || link.data.id !== event.id)
        throw Error("Choose the creator’s exact public Forge post.");
      check();
      const { release } = await inspectPost(event);
      if (!release) throw Error("Choose a public Forge release with file pins.");
      publicPins(release.parts);
      seed ??= release.info.seed;
      if (seed !== release.info.seed) throw Error("District seed mismatch.");
      const [x, z] = at;
      const old = await this.#atlas.get(x, z);
      if (old && old.info.world !== release.info.world)
        throw Error("A different world already occupies this district.");
      changes.push({ x, z, release });
    }
    // One district at a time so memory use does not scale with world size.
    for (const { x, z, release } of changes) {
      const { info, recipe } = await readPublic(release, read, check);
      if (canonical(info) !== canonical(release.info) || !recipe.district ||
          recipe.district[0] !== x || recipe.district[1] !== z)
        throw Error("District revision or address mismatch.");
      terrain ??= recipe.terrain;
      if (canonical(terrain) !== canonical(recipe.terrain)) throw Error("District terrain mismatch.");
    }
    check();
    const atlas = await this.#atlas.update(changes);
    if (atlas === this.#atlas) return this;
    const next = new PublicAtlas(atlas.store, this.#author);
    next.#atlas = atlas;
    next.#seed = seed;
    next.#terrain = terrain;
    return next;
  }
}
