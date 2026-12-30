# A paid item and a paid skin, in the kit

The NSWP builder, 2026-12-03, for the orchestrator. A plan, not code: nothing here is built. It is the kit's part of
`selling-in-its-final-form.md` (stage 2 of its section 11, pretend sats, against BitUnlock's sandbox), and builds on
`paying-for-things.md` section 7.3 ("A paid item"). It names no new protocol shape. Where one is needed (how an item says
its price, the receipt's second form, a word in a room), it says "a shape" and waits for BitUnlock's document of shapes
and the orchestrator's names (rule 11). Try-first is its own plan (`selling-try-first.md`), and what a world may learn
is another (`selling-what-a-world-learns.md`).

## What a paid skin is

A skin is a thing worn on the body. In the kit today that is a hat: a wearable item (NSWP-17, "Worn things"), chosen in
"Your look" and in the Bag. Later it is a whole body of one's own (`own-models`). Both are items, so **a paid skin is a
paid item that is worn**. Everything below is one design for both. The look's own choices (colours, finish, what is on
top, the eye and the chest) stay free: they are not items, and nothing sells them.

## What exists

- **The front room.** `createPaidGate` (`packages/sdk/src/front-room.ts`) reads a world's listings, asks the visitor's
  signer `have` for each, offers `buy`, checks every receipt with `readReceipt`, and asks BitUnlock whether a receipt
  was taken back. It is in the Three.js kit, the engine script (`gate`) and Godot (`Nswp.gate`). It is the model for
  everything here.
- **The signer's two asks:** `buy(listing)`, answered with a receipt, and `have(listing)`, answered with a receipt or
  `none` (`packages/core/src/signing.ts`). Both take only a listing's coordinate.
- **A receipt** (`packages/core/src/receipt.ts`): BitUnlock's signed note naming the listing, the buyer and the seller,
  and when it runs out. Checked offline. Whether it was taken back is a call to BitUnlock.
- **Nothing for an item.** An item's description has no price (`packages/core/src/item.ts`). The Bag, "Your look" and
  a room's `hold:` and `wear:` words carry no price and no receipt. The nearest thing is an item's `use: "granted"`,
  which the kit refuses to hold and never checks.

## The design

### One answer in the kit: what this thing is to this visitor

The kit works out, for each item, one of four answers, and every place that shows the item shows the same one:

- **free:** the item has no price. As today.
- **yours:** it has a price, and the visitor's signer holds a receipt for it that the kit has checked. With "until"
  where it runs out.
- **for sale:** it has a price, and no receipt was found. With the price, and how long it lasts where it has a term.
- **not known yet:** the signer hasn't answered, or isn't there (a guest with no wallet, a page with no signer). Shown
  as for sale, with nothing to press until the answer comes.

The price comes from the item's own note: the maker's note is the listing (the orchestrator's "(A)": a hat's receipt
names `37303:<maker>:<d>`). A thing is for sale only where its note carries, beside its own tags, BitUnlock's binding
tags. These are a `price`, `["br:status", "active"]` (settled: BitUnlock's own word, so it never meets a world's own
`status`), its other `br:` tags, and `nswp:platform` naming the platform. A note with any of these missing, or another
`br:status`, can't be sold here, and the kit shows no price for it. It is free only where none of them is there
(`saysForSale`): with any of them it reads "This world can't sell this yet.", and only someone who has it holds it.
"Yours" comes from `have`, asked once per item and kept for the visit, and from `buy`. The kit checks the receipt
itself (`readReceipt`: BitUnlock's signature, this listing, this buyer, not run out). It never takes the signer's word
alone, as the front room doesn't.

### In the Bag

- A paid item they haven't bought shows its price and is locked: no "Hold", no "Wear". It has "Buy · 1,000 sats" (or
  "for 30 days") and "Try" (the other plan).
- One they have shows "You have this", and "until 3 January" where it runs out. It holds and wears as any item.
- When one runs out mid-visit, it is put away, says so, and shows as for sale again. Nobody is left holding a thing
  that just vanished without a word.
- A paid item may be in someone's bag before it is bought (a world offered it, or they kept it to buy later). The bag
  is a list, not a proof: owning is holding the receipt.

### In "Your look"

- A paid hat shows in the Hat row with its price, faint like an offered hat. A press shows it on the preview (try-first:
  the preview is free to try on), and the row under it says "Buy · 1,000 sats". Buying it puts it on.
- One they have is worn like any hat, with "You have this" in its row.
- In a headset, the body beside the menu wears it as the preview does.

### Buying

- The same `buy` as the front room, with the item's listing. The panel is the sign-in address's own (BitLogin's,
  beside the world inside BitPortal), with the price and "Who gets what". The world can't press it.
- On the receipt, the kit checks it, and the item is in their hand, or on their head, at once.
- What is said when no receipt came (`selling.ts`, 2026-12-21) follows what the sign-in address answered, and nothing
  else. "Nothing was charged" is said only of a certain no. Paid with no receipt yet: "Paid, but the receipt isn't here
  yet. Don't pay again", and it is looked for by itself for about three minutes. A refusal in BitLogin's own words: those
  words. Anything else: it didn't finish, and Buy again looks for what was paid first.
- Where the payment doesn't settle (stage 3 onwards), the thing is taken back and they are told. How the kit hears that
  is BitUnlock's and BitLogin's to say. Until then, the kit shows a thing as theirs only on a checked receipt.

### When the maker signs the thing again

A thing's note is replaceable. Its maker signs it again for any reason: a new model, a new description, a new price.
The selling service registered one version of it, and the sign-in address refuses a purchase whose plan differs from
the note it read. So a changed note **can't be sold until it is registered again**.

- **Registering is part of signing.** "Sell this", and every re-sign of a thing for sale, signs the note and registers
  it in the same press: the maker's two signatures (the note, and the request that registers it) on BitLogin's panel,
  one after the other, with nothing between them for the maker to forget. No tool of ours re-signs a thing for sale
  without registering it in the same step.
- **Where something signs it without registering** (the kit's `nswp sign-item`, which publishes nothing and reaches no
  service): it says so plainly before signing. "This is for sale. Once you publish this, it can't be sold until it is
  registered again: use 'Sell this' in the game, or register it before you publish." It doesn't stop the signing: a
  maker may mean to take it off sale.
- **A registration holds to one version of the note (settled with BitUnlock, its `PLATFORM_SELLING_SHAPES.md` at
  8a20055, 3.1a).** The quote's plan carries `listingEventId`, the event id of the note that was registered, and the
  sign-in address compares it with the note it read. So "changed" means exactly this: the note a kit read isn't the
  one registered.
- **What a buyer's kit shows meanwhile.** The kit can't see what was registered, so it shows the note's price as
  usual. At "Buy", where the sign-in address answers that the note it read isn't the one registered, the row says
  "Not for sale right now: its maker changed it", and stays so for the visit. Nobody is charged, and nothing is half
  bought.
- **What was bought stays bought.** A receipt names the thing by its coordinate, not one version of its note. A hat
  bought before its maker gave it a new model is still theirs, and is drawn with the new one.

### Shown to others: a proof beside a held or worn thing

This is what keeps a paid look from being copied (`paying-for-things.md` decision 14; `selling-in-its-final-form.md`
section 5.6).

- **A proof, not the receipt (decided, the orchestrator, 2026-12-03).** The room is never handed the receipt. The
  second form names the order, the payment hashes, the share marks, the platform's terms, the account, and for a gift
  who paid: a room needs none of it. And at 1.9 KB a thing, sent four times to every newcomer, a room of 500 would
  hand out megabytes of receipts on arrival. So the service signs, with each receipt, a short **proof**: only "this
  key has this thing until then", bound to the thing and the holder so it can't be paired with another, carrying the
  receipt's mark on the cancelled list. A reader rebuilds the thing (from `hold:` or `wear:`) and the holder (from
  their checked pass), so the word carries only what it can't rebuild: when it ends, the mark, and the signature: 167
  characters for one held for good, 172 with an end.
