# A paid thing held or worn from the client's menu: the plan for BitPortal

**Status:** a plan. **Settled:** the decisions it builds on (`selling-what-a-world-learns.md`, "The two shapes",
rule 11, 2026-12-03). **Proposed here, for the orchestrator's names:** the shape change in "What changes from the
settled shape" below. Nothing here is built; everything it opens is closed by `SELLING_OPEN`.
**Written by:** the NSWP builder, 2026-12-03, for BitPortal's session.

## In one paragraph

Inside BitPortal, a visitor takes up a paid thing in the shell's own Bag, or puts one on in the shell's own Your look.
The shell draws that row from the thing's own signed note, never from a world's word: its title, the client's own verb,
and its price or "yours". At that press the shell gets the receipt and its proof from its own sign-in address. It then
sends them down to the world in one new word, `paid`, just before the `holding` or `wearing` it already sends. The
world's kit checks the receipt against the visitor's key and keeps it. From then on it is exactly the Three.js kit's
own-visitor path (`selling.own`, presence's `ownPaid`, `retellPaid`). The room hears `hold:` or `wear:` with
`proof:`, and everyone else's kit draws it only beside that proof. The world's own code never sees the receipt.

## Where things stand today

- **The Bag is already the client's** (the client's menu, step 2, pull request C):
  - the shell runs the kit's `addBagControls` in its own page;
  - a thing taken up goes down as `below.hold(item, { tints, script })`, which says `{nswp:"menu", settings:{holding:{item, tints?, script?}}}`;
  - the world takes it up only if it is in the visitor's own bag, as they signed it (`portBelow.hold`, `cleanSettings`).
- **Selling in the kit** (0.120.0, closed):
  - `createSelling` asks the signer `buy` or `have` and keeps `{event, proof}` per thing (`selling.own`);
  - the Bag's rows say the price or "yours" from the thing's note (`bagging.ts`, `priced()`);
  - presence says a paid thing with its proof, or not at all (`ownPaid`, `showsBought`);
  - others draw it only beside a checked proof (`createPaidShown`).
- **What's missing inside BitPortal:**
  - the world's own selling has no receipt to keep, because the shell holds the visitor's purchases, not the world;
  - so a paid thing taken up from the shell's Bag goes to the room with no proof, and nobody else draws it.

  This is the gap BitPortal is waiting on.

## What changes from the settled shape (proposed)

The settled text has the world write a Hold or Wear row naming the thing (`sold`). The client draws that row itself and
carries `receipt` with the press word (`{nswp:"menu", press, receipt}`). That was written for a world-drawn Bag. Since
pull request C the Hold and Wear rows are the shell's own. So:

- **No `sold` row field.** The row is already the client's, drawn from the thing's own note by the kit's `bagging.ts`.
  A world never writes it, so there is no world label to stand on it and nothing for a world to dress up as "Wave".
- **No `receipt` on `press`.** Holding isn't a `press` of a world's row: it is the `holding` setting. The receipt goes
  down in its own word beside that setting.
- **Kept from the settled shape, unchanged:**
  - the shell carries it, not BitLogin's frame;
  - the world's kit checks it before holding or wearing, the holder being the visitor's key;
  - nothing is sent where the visitor has none;
  - per thing, at the visitor's own press;
  - a world's page never asks for it.

If the orchestrator would rather keep `sold` for a future world row that holds a thing, the rule written there still
stands. Nothing in this plan stops it, and nothing here needs it.

## The word

- **Shell to world:** `{ nswp: "menu", paid: { item, receipt, proof } }`.
  - `item` is the thing's coordinate.
  - `receipt` is the signed receipt event.
  - `proof` is the proof word (`<end>.<mark>.<signature>`), or left out where the sign-in address gave none.
- **When it is sent:**
  - Only where the visitor's own press in the shell's Bag or Your look takes up or puts on that thing.
  - It goes immediately before the `holding` or `wearing` setting that names the same thing, in the same turn.
  - It is sent again to the next world, before that world is told in its first word what was in hand (`heldAsTheyLeft`).
  - It is never sent for a thing that isn't paid, or that the visitor doesn't have. Then the setting goes alone, as today.
- **Only to the page that said `here`**, addressed to its own address, as `settings` are. It is never put in a link.
  `cleanSettings` never carries it: a receipt is not a travelling setting.
