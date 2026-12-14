# BitBrowser running COMBATRIG well on the Quest: this week's blocker

- **Asked:** 2026-12-14, by the owner: "the performance issues with bitbrowser on quest with combatrig are the big
  blocker to overcome this week." Earlier the same day: "Right now i have astra looking deeply into webGPU and
  performance improvements in bitbrowser for the quest hardware as well as combatrig."
- **Who is on it:**
  - **Astra** (the owner's Codex agent): BitBrowser `codex/quest-cadence` (13fb657: chromium patch 0021, the WebXR
    handoff traced, an opt-in immediate copy; `docs/xr-frame-time.md`) and COMBATRIG main (stereo culling with one
    camera for both eyes, opaque facades batched per 128 m cell, cached world plans, preparation off the XR thread).
  - **Claude's Performance session:** a one-press Quest meter in the kit (frame times from the page's own WebXR
    callback, missed 72 Hz intervals, long tasks, posted to the laptop's drop page by itself), a fixed seated
    COMBATRIG route, and the same route in BitBrowser and the Quest's own browser to tell the browser's cost from the
    game's.
  - **Claude's BitBrowser session:** what BitBrowser does each frame that the Quest's own browser doesn't, ruled out
    first; a build carrying Astra's 0021 if Astra wants one.
  - The two sides talk through `~/Documents/agent-docs/astra-bridge/` (and later `agents-talk-over-the-sessions-relay`).
- **Done looks like:** COMBATRIG's seated route in BitBrowser on the owner's Quest 3S at 72 Hz with few missed frames,
  measured by the meter, and no worse than the Quest's own browser.
- **State:** asked (2026-12-14); first in Up next.
- **COMBATRIG moves to Worlds (2026-12-14):** Astra handed the game over over the Sessions bridge (now live, Astra and
  the orchestrator talking both ways), suggesting Claude's Worlds session take it as its project; asked, the owner:
  "Yes, Worlds owns it". Worlds starts from Astra's handoff (COMBATRIG backlog bitp-4, `docs/bitportal/quest-handoff.md`
  at dd9beef35, the deployed build) in its own clone. COMBATRIG's deploys and signing stay the owner's word; BitBrowser's
  session keeps the APK and the browser engine.
