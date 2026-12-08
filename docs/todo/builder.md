# The NSWP builder's own to-do list

What the NSWP builder (the kit, core, the `nswp` tool, the protocol and their docs) owes that isn't an owner ask
already written in `docs/backlog`, or that is the builder's own next step on one. The owner's backlog page reads this
file. Each item says where its fuller story is. Since rule 16 and "no stacked PRs with the orchestrator", each one is
its own PR from main, sent one at a time.

## The Cathedral's memory, after NSWP 1327

1327 (the Choir's audio memory) is merged, and so are worlds found only through doors (NSWP 1339) and the
`AbortSignal` for `makeSingerParts` (NSWP 1342). These follow from main one at a time, in this order.

- [ ] **On hold: the template's choir section hands the choir itself.** The template README's choir section (about
  line 643) teaches `makeSingerParts(…, onPart)` with the samples callback, which still decodes each part whole.
  It should hand the choir, or `{ usePart }`, as the taker, say in a line why (parts held as they came, a few seconds
  decoded at a time), and point to `docs/controls-kit.md`; `template:parity` checked too. A template PR from a
  scratch clone. Waits for the kit release carrying 1327 to reach the template; once a release carries `perform`
  too, the same section gets a line on changing works with it. (The orchestrator, 2026-12-08.)
- [ ] **The choir's part B, `perform()` and what a hidden choir costs.** Built on branch `choir-perform`:
  `choir.perform(work)` changes works in place, and a hidden choir is posed by nothing and walked by nothing.
  `rest()` for a choir seen but idle was measured and left out: freezing it would stop its waiting life, and the
  kit's Docent limits already work out less of the far ones. With the orchestrator for a merge.
  (`docs/backlog/performance-whole-stack.md`; protocol/18-performances.md)

## On hold: behind a kit release

- [ ] **On hold: the template's README and RULES.md for `"discovery"`.** A `discovery` row in RULES.md's table of
  `world` fields and a bullet in the README's "Say who it is for" section, each with the line that it is the
  maker's wish, not secrecy; and a line by `ctx.useHall` that a scene's hall fed from a search, feed or another
  key's list passes `through` (the template's own page builds no such hall). The text is drafted in the
  orchestrator's notes folder (`worlds-found-through-doors-template-text.md`). Waits for a kit release carrying NSWP
  1339 to reach the template: before that, its `world.json` would take a field that does nothing.

## To do

- [ ] **`hall.withdraw(door)` in the kit's hall of doors.** BitPortal's Cyberspace feed now holds still and hides a
  door taken away late (a block that arrives after it stood), but the kit's own menu list of a hall's doors
  (`followHall`, `addDoorControls`) still names it, with travel refused. The hall can't take one door away from
  outside (its `takeAway` is internal). `hall.withdraw(door)` would take it away, leave its gap, and drop it from
  `followHall`'s list. (BitPortal's feed-stays PR, `trials/feed-stays.mjs`;
  `docs/backlog/cyberspace.md`, "the feed holds still".)

## Seen, not asked for

- [ ] **The choir's window player in WebKit's live audio.** 1327 measured joins in Chrome, Firefox and WebKit only
  through offline renders, where WebKit now and then drops a 128-sample block (the join trial renders again and says
  so). WebKit's live `AudioContext` isn't measured at all, so whether a Safari or Vision Pro visitor hears a join
  there is not known. Worth a look if Apple headsets matter. (`trials/choir-window-joins.mjs`; 1327's body.)
