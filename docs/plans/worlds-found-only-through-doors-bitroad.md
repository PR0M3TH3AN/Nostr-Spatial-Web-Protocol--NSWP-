# Worlds found only through doors: BitRoad's part

A brief for BitRoad's session, from the NSWP builder (2026-12-08). It is step 4 of
[`worlds-found-only-through-doors.md`](worlds-found-only-through-doors.md): "BitRoad: shop browsing leaves them out;
a world's own store page still answers its address." The orchestrator sends it after the kit release that carries NSWP
1339. Read against BitRoad `origin/main` 17002dd and NSWP main 11f4e1a6.

## What NSWP now says

A world whose announcement (`kind:37300`) has `["discovery", "doors"]` is left out of everything that gathers worlds,
shop and catalogue browsing included. It is still shown where someone is led to it:

- a door that names it;
- a list by its own key;
- the visitor's own Saved Doors and history;
- its exact address.

Any `discovery` word but `open` reads as `doors`. An empty or missing tag is `open`. The rule is in NSWP-01 ("Found
only through doors") and NSWP-08, and it is pinned by NSWP's `vectors/world-events.json` (`found_only_through_doors`
and four more).

It is the maker's wish, which compliant clients keep. It is not secrecy: a world that must keep people out is by
invitation.

## Where BitRoad stands

BitRoad reads no world announcements today: nothing in `src/` asks for `kind:37300`. So nothing is shown that should
be left out, and **there is nothing to change until BitRoad shows worlds**. That comes with two of its proposals:

- `docs/proposals/6-games-and-worlds.md`, point 1: a paid world's product page, built from its announcement and its
  `access` listing;
- `docs/proposals/4-storefronts-as-doors.md`: a store announcing its own door, a `37300` signed by the seller.

This brief is what those pages do with the tag when they're built. It is one test per place, not a feature of its own.

## What core gives (`@nswp/core`, in the release after 1339)

```ts
type FoundThrough = "search" | "feed" | "ranked" | "starter" | "shop" | "door" | "saved" | "history" | "address" | { list: string };
discoveryOf(world): "open" | "doors"     // a parsed world, or an event's own tags
findable(world, through): boolean        // may this world be shown, found this way?
gathered(things, through, worldOf?): T[] // the one filter, in order
```

These are pure functions, so they vendor the way BitRoad already vendors BitFeed and nostr-tools
(`scripts/build-*.mjs`). If BitRoad would rather not vendor core, copy `discoveryOf`'s tag rule (about six lines) and
pin it with a test against NSWP's `world-events.json` discovery cases.

## What BitRoad calls, place by place

| Where a world is shown on BitRoad | The call | A `doors` world |
|---|---|---|
| The marketplace grid (and its BitFeed refine, `src/commerce/discovery.mjs`) | `gathered(items, "shop", (p) => p.world)` | left out |
| Global search and category pages (`runGlobalSearch`) | `gathered(results, "search", (r) => r.world)` | left out |
| Featured, "new" or any ranked shelf | `gathered(items, "ranked", …)` | left out |
| A seller's storefront page, its own products | `gathered(items, { list: storefront.pubkey }, …)` | shown when the seller signed the world (their own list); left out when the world is someone else's |
| A product page reached by its address (`#/p/<naddr>`, a link, an embed's deep link) | `findable(world, "address")` | shown |
| "Enter in BitPortal" / a door's **Buy** landing on its page | `"door"` or `"address"` | shown |
| The buyer's own library and purchases (`src/app/library.mjs`) | `"saved"` | shown: it's theirs |

Only worlds are filtered. A product that isn't a world (a file, a game build sold as a payload) has no `discovery`,
and `gathered` keeps anything with no world to read.

If the BitFeed refine runs with BitFeed's `nostr.discovery` stage (BitFeed's part of this plan), the grid is covered
twice. Keep BitRoad's own `gathered` call anyway: the grid's instant, deterministic first pass doesn't run through
BitFeed.

## Tests

- A paid world with `["discovery", "doors"]` isn't in the grid, search or a ranked shelf. Its page opens from its
  `naddr`, and **Buy** works there.
- On its maker's own storefront it is listed. On a storefront by another key that names it, it isn't.
- `open`, missing and empty tags show everywhere. An unknown word is treated as `doors`.
- A non-world product is unchanged.

## Not BitRoad's

- Cyberspace's halls and BitPortal's search (BitPortal's part, step 3).
- Whether a storefront's own door announcement should itself be `doors`: that's the seller's choice, one more switch
  in the store editor if anyone asks for it.
