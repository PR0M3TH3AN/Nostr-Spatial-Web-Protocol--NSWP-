# Clearing BitLogin's data under an open tab signs that tab out, saving sats in hand first

- **Asked:** 2026-12-03, by the owner, after the wallet-door fault was traced: "Yes, sign it out for bitlogin clear
  data", and of sats just received: "Yes, save them first".
- **Who:** the BitLogin session (all of it: BitLogin PR 83).
- **State (2026-12-08):** live on bitlogin.network since 2026-12-04 (BitLogin 83, merged to its main). A follow-up for
  a slow store (BitLogin 113) is on beta and not live.
  Earlier state: built 2026-12-04, its gate and the hosted checks passed. It keeps a saving-only copy of the key for one
  hour in the signed-out tab, so an invoice paid just after the clear is still kept. Asked whether to go live with
  that hour as built, the owner answered on 2026-12-04: "Yes for your recommendations" (the orchestrator's being
  yes). Going live is the merge to BitLogin's main, which deploys bitlogin.network: the orchestrator's, pinned to
  the head checked, once the BitLogin session has said nothing since gives a reason to hold.

## What it does

- When the browser clears BitLogin's site data under an open tab, the tab is signed out at once: nothing uses the
  session, every page it serves is told, and nothing is written back.
- The one exception is money in hand: for an hour a wallet may still save what the page already holds from a mint,
  sealed to the account and sent to its relays, never to this browser. Nothing else is allowed, and after the hour
  not that either; a paid invoice then waits at the mint until they sign in again as the same account.
- The visitor is told in plain words in the panel, the account box and the wallet, and never told sats were saved
  when no relay took them.

## It must not

Take a failed read as "cleared" (the wallet-door fault was the reverse of that), or hand any key from memory once
signed out.
