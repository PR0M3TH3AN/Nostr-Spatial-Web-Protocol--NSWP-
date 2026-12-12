# Revenue splits through BitUnlock, for paid worlds, items and skins

- **Asked:** 2026-12-03, in the orchestrator's session. The owner: "once we settle on these items in progress. I want
  to go ahead and start tieing revinue splitting into bitunlock for paid worlds, paid items, skins, etc. Bitunlock will
  be a foundational system we use for access control. And then after that i want to also bring in AdZap for in-game
  advertising and supporting adzap as a platform as well."
- **Who:** BitUnlock (selling, splits, receipts), BitLogin (the buy screen, wallets, receipts kept), the kit (what a
  world asks for, a receipt checked, a locked item or skin), BitPortal (doors and the Bag). The orchestrator writes the
  brief.
- **When:** after the work in progress settles (the agents playground's door, the WebAssembly setting's release). Then
  this, then AdZap (`ads-on-billboards`).
- **State (2026-12-08):** building, money not switched on. Decided 2026-12-03 (selling in its final form, below); its
  stages 1 and 2 are being built: BitUnlock's platform listings, shares and ecash steps (BitUnlock 37, 40, 45, 63, 66
  to 69, merged 2026-12-03/04) and the template's selling wired and closed (template 195). Selling is still shut, and
  no real sats are split.
  Earlier state: asked. Not briefed.
- **The owner, the same day, asked whether the lawyer had answered:** "Not yet but do it anyway." Read by the
  orchestrator, and said back to him: build all of it, splits included, tested end to end with test payments in
  BitUnlock's sandbox. Switching shares on so real sats are split stays a step of its own, at his word.
- **And:** "bitunlock has a developer login dashboard where they can go and pay thier fees". From BitUnlock's own
  README and `docs/TENANT_PORTAL_PLAN.md` (read 2026-12-03, BitUnlock main 440fa0e):
  - the seller portal is at `https://bitunlock.network/portal`, with sign-in by BitLogin, NIP-07 or a key held in
    memory;
  - it shows a seller's orders and totals and manages their connections and secrets;
  - fees for small sales accrue per paid order (1%, 10 sats at least) in a ledger, `GET /v1/fee-ledger`, and are
    settled as one batched Lightning invoice the seller pays. An overdue bill stops new quotes only, never a buyer's
    unlock.

  So every maker who sells (a world, an item, a skin) is a BitUnlock seller who signs up and pays fees there. The brief
  must say how a maker gets from the kit to that portal, inside the game where it can be
  (`stay-in-the-3d-world`; the plan's section 11.6, BitUnlock's own pages inside the game).

## What already exists (from `docs/plans/paying-for-things.md`, 2026-11-21)

- The whole design: one loop for everything sold. BitUnlock sells and signs a receipt, BitLogin runs the purchase and
  keeps receipts, and a world only asks and checks (sections 1 to 7). The owner's decisions are its section 13.
- **Shares are built and switched off** in all three (section 8.1, the owner: "build and test adjustable splits and
  leave it disabled for now"). The rule is in the kit (`readShares`, `splitPrice`, kit 0.70.0; `vectors/shares.json`):
  up to four shares in parts of 10000, the client that brought the buyer among them, and BitUnlock's flat fee from the
  seller's part only.
- **The paid front room** is live since kit 0.73.0: a world says it is paid, and a gate opens on a receipt. No world is
  paid yet.

## What "foundational" adds

BitUnlock as the one way access is decided wherever money is involved: a world, an item, a skin (an avatar look or
model), and later the AI subscription (`ai-credits-subscription`). Each paid thing is a BitUnlock listing, and the kit
checks its receipt the same way everywhere, desk, phone, headset and other engines alike (`kit-first-and-the-backlog`).

## Waiting on the owner before shares go on

- **The lawyer's answer** (the plan's decisions 16 and 37). Shares and the client's share wait for it.
- The key BitPortal names for its own share.
- Who may be paid a share: anyone who registers, or only those approved (recommended: approved, to begin).
- Which of BitPortal's own things is sold first, and who the first three to five makers are (decisions 18, 38, 42).

## Not built yet, for the brief

- A paid item (`sold-by`, a locked item in the Bag, a receipt beside a held item), and an item for a time.
- A paid skin: a look or model sold, worn only on a receipt, under the same rule as a paid item.
- The `sealed` gate (what is behind it encrypted, the key coming with the purchase).
- The mark on a paid door's plate and "You have this" in BitPortal.

## 2026-12-03: should makers deal only with BitPortal? (the owner)

- **The owner:** "bitunlock requires a fee i believe. And its not the same as a bitportal platform split". Then: "do you
  think there is a better structure? Where the worlds deal only with bitportal and not with bitunlock? And the playform
  bitportal pays the fees?"
- **What the code says today** (BitUnlock main 440fa0e, read 2026-12-03; nothing here is deployed):
  - A world never talks to BitUnlock while running: BitLogin's panel does. A maker meets BitUnlock only to become a
    seller (invited, a wallet connected, terms, the portal) and for the fee.
  - BitUnlock collects its fee two ways (`src/protocol/fees.ts`). In `direct-split` the fee is its own payment leg at
    the sale, and nobody is billed. In `single-recipient` the whole price goes to the seller and the fee accrues to
    their ledger, paid at the portal. Only the second makes a bill.
  - Being paid is already not being a seller: `POST /v1/payees`, a key's own signature naming one lightning address
    (behind `LISTING_SHARES`, off).
  - BitGate already answers may-sell, may-be-paid and may-sell-listing beside BitUnlock's own (`BITGATE_SHADOW`, off).
  - `WORLD_LISTING_RULES` refuses a world listing under 500 sats.
