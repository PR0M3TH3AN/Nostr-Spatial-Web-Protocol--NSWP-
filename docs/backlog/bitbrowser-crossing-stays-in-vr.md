# BitBrowser keeps the visitor in VR from one site to the next

- **Asked:** 2026-12-15, by the owner on his Quest: "moving from site to site kicks me out of VR and i see the white
  screens then it pulls me back in by its self. This is very jaring".
- **Who:** BitBrowser (the browser). The kit's own crossing (the chamber and its card) stays as it is; this is what
  happens between the old page's session ending and the new page's starting.
- **Seen:** Cyberspace → COMBATRIG (2026-12-15 01:21:52, build 2026-12-18t): a top-level navigation ends the page's
  WebXR session, BitBrowser shows its 2D windows (white until the next page paints), then the next page enters VR by
  itself.
- **The orchestrator's design (briefed 2026-12-15):**
  1. When a page with an immersive session navigates, BitBrowser stays in the headset in a quiet space of its own
     (dark, the grid floor, "Going to <place>…" with the destination's title as soon as it is known, a progress line).
     No 2D window, no white.
  2. When the new page asks for VR within about 15 s, it goes straight in, with no 2D frame at all.
  3. If it doesn't ask, or fails to load, BitBrowser fades to its window with the page shown, and logs it.
  4. Menu or Back there returns to the page before.
  5. A window whose page hasn't painted yet is dark, never white.
  6. The log records each crossing and how long until back in VR.
- **Done looks like:** on the owner's Quest, Cyberspace → COMBATRIG and back without seeing a 2D window or a white
  frame.
- **State:** asked and briefed (2026-12-15), after BitBrowser's window-focus fix (wolvic 0050's follow-up).
