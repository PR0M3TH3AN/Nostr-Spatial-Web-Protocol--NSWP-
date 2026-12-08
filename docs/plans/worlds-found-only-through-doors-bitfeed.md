# Worlds found only through doors: BitFeed's part

A brief for BitFeed's session, from the NSWP builder (2026-12-08). It is step 2 of
[`worlds-found-only-through-doors.md`](worlds-found-only-through-doors.md): "BitFeed: its feeds leave `doors` worlds
out, with a test." The orchestrator sends it after the kit release that carries NSWP 1339. Read against BitFeed
`origin/main` 4843ed8 (0.6.1) and NSWP main 11f4e1a6.

## What NSWP now says

A world whose announcement (`kind:37300`) has `["discovery", "doors"]` is left out of everything that gathers worlds:
search, every feed and its sorts, ranked halls, starter sets, shops, and lists by anyone but the world's own key. It is
still shown where someone is led to it:

- a door that names it;
- a list by its own key;
- the visitor's Saved Doors and history;
- its exact address.

Any `discovery` word but `open` reads as `doors`. An empty or missing tag is `open`. The rule is in NSWP-01 ("Found
only through doors") and NSWP-08 ("Worlds found only through doors"), and it is pinned by NSWP's world vectors
`found_only_through_doors` and four more (NSWP `vectors/world-events.json`).

It is the maker's wish, which compliant clients keep. It is not secrecy.

## What core gives (`@nswp/core`, in the release after 1339)

```ts
type FoundThrough = "search" | "feed" | "ranked" | "starter" | "shop" | "door" | "saved" | "history" | "address" | { list: string };
discoveryOf(world): "open" | "doors"     // a parsed world, or an event's own tags
findable(world, through): boolean        // may this world be shown, found this way?
gathered(things, through, worldOf?): T[] // the one filter, in order
```

`findable` keeps an `open` world always. It keeps a `doors` world only for `door`, `saved`, `history` and `address`,
or for `{ list: <pubkey> }` when that pubkey is the world's own. A thing with no world to read is kept.

## What BitFeed does

BitFeed doesn't depend on `@nswp/core`, and its design rule keeps application policy out of it (spec §80). The rule
is NSWP's, but BitFeed already reads NSWP worlds in `@bitfeed/access` (curation sets of `37300` coordinates, pinned
by NSWP's list vectors). So the smallest change that keeps every feed honest is an **enforced stage**: the same
mechanism as the access lists, which runs first in every composition, fails closed and can't be lifted by a shared
recipe.

1. **A filter provider, `nostr.discovery`** (in `@bitfeed/nostr`, beside the mute filter), registered by
   `registerNostrProviders` as the others are:
   - For each candidate that is a world, it reads the world's `discovery` by NSWP's rule. A candidate is a world
     when its kind is `37300`, or when its address (`params.address`, default `address`, then `id` when that is a
     coordinate) starts `37300:`.
   - It reads from the event's `tags` when the candidate carries its event, or else from a field (`params.field`,
     default `discovery`), which BitPortal's candidates set from the parsed world.
   - It leaves a `doors` world out and keeps everything else, worlds with nothing said included.
   - It has one exception. A candidate whose only source is the viewer's own curation sets (`nostr.curationSets`,
     which reads `state.curationSets`, the viewer's own) is kept. That is the visitor's own thing, NSWP's `saved`,
     since they could only have put a `doors` world there after being led to it. If you'd rather not special-case
     a source, drop the exception: it fails safe, and the visitor still has the world in their list itself.
   - Its reason line, for `receipt.enforcedOutBy`, is "its maker asked for it to be found only through doors".
2. **On by default for world feeds:** `discoveryEnforce()` returns `{ filters: [{ provider: "nostr.discovery" }] }`
   to compose with `accessEnforce()`, as BitPortal composes its own `bitportal.notForAdults`. Then a host turns it on
   in one line. BitPortal's shelves and Cyberspace's Feed hall use it through their engines (BitPortal's part, step 3).
3. **Reading the tag without core:** copy `discoveryOf`'s tag rule (about six lines) and pin it with a vectors test
   against NSWP's `vectors/world-events.json`, as `packages/access/vectors` already pins curation sets. Then a
   change in NSWP shows up as a failing BitFeed test, not a silent difference.

Feeds that aren't of worlds (notes, long-form) are untouched: the filter only looks at worlds.

## Tests

- A `doors` world is left out of a recipe's result. The receipt counts it under `filter:nostr.discovery`, and the
  next candidate takes its place.
- `open`, missing and empty tags are kept. An unknown word (`["discovery", "secret"]`) is left out.
- The same, for a host candidate with only `discovery: "doors"` set (no event).
- A world in the viewer's own curation set is kept (or, without the exception, left out: whichever you choose,
  test it).
- A note or a non-world coordinate with a `discovery` tag is untouched.
- The vectors test against NSWP's `world-events.json` discovery cases.

## Not BitFeed's

- **Which way a world came** for anything but a feed. Search, Saved Doors, history, doors and addresses are the host's
  (BitPortal calls core's `gathered(..., "search")` and so on).
- **Lists by other keys** are left out in every feed by this filter already (every feed is `feed`).
