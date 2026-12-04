# A paid thing held or worn from the client's menu: the plan for BitPortal

**Status:** a plan; nothing here is built, and everything it opens is closed by `SELLING_OPEN`.
**Settled** (rule 11, the orchestrator, 2026-12-03, on this plan's first form, PR 1030):
- the word `paid`, with no `sold` row field and no `receipt` on `press`;
- `below.wear`, `selling.given`, and `showsBought` travelling in the client's settings;
- **the orchestrator's own change: the word carries the proof, never the receipt.**

**Settled after** (rule 11, the orchestrator, 2026-12-03, on PR 1031's two questions): `paid` is always a list on the
word that carries the setting, and a thing whose proof can't be checked for want of a list in date is held and said to
nobody. Both are written in "Settled on PR 1031's questions", below.
**Written by:** the NSWP builder, 2026-12-03, for BitPortal's session.

## In one paragraph

Inside BitPortal, a visitor takes up a paid thing in the shell's own Bag, or puts one on in the shell's own Your look.
The shell draws that row from the thing's own signed note, never from a world's word: its title, the client's own verb,
and its price or "yours". At that press the shell gets the thing's proof from its own sign-in address. It sends the
proof down to the world, with the `holding` or `wearing` it already sends. The world's kit checks that the proof is the
visitor's own and keeps it. From then on it is exactly the Three.js kit's own-visitor path (`selling.own`, presence's
`ownPaid`, `retellPaid`). The room hears `hold:` or `wear:` with `proof:`, and everyone else's kit draws it only beside
that proof. **A world under a client is handed the proof, never the receipt.** So it learns of a held paid thing
exactly what every person in the room learns, and nothing more.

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
  - the world's own selling has nothing to show for the thing, because the shell holds the visitor's purchases, not the world;
  - so a paid thing taken up from the shell's Bag goes to the room with no proof, and nobody else draws it;
  - worse, the world's own Bag refuses to hold a paid thing that isn't "yours" (`bagging.ts`, `notTheirs`), wherever the press comes from.

  This is the gap BitPortal is waiting on.

## What changed from the settled shape, and why

The shape first settled had the world write a Hold or Wear row naming the thing (`sold`). The client would draw that row
itself and carry `receipt` with the press word (`{nswp:"menu", press, receipt}`). That was written for a world-drawn Bag.
Since pull request C the Hold and Wear rows are the shell's own. So:

- **No `sold` row field.** The row is already the client's, drawn from the thing's own note by the kit's `bagging.ts`.
  A world never writes it, so the deceit `sold` guarded against (a world labelling a row "Wave") can't happen.
- **No `receipt` on `press`.** Holding isn't a `press` of a world's row: it is the `holding` setting.
- **The proof, never the receipt** (the orchestrator, 2026-12-03). Under the shell, the world needs only:
  - to say `hold:` or `wear:` with `proof:` to the room;
  - to check that the proof is the visitor's own.

  A receipt's second form also carries `paidBy`, `giftFrom`, `grantedBy`, `makerPubkey`, `shareMarks` and `feeRate`.
  The word is also said again to every next world the visitor walks into with the thing in hand, with no press there.
  A proof says only what the room is told anyway. NSWP-10 gets the rule: **a world under a client is handed the proof,
  never the receipt.**
- **Kept from the settled shape, unchanged:**
  - the shell carries it, not BitLogin's frame;
  - the world's kit checks it before holding or wearing, the holder being the visitor's key;
  - nothing is sent where the visitor has none;
  - per thing, at the visitor's own press;
  - a world's page never asks for it.
- **A standalone world** (no client above) is unchanged. It asks its own signer `have` by the four rules and keeps
  `{event, proof}` as today.

## The word

- **Shell to world:** `paid: [{ item, proof }]`, always a list, on the word that carries the setting. It is never a
  word of its own:
  - `{ nswp: "menu", settings: { holding: … }, paid: [{ item, proof }] }`;
  - `{ nswp: "menu", has: true, settings: { … }, paid: [{ item, proof }, { item, proof }] }`.
  - `item` is the thing's coordinate.
  - `proof` is the proof word (`<end>.<mark>.<signature>`).
  - Each entry is kept only if the same word's settings name the same item as `holding` or `wearing`. An entry naming
    anything else is dropped without a word, and so is a third.
  - A settings word that changes neither holding nor wearing carries no `paid`.
- **When it is sent:**
  - Only where the visitor's own press in the shell's Bag or Your look takes up or puts on that thing.
  - It is sent again to the next world, with what was in hand as that world's first word says it (`heldAsTheyLeft`).
  - A thing with no proof (not paid, not theirs, or none came from the sign-in address) is sent with `holding` alone, as an unpaid thing is.
- **Only to the page that said `here`**, addressed to its own address, as `settings` are. It is never put in a link.
  `cleanSettings` never carries it: a proof is not a travelling setting.
- **Limits:**
  - a proof of at most `PROOF_LIMITS.chars`;
  - at most two kept at once, one in hand and one on the head.

  Anything over is dropped, not cut.

## The shell (BitPortal's work)

1. **Its Bag gets `selling`.**
   - `createSelling({ note, signer, me, open: true })`, where `signer` is the shell's own BitLogin client, and only where the visitor is named and unlocked, as `sites/shared/world.ts` does.
   - `note` is the kit's item store (`items.note(thing)`), so the row's words come from the thing's own note.
   - With that, the kit's Bag draws "for sale, N sats" or "yours" on the row, and the "Show what I bought" row.
   - Closed by `SELLING_OPEN`, as the kit's Bag is.
2. **At the visitor's press on a paid thing:**
   - `selling.own(item)` answers once `have` has answered. Under the platform every receipt is BitPortal's own, so BitLogin answers with no question.
   - The shell takes the proof only (`selling.own(item).proof`) and calls `below.hold(item, { tints, script, proof })`. The receipt stays in the shell.
   - Wearing is the same: `below.wear(item, { tints, proof })`, the new call for Your look's hat. Today `wearing` crosses only through the world's own Your look, and the shell has no `wear`.
3. **Where "Show what I bought" is off**, the shell still sends `paid`, so the visitor can hold their own thing in the
   world. The world's kit then says neither the proof nor the hold or wear to the room. The switch is the visitor's,
   in the shell's Bag; it travels in `settings` as `showsBought: false`.
4. **Nothing else of the visitor goes down.** No receipt, no list of their purchases, and no proof for a thing they didn't take up.

## The world's kit (the NSWP builder's work, one kit PR)

- **`menu-above.ts` takes `paid`:**
  - only from the page directly above;
  - only on the word whose `holding` or `wearing` names the same `item`;
  - only for a thing whose own note sells it (`readThingForSale`).

  Anything else is dropped without a word.
- **`selling.given(item, { proof })`:**
  - a new call on the world's selling;
  - checked by `readProof`: against the service key the thing's own note names, the holder being the visitor's key, the end not past, and the mark not on that service's cancelled list (`createCancelled`, as `createPaidShown` already uses);
  - kept as `{ event: null, proof }`;
  - `answer(item)` is then `yours`, with `until` from the proof's end and `receipt: null` (the `yours` answer's `receipt` becomes `NostrEvent | null`);
  - so the world's Bag (`notTheirs`) lets it be held or worn, `selling.own(item)` answers with the proof, `onChange` fires, and presence's `retellPaid` says it;
  - a proof that doesn't check out is dropped, and the thing is refused as any paid thing that isn't theirs is.

  The path from `selling.own` on was tried end to end in `trials/proof-in-a-world.mjs`.
- **The world's own code** is handed nothing new. It still sees only whether a thing is drawn on someone (`heldDrawn`).
- **The engine script** takes the same word through its own `menu-above`. Since 1029 its Bag and presence already have
  `selling`, `ownPaid` and `showsBought`.
- **`showsBought`** is also read from the client's settings where a client has the menu. Turning it off in the shell
  turns it off in the world.
- **Protocol text:**
  - NSWP-10's paragraph "A paid thing held or worn shows its proof" gets the `paid` word in place of `sold` and `receipt`, and the rule that a world under a client is handed the proof, never the receipt.
  - NSWP-02's menu words get the one line.

  That is in the kit PR, not this docs PR.
- **Trial:** the stand-in client (`trials/stand-in-client/main.ts`, which today has no sign-in and no bag) given the
  kit's Bag and selling, against BitUnlock's sandbox, as `proof-in-a-world.mjs` is:
  - Ada takes up the paid Crown in the client's Bag, and Ben, in the same world, draws it;
  - Ada turns "Show what I bought" off, and Ben draws nothing;
  - the world's page never holds the receipt (looked for in what crossed the port);
  - a word with `paid` for a thing not named by its `holding`, or from a page that isn't directly above, holds nothing paid-for.

  Real presses, no page clock, no revoke needed.

## Settled on PR 1031's questions (the orchestrator, rule 11, 2026-12-03)

1. **`paid` rides on the word that carries the setting, and on `has: true`.** It is never a word of its own, and it is
   always a list of at most two, so there is one reader (the shape is in "The word", above). Why: the next world's
   first word is `has`, so a separate word "just before" it would come before the world has heard the client has the
   menu. On one word, "beside the setting naming the same item" can't be split or reordered.
2. **No cancelled list in date** (`readProof` refuses `no-list`): the visitor's own thing is **held**, seen by them,
   and said to nobody until a list in date comes. It is their own thing, and a relay or service being away must not
   take it out of their hand. Others draw nothing without a list anyway, so nothing false is shown.
   - "Said to nobody" covers everything of that thing: no `hold:` or `wear:`, no `proof:`, and nothing its play would
     send to the room while it is unsaid.
   - The kit asks for the list again by `createCancelled`'s own freshness (no new timer of the world's). It retells
     through `retellPaid` the moment a list in date says the mark isn't on it.
   - A list in date that names the mark takes it out of their hand, as every other refusal does (not signed, another
     holder or thing, run out).

## Order

1. This plan (first form PR 1030; this amendment).
2. The kit PR, on a branch, to the orchestrator after the next release: `menu-above` takes `paid`, `selling.given`,
   `showsBought` from settings, `portBelow.hold`'s `proof` option and a `wear`, the protocol lines, the stand-in client trial.
3. A kit release that carries it.
4. BitPortal's PR, once it has vendored that release: its Bag gets `selling`, and its hold and wear pass the proof.

Nothing opens before `SELLING_OPEN`, and nothing here deploys.
