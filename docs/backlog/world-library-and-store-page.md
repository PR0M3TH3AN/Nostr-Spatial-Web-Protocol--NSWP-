# Library: the worlds on BitPortal's site, with a store page for each

- **Asked:** 2026-12-16, by the owner: "can we have a page on the main bitportal website that does not display the doors
  like doors but shows them more like a steam library? Sorted by keywords, features, Desktop mode, modile, VR etc. And we
  requested a steam like store page for door details in game a while back. Not sure what the state of that is. But that
  same info should be reused here on the site where we can populate that "steam page" with images, video clips,
  details, pricing etc as well as its link so users can play it. Call it …" (the name was cut off; asked again).
- **Builds on:** [door-title-and-world-details](door-title-and-world-details.md) (2026-12-08). Its steps 2 to 4 (the
  `logo` and `media` tags, the in-game details panel, BitPortal and BitRoad taking them) were queued "after the kit
  release" and never started. Only step 1 (every door alike) shipped, and that look is now being undone
  ([doors-clear-again](doors-clear-again.md)).
- **Who:** the NSWP builder (the tags, core's reader, one shared "world details" model and the in-game panel built on
  it); BitPortal (the library page and the store page on portal.bitblocks.network, from the same model).

- **State (2026-12-16):** the tags are built on the NSWP side (branch `world-logo-media-price`): `logo` and `media`,
  read by core with their ceilings. A world's `price` is not a new tag: NSWP-01 already says a paid world's price is
  its access listings' (`["a", "30078:…", "", "access"]`, NSWP-10's listing, read with `readListing`), "so a price is
  never copied into two places". The shared details model reads it from there.

## Decided (orchestrator, for UX, 2026-12-16)

- **One source:** a world's signed announcement (kind 37300) is the store page's content, on the site and in game alike.
  Today it gives title, summary, description (content), the 360 preview, `mode` (immersive-vr, inline-3d), `input`,
  `comfort`, `perf`, `t` keywords and `status`. Still to add: `logo`, `media` (pictures and clips, hash-checked, limits as
  in the plan), and a world's `price` (as NSWP-10 has for items).
- **The library page:** a grid of cover art, not doors. Filters: Desktop, Mobile, VR (from `mode` and `input`), keywords
  (`t`), features (comfort, multiplayer rooms, free or paid), plus search and sort (new, A to Z, rating once ratings
  are shown). It works on a phone and in a headset's browser.
- **The store page:** media first (the 360 preview, then pictures and clips), the description, the details (modes,
  input, comfort, size and performance, maker), the price and Buy for a paid world, and one big **Play** that opens the
  world. Whose words they are is said as in [the-door-card](the-door-card.md): "As <the world> describes itself" only
  when Verified.
- **Popular, through BitFeed** (the owner, 2026-12-16: "can we sort and use bitfeed to surface popular ones?"):
  "Popular" is the default sort, ranked by BitFeed's scorers. The signals are ratings (NSWP-13), saves in rooms and
  lists (NSWP-08), reactions and zaps on the announcement, each counted once per key and weighted by nearness in the
  follow graph. BitGate block lists filter the results, and old signals decay. Signed in, a "Played by people you
  follow" shelf shows above the grid. Each card has one line saying why it ranks (feed.explain).
- **First version now, from what announcements carry today;** media, logos and prices come in as the tags land.

## Done when

The owner opens the library on the site, filters to VR, opens a world's store page with its pictures, and presses Play
into it; and the same page opens from a door in game.
