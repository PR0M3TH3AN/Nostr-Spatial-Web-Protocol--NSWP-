# Quest tests in Forge: one press, no address to type

- **Asked:** 2026-12-21, in the evening, by the owner, at the headset: "we had an easier shortcut to test setups inside of
  forge BTW. can we do that again? Not using URLs i need to type inside of a browser?"
- **Who:** the Forge session.
- **State (2026-12-22):** **live in Forge** since 01:03 EST, build 997c48bb from NSWP 741f856b (NSWP 2084 and the kit's fix to
  the bar, 2090). On the live page it takes three presses from opening Forge to the speed test measuring. Tried in a made-up
  headset only, not on a Quest. Still to do: on both sculpting pages the frame-rate box covers the panel's top left corner.
- **Related:** [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [forge-ground-follows-the-hand](forge-ground-follows-the-hand.md),
  [tests-say-where-they-ran](tests-say-where-they-ran.md).

## Changed on 2026-12-22: no panel, and nothing to press after the first press

The owner, on the Quest in the evening, after running Palm Bay: "these panels should not be floating in front of my face they
should be located inside of the world's view as a tab inside of the editor", and: "in the forge editor under my world we already
have a section for links to performance tests so i'm not sure why you didn't use that for these and they should automatically
just start performing the tests … it could be triggered by me but it needs to automatically send the bit pulse without me having
to send it".

Live since 2026-12-23 (050fc0f4). Since eb8cd487, the same day, only the three newest tests stand there, and the sculpting test says each
step, shows the brush's size and lights up fresh ground. What is said below about both was written before that:

- Every test is a row under **My Worlds → Performance tests**. The floating panel is gone, and so are the **Quest tests** rows in
  Travel and Worlds.
- One press opens the map, and the test starts by itself in VR. The result stands in the Forge's own menu on the wrist.
- The speed tests send their result by themselves ([the rule](speed-reports-by-themselves.md)). So do sculpting (NSWP 2209) and
  the drawing order. The empty room sends nothing yet.
- A result that wasn't taken stays in the browser with **Send again**, and a test never waits without saying what for.

What follows describes the version before this.

## What it does

- **On entering VR** in Forge, a **Quest tests** panel stands straight ahead with the tests as large buttons. **Quest
  tests** is also a row in Travel and in Worlds. Live since 2026-12-22 (27dad218): the panel comes up by itself only where Quest
  tests were used before, or where a Forge world was saved before that change, so other visitors don't meet it.
- **Speed test, 4 minutes:** keeps the edit you were on, opens Bellwater 640 m, and holds Start, the result, what would be
  sent, and Send on the same panel. Nothing is sent before that press.
- **Sculpting, 4 minutes:** opens Lantern Tarn on the table, with Raise chosen and the frame rate showing. It says how far the
  ground ran behind the hand, and asks how it felt: instant, a beat behind, or laggy. It sends nothing.
- **Each** says which browser and version it ran in, the headset where the browser names it, the day and Forge's build.
  **Back to Forge** returns.
- **Easier to read** since Forge 971616bc (2026-12-22): the headset's figures stand one under the other, and a result says what
  "marked as a test" means.
- **Empty room, 2 minutes,** since Forge ec0fc1ac (2026-12-22): one cube on a page of its own, with a load that grows in steps, to
  compare two browsers without the Forge's own work. It sends nothing ([check 121](../owner-quest-checks.md)).
- **A new drawing order since the evening of 23 December 2026** (02:50 UTC on the 24th; Forge 5626bc68, commit 58dc1337): buildings, rocks and fences are drawn before the
  ground. On the laptop that made three of four Bellwater views 2 to 4 ms cheaper. So results of any speed test, and of "Drawing order",
  from before and after that minute are not compared with each other. Every result names its build.
- **Changed once more the same night** (04:17 UTC on the 24th; Forge f8704bec, commit a3bf9a7a): the nearest whole trees are drawn first. The same
  holds: no comparing across that minute.
- **Drawing order, 2 minutes** (written 2026-12-22, not live yet): two places on Bellwater, each drawn in three orders, there and
  back. The panel says which order is worth using, with every reading. BitBrowser only, because it needs the graphics time.
  Its result goes to BitPulse by itself since the change after NSWP 2209.
- **What a press would act on** shows while editing too, since the same build: a short line at the hand and a dot on the panel,
  and neither over the map.

## The longer way

On Forge's wrist menu or at a desk, **Worlds**, then **Performance tests**,
then **Lantern Tarn · Builders** or **Bellwater 640 m · Streaming** also reach the two maps.

## The rule for every test

The owner never types an address on the Quest. A test starts from a menu row, a door or a button inside the app, and
[the Quest checks](../owner-quest-checks.md) give that path.

## Done looks like

The owner starts any test on the Quest from My Worlds with one press, finishes it without help or a panel in the way, reads the
result without leaving VR, and finds it in BitPulse without having sent it.

## 2026-12-23: a test's map would not load

- **Said by the owner:** "I could not get the performance test maps to load in forge for someone reason. Were they stored on Nostr or in
  forges website storage correctly?"
- **Where the maps are:** on the Forge's own website, not on Nostr. Every piece of both maps answers there and matches its hash, and both
  maps open at a desk.
- **A fault found:** the editor always counts as being played, so the browser asks "Leave site?" when a test opens its page, and again
  between the parts of the smaller-picture test. In a headset that question may not be seen. Whether it is the cause isn't known: it has
  been so since 15 December, and tests have run since.
- **To do (the Forge):** leave on purpose, after the drawing is kept; a trial that fails on any such question; a reason that stays on the
  panel where a test can't open; and a try with a large, unsaved world.
- **Shown the same night, on a desktop** (Forge 5626bc68, a made-up account, a large unsaved world): the question comes for both maps, and
  while a large save is running. Unanswered, the page stays and My Worlds goes on saying "Opening performance test…". The large world
  itself doesn't stop a test. Forge f8704bec still had the fault.
- **Mended, live since 23 December 23:48** (04:48 UTC on the 24th; Forge 35bf77c9, NSWP 2362): a test's page opens at the first press,
  and nothing asks. Seen on the live site from a desktop, with a changed drawing: Bellwater, back, and Palm Bay. Not tried on a Quest.
  Where a test can't open, My Worlds says why and the words stay. If a map still doesn't open in the headset, the question wasn't the
  cause: say what stands in My Worlds then.

## 2026-12-29: every test sets its own settings

- **Said by the owner:** "Anytime we do performance tests, let's just make sure we wipe all the settings and set the settings we want for
  the performance test as we want to do it."
- **What it means:** a test starts from one fixed list, whatever the person has chosen on this device. Their own choices stand again when
  it ends: finished, stopped, or after a crash. There is no row to press, and nothing of theirs is deleted.
- **What a page can't set** (the picture's size, the browser's edge smoothing and softer edges of view, the headset's rate) stands in the
  result.
- **Built, not live yet** (`sites/forge/src/test-settings.ts`): the speed test and its kinds, "Test this map", Fern Falls, the grass and sky
  comparisons, sculpting and "Watch a house go up" set one list: detailed trees, mid-range plants, sun shadows as the map asks, no weather
  being tried out, the light that fills rooms and the bounced light as every world opens, no reflections, live ground instead of baked, no frame-rate board, no button names, 72 asked.
  Nothing goes into storage. A test that compares one of these switches it itself. Sculpting and the house keep detail that gives way.
  The guard room's three tests have their own list (`room-opening.ts`), on which this one builds.
- **Left alone on purpose:** a view that narrows while walking, and a flicker somebody switched off. Both are for their own comfort. With a
  narrowing view the result says "partly" instead of "set".
- **"Share performance" changes nothing.** Its review names what is switched.
- **Results say it too** (from the next Forge release): each carries the word ("set" or "partly"), and "Test this map" sends again. BitPulse takes
  the word since 29 December. One switch, `settingsTaken`.
