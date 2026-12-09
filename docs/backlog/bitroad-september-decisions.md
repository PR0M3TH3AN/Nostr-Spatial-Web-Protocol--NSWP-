# BitRoad and BitUnlock: the owner's September decisions on the first paid release

- **Asked:** around 2026-09-22, by the owner, in the BitRoad session of the time. Recorded only in BitRoad's uncommitted
  September TODO (now kept on BitRoad's private branch `backup/september-work-2026-12-08`, e0affc5). Written in here on
  2026-12-08 on his word ("yes to all your recommendations"). His decisions, as that TODO records them:
  1. "Owner approved original-buyer confirmation of receipt." (and "Owner subsequently approved buyer confirmation;")
  2. "Owner requested an unattended isolated test runner and approved use of the exposed disposable test credentials."
  3. "Alpha fee-wallet decision. Owner approved the existing `bitunlock@blink.sv` fee receiver for tests; no new
     wallet or Nostr identity required."
  4. "Provision the approved 1,000-sat total fee-inclusive allowance across all runs" (the line doesn't say who
     approved it).
  5. "Resolve initial release design choices (owner accepted recommendations, 2026-09-22). Use supervised
     human-handled whole-order refunds; defer automated cancellation. … Keep uncertain inventory quarantined and
     monitors off pending qualification. Supervised pilot first, then gradual rollout; unattended customer readiness
     remains the goal."
  6. "Owner accepted human-handled whole-order refunds for the supervised first release."
- **Who:** BitRoad (the client); BitUnlock (refunds, inventory and reconciliation: its branch
  `qa/staging-release-20260923`, migrations 0034 to 0046, on staging only, never on main or live).
- **State (2026-12-08):** recorded, not built on main. Live BitUnlock (9f7879e) has none of the refund routes the
  September client calls. What comes across waits on BitUnlock's page of those migrations, which goes to the owner
  with the 2026-12-11 export question. BitRoad's own recommendations for the September work, decided 2026-12-08 under
  the owner's word to take recommendations: vault recovery finished first (client only; it fixes a two-device race
  that loses purchases); three standalone safety pieces ported (delivery addresses, claim safety, starting when
  storage is refused); the real-sats scripts and the four docs kept as reference; no hosted CI workflow (the owner
  pays for no hosted checks; conformance runs locally). Every BitRoad merge stays his word.

## Still his

- **Two test wallets** whose connection strings were marked "exposed" in September held about 6,000 and 2,500 sats
  then. His answer, 2026-12-09: "Ok those wallet strings are fine." Nothing to do; not raised again.
- **An unattended real-sats test purchase,** if he still wants it, is finished from the reference scripts once
  BitUnlock's refunds are on main.
