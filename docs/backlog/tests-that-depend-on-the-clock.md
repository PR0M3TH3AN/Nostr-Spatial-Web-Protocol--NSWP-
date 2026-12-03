# Tests that depend on how busy the machine is

- **Asked:** found by the orchestrator on 2026-11-21, a day when another
  session's long compile kept the machine's load near 30.
- **Who:** the NSWP builder.
- **State:** done (merged as NSWP 978, 2026-12-03; the orchestrator's word, the same day).
  - **The fixed tests:** the two that stopped 0.115.0's deploy (below) pass 10 runs of 10 beside sixteen busy
    processes, at a load of 13 to 22. The bridge and relay-book tests named here pass 5 of 5 under the same load.
  - **The ten full gates were not run.** The orchestrator dropped that part of "Done looks like" on 2026-12-03:
    rule 16 keeps full gates for releases. The runs under load are the evidence.
  - **From now on:** each release's prepare gate is the standing check. A busy-machine failure that stops a
    release goes to the NSWP builder with the test's name.

With the machine busy, a gate failed on tests that had nothing to do with
the change being merged, and passed when run again. Each such failure costs
a run, and teaches people that a red gate may be ignored. Seen so far:

- `packages/sdk/test/relay-book.test.ts`, "says plainly when nothing took it
  anywhere": timed out at its 5 seconds.
- The same file, "takes what is sent when everything they chose is down: a
  relay two monitors found, never one found by one": expected 1, got 0.
- Two more in `packages/bridge/test/bridge.test.ts`, seen by BitPortal's
  session and not named. (One in that file, "answers a stranger once", was a
  real fault in the test and is fixed: `bridge-test-fails-when-busy.md`.)

## Found, 2026-12-03

On this machine (8 cores), with sixteen busy processes beside the tests (a load of 13 to 22):

- **`packages/sdk/test/relay-book.test.ts` and `packages/bridge/test/bridge.test.ts`:** 5 runs of both, every test
  passed. The relay-book failures came from a fallback that reached real relays, guarded since. The bridge's
  "answers a stranger once" was given a while long enough to mean what it asks.
- **`packages/core/test/release-prepare.test.ts`** (it stopped 0.115.0's deploy at a load near 10):
  - Nothing in it is about time. But a whole release asks its stand-ins for `git`, `gh` and `npm` some seventy
    times, and each was a Node process started anew, at 50 ms or more each. One test took 4.7 s of its 5 s idle.
  - The stand-ins are now a shell script answering the same, and a test takes at most 0.53 s. Most of that is the
    script's own 200 ms "never mergeable" wait, which that case sets on purpose.
- **`packages/sdk/test/door-hall.test.ts`** (it failed during BitPortal's soak): 2 of 5 runs failed under load.
  - "Stands the doors near the visitor…" walked 201 steps and waited six turns of the page at each. That came to 2 s
    idle, and past 5 s busy.
  - When it timed out, its walk went on in the background (vitest doesn't stop a test it has given up on). The
    hall's pictures are kept for the whole page, so the walk dropped the next test's pictures from that keep, and
    the next test, "walking back and forth fetches each picture once", fetched one again.
  - The tests now wait until the hall has nothing on its way: no page being asked, and no picture being fetched,
    checked and decoded (`hallPicturesInfo().coming`). They no longer count turns, and wait for nothing where nothing
    is on its way.
  - The first test also loaded the hall's module, three.js with it, inside its own 5 s: 1.15 s at a load of 14. It
    is now loaded once before the tests (`beforeAll`), under the same stand-ins. That walk now takes 0.14 s; it took
    2 s idle before.
  - With every picture held back 30 ms or 300 ms, as a slow network would, the tests still pass, each taking about
    3 s: they wait for the pictures, as they mean to.

## Done looks like

For each: find what in the test, or in the code it tests, is measured in
real time, and make the test say what it means without it (a clock the test
holds, a while the test sets, an answer awaited and not a pause). Where the
code really must finish in a time, the test says so and why. Then the whole
gate passes ten times running while another full gate is running beside it.

## Must not

Raise a time limit and call it fixed. Retry until green. Skip a test.
