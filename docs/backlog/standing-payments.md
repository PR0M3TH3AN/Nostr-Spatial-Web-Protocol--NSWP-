# Standing payments: a subscription that renews from the BitLogin wallet

- **Asked:** 2026-12-21, by the owner: "one thing that i have always wanted and i had hopped that NWC would do for me but i feel
  its unreliable. That is pull payments. Like a credit card. Withing limits and needs approvals. But is this something that
  we could enable in our bitlogin wallet?" (NWC, Nostr Wallet Connect, lets an app ask a person's own wallet to pay.)
- **Who:** BitUnlock (when a renewal is due) and BitLogin (the wallet, which decides and pays), together.
- **State (2026-12-24):** in the plan. The owner, today: "I also want to add pull payments as a feature of bitunlock with
  bitlogin wallet to the plan." The trial with pretend sats is being built: BitUnlock starts with the messages between the
  two halves, BitLogin joins after its Wallet view. The seller's settings exist, switched off and only in the test area.
  Real sats, new tables in the live database, a share on renewals and other sellers are each a yes of their own.
- **2026-12-25:** the owner asked for it in Satisfied too: "for bitlogin we should make that pull payment option a real thing."
  See [satisfied-bitlogin-wallet](satisfied-bitlogin-wallet.md). Its first use is there, where the person has just pressed the
  button; renewals follow.
- **Builds on:** [recurring-subscriptions](recurring-subscriptions.md), which holds what exists today.

## The owner's rules

- "we still would not be holding any sats, just triggering them to move according to preset rules of the sub which a user could
  see and pause or cancel within their bitlogin wallet".
- "this should be as easy as a toggle on the checkout screen for items that have a reoccurring purchase option."
- Setting sats aside in advance is a choice, not the normal way: "i dont like the lockup for a sub. It should be an option but
  it should also be able to try a payment that fails if there are not enough sats".

## How it works

- **One switch on the ordinary checkout,** "Renew every 30 days", shown only where the seller offers it, and off at first. The
  press that pays the first time also approves the renewals. In VR the question comes once, the next time BitLogin or
  BitPortal is open.
- **When a renewal is due,** BitUnlock says so. BitLogin checks it against the rules the buyer signed (this seller, this price,
  this often) and pays from the buyer's balance. A higher price needs a new yes. Each period is paid
  once at most, also with two devices open.
- **Not enough sats:** nothing is taken or owed. It is tried again until the grace period ends, then the subscription pauses.
- **The limit to say plainly:** BitLogin can pay only while it, or its panel, is open and unlocked. So the words never say
  "automatic", but "paid when you next open BitLogin or BitPortal". The first trial is for stores with one invoice a sale.

## The seller's grace period

- **Asked:** "for pull payments, can we have a configurable grace period for the seller to set?" Yes, in the first version.
- "Keep access while a renewal is late": 3, 7, 10 or 14 days, 10 at first, and at most half the product's days. A product
  of fewer than 6 days can't renew.
- The buyer sees it before turning renewals on; a seller's change counts for new renewals only. Access stays during it, and
  the new period counts from the end of the old one.

## Reminders

- **Asked:** "and can we trigger nostr DMs as well for reminders? This would be a nice feature as well". And: "When and what
  this reminder says should be configruable by the seller". Yes, after the first trial works without them.
- Up to four for each renewal, each with its own day and text. Two at first: the first day it is late, and the day before
  access ends. Sent as private messages at 15:00 UTC, never twice.
- The first and last lines are BitUnlock's own. The last says that it never asks for a payment in a message, and how to turn
  reminders off. The buyer's "off" always wins.
- **Open, for the owner:** any link in a reminder, or only the link to the product? The recommendation is the second.

## Sending back a BitUnlock fee that was paid twice

- The owner sends it back by hand from their own wallet when a buyer asks: "Yes, I will". "Ask for it back" is live since 22
  December, with its one table in the live database (`fee_returns`: "Yes, add it"). No fee has been paid twice so far.
- Asked since: "can we automate the payment as an option if the payment is confirmed to have been paid twice?" and "kinda like
  how we do pull payments". First a single press, "Send back", from the owner's own BitLogin wallet. By a rule only if it
  becomes a chore: off unless switched on, the exact extra amount, once for each payment, with a low limit a day. Pretend
  sats first. BitUnlock holds no sats and no key to the wallet.

## Done looks like

In the trial, a buyer turns renewals on with one switch, sees the next date in the wallet, and can pause or cancel there. Paying
late, too few sats and two devices at once each end as this page says, with nothing paid twice.
