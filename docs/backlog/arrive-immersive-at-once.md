# A world asks for the carried headset session at once (arriveImmersive)

- **Asked:** 2026-12-15, from the owner's Quest: "moving from site to site kicks me out of VR and i see the white
  screens then it pulls me back in by its self. This is very jaring". The orchestrator made the kit's part a kit item
  the same day.
- **Who:** the kit. BitBrowser's part, a quiet space of its own while the next page loads and a longer hold, is
  [bitbrowser-crossing-stays-in-vr](bitbrowser-crossing-stays-in-vr.md). Each world's own part is calling it: COMBATRIG's
  is the Worlds session's (perf-2040), after the next kit release.
- **What was wrong:**
  - BitBrowser carries a headset session across a crossing (`sessiongranted`). It holds the visitor in the headset only
    about 3 s for the new page to ask (being raised to 15 s on BitBrowser's side).
  - In kit 0.158.0 a page's only arrival `requestSession` is in `addViewControls`, set up after a world's scene is
    built: COMBATRIG asked at 4.3 s. The listener the kit installs at import only counted the grant. Every heavy world
    had this cliff.
- **What the kit does now:**
  - `arriveImmersive()` (`nswp-sdk/arrive`, light: no three.js; also from `nswp-sdk/three`) is called first thing at
    boot. On the first grant it asks for `immersive-vr` at once and holds the session.
  - Held, the session shows the kit's quiet room: dark, a card ahead at eye height, "Arriving at <world>" in the world's
    accent, and a line that moves under it.
  - `addViewControls` takes the held session over (`takeArrival()`, then `renderer.xr.setSession`), turned to face the
    room as a carried session is. It never asks twice.
  - A grant later on the page (a sign-in window closed) is the world's own way in, as before. With no grant, nothing
    changes.
  - A page with its own way into VR (BitPortal's way home) calls `takeArrival()` itself.
- **Early grants and the arrival alone (0.159.1):** Worlds' perf-2040 probe of live COMBATRIG (kit 0.158.0) found:
  - A grant given before the kit's module loads (at the page's start, at DOMContentLoaded, or at 490 ms on a cold
    load) is lost for good: the page never asks.
  - BitBrowser grants the arriving page's first ask with no press, so an immersive `#nswp` arrival alone is reason
    enough to ask.

  Now `arriveImmersive` also asks at once on an arrival that says `immersive`. If refused, it asks again at a grant.
  An early listener (a one-line script first in the page's head, in docs/controls-kit.md) counts a grant heard before
  any module, and the kit takes that as heard. `trials/arrive-early.mjs` measures both, before and after.
- **Controllers in a held session (0.159.2):** Worlds found in COMBATRIG's trial that a carried arrival couldn't press
  anything. three r180 and later connect controllers only on an `inputsourceschange` after `setSession`, and the
  held session had sent it already. Our Grove on 0.159.1 had the same fault: a trigger press reached nothing.
  `addViewControls` now says the session's sources once right after `setSession` (`sayInputSources`, exported for a
  world that calls `takeArrival()` itself), and `trials/arrive-immersive.mjs` presses the trigger after arriving.
- **Only the unheard sources (after 0.159.2):** BitPortal's arrive-in-vr also found the wrist menu, and so Leave VR,
  out of reach on 0.159.1 (50 of 50 with 0.159.2). A source the session adds while `setSession` runs, three hears
  itself, so saying it again would fire `"connected"` twice: `begin()` now listens over `setSession` and
  `sayInputSources(session, heard)` leaves those out. `trials/arrive-immersive.mjs` now presses both hands' trigger
  and squeeze, counts each hand's `"connected"`, opens the wrist menu by its arch and presses Leave VR (19 checks).
- **Done looks like:** arrival to `requestSession` under 1 s for any world that calls it, in a sealed made-up-headset
  trial with a dispatched `sessiongranted`, before and after. Then the template wired, the docs and the plugin skill.
- **The world's own arrival (`immersive: true`):** BitPortal's /walk/ arrives with `#…&xr=1` and /go/ with the
  Airlock's own fragment, so the arrival-alone ask (it read only `#nswp=`) never fired there; it asked only at a grant.
  `arriveImmersive({ immersive: true })` asks at once just as `#nswp=` with `immersive` does: same held session,
  same refusal fallback, same quiet room. Asked by the orchestrator for BitPortal, 2026-12-15.
- **State:** built (2026-12-15): `arriveImmersive` and `takeArrival` in the kit, our own sites calling it from
  `startWorld`. Next: the template wired after the release, then COMBATRIG (Worlds), then the owner's crossing on his
  Quest (with BitBrowser's longer hold).
