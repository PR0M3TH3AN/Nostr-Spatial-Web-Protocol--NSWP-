// What a site of ours may reach by fetch (its `connect-src`). A world that draws what its visitors carry
// (protocol/17-items.md) may reach any https address, for each item's model wherever its maker keeps it. A world with
// no items reaches only itself, relays, and these, each by name:
//
// - The room's ICE service (nswp-sdk's `ICE_FROM`, room.ts), which hands a room the TURN servers that let visitors
//   behind strict networks hear and see each other. Without it a room is joined on STUN alone.
// - For a paid world, the services that signed its receipts (`paidWorldReaches`), asked whether one was taken back.
//
// What such a world does without, as it should: nothing else it fetches is from elsewhere. Its music, previews, sounds
// and Docent are its own files. Someone's profile picture or banner on their Docent is first fetched (refused here, with
// a line in the console) and then loaded as an image, which `img-src https:` lets, so it is still shown.

/** The origin of the room's ICE service: nswp-sdk's `ICE_FROM` (packages/sdk/src/room.ts), as an origin. */
export const ROOM_ICE_ORIGIN = "https://bitblocks-ice.bitunlock.workers.dev";

/**
 * A site's `connect-src`. `world`: whether it is a world (the Airlock reaches any https address, for manifests).
 * `carries`: whether it draws items. `paid`: the services a paid world asks about its receipts.
 */
export function connectSrc({ world, carries, paid = [] }) {
  if (!world || carries) return "connect-src 'self' blob: https: wss:";
  return ["connect-src 'self' blob: wss:", ROOM_ICE_ORIGIN, ...paid].join(" ");
}
