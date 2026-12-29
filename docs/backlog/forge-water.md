# The Forge: water that moves, floats things and meets the shore

- **Asked:** 2026-12-22, by the owner, in the Forge session: "and can we drasticly improve our water simulation and
  shore line and other water features? Something like this? So long as we can get performance on Quest to allow it."
  With it came notes on Three.js Water Pro and two public ocean projects.
- **Decided:** 2026-12-22, by the owner ("yes, write the water steps into the roadmap there"): the steps below, right
  after the building designer and before shadow types and window rays.
- **Who:** the Forge session.
- **The look:** 2026-12-22, by the owner: "These are your visual targets for the water system. Think Crysis/Farcry 3."
  With it came notes that put WebGL2 first, and four pictures, described [below](#how-it-should-look).
- **State (2026-12-22):** steps 1 and 2 are built and live in the test map Palm Bay; the rolling sea is
  open for everybody's own worlds. Since Forge 8a6d9c05 (2026-12-23) one can also set where the waves go and how steep their crests are, since Forge 3322ed6f the sea rolls beside rivers and ponds, and since Forge 789b0223 steep crests are really steep. The shore has not been measured on a Quest yet: the owner's Palm Bay runs do that, and the
  later steps wait for them. Of step 2, wet sand is still to come.
- **Related:** [forge-lights](forge-lights.md), [forge-pbr-materials](forge-pbr-materials.md),
  [forge-engine-areas](forge-engine-areas.md).

## What the Forge has today

- Ripples, two simple rolling waves, shoreline foam, sky reflections, rivers, waterfalls with spray, and an underwater
  view.
- Floating things rise and tilt with the waves (step 1).
- A rolling sea: six waves from large to small that feel the bottom, close up, break and run up the beach (step 2).

## How it should look

The mood is Crysis and Far Cry 3. The owner's four pictures, in words:

| Picture | What to reach |
|---|---|
| A heavy, dark sea | Large and small waves on top of each other. Steep crests that break into white, with foam running down their backs. Almost black in the troughs. |
| A ship on a blue sea | Long rows of swell with fine ripples on them. The sun breaks into many small glints. The ship darkens the water beside it. |
| A mountain lake | Nearly still. The mountains and clouds stand upside down in it, a little darker than they are. You see into the water near your feet. |
| A bright, warm sea | Smooth turquoise swell, lighter where a wave is thin. A torn edge of foam along each front, and sun glitter on the near side. |

## Three levels of water

The builder sets one water. The device picks the level, and the builder can preview each. All three share the same
settings, shore, floating and saved world.

1. **Light:** moving ripples, simple waves, sky reflection, shore foam. For ponds, rivers and weak devices. Forge has
   this today.
2. **Rolling waves:** several waves of different sizes whose crests are pulled together (Gerstner waves), with foam on
   the crests. The usual one on a Quest 3S.
3. **A whole ocean:** many hundreds of waves at once (a spectrum, FFT), for strong computers. A Quest can play a short
   loop of it that was worked out beforehand.

## Both kinds of water, and everything editable

**Asked** 2026-12-22, late, by the owner, after seeing Palm Bay on the Quest ("the water looks fantastic"): "Also we should keep
the old water as options like lakes or smaller bodies of water. So lets keep both but set the animated waves as default. And we
need to make sure there are color, depth fade (dont know what that is called) and wave height wind direction or chop and other
settings as editable for this new water system."

- **Both stay.** The builder chooses **Rolling sea** or **Still water** by name. New worlds whose whole map is one sea start with
  the rolling one. Lakes, ponds and rivers keep the water of before, and since round 1 below both stand in one map. A saved world
  keeps the water it has.
- **Depth fade** is the right name: how quickly the water turns from the shallow colour to the deep one, and hides the ground.
- What can be changed, and what is missing today (read in the code, 2026-12-22):

| Setting | State |
|---|---|
| Rolling sea or lake water, wave height, wavelength, speed, chop, foam, shore foam, shore waves | Built. The sea follows each |
| Shallow color, deep color, depth fade | Built, beside the waves |
| Rolling sea for a new endless ocean | Built. Lakes, rivers and saved worlds keep their water |
| The waves' own direction, or the wind's | Live since 2026-12-23, Forge 8a6d9c05 |
| How steep the crests are | The same |

- **Done** when each setting changes the picture at once, flat and in VR, survives saving, and one press restores the defaults.

## Rules

- **WebGL2 is the way it is drawn,** never a fallback. Nothing needs WebGPU or compute shaders. Forge draws only with
  WebGL2 already.
- It is right in both eyes in VR.
- No full-screen pass is required. The water doesn't read the picture behind it, and the page never waits for the graphics
  card. The colour of deep and shallow water comes from the depth Forge already knows.
- What floats asks the page, not the graphics card, and gets the same wave for everyone in a room. A wave worked out on the
  graphics card only is never one that things float on.
- **Aim: 1 to 2 ms of graphics time for water on a Quest 3S,** out of 13.9 ms for a whole frame at 72 Hz, or 11.1 ms at
  90 Hz. This is a wish until it is measured on the headset.
- The mirror in a calm lake is a stored picture of the surroundings. Drawing the whole scene a second time is for strong
  computers only.

## Wanted, in this order

1. **Floating that follows the waves.** Boats, crates and swimmers rise and tilt with the water that is drawn. In a
   shared room everybody sees the same wave at the same time.
2. **A real shoreline.** Large waves shrink in the shallows while small ripples stay. Waves roll in, run up the beach,
   and leave wet sand and foam. **Measured on a Quest 3S before the next steps are built.**
3. **Better waves.** Several wave sizes together, so no pattern is seen to repeat. On a Quest they are worked out
   beforehand and played as a loop.
4. **Foam that lasts.** Whitecaps drift and fade, and boats and swimmers leave a trail.
5. **Rivers and waterfalls.** Foam round rocks, better splash and mist.
6. **Light in water.** Moving light patterns on the bottom, and a glow through the tops of waves.

A live simulation of a whole ocean, and reflections of the whole scene, are for strong computers only.

**True reflections (asked 2026-12-28):** water, puddles and wet ground show the trees and the sky round them, and later
every shiny material does. One small picture of the surroundings, kept for a spot and renewed only when needed, serves all
of them, as that costs a Quest the least. The first look was turned down by the owner the same day: "To
pixelated and not warped like water." The next one has a much larger picture with smooth outlines, bent by the moving waves,
and is judged in motion, beside a true mirror view.

## On a Quest

Water that fills the view is drawn over everything behind it, in both eyes, so each added layer costs. Over its budget,
a world takes the cheaper version by itself, and the builder can preview that version, as with
[the lights](forge-lights.md#the-light-budget). How each step will run on a Quest is an estimate until it is measured.

## What to learn from, and what not to take

- Three.js Water Pro is commercial. Nothing of it is copied.
- [Tidewater](https://github.com/dgreenheck/tidewater) (MIT) runs on WebGPU, and the Forge on WebGL. It is worth reading
  for how waves weaken near the shore and how a boat follows them.
- [Clean-room FFT Ocean](https://github.com/booherbg/clean-room-fft-ocean) (MIT) runs on WebGL2 and is the best one to
  start from for the whole ocean. It names no Quest figure; its own are from an Apple M5. For floating it reads the
  graphics card one frame late, which Forge will not do.
- [SeedOcean](https://github.com/reed-soul/SeedOcean) (MIT) makes its ocean with WebGPU, and rolling waves with WebGL2.
  Worth reading for those and for waves that break by depth.
- [fft-ocean](https://github.com/jbouny/fft-ocean) (MIT, 2014) is an older WebGL ocean for Three.js.
- None of the four says anything about VR (read 2026-12-22).
- Code taken from any of them keeps its licence notice.

## Done looks like

- Each step has a before and after measured the same way on a Quest 3S at 72 Hz.
- Every water setting works on a flat screen and in VR.
- A world saved before a step opens unchanged. A new look for its water is the builder's choice.
  One exception, decided by the orchestrator on 2026-12-23: where **Rolling sea** is chosen and there is a pond or river, the sea
  showed lake water and starts to roll with round 1 below. It is what the menu says. **Lake water** stays lake water.

## Known gaps

- **From above, a broad and very faint square is still there** on a small map of islands.
- **Waves lose their height far off,** beyond about 25 to 50 metres, because the points there stand too far apart. The lines
  of foam stay.
- **With lake water at its very highest waves** (60 cm), light blue slivers show along a crest seen from low down: the eye looks
  through the same surface three times there. Seen on 2026-12-23 in the live build too. Belongs to step 3 below.

Mended 2026-12-22: the stepped lower edge of breaking foam close to you, and the pale square of the map's own sea seen from
above.

Mended 2026-12-23: the teeth on the crests of the rolling sea, and the straight line in very clear water where the map's own
ground stops. On 320 and 640 m maps the shore is known every metre; it was 2.5 and five, so a small cove got no waves of its own
shape. It is read from the exact ground, off the page, and after a stroke only where something changed.

## The owner's words of 22 and 23 December 2026

> Also we should keep the old water as options like lakes or smaller bodies of water. So lets keep both but set the animated
> waves as default. And we need to make sure there are color, depth fade (dont know what that is called) and wave height wind
> direction or chop and other settings as editable for this new water system.

> And the water looks fantastic. Good work

How rivers, lakes and the sea meet has its own file: [forge-river-lake-sea](forge-river-lake-sea.md).

## Each water its own (planned 2026-12-23)

Until round 1 one pond or river turned the whole sea into lake water, and all lakes and the sea share one set of settings. The owner asked for
both kinds at once: an island in a rolling sea, with still lakes, ponds and rivers on it. The Forge's plan was read and accepted.

1. **First, measure** how long finding each water takes after a stroke on the largest map, and what a shore known every metre
   costs there. Sculpting must not get slower.
   Measured on a laptop on 2026-12-23. The shore every metre is built: after a 16 m stroke on Palm Bay its own page time went from
   10.9 to 2.1 ms. Finding all waters takes 4 to 9 ms, so it is done after the stroke.
2. **Round 1, the release after the one with the wave settings:** the sea rolls beside rivers and lakes. Water at the map's sea level
   that touches its edge is sea; closed in, it is a lake. At a mouth the river takes its height from the sea's waves, and one fades
   into the other. No new world format. At most 0.3 ms more graphics time in views without a mouth.
   **Live since 2026-12-23, Forge 3322ed6f, not tried on a Quest.** On a laptop, within one page: nothing measurable in views without a
   mouth, about 0.5 ms looking at a mouth and 1 ms looking up the river. A stroke that moves the water takes about 10 ms more of the
   page at its worst (120 ms against 109), any other stroke the same as before. Closed-in water at the sea's height is drawn by the
   sea's own sheet with its waves at rest, so its settings are still the sea's until round 2.
3. **Steep crests** that are really sharp: the water is pulled sideways toward the crest, with a limit so that waves can't fold over.
   Until then 0 and 100 looked nearly the same.
   **Live since 2026-12-23, Forge 789b0223, not tried on a Quest.** From 51 on; 0 to 50 stay as they are. With 60 cm waves the steepest water
   is at least half as steep again at 100 as at 50. All waves together gather the water by at most 0.84 of where it would fold, and not
   beside a river's own water, near land, or where a sea ends. `trials/forge-sea-floats.mjs` compares what is drawn with where things float.
   On a laptop the graphics time doesn't change measurably.
4. **Dark specks** in shallow water near the beach.
   **Mended, live since 2026-12-23, Forge 789b0223, not tried on a Quest.** They were clouds, mirrored by every small ripple. Now they follow the waves and are soft.
   The light blue line at a river's end is mended with them: the lake's or sea's waves stopped at the edge of the current, a step of up to a third of a metre.
5. **Round 2:** point at a water, make it sea or lake, and give it settings of its own (world format 18, which a release before it has to read first).
   **Live since 2026-12-23, Forge 6f2683a5:** reading and keeping such worlds (`own-waters.ts`). An entry is a point on the water, sea or lake,
   its look and colours, and only the wave and water settings that differ. Up to 32. Nothing sets or draws them yet.
   **Drawing them: built 2026-12-23, not live, not tried on a Quest.** A lake at the sea's level ends where the ground closes it in; opened by a stroke
   it becomes a part of the sea, which fades in. The open sea follows only an entry that says it is a sea and stands at the map's edge.
   On this laptop the graphics cost is too small to measure; each such water in the world is one more draw. **The page that sets them: built 2026-12-23, not live.** In VR
   and at a desk under Water, **Choose one water by pointing** (`water-choice.ts`; trial `trials/forge-one-water.mjs`). From its release on,
   the way back must be Forge 6f2683a5 or later. Painted strands and flying drops take colour and speed from the first water on their way down.
   A chosen water that is drained, or whose stroke is undone, lets the page go back to **The whole world**; Undo brings both back. Settings that stand on dry ground
   stay in the world and in its saves, and make room when 32 are full. **Still to do:** on a large map the first surface after loading is built twice where such a lake lies at the sea's level.

A mouth and a lake are in the speed test "Trees, land and sea" since 2026-12-23, Forge 02f9c112, so that a Quest gives the real cost. Its first run is Quest check 130.

## The wrist panel with large text (asked 2026-12-23 by the orchestrator, not built)
With large text the lower third of the wrist panel stays empty while the list above it has to be scrolled. If that place is kept for the
help line, give the list what the line doesn't use. It helps every tool, not only water. Its own piece, after the page for one water.
