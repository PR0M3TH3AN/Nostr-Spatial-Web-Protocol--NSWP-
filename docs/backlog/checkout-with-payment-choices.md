# One checkout page with payment choices, kept on the buying site

- **Asked:** 2026-12-17, by the owner, after Buy Plus on relay.bitblocks.network/account broke at BitLogin's "open
  my wallet": "can we have the option to generate an invoice and pay with any bitcoin lightning wallet? And if they
  want to use the Bitlogin wallet that should also be a payment option. Like a checkout page with payment option
  buttons. And it would be nice if we could use a frame for the bitlogin window and keep it all in the bitrelay
  site. Not sure why we need a bitlogin popout anyway"
- **Who:** BitLogin (its buy screen and wallet, shown in a frame), BitUnlock (the quote and its invoices), BitRelay
  (its checkout page first), then every site that sells through BitUnlock. The orchestrator orders the work.
- **State (2026-12-17):** the "open my wallet" fault goes to BitLogin first; plans asked of BitLogin, BitUnlock and
  BitRelay.

## Wanted

- **A checkout page** with payment buttons:
  - **Any Lightning wallet:** show the invoice (QR and copy) to pay from any wallet; the purchase finishes when
    it is paid.
  - **BitLogin wallet:** pay from the BitLogin wallet, as today.
- **No pop-up window:** BitLogin's part shows in a frame inside the buying site (BitRelay first), as its panel does
  in worlds.
- One way for every BitUnlock seller, so BitRelay's page is the first user of a shared checkout, not a one-off.

## Decided (2026-12-17)

The owner said yes to both ("yes please", "yes for both"); he wants it "kinda like the Stripe checkout sceen":
- **Framed:** relay.bitblocks.network may show BitLogin's buy panel in a frame, named per site. Its cost was stated
  (the same press-covering risk as worlds, guarded by the press delay, the total shown and the spend limit).
- **One invoice:** his BitRelay plans use BitUnlock's single-recipient mode; BitUnlock's fee is billed to him after.
- **Build:** BitLogin fixes "Open my wallet" (it ended the purchase) and adds a panel buy mode; BitUnlock builds an
  in-page checkout widget (item, total, "Pay with BitLogin wallet", "Pay with any Lightning wallet" with QR); BitRelay
  swaps its Buy buttons for it. No guest checkout for now.

## Asked again, for every sale and every site (2026-12-21)

After buying with real sats in both ways, the owner: "So bitlogin wallet lets up do both pay both invoices? Is there a way
to make it one invoice. Oh and rather than doing a pop-up window, can we do a modal with a frame to bitlogin on all our
sites? That would be a better user experience i think"

- **One invoice.** BitLogin's wallet already pays both parts at one press. Any other wallet scans two codes. BitUnlock has
  had the one-code way since 2026-07-30 (its `docs/FEE_ACCRUAL_PLAN.md`): the seller gets the whole price, and BitUnlock
  bills its fee afterwards. **The owner's answer, the same evening: "Yes, start with mine".** It covers
  the owner's own seller accounts, no other seller. BitUnlock looked the same evening: the owner's
  real products already sell with one invoice, so nothing had to be switched. A limit on unpaid fees and a switch per store
  come before any other seller. **Both are live since 2026-12-22** (the owner, on the database columns they needed: "Yes,
  add them"). No store has been switched over. BitUnlock's bills to sellers now start at 100 sats ("yes go with your
  recommendations").
- **BitLogin as a panel on all our own sites.** BitPortal has it, and BitRelay for buying and Drive. BitLogin was asked for
  a plan. The condition that matters most: someone already signed in at bitlogin.network must not have to sign in again
  because it is a panel (Brave and Safari keep a framed page's storage apart). Where a browser can't do that, it keeps the
  window. Strangers' sites keep the window too.
- **Found on the way:** a buyer who paid only the first part and comes back on another device could be asked for it again on
  bitroad.network. BitRoad is fixing that first.
