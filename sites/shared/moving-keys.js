// The other publisher keys our worlds are announced under while they move from one key to another
// (docs/plans/move-to-the-bitportal-key.md): sites.json's `next` (the key they are moving to, named before anything
// is announced under it) and `former` (the key they moved from, named until the new announcements have spread).
// Each site's manifest names these beside `publisher`, so an announcement under either verifies, and a place's
// ratings under them count as its own. Read by the build (scripts/build-sites.mjs, build-godot-example.mjs) and by
// our worlds' page (world.ts).

/** `next` and `former` from sites.json: each a public key in hex, at most once, never `publisher` itself. */
export function movingKeys(sites) {
  const keys = [sites?.next, sites?.former].filter((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k) && k !== sites.publisher);
  return [...new Set(keys)];
}

/** A manifest's `publishers` for one world: `publisher` first, then the keys it is moving between. */
export function manifestPublishers(sites, d) {
  return Object.fromEntries([sites.publisher, ...movingKeys(sites)].map((k) => [k, { worlds: [d] }]));
}
