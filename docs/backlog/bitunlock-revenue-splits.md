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
- **State:** asked. Not briefed.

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
