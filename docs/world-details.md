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

## In a world: the details panel

`createDetailsPanel` (from `nswp-sdk/three`) shows a world's details as a panel in the world, never a flat page. It
is the same at a desk, on a phone and in a headset, because it hangs through the page's own panels (`createPanels`,
a `custom` panel): a mouse, a tap, a ray or a pinch all press it the one way the page already presses panels.

```ts
import { createDetailsPanel, createPanels } from "nswp-sdk/three";

const panels = createPanels({ scene, camera, input });
const details = createDetailsPanel({ panels, camera, flat: () => !renderer.xr.isPresenting });
const open = details.open(worldDetails(world, { verified, listings }), {
  onEnter: (d) => goThrough(d.url), // the same as through the door
  onBuy: (price) => buy(price.coordinate), // the visitor's sign-in address reads the listing again
});
open.update(withPrice); // a price read late: Buy appears
```

What it shows, top to bottom: the logo (2D) and title, whose words these are, the gallery with its arrows (a clip
offers **Play**), the summary, what it costs, its facts (where it plays, input, comfort, who it's for, rooms), and
**About this world**, which shows the description on its own page, paged, as plain text (`markdownToText`). At its
foot, always: **Enter**, **Buy** where a price was read, and **Close**.

- **Where it opens:** on a flat screen, a metre ahead and as wide as the screen lets all of it be seen (full width
  on a phone, full height at a desk). In a headset, 1.1 m ahead and 0.75 m wide, just below the eyes, so its words are
  about 0.95° high, as the crossing card's. One at a time: opening another puts the last away.
- **What it fetches:** each picture only when it is up (and the next, so stepping on is quick), from the address its
  announcement gives, and only where the page may fetch it unasked (`mayFetchUnasked`). It is shown only once its bytes
  have the announced hash and are within NSWP-01's ceilings (`fetchWorldFile`, core `checkWorldFileBytes`). One that
  fails says so and is never shown. A clip is checked whole, then plays in the kit's own video panel, with its own
  sound button. A content-warned world's gallery fetches nothing until the visitor presses **Show its pictures**.
- **For a page's own fetching or a test:** `fetch` and `decode` options stand in for the kit's own.

- **Clear of the page's bars:** hand `cover` (what `controls.cover()` says, as shares of the screen's height) and it
  opens in the part of a flat screen no bar covers, square to the view whether they look level or up at a door's title.
- **While its details are read:** `open(d, { standing: "Reading…" })` says so in their place, with **Enter** and
  **Close** at its foot, and `open.update(d)` puts them in. No cost is said meanwhile, so nothing looks free that isn't.
- **Where nothing can be bought:** without `onBuy` there is no **Buy**, and a paid world whose price wasn't read says
  "Walking in is free. Part of this world is paid."

`trials/world-details-panel.mjs` presses it at a desk, on a phone and in a made-up headset.

## From a door: its title, and "More about this world"

`createDoorDetails` (from `nswp-sdk/three`) opens that panel for a door, the same in every world. A visitor opens it
two ways, at a desk, on a phone and in a headset:

- **The door's title,** the sign over it (`PortalGate.title`, null over the way to the main place). Pointed at from
  within the door's own reach (`PRESS.doorReach`, 3.05 m) it lights, with "More about this world" over it. A press on it
  never goes through the door: from further off it walks, or in a headset jumps, to just inside reach.
- **"More about this world"** in the menu's Travel tab, under **Travel here**, once a door is chosen.

```ts
import { pressOf } from "@nswp/core";
import { addDoorControls, createDoorDetails, followHall } from "nswp-sdk/three";

const details = createDoorDetails({ panels, camera, flat: () => !renderer.xr.isPresenting, say: controls.say });
const about = (i: number) => details.about({
  title: doors[i].label,
  url: doors[i].url,
  coordinate: doors[i].coordinate, // 37300:<key>:<d>: asked for at the press, never before
  enter: () => go(i),              // the door's own way, with every check a door has
});
addDoorControls(controls, { doors, travel, about: (door) => about(Number(door.id)) }); // the menu's row
followHall(hall, { ...page, about: (gate) => about(gates.indexOf(gate)) });            // a hall's doors

// Pressing: test the titles as you test the doors, and hand `pressOf` the one the ray met before any door.
const met = raycaster.intersectObjects(gates.flatMap((g) => g.title ?? []), false)[0]; // raycaster.camera must be set
const press = pressOf("click", { title: { door: i, far }, floor: true });
if (press.does === "title") about(press.door);

// Each frame:
gate.titleAimed = lit === i ? 1 : 0;
details.update(headPosition); // put away once they are 5 m from it
```

- **What it shows** is that world's own signed announcement and nothing else: a hall's door shows the one it came with
  at once; for any other the relays are asked for that one note at the press, and it is kept for five minutes. Where none
  comes, it says so. One that names another address than the door's isn't shown, because Enter would lead elsewhere.
- **Whose words they are:** hand `verified` where the page knows, or `check` to ask the world's own site at the press.
- **Not while somebody builds:** in a world with an editor, a press chooses things then. Hand `pressOf` no title and leave `titleAimed` at 0
  until they play or visit.
- **Buying** isn't offered here yet.

`trials/door-title.mjs` presses both in the Grove, moving either way at a desk, on a phone and in a made-up headset.
`trials/forge-door-title.mjs` holds that a title stays unlit while somebody builds in the Forge, and works in Explore.