- **Names (rule 11):** the room's word is **`proof:`**; what the service signs is the receipt's **proof**
  (`bitunlock:proof:v1`); it travels beside the receipt as the field **`proof`** wherever the holder's own kit is
  handed a receipt (the unlock answer, BitLogin's `have` and `show` answers, the client's press beside `receipt`).
  The holder's own kit still checks the whole receipt; others check only the proof.
- **Its form (settled, BitUnlock's `PLATFORM_SELLING_SHAPES.md` 6b at e82ccd4; NSWP-10, "A proof's form").** A
  BIP-340 signature by the service key over SHA-256 of `bitunlock:proof:v1`, the thing, the holder, the end
  (seconds or `never`) and the mark, five lines joined by a line feed; `<end>.<mark>.<signature>` on the wire; every
  part in its one exact form, never mended. The kit reads it with `readProof` (core), against BitUnlock's own
  examples and the kit's refusals of inexact forms (`vectors/proofs.json`). BitUnlock issues it on the unlock answer
  and at `GET /v1/entitlements/:fulfillmentId/proof` for the holder; neither is built yet, so the kit's trials make
  proofs with the sandbox's test service key (`signProof`, for stand-ins only) until the sandbox issues them.
- **How it travels (settled from the kit's proposal):**
  - said with a person's other words as they arrive, on the room's schedule (four times, 1.5 s apart, on the one
    channel that may lose a word), and again to everyone when the thing they hold or wear becomes a paid one; never
    otherwise. Once per person per thing.
  - A proof may come before its `hold:` or `wear:`: it is kept against the member until that word comes. The word
    doesn't name its thing, so a reader keeps a member's two newest proofs (one held and one worn) and tries a thing
    against each: two signature checks at most.
  - Capped at 180 characters (`PROOF_LIMITS`). The same words again cost a comparison.
- **Checked when it is about to be drawn, not on arrival.** A member's proof is checked when their thing is about to
  be drawn, so the work follows who is seen and not how many are in the room.
- **What makes a thing paid** is the thing's own note, read by the kit that draws it (the note that gives its model),
  never the holder's word.
- Every kit that draws the item checks the proof first: the service's signature, this thing, the holder's key from
  their checked pass, not run out, and not on the cancelled list (with a list in date). No proof, or one that fails:
  the item isn't drawn on them, and they are seen holding or wearing nothing, as with an item a world refuses today.
  Nobody is told, and it isn't asked for again: a new `proof:` from them is checked afresh. A guest (no checked pass)
  can't show one. The engine script and Godot are told only "draw it" or "don't".
- **A receipt taken back (decided, the orchestrator, 2026-12-03).** Others' kits never ask BitUnlock about one
  receipt: a call for each would tell BitUnlock who stands in a room with whom. And many receipts never run out, so
  "until it runs out" could be for ever. Instead, every kit reads **one signed list of cancelled receipts** and
  refuses any receipt on it. Cancelling is rare, so the list is short, and reading it says nothing about anyone.
- **The list (settled with BitUnlock, its `PLATFORM_SELLING_SHAPES.md` at 8a20055, 6a):**
  - **Where:** a replaceable note signed by BitUnlock's service key, kind 30078, `d` `bitunlock:cancelled:v1`. Read
    from `GET /v1/cancelled`, or from relays.
  - **What it says:** its content is `{ v, issuedAt, validUntil, cancelled }`. Each entry of `cancelled` is
    `[mark, expiresAt]` or `[mark]`.
  - **The mark:** the first 16 bytes of sha256("bitunlock:cancelled:v1:" + the receipt's fulfillment id). It names a
    receipt without saying whose, or what it was for.
  - **Keeping it:** a kit keeps the newest copy whose signature it checked, never an older one, until its `validUntil`
    (the service's own choice: BitUnlock's is seven days, decided 2026-12-26; while it is silent, nobody can cancel
    through it).
  - **Past `validUntil` with no newer copy,** a kit draws nothing paid on others: it can't tell then whether a receipt
    was taken back.
  - **The holder's own things** are still checked by their own kit, through the status route, as the front room does.
    So a visitor sees their own cancelled thing put away even where the list hasn't caught up.
  - **Read by the kit** (`readCancelled` in the core, kept for a visit by `createCancelled` in the SDK; vectors in
    `vectors/cancelled.json`, BitUnlock's own examples from its main 2b8b186 among them). BitUnlock serves it at
    `GET /v1/cancelled` as the signed note itself. Parts (`bitunlock:cancelled:v1:<0-f>`, settled at BitUnlock main
    1621471 and not built on its side, needed only past about 1,000 entries) are at `GET /v1/cancelled/<0-f>`; once the
    list is split the unsplit route answers 409 `cancelled_list_split`, and the kit then reads the part for the mark it
    holds. A copy with one entry the kit can't read is refused whole, and BitUnlock refuses the same, and merges a
    repeated mark the same way. Read against the sandbox in `trials/cancelled-sandbox.ts`. Nothing calls it yet:
    the proof check (step 3.2) will.
  - **How fresh, apart from how long (decided, the orchestrator, 2026-12-03).** `validUntil` is how long a copy may be
    used when a newer one can't be had, as the note itself says. It is not how often to look. The kit fetches when a paid thing on
    someone else is about to be drawn and it has no copy in date, and again whenever the copy in hand is more than an
    hour old (`CANCELLED_FRESH_SECONDS`, 3600), still at most once in five minutes per service, and keeps using the
    copy in hand until `validUntil` where a fetch fails. So a cancel is seen by others within about an hour while the
    service answers. While it is silent, relays are asked for the same note, and the newest copy stays on the device
    between visits.
- **Until a kit reads that list,** others draw a cancelled receipt shown by a page that lies. That is accepted for
  stage 2's pretend sats only, and not for real sats.
- **Built in the kit (closed by `SELLING_OPEN`):** the room word `proof:` (`RoomSession.setProofs`,
  `member.proofs`), the check before drawing (`createPaidShown`, handed to presence as `paid`), the proof carried
  beside a receipt from the sign-in address (`proof` on `bought` and `receipt`; `selling.own`), and "Show what I
  bought" (`showsBought`, a Bag row). The engine script makes the same check in its own presence, so an engine and
  Godot are told a thing on someone, or nothing; and its Bag sells on the visitor's own sign-in address, so its own
  visitor's paid things go to the room beside their proofs, as in the Three.js kit. Tried end to end against the sandbox in
  `trials/proof-in-a-world.mjs`: bought, seen beside its proof, this run's own receipt cancelled, and put away.
- A person may turn showing their proofs off for themselves (decided in 7.3). Then their kit sends neither the
  `proof:` nor the `hold:` or `wear:` of a paid thing, and nobody sees them holding or wearing it; they still see it
  on themselves. Where it is off, the Bag's row "Show what I bought" says so, and so do a paid
  thing's tile and its "You have this" line in the Bag, and a paid hat's row, its name and a line under the hats in
  "Your look": "only you see it".
- A proof names the holder's key and the thing, and nothing else of what they own. Others already see what they
  hold, so this tells a room nothing it can't see.

### In every mode and every engine

- **Flat, phone and headset:** the Bag and "Your look" are rows of the kit's one menu (`ui/model.ts`), so the price, the
  lock, "Buy" and "You have this" are the same in each. Nothing new is drawn per mode.
- **The engine script:** its Bag (`NSWP.items()`) is the kit's own, so the rows come with it. Receipts beside others'
  held and worn things are checked inside the engine script before anything reaches the engine (`engine-people.ts`
  passes on only what was checked). The engine never sees a receipt, and has nothing to check.
- **Godot:** the same, through the engine script: `nswp_items.gd` and `nswp_people.gd` draw what they are handed, and
  are handed only what is owned or checked. No GDScript checks a receipt.

## What it needs from the others

- **From BitUnlock:**
  - the shapes: how an item's own note is its listing under BitPortal's account, and the receipt's second form, naming
    the maker;
  - a listing whose author is the maker, sold under the platform's terms;
  - the status of a receipt by its fulfillment, as the front room asks today.
- **From BitLogin:**
  - `buy` with a maker's note as the listing (its listing check today wants the seller's own signature, section 10.11);
  - `have` answering for a paid item the visitor holds or wears here, by the rule in `selling-what-a-world-learns.md`;
  - "Who gets what" on its panel.
- **From NSWP-10:** once the shapes are settled, an item's price, the receipt beside a held or worn thing, and the
  check every kit makes.

## What a maker is told: "Sell this", as one line

- **The template and the `make-an-item` skill:** "To sell it, add its price to the description and sign it as you
  already do. BitPortal sells it, and pays you at each sale. You keep 92%." The line's name is a shape. `make-item`
  would take `--price` (and `--days` for a term), and `validate` would say the price as a reader reads it.
- **Built (settled 2026-12-03, rule 11):** `nswp make-item … --price <sats> --terms <file> [--days <n>] [--shop
  <percent>]`. Everything is read from the platform's own signed terms note, never fixed in the kit (core
  `readPlatformTerms`, `saleFromTerms`, `thingForSaleTags`, held to `readThingForSale` both ways in
  `vectors/selling.json`). A price is whole sats, 1 or more: under what the service can sell over Lightning today (138
  sats at 8%, its fee 1%, one sat at least, every payment 10 sats or more) it is said, not refused. A shop's share is
  refused over the terms' `br:place-max`. `validate` and `sign-item` say the sale as a buyer's kit reads it. Closed
  while `SELLING_OPEN` is false, but for a sandbox's service (`--issuer <key> --service <address>`). No platform key
  is in the kit until the owner has signed BitPortal's own terms.
- **Later:** shares for others who made a thing (`--share <npub>:<percent>:<word>`). The command doesn't yet say
  everything a listing can.
- **In the game:** "Sell this" on a thing they made, in the Bag, asks for a price and writes the same line through the
  sign-in address, which signs and publishes it. That press is BitLogin's panel, not the world's.
- **Before they sign:** the skill and the panel say what selling means: BitPortal is the seller of record, try-first
  stands in for refunds, and what others see is proved by the receipt.

## Closed until the owner says: `SELLING_OPEN`

The kit's switch (`SELLING_OPEN`, false, added right after step 1) keeps every thing as it always was until selling opens, in every
engine. Only a trial on a local host opens it, against a sandbox. Before it is ever true:

- **The platform a world sells through.** Today `createSelling` sells through the platform its caller names, or, with
  none named, the first platform the thing's note lists. A world must sell only through a platform its client names
  (BitPortal, inside BitPortal), never whichever a maker's note lists first. So a world will take the platform from its
  client, and sell nothing where its client names none. To settle, with the client's half (`menus-are-the-clients`).
- BitLogin's listing check taking a maker's own-kind note, its `have` by that coordinate, and its `listingEventId` check.
- The rest of this plan's order, through the template and the skills.

## Not here

- **The share limits by rail** (four shares and ten sats over Lightning, none in ecash) are a kit change that comes with
  stage 3. Noted, not built.
- **The share for the world a thing was sold in** (`place`) is BitLogin's panel's to say, and BitUnlock's to check. The
  kit sends nothing for it.
  - **Settled with BitUnlock:** the quote carries `placeWorld`, the world's coordinate (`37300:<key>:<d>`). The world
    is paid at the key in it, the key that signs its announcement. `placePubkey` is dropped, and a place doesn't use
    a manifest's `share`, which stays a client's.
  - **Read beforehand:** BitUnlock reads each allowed shop's announcement, one signed event for who it is and its
    `stock` tags, ahead of time, never during a sale.
  - **BitPortal's own worlds** are signed by BitPortal's key, the seller, so a thing sold in one pays no place, and
    that share is the maker's.
  - **Never stops a sale:** a place share that isn't paid falls to the maker.
- **A gift, and a thing given with no price** wait for BitUnlock's ways for them (section 9.9).

## Order, once the shapes are settled

0. The kit's `readReceipt` reads both forms of BitUnlock's receipt, with BitUnlock's own examples as vectors. The
   second form is built and published to read against (BitUnlock main 60b05ed: `schemas/entitlement-v2.schema.json`,
   `test-vectors/entitlement-v2.json`). Its `d` is `bitunlock:entitlement:v2:<fulfillmentId>`, and the holder is
   `holderPubkey`. A platform sale names `makerPubkey` and `platformTerms`, with the maker's own note as its
   coordinate. Nothing issues one yet.
1. The four answers, in the Bag, for items, with `have` and `buy`, against the sandbox. **Built (2026-12-03):** core
   `readThingForSale`, sdk `createSelling` and the Bag; `buy` and `have` take a thing's own coordinate. Tried against
   BitUnlock's sandbox (`trials/selling-sandbox.ts`) and in the Grove (`trials/selling-in-a-world.mjs`). For real,
   BitLogin's listing check must take a maker's own-kind note, and its `have` answer by that coordinate.
2. The same for hats, in "Your look". **Built (2026-12-03):** the Bag's `hats()` with a price and its `buy`; "Your
   look" trying a paid hat on the preview and buying it, then wearing it. Tried in the Grove against BitUnlock's sandbox
   with its Crown (`trials/selling-a-hat.mjs`, the maker its public test key).
3. The receipt beside a held or worn thing, and every kit's check, in the Three.js kit.
4. The same through the engine script, and Godot with it.
5. The template, `make-item --price`, and the skills.

Each with a trial of two visitors and pretend sats: one buys, both see it held, and a third page that claims it without
a receipt is seen holding nothing.
