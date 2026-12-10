# A hand stuck pointing while holding the dart blaster

- **Asked:** 2026-12-09, by the owner in his Quest 3S, word for word: "in the agent playground there's something strange
  going on with the hands there as i clicked some button i think it was turning the my gone and then the finger and
  went into pointing mode and wouldn't exit out of pointing mode to go back to holding the dart gun". His picture: the
  dart blaster held, the right hand in a pointing pose.
- **Who:** the NSWP-Agents session reproduces it in the playground and says whose it is (the playground's hand code or
  the kit's hand pose); the NSWP builder fixes it if it is the kit's.
- **State:** briefed (2026-12-09).

## Must

- Pressing a button (a menu row, the microphone) with a held item may show the pointing hand while pressing, and the
  hand goes back to holding the item afterwards, every time.
- A trial in the made-up headset: hold the blaster, press each HUD button the owner could have pressed, and check the
  hand's pose after each.

## Found so far

- 2026-12-10, the NSWP-Agents session: a kit fault in `packages/sdk/src/presence.ts`. `placeOwn` and `releaseOwn` let the
  hand go (`letGoOwn`, which forgets the palm) before taking the world's own thing out of it (`outOfHand`, which
  asks for that palm). So a thing in the Quest hand's own palm was never taken out: while the session was blurred,
  the blaster stayed in the right palm, drawn 20 m off. Fixed in the hold-order PR (the thing out first, then the
  hand let go), with `packages/sdk/test/hold-own-palm.test.ts` and a blur, restore and let-go step in
  `trials/hold-own.mjs`. It is likely a part of the owner's report, not yet shown to be all of it: the button-press
  trial above is still to do.
