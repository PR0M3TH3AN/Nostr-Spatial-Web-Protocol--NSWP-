# BitBrowser's own frame-rate counter and system log, per world

> **Changed 2026-12-21:** nothing goes from the headset to the laptop any more. What this sent there goes through BitPulse
> instead ([bitpulse-for-everything](bitpulse-for-everything.md)).

- **Asked:** 2026-12-15, by the owner: "at some point can we build into bitbrowser a framerate counter and record what
  world its counting at? And log that? As well as other system info like CPU,GPU,RAM usage? Stuff like that, that will
  help us make better experiences?"
- **Who:** BitBrowser (the browser and its native panels). The kit's meter stays the page's half.
- **What is already there, and what is new:**
  - The kit's meter (`?meter`, docs/headset-checklist.md) measures one page's own WebXR frames, only when the address
    asks for it, and sends a report by a press.
  - This item is the browser's half: always available, in every world and on any page, with numbers a page can't see.
- **The orchestrator's design (to be refined by BitBrowser):**
  - **What it measures, sampled about once a second:**
    - the headset's real frame rate and missed frames, from the compositor (OpenXR frame timing), not the page;
    - the page's own frame rate in WebXR, where it has one;
    - CPU and GPU load and their clock levels (Meta's performance-metrics extension where the Quest gives it);
    - memory: BitBrowser's own use and the headset's free memory;
    - temperature or throttling state, and battery.
  - **Which world:** the page's address, plus the world's title and its NSWP address when the page says which world it
    is. A change of world starts a new section, so every number belongs to one world.
  - **Seeing it:** a small counter in the headset, turned on from the "..." menu, which follows the view without
    covering the middle. Off by default.
  - **Recording it:** a per-world summary (average, worst 1 %, missed frames, peak memory and temperature) and the raw
    samples go into the debug log. With "Debug log to a laptop" set, they reach the laptop's drop page, where each
    visit becomes a row with its world.
  - **Cost:** sampling has to be cheap enough not to move the numbers it measures; check that in the PR.
- **Later, for the owner to decide:** whether visitors may choose to send a world's summary to that world's maker, so
  makers learn how their world runs on real headsets.
- **Done looks like:** on the owner's Quest, the counter shows in any world; after a visit, the laptop's drop page has
  that world's row with frame rate, CPU, GPU, memory and temperature.
- **State:** asked (2026-12-15). It waits behind the blank-window fix (build dev-2026-12-17).
