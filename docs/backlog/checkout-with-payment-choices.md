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