- **Limits:**
  - a receipt of at most 8000 characters of content (`readReceipt`'s own limit);
  - a proof of at most `PROOF_LIMITS.chars`;
  - at most two kept at once in the world, one in hand and one on the head.

  Anything over is dropped, not cut.

## The shell (BitPortal's work)

1. **Its Bag gets `selling`.**
   - `createSelling({ note, signer, me, open: true })`, where `signer` is the shell's own BitLogin client, and only where the visitor is named and unlocked, as `sites/shared/world.ts` does.
   - `note` is the kit's item store (`items.note(thing)`), so the row's words come from the thing's own note.
   - With that, the kit's Bag draws "for sale, N sats" or "yours" on the row, and the "Show what I bought" row.
   - Closed by `SELLING_OPEN`, as the kit's Bag is.
2. **At the visitor's press on a paid thing:**
   - `selling.own(item)` answers once `have` has answered. Under the platform every receipt is BitPortal's own, so BitLogin answers with no question.
   - The shell reads the receipt it kept: `selling.answer(item)` is `yours`, with `receipt` and `proof`. It calls `below.hold(item, { tints, script, paid: { receipt, proof } })`.
   - Wearing is the same: `below.wear(item, { tints, paid })`, the new call for Your look's hat. Today `wearing` crosses only through the world's own Your look, and the shell has no `wear`.
3. **Where "Show what I bought" is off**, the shell still sends `paid`. The world's own kit then says neither the
   proof nor the hold or wear to the room (presence's `showsBought`, the world's own setting on that device). The
   switch is the visitor's in the shell's Bag; it travels in `settings` as `showsBought: false`. The kit's
   `shows-bought.ts` reads it from there as well as from the world page's own storage (kit work, below).
4. **Nothing else of the visitor goes down.** No list of their purchases, and no receipt for a thing they didn't take up.

## The world's kit (the NSWP builder's work, one kit PR)

- **`menu-above.ts` takes `paid`:**
  - only from the page directly above;
  - only in the same turn as, or just before, a `holding` or `wearing` naming the same `item`;
  - only for a thing whose own note sells it (`readThingForSale`).

  Anything else is dropped without a word.
- **`selling.given(item, { receipt, proof })`:**
  - a new call on the world's selling;
  - it runs the same check as an answer from its own signer (`readReceipt` with `listing: item` and `buyer: me()`);
  - it keeps `{ event, proof }` exactly as `answered` does;
  - a receipt that doesn't check out is dropped, and the thing is held unpaid-for, as it is today.

  From there `selling.own(item)` answers, `onChange` fires, and presence's `retellPaid` says the proof. That code was
  tried end to end in `trials/proof-in-a-world.mjs`.
- **The world's own code** is handed nothing new. It still sees only whether a thing is drawn on someone (`heldDrawn`).
- **The engine script** takes the same word through its own `menu-above`. Since 1029 its Bag and presence already have
  `selling`, `ownPaid` and `showsBought`.
- **`showsBought`** is also read from the client's settings where a client has the menu. Turning it off in the shell
  turns it off in the world.
- **Protocol text:** NSWP-10's paragraph "A paid thing held or worn shows its proof" gets the `paid` word in place of `sold` and `receipt`.
  NSWP-02's menu words get the one line. That is in the kit PR, not this docs PR.
- **Trial:** the stand-in client (`trials/stand-in-client/main.ts`, which today has no sign-in and no bag) given the kit's Bag and selling, against BitUnlock's sandbox,
  as `proof-in-a-world.mjs` is:
  - Ada takes up the paid Crown in the client's Bag, and Ben, in the same world, draws it;
  - Ada turns "Show what I bought" off, and Ben draws nothing;
  - a world page that sends `paid` itself, or sends it for a thing not taken up, holds nothing paid-for.

  Real presses, no page clock, no revoke needed.

## Order

1. This plan, and the orchestrator's names for the shape change (`paid` beside `holding`, in place of `sold` and
   `receipt` on `press`).
2. The kit PR: `menu-above` takes `paid`, `selling.given`, `showsBought` from settings, `portBelow.hold`'s `paid`
   option and a `wear`, the protocol lines, the stand-in client trial.
3. A kit release that carries it.
4. BitPortal's PR, once it has vendored that release: its Bag gets `selling`, and its hold and wear pass `paid`.

Nothing opens before `SELLING_OPEN`, and nothing here deploys.
