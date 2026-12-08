# BitRoad and BitPortal: two doors, one shop

The owner asked on 2026-12-08: "how do you see bitportal and bitroad working together?" He answered the outline below
with "yes i like this structure. settle the unknowns with written proposals, unify the details and lets document this
vision and start the agent." This page is that vision. The unknowns in section 4 are settled by written proposals, each
put to the owner before anything is built.

It sits beside [selling in its final form](selling-in-its-final-form.md), which it does not replace: BitRoad becomes
the web side of that same shop.

## 1. In one paragraph

There is one shop with two doors. BitRoad is the door on the web: a page for every product, which a link, a search or a
profile can lead to, and which any browser can pay on. BitPortal is the door in the world: where a thing is tried, worn,
held, played and bought, on a desk, a phone and a headset. Behind both is one listing and one receipt. A thing bought
through either door is the buyer's through both, in every world and on every device, with no "restore purchases".

## 2. What a visitor sees

1. **On the web, BitRoad.** A maker's storefront and product pages, shareable and found by search. Each product a world
   can show offers "Try it in BitPortal", which opens the right world with the thing in reach.
2. **In the world, BitPortal.** A maker's BitRoad storefront is a door in Cyberspace: a shop you walk into, its
   products on show. A paid world's front room (the builder's work) is the same idea for a whole world.
3. **Buying in the world never leaves the world.** BitRoad's checkout is an in-game panel there, as all of BitLogin is
   becoming (the owner's rule: stay in the 3D world, no flat pages or separate windows mid-game). BitRoad's own pages
   are for the web, never opened mid-game.
4. **One "Yours".** What was bought on BitRoad is in the menu's Yours in every world; what was bought in a world is in
   BitRoad's purchases. Both read the same receipts.

## 3. What a maker sees

1. One listing, made once, sold through both doors.
2. One rate, the same number wherever it sells (section 4.2).
3. One "Your sales", in BitRoad on the web and as an in-game panel, showing both doors' sales.

## 4. The unknowns, each settled by a written proposal

Each is written by the session named, read by the orchestrator, and put to the owner. Nothing in it is built before
his word.

1. **One listing format** (BitRoad's session, with the kit's builder). BitRoad lists a product as a `kind:30078`
   soft-gate note ported from Artstr, with BitUnlock as its stronger tier. The kit's items are their own kind of note,
   and the selling plan adds a maker apart from the seller account. The proposal says which one note a thing is
   listed by, how the other side reads it, and how a listing already made either way carries over.
2. **One rate** (the orchestrator, from both). BitRoad's settings take 10% (`PLATFORM_FEE_PERCENT`); the selling plan
   recommends 8% on everything BitPortal lists. The proposal gives one number, and what a maker sees before it lists.
3. **One receipt** (BitUnlock's session, with BitRoad's). BitRoad's soft gate seals a buyer-private copy of the
   purchase; BitUnlock's receipt is what every kit checks. The proposal says which is the proof of ownership both doors
   read, and what a soft-gate purchase becomes in the world.
4. **Storefronts as doors** (BitRoad's session, with BitPortal's). How a storefront is found from Cyberspace (its
   listing announcing a door, or Cyberspace reading BitRoad's storefronts), and what the shop inside shows.
5. **Checkout in the world** (BitRoad's session, with BitLogin's and BitPortal's). The in-game panel: what it shows,
   who draws it, and how it pays, so a purchase in a headset is one press and never a flat page.
6. **Games and worlds** (BitRoad's session, with the worlds and builder sessions). BitRoad's game store plan
   (`docs/GAME_STORE_PLAN.md` there: sandboxed browser games sold as delivery payloads) and BitPortal's paid worlds are
   the same kind of thing. The proposal says how one listing serves both: a game on BitRoad is a door in Cyberspace,
   and a paid world is a product page on BitRoad.

## 5. What is decided already

- BitPortal is the seller account and makers are payees (the selling plan). BitRoad sells as that same account.
- BitUnlock says "this person has this"; BitGate says "not here" (the selling plan's one rule for access).
- No deploy of BitRoad, and no change to its live settings, without the owner's word. Its PRs come to the orchestrator
  for review and merge, as every session's do.
- Public copy never explains privacy mechanics.

## 6. BitRoad's own state, 2026-12-08

From a read-only look: its last commit was 2026-11-18; it still carries BitLogin 03af915 (corrected 2026-12-08 by the BitRoad session; this said 249cc9e), from before this week's
fixes; it reads relays through its own bundled nostr-tools, the library behind the relay hole closed this week in
BitGate, BitFeed and BitUnlock, and nobody has checked BitRoad for it; and BitUnlock's browser saw no products on
bitroad.network last week, where the owner's test purchase begins.

## 7. The order

1. The owner's test purchase works end to end on bitroad.network, checked live, read only.
2. BitRoad's relay reading checked for the hole, and fixed as BitFeed's was if it is there.
3. Its BitLogin copy brought up to date.
4. The six proposals of section 4, the listing format first.
5. Then building, in the order the owner settles.
