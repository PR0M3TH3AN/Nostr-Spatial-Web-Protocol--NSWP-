# Subscriptions that pay by themselves

- **Asked:** 2026-12-21, by the owner, when saying yes to BitUnlock's table for double payments: "Would this help us for
  something like reoccuring subscriptions as well in the future?"
- **Who:** BitLogin (the wallet's standing permission), BitUnlock (terms, the renewal order), then BitRelay as the first shop.
- **State (2026-12-22):** paying by itself is designed in [standing-payments](standing-payments.md), and a trial with
  pretend sats is approved. Nothing is built. This page keeps what exists today and the first step without a standing
  permission.

## What there is

- **Access for a term, renewed by paying again,** is live in BitUnlock. A renewal starts where the running term ends, so
  paying early loses nothing. BitRelay's 30-day plans use it, with a Renew button from 7 days before the end.
- **BitUnlock's way of billing sellers** (a bill, a reminder three days before, a stop after 14 days) is the same shape a
  subscription needs for its reminders and its days of grace.
- **The table for double payments** helps only a little: a renewal paid late or twice is counted once and written down.

## What is missing

- **Paying by itself.** Lightning can't pull a payment. The buyer's wallet has to send it, so BitLogin's wallet needs a
  standing permission: this seller, this product, at most this many sats, this often, until stopped.
- **Something that is awake when it is due.** BitLogin's wallet pays only while a page of it, or its panel, is open and
  unlocked (BitLogin read this in its code on 2026-12-21; not tried). Either the next visit
  pays it, inside the days of grace, or a wallet that is always online does.
- **One place to see and stop them,** in BitLogin, and a line before each payment.

## A first step without a standing permission

A reminder before the end, and one press to renew with BitLogin's wallet. It needs no new consent and works for every wallet.

## The owner's

Whether a wallet may pay a renewal by itself. It is a standing consent to spend (also in `ai-credits-subscription`).
Answered 2026-12-21 for a design and a trial with pretend sats: "yes have bitunlock and bitlogin work together on this
pull-payment option." Real sats are still the owner's to say.
