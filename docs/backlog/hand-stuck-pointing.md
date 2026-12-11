# A hand stuck pointing while holding the dart blaster

- **Asked:** 2026-12-09, by the owner in his Quest 3S, word for word: "in the agent playground there's something strange
  going on with the hands there as i clicked some button i think it was turning the my gone and then the finger and
  went into pointing mode and wouldn't exit out of pointing mode to go back to holding the dart gun". His picture: the
  dart blaster held, the right hand in a pointing pose.
- **Who:** the NSWP-Agents session reproduces it in the playground and says whose it is (the playground's hand code or
  the kit's hand pose); the NSWP builder fixes it if it is the kit's.
- **State:** building (2026-12-11). The trial (`trials/press-pose.mjs`) doesn't reproduce the fault in a made-up
  headset. On the orchestrator's word the kit now recovers from it whatever the cause: a held hand found open while it
  still holds the thing closes round it again the next frame. Then the owner's Quest 3S check, below.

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
- 2026-12-11, the NSWP builder: the button-press trial, `trials/press-pose.mjs`. The dart blaster in the right
  hand, in the Grove, in a made-up Quest 3. Every tab, the Sound tab's Effects row (twice) and each bar key that stays
  in VR (Mic, Fire, Reload) are pressed with a controller's trigger, first with the free left hand, then with the
  right that holds it: 42 presses. Then a Quest's own prompt over the session (blurred, controllers taken), given
  back, and given back the left first. After every one, the right hand was closed round the blaster by its grip
  (`trigger`) and its controller wasn't drawn: 10 of 10 checks. A copy of the trial that forced the hand open after
  the Mic press failed both press checks, so the checks see an open hand. That copy also showed the hand stays open
  for every press after. The kit poses the hand only when it first takes the thing (`holdInOwnHand`,
  `if (!ownHeld)`), so anything that opens the held hand while the thing stays in its palm would never be undone.
  Nothing the trial does opens it.
- 2026-12-11, the NSWP builder, on the orchestrator's word: the kit recovers. While a Bag item or a world's own thing
  is in a hand's palm, `holdInOwnHand` (presence.ts) asks the held hand each frame whether it is closed
  (`HeldModel.closed`, no copy), and closes it round the thing again if not. `hold-own-palm.test.ts` opens the hand
  mid-hold and sees it closed the next frame by the same grip, and not posed again while closed (red without the
  change). `trials/press-pose.mjs` does the same in the made-up headset.
- Not covered by a made-up headset: what a real Quest's microphone prompt does to the session and its input
  sources, beyond a blur with the controllers taken. The owner's check: in the agents playground, hold the dart
  blaster in the right hand, open the menu and press Mic (the first time on that site, so the Quest asks), then a
  tab or two with each hand. The right hand should go back to holding the blaster each time, never stay open and
  pointing.
