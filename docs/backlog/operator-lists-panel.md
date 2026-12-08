# The operator's lists from inside the portal, in VR and on a flat screen

- **Asked:** 2026-12-03, by the owner: "as an admin, i should be able to maintain a list that bitfeed looks at for
  allowance. I think bitfeed has these features builtin. Doesent it?" and, to the plan for it, "yeah pleaase".
- **Who:** BitGate (the lists and the panel's design); BitLogin (a narrow grant, and its own confirmation for each
  change); BitPortal (the panel in the shell).
- **State (2026-12-08):** the command half is built: `bitgate lists add|remove|show` keeps the owner's allowed and
  blocked lists of worlds, people, hashtags and words, reading the newest copy first and changing one entry a run.
  The panel inside the portal is designed only (BitGate `docs/operator-lists.md`, "Later"). The orchestrator told
  the owner on 2026-12-03 it "comes later and on your word"; it is on hold for that word, and for BitLogin's narrow
  grant. Written in from BitGate's to-do PR (bitgate 33).

## Wanted

- **The same lists, from inside the portal:** see what a list holds, add or take away one entry, in a headset and
  on a flat screen, without leaving the 3D world.
- **Each change confirmed by BitLogin's own panel,** under a grant that can only change these lists.
- **The command's safety kept:** the newest copy read first, nothing written blind, one entry a change.

## It must not

Let a world, a page or anyone but the lists' own key change a list, or hold the key anywhere but BitLogin.
