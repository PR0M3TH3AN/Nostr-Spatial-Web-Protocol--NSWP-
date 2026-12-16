# BitBrowser running COMBATRIG well on the Quest: this week's blocker

- **Asked:** 2026-12-14, by the owner: "the performance issues with bitbrowser on quest with combatrig are the big
  blocker to overcome this week." Earlier the same day: "Right now i have astra looking deeply into webGPU and
  performance improvements in bitbrowser for the quest hardware as well as combatrig."
- **Who is on it (refreshed 2026-12-14, evening):**
  - **Claude's Worlds session owns COMBATRIG** (below). It works in its own clone, `~/Documents/GitHub/worlds-combatrig`,
    branches and PRs only.
  - **Astra's work is in:** BitBrowser #77 merged on 2026-12-14 (chromium 0021 and 0023, wolvic 0036, GPU checks:
    BitBrowser `docs/gpu-check.md`). COMBATRIG dd9beef35 is the live build, with both of Astra's performance commits
    (7952e3cd6, one XR clock and reused seated plans; 0a7187025, worker planning, the prebuilt Water Plant plan, stereo
    batching). Astra has moved to the Forge.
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
- **The plan, after the 2026-12-15 play test (owner: "less than 20 fps"):** [combatrig-on-quest](combatrig-on-quest.md):
  where the main thread goes, the Quest tier (COMBATRIG #45), the infantry cuts, the Quest render path (approved) and
  the build freezes, with the PR order.
- **COMBATRIG moves to Worlds (2026-12-14):** Astra handed the game over over the Sessions bridge (now live, Astra and
  the orchestrator talking both ways), suggesting Claude's Worlds session take it as its project; asked, the owner:
  "Yes, Worlds owns it". Worlds starts from Astra's handoff (COMBATRIG backlog bitp-4, `docs/bitportal/quest-handoff.md`
  at dd9beef35, the deployed build) in its own clone. COMBATRIG's deploys and signing stay the owner's word; BitBrowser's
  session keeps the APK and the browser engine.
- **Worlds' plan (approved by the orchestrator, 2026-12-14):**
  - **The route:** `?hangar=1&perf=1&xrquality=balanced` → Enter VR → Pilot a rig → Escort — Water Plant (2010), with a
    generated Long War contract as the control. Cold then repeat, solo then hosting.
  - **Without a headset:** a sealed probe of the built game in a made-up Quest 3S, on the desktop runner. Draws and
    triangles by phase and by Astra's groups, every long task, the game's `[combatrig:clock]`/`[combatrig:xr]` lines,
    bytes and memory, and each loading step to the first accepted input. Counts are exact; its timings are only
    relative.
  - **Kits:** the baseline at kit 0.153.0 as shipped. Then 0.154.0 with the kit meter, after a parity check of the game's
    plan caches with and without `meter`. Phase markers come from the kit's meter (Performance is building them;
    COMBATRIG will call its API with eight phase names Worlds sent it).
  - **The first change:** the Water Plant exterior's draws (1,086 stereo, 826k triangles, against 500 and 450k), by
    batching unchanging distant facades and lot aprons per area and material. If the baseline finds a single worse stall
    in the menus or at Deploy, that comes first.
  - **The owner's Quest checks:** the candidate is served from the laptop's https network address (`npm run serve:local`
    or the sessions dev server), not a Vercel preview. He runs BitBrowser's GPU check scenes there first, then the route
    in BitBrowser and the Quest's own browser. Steps go on `docs/owner-quest-checks.md`.
- **How COMBATRIG deploys (read 2026-12-14, nothing pushed to test it):** its vercel.json says
  `"git": { "deploymentEnabled": false }` (since 2026-08-20), so neither a pushed branch nor a merge to main deploys or
  makes a preview. GitHub has no deployments for the repo. www.combatrig.net is deployed with the Vercel CLI from a
  linked checkout, so it's the owner's (or his agent's) act.
- **The meter by phase (2026-12-14):** Astra's lesson 1/3 (`astra-combatrig-port-lessons-2026-12-14.md` in agent-docs),
  taken by the orchestrator for the Performance session: the 5-s warm-up and 30-s parts hide early hitches and mix a
  briefing with play. The kit's `meterPhase(name)` (core `meter.ts`) lets a game name its own phases (COMBATRIG's, from
  Worlds: `hangar`, `contracts`, `briefing`, `deploy`, `plan-ready`, `ready`, `first-input`, `cockpit`); the report gains a start-up
  track (each mark's time from the page's start and its long tasks, with the kit's own VR start, first frame and first
  input) and each phase's VR frames, warm-up included, beside the steady run as it was; a run id of its own, the game's
  version, and `cadence: "page"` (the page's callbacks, not delivered frames). Worlds wires it into COMBATRIG.
