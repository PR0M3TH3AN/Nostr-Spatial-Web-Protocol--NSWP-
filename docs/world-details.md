# A world's details

What a world's store page shows, on BitPortal's site and in the panel a door opens in a world, comes from one model in
`@nswp/core` (`world-details.ts`), so the two never say different things
([docs/plans/door-title-and-world-details.md](plans/door-title-and-world-details.md), step 3;
[docs/backlog/world-library-and-store-page.md](backlog/world-library-and-store-page.md)).

```ts
import { parseWorldEvent, readListing, verifyOrigin, worldDetails } from "@nswp/core";

const world = parseWorldEvent(announcement).value;          // the signed kind 37300, as read
const verified = /* verifyOrigin(...) passed for it */ true;  // protocol/01-worlds.md, "Verified"
const listings = world.access?.map((c) => readListing(listingEvents.get(c), c)).filter((r) => r.ok).map((r) => r.listing) ?? [];
const details = worldDetails(world, { verified, listings });
```

It fetches nothing. Whoever shows it has already read the announcement, checked whether it is Verified, and read the
listings it is entered by. What it gives:

| Field | What it is |
|---|---|
| `title`, `summary`, `description` | The announcement's own words. `description` is Markdown: format it as text, never run it as markup |
| `verified`, `whose` | Whose words they are, to show with them: "As <title> describes itself" only where Verified; otherwise "As announced for <host>, not verified" ([the door card](backlog/the-door-card.md)) |
| `url`, `host` | Where **Play** (or Enter) goes: the announcement's `r`, and that address as a page prints it (`hostOf`: no `https://`, its path where it has one) |
| `logo`, `logoModel` | Its 2D and 3D logos, where it gives them ([NSWP-01](../protocol/01-worlds.md), "Its logo, pictures and clips"). Check each file once fetched (`checkWorldFileBytes`) |
| `gallery` | In order: the door's 360° picture (or its flat one) first, then its pictures and clips, each with its `alt` |
| `heldBehindPress` | A content-warned world: its gallery shows only once the visitor presses for it, as its door's picture does |
| `audience`, `contentWarning`, `category` | Who it is for as a careful reader takes it (`audienceOf`), its warning, what kind of place it is |
| `plays`, `runsOn` | `{ desktop, mobile, vr }`, for a library's filters, and the same as a list in `RUNS_ON`'s order for a cover's marks (`RUNS_ON_WORDS`: Desktop, Mobile, VR). `perf` is the weakest device it targets: a world shown in the page plays at a desk whatever it targets, and on a phone unless it targets a standalone headset or a desk. VR from its immersive modes |
| `inputWords`, `comfortWords`, `intensity`, `seated` | Its inputs and comfort in words ("keyboard and mouse"; "teleport movement", "low intensity", "seated works"), its intensity, and whether it can be played seated: for a page's facts and a library's chips |
| `modes`, `inputs`, `comfort`, `perf`, `topics` | As announced |
| `together` | It has rooms where visitors meet (`rooms`, `multiplayer` or `voice`) |
| `status`, `createdAt` | `live`, `beta`, `maintenance` or `retired`; when it was signed, for sorting by new |
| `cost` | `{ free: true }`, or `{ free: false, known, prices }`: each listing it names, as its seller signed it, cheapest first, with its name, sats and term. Paid with `known: false` while none could be read: never shown as free |

A world's price is its listings', never a tag of its own (NSWP-01, "A paid world"): the one the visitor's sign-in
address reads again before anyone pays. **Buy** hands that listing's `coordinate` to it.

Pictures and clips are fetched only when the details are opened, never for a hall of doors.
