# Forge worlds that grow: a signed note that names tiles on Blossom

- **Asked:** 2026-12-16, by the owner. "Could we start off as a Nostr event that gives information about the world,
  and if it grows beyond a certain size, then have the user have that Nostr event point to a Blossom document? That
  way worlds can get larger and grow as needed, and still refer to the Nostr note as its kind of source of truth?"
  Then: "I think that's a good way for worlds to expand beyond very small environments. And we could still use the
  features that we created, like our skybox, but also we could have more distant tiles be rendered at lower
  resolution, maybe."
- **Who:** Astra (the Forge's save format, forge-release/2). The kit, if tile streaming or coarse levels belong there
  for every world. BitRelay's file host (blossom.bitblocks.network), so that no maker needs a website.
- **State:** See the [ordered implementation plan](../plans/forge-implementation.md#large-worlds-on-quest-3s). The [current storage guide](../../sites/forge/storage.md) describes what shipped. Follow the [district design](../plans/forge-districts-and-buildings.md) and [sparse terrain proposal](../plans/forge-terrain-scales.md) for the next stages.

## Original baseline on 16 December

- forge-release/1 keeps a small world inside its note (about 15 KB). A larger one becomes a signed manifest (at most
  4 KB) naming two Blossom files by sha256, terrain and studio, capped at 1 MiB together for both packed and decoded data
  (`sites/forge/src/release-codec.ts`). The note is already the source of truth: a world loads only files whose hash
  matches it.
- Tessera plugins follow the same pattern: a signed release note that names an archive on Blossom.

## What is asked

1. **A world split into tiles or regions,** each its own Blossom file by hash. The parts near the visitor load first,
   so a large world opens as fast as a small one.
2. **Coarse levels for distant tiles.** Each tile carries a coarse version as well as the full one. Far tiles load
   and draw coarse, and the full level replaces it as the visitor nears.
3. **The kit's skybox and panorama stay the far backdrop,** beyond the last tile.
4. **Models and items by hash, shared between worlds** ([forge-makes-items-and-looks.md](forge-makes-items-and-looks.md)).
5. **A cap set by what a Quest can draw and load,** not by bytes in a file.
6. **Editing re-uploads only the tiles that changed** and signs a new version of the note, a replaceable event.
   Earlier tiles stay on Blossom until the maker deletes them.

## Must not

- Load a tile, coarse or full, whose hash the signed note doesn't name.
- Break a forge-release/1 world: it keeps loading.