- **The orchestrator's answer: yes, BitPortal as the one seller account and makers as payees**, on these conditions:
  1. The maker's own signed event (the item, the world's announcement) says the price and where they are paid.
     BitPortal's listing must match it, and the buy screen checks both, so a maker needn't trust BitPortal on the terms.
  2. Money never pools: the buyer's wallet pays the maker, BitPortal and BitUnlock's fee leg directly, at the sale.
  3. One rate for a maker. BitUnlock's fee comes out of BitPortal's part.
  4. Who may sell is the operator's BitGate lists.
  5. Selling straight through BitUnlock stays possible, and "platform account" is a role any client can take.
- **How a listing gets registered without a BitPortal server or a hot key:** BitUnlock learns a platform account. The
  maker signs the request with their own key; BitUnlock takes it under BitPortal's account where the maker is on the
  operator's list and the terms match BitPortal's published rate. Until that is built, the orchestrator signs each by
  hand, which fits "by invitation" (the plan's decision 12).
- **What it changes from the plan:**
  - BitPortal is paid on every sale of a thing it lists, not only when it brought the buyer. Decision 6 had the
    client's share as the seller's choice, 5% suggested.
  - BitPortal becomes the seller of record without ever holding the maker's money, so it can't give a refund itself
    (decision 13).
  - The first is the owner's to confirm. The second goes to the lawyer with decisions 16 and 37.
- **State:** put to the owner.

## 2026-12-03: the final form (the owner)

- **The owner:** "so what is your recommendataion for the best possible user experience? Not just what is easy to do
  first. Lets build what its final form should look like."
- **The orchestrator's answer** is `docs/plans/selling-in-its-final-form.md`: the experience for the visitor who buys
  and the maker who sells, BitPortal as the seller account with makers as payees, one rule for access (BitUnlock says
  yes, BitGate says no), what has to be true underneath, what it gives up, and the four decisions of
  `paying-for-things.md` it changes.
- **The owner, of having it checked:** "Yes, check it". BitUnlock's session (its section 9) and BitLogin's (section 10)
  each read it against their code the same day and corrected it; the body is changed where it was wrong, and section 11
  is the road from what exists to the end.
- **State:** corrected, and back with the owner. Its section 8 has nine things for him to decide. Nothing is briefed.
- **The owner, having read the corrections (2026-12-03):** "If we can make ecash payments the default then we won't
  need to fiddle with lightning and the entire thing can be more seamless and Nostr based. With bitlogin and Nostr
  nip-60." The orchestrator's answer is the plan's section 12: yes, ecash inside and Lightning only where sats come in,
  cross mints and go out. It takes the stage of real sats over Lightning out of the road. What it costs is said there.
- **The owner, on how people come to share a mint (2026-12-03):** "Yes for the bitportals own payments it should name
  its mint. I'd recommend minibits". The plan's section 12.3, with what that mint says of itself that day.
- **The owner, to the plan's section 8 (2026-12-03):** "I accept your recommendations". The plan's section 13 says each
  as decided.
- **State:** decided. The road's stages 1 (measure) and 2 (the shape, with pretend sats) are briefed to BitLogin's,
  BitUnlock's and the kit's sessions. Nothing is built, and nothing with real money is switched on.


## An outside review of the creator economy (Astra 6.3, 2026-12-11)

- **Shared by the owner** with no ask of his own beyond the review. Read-only on its side: it ran the three split
  calculations locally, nothing real.
- **Agrees with the decided model:** BitPortal the seller, BitUnlock orders, splits and receipts, BitLogin approval
  and receipts, NSWP how worlds read them. Its 1,000-sat worked case through the shop: creator 820, shop's world 100,
  BitPortal 70, BitUnlock 10 (920 to the creator when sold directly).
- **A real gap, checked by the orchestrator the same night:** BitLogin's copy of the split
  (`packages/widget/src/pay/shares.ts`, last changed 2026-11-21, on beta) has no shop share, where BitUnlock's and
  NSWP's (both 2026-12-03) do; the review also found it places a rounding remainder differently on a 999-sat case
  (not yet reproduced here). BitLogin's purchase reader (`pay/listing.ts`) reads only kind 30078 listings, where the
  final form lets an item's or a world's own signed announcement be its listing. **One split, one vector set, in all
  three** before any real money: briefed to BitLogin after `remembered`, using NSWP's vectors as the reference
  (`vectors-come-from-the-generator`).
- **Its order, which the orchestrator takes as the plan:** 1 the three agree (split and listing); 2 one whole paid
  world in sandbox; 3 one paid item carried across three worlds; 4 a shop selling another maker's item, with its
  commission; 5 an NSWP billboard showing an AdZap campaign; 6 a billboard for another BitPortal world or item; 7 real
  money, only after payment tests, a legal review and the owner's word. "Resist adding more ways to earn until those
  work beautifully."
- **Also noted:** today's paid-world gate is soft (a world's public files can still be fetched); for costly worlds,
  content handed out on a receipt or a server that admits players. Later, not now.
- All of it sits behind the owner's 2026-12-11 word: sign-in and the HUD solid first, then `close-the-loop`.
