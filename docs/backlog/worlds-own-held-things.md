# A world's own held thing behaves like a Bag item: the swap, the hand word, the tag and B to Reload

- **Asked:** 2026-12-09, by the orchestrator, from the agents session (nswp-agents D269), on kit 0.141.0: the Agent
  Playground's own blasters, held through `holdInHand`, get neither the hand swap nor the "B Reload" tag. "A world's
  own held thing should behave exactly like a Bag item: the free hand's grip takes it, others see the hand, and the tag
  shows. Ideally holdInHand (or one helper beside it) gives all three, with the template plumbing re-recorded." Then,
  the same day: the template's `holding()` gives B to Reload only while the kit holds a Bag item with a second press,
  so a world's own blaster leaves B opening the menu. "The scene needs to tell the plumbing 'this hand holds a thing
  with a second press' (e.g. `ctx.hold({ side, second: true })` or holdInHand registering it). Then holding() gives
  that hand's B to Reload and the menu to the free hand, exactly as for a Bag item, with the swap, the tag and the hand
  word. One SceneContext addition, plumbing re-recorded." It is what the owner will hold in the playground.
- **Who:** the NSWP builder (the kit, then the template's plumbing once a release carries it); the agents session (the
  playground uses it).
- **State (2026-12-09):** `building`. The kit's half is its own PR: `presence.holdOwn(thing, how, does)` gives 1 to
  5 in the kit's worlds, `createHeldTag` is exported, and our worlds' page gives B to `heldDoes`/`pressSecond`
  (`hold-own.test.ts`, `trials/hold-own.mjs`). The template's half (a `SceneContext` addition such as
  `ctx.hold(thing, how, does)` over `holdOwn`, with `holding()` asking `heldDoes`, the plumbing re-recorded) is a
  template PR once a kit release carries it.
- **Builds on:** `hands-everywhere-and-hand-swap` (the swap, the hand word, the tag; NSWP 1362, 1364, 1369, 1375),
  `intent-in-every-mode` (B or Y on the holding hand reloads).

## What is wanted

1. **One way for a world to say what it holds.** `holdInHand` (or one helper beside it) tells the kit's presence that
   a hand holds the world's own thing, and what it does (a first press, a second press, their words). A scene in the
   template says it through one `SceneContext` addition.
2. **The free hand takes it** by its grip, or with bare hands its pinch, within `SWAP_REACH`, as for a Bag item; at a
   desk and on a phone, "Swap hands" in the Bag tab.
3. **Others see the hand** (`hand:left` / `hand:right`, NSWP-06), as for a Bag item.
4. **The tag shows** over the holding hand ("Trigger Fire", "B Reload", Y on the left); `createHeldTag` is exported
   from `nswp-sdk/three` for a world that draws its own.
5. **B or Y on the holding hand is the second press**, and the menu is the free hand's, in our worlds' page and in the
   template's `holding()`, exactly as for a Bag item.
6. The template's plumbing re-recorded in its PR; the kit docs, the template's README and the skill say it.

## Done looks like

Unit tests of the registering and of B going to the second press; a made-up-headset trial with a world's own blaster
held by the helper: the free hand's grip takes it, the tag follows, B reloads and the free hand's B opens the menu;
then the playground uses it.
