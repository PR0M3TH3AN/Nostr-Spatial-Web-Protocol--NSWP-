# Paid, and told "nothing was charged"

- **Asked:** 2026-12-21, by the orchestrator, from BitPulse's reading of the code: it blocks opening sales, so it goes
  into kit 0.173.0.
- **Who:** NSWP builder (kit). BitLogin for its half, below.
- **State:** building (2026-12-21), on branch buying-says-what-happened.

## What was wrong

BitLogin's signer answers `unconfirmed` when money went and no receipt can be given yet. The kit didn't know the word, so
the purchase timed out, and `selling.ts` said "Not bought: nothing was charged" for every answer that wasn't a receipt: a
fault, a question that ran out, and a purchase paid in part too. Nobody met it: `SELLING_OPEN` is false.

## Done looks like

1. The kit reads `unconfirmed`, and it reaches `buy()` as its own answer (`signer.buyAnswer`).
2. Paid with no receipt: "Paid, but the receipt isn't here yet. Don't pay again", and the kit looks for it by itself.
3. "Nothing was charged" only for a certain no, given before any payment, and only of that one press ("just now", 2026-12-24):
   part may have been paid on an earlier visit, which the page isn't told.
4. BitLogin's own words are shown where it gives any.
5. No words promise that pressing Buy again charges nothing more until that is so in every case.

## BitLogin's half (asked 2026-12-21)

- Looking up the kept order before a second Buy must not take a failed lookup for "no such order".
- A no from the person marked as one (`why: "declined"`), so it isn't mistaken for a question that ran out.
- `unconfirmed` from the VR way too, where a purchase was paid in part.
- After `unconfirmed`, `have` learns of the receipt only when BitLogin's own page is next shown, so the kit's looking
  finds it only then. A signer that asked the service itself would find it sooner.
