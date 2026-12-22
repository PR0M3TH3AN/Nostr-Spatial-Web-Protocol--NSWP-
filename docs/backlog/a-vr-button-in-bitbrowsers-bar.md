# A VR button in BitBrowser's own bar

- **Asked:** 2026-12-21, in the evening, by the owner, at the Quest 3S: "when i click "VR" on the bitportal menu it just
  stays in the screen and attaches my controller to the view. It never make the game immursive VR. [...] We need a "VR"
  immursive mode button on bitbrowsers UI as well. The tool bar maybe? Or up at the top of the browser tab?"
- **Who:** the BitBrowser session for the button; the NSWP builder for the fault, in the kit.
- **State (2026-12-22):** the fault is fixed on both sides (below). The button is asked, not built.

## The fault that led to it

- In the Quest's own browser it worked: "it works correctly on the quest browaer".
- With the menu left open, VR started in BitBrowser too: "ok i tried again and now im in VR". So what failed was a press on
  the bar while the menu was closed.
- **Why:** BitBrowser calls its pointer a mouse, so the kit took it for a desk. A press on the world then took the mouse,
  and the view followed the hand. The bar could also go away while the press was on its way to it.
- **BitBrowser's fix** went out on the update feed as the build 2026-12-21-vrstart. The owner, after trying it: "yes it did
  start in vr now and i went ahead and did another perf test".
- **The kit's fix** is in kit 0.173.0, for every headset browser. It hasn't been tried on a Quest. Forge gets it with its
  next deploy ([Quest check 118](../owner-quest-checks.md)).
- **Next in the kit (0.173.1):** the bar stays longer only where VR can really be pressed.

## The button

- In BitBrowser's own address bar, so it is in the same place on every site and never depends on a world's own bar.
- Lit when the page offers VR, and quiet otherwise. For that a page has to tell the browser that it offers VR
  (`navigator.xr.offerSession`), which BitBrowser's engine doesn't have yet.
- One press starts VR, with the menu open or closed. If VR doesn't start, BitBrowser says so.

## Done looks like

- On the owner's Quest, one press on the button takes any world of ours into VR, and another site that offers VR too.
- On a page without VR the button can't be mistaken for one that works.
- The bar inside a world still works as well.
