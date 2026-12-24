# The paid world front room

- **Asked:** 2026-11-21, as the next thing to build for buying
  (`docs/plans/paying-for-things.md`, sections 6.1 and 7.1; decisions 1 to
  5, 33, 34, 39, 40). The owner started its builder from a written brief.
- **Who:** the NSWP builder.
- **State:** live as kit 0.73.0 (deployed 2026-11-21). No world is paid. 
- **Decided 2026-12-08** (the orchestrator's recommendation, on the owner's word below): the first of BitPortal's own things sold is a small paid world of the owner's own, behind this front room. The owner, 2026-12-08: "go with your recommendations on everything so long as they are the best options for the user and developer experience. Leave any that i still need to physically test or something."

The first thing in the kit that asks a visitor to buy: a world says it is
paid and by which listing; a gate the world puts where it likes, with
everything before it free; open only on a receipt the kit believes. No
reference world becomes paid by it. The brief is the plan's own sections;
the builder reports to the orchestrator in stages.

**What was built.** `access` in a world's announcement and manifest
(NSWP-01, "A paid world"); a listing read and checked (NSWP-10, "A
listing"); the gate, the `soft` kind, and its one control (NSWP-10, "The
front room"); the Gallery able to have a gate and having none;
`trials/front-room.mjs`.

**The gate in the engine script and in Godot: built** (branch
`engine-gate`, after kit 0.73.0): `NSWP.gate()` and `Nswp.gate()`, the
example with a gate that is off, and `trials/front-room-godot.mjs`, walked
against the sandbox. A paid world made in another engine has the kit's own
gate, as the owner asked ("consistent for everyone").

**Left out on purpose, each a thing of its own:** the `sealed` gate (what
is behind it encrypted, the key coming with the purchase); a paid item
(`sold-by`, a locked item in the bag, a receipt beside a held item); the
mark on a door's plate and "You have this" (BitPortal's half); the walk
with BitLogin's own screen in place of the trial's stand-in.

**A refusal says why (2026-12-23, for kit 0.178.0).** BitLogin now holds a purchase in VR to the person's own payment limit (1,000 sats
unless they changed it) and says so in words. The gate dropped such words and said to press Buy again, which could never help. It shows
them now (`gate.refusal`), and in a headset a line of more than three rows ends in a **More** that shows it whole. A world that asks for more
than 1,000 sats at its gate should expect that refusal from most people in VR. Quest check 132 looks at **More**.
