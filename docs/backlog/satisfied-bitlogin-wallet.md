# Satisfied: pay from the BitLogin wallet, or from another Lightning wallet

- **Asked:** 2026-12-25, by the owner: "Can we port satisfied over to also support bitlogin wallet natively? The NWC is ok but
  since were logging in with bitlogin it would be nice to use that as well. We should have two wallet options.bitlogin and
  NWC. All the bitconect and manual string should be hidden behind the NWC.and for bitlogin we should make that pull payment
  option a real thing." (NWC, Nostr Wallet Connect, lets an app ask a person's own wallet to pay.)
- **Who:** Satisfied, with one new call from BitLogin. BitUnlock has what it needs.
- **State (2026-12-25, evening):** Satisfied has a session of its own. BitLogin's half of paying an order by its number is written
  and read, not live. Three small fixes in Satisfied are written, among them the way back to an open order after a reload; they
  wait for the desktop. The two ways to pay are drawn next. For somebody who chooses the BitLogin wallet, the orders are kept
  with the account.
- **Related:** [standing-payments](standing-payments.md), [as the person uses it](../plans/as-the-person-uses-it.md).

## How it is for the person

1. **Before the first meal nobody is asked how they want to pay.** Without an account the invoice shows, as today.
2. **"How do you want to pay?"** opens from "Wallet" and from "Pay another way", with two choices: **BitLogin wallet** ("Comes
   with your account") and **Another Lightning wallet** (connect one, or pay from any wallet app; no account needed). Bitcoin
   Connect and pasting a connection are inside the second.
3. **Signed in with no wallet chosen:** "Analyze · 100 sats" opens BitLogin's window; one press on Pay.
4. **A wallet connected before** goes on as it is, with its limits.

## The order

1. Things that need no wallet work: an example meal, what it costs before the photo, a way out of the paying page, the photo
   kept on the phone.
2. BitLogin's call to pay an order by its number: the page hands over a number, and BitLogin itself asks BitUnlock what is
   bought, from whom and for how much.
3. The two choices in Satisfied.
4. Payments within a limit the person sets, on top of [standing payments](standing-payments.md): pretend sats first; real sats
   are the owner's yes.
