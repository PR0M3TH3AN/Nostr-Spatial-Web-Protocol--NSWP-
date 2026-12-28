# The Forge: many kinds of light, with shadows, masks, window rays and fog

- **Asked:** 2026-12-22, by the owner, in the Forge session: "We need dynamic shadows to go with our global illumination
  system. We also need various old school types of lights. We have a point light. We need spot lights. Volumetric
  lights. And all with or without shadows of various types. And we need to be able to project textures with the lights.
  Or mask them with png textures like leaves and branches. We also need ways of placing transparent light rays through
  windows, or using real fog volumes that allow our global illumination to glow with a fog in a volume when casting a
  shadow through it. We also need to be able to pin lights in relation to objects and have them rigged or connected in
  relation to them. We also need to be able to set what object groups that light can fall on. So we could pin a light to
  the a charictor that the player is talking to like in oblivion and have a faint light shine on them when the player is
  talking to them. without lighting the rest of the scene."
- **Decided:** 2026-12-22, by the owner ("yes to both, write it into the roadmap in that order"): the order below, and
  that a world over its light budget on a Quest switches to the cheaper version of a light by itself, as long as the
  builder can preview that version while building.
- **Who:** the Forge session. What any world would need goes into the kit first (see "The kit's half").
- **Asked again:** 2026-12-23, by the owner: "Could we do that same lighting effect as crysis where light bleeds through the back of
  the leaves? I think it's like subscattering or some. Also, when can we pickup our lighting engine work so we can get global
  illumination and dynamic shadows in? Everything related to lighting is way too low contrast and kinda monotoned."
- **Decided:** 2026-12-23, by the owner, asked whether the stronger sun should go to all worlds or only new ones: "All worlds. Nothing
  in world design matters yet". So every world with a time of day gets it, saved ones too. Each also has **Deep light** or **Soft
  light, as before** as a choice (the BitPortal Orchestrator's addition). Shadows that go along come on once their cost is known.
- **Asked again:** 2026-12-24, by the owner: "And when can we see the new shadow maps from the dynamic lighting in our terrain and
  trees and that sort of thing? And also, can we use that information for masking the translucency of the leaves? Because right now I
  don't think the translucency is either on or it's on so much everywhere that I can't tell that it's on. So shadows should kind of
  turn that effect off on the backside of leaves and other translucent materials." See "Leaves in the shade shouldn't glow".
- **Asked again:** 2026-12-27 (evening, New York), by the owner: "can we add lighting effects like flicker patterns, spot lights, light with
  dust particles and/or maybe volumetric lights?" Then, of the first picture: "lights are a bit too hot and white. And the light coming
  from the long light bulb above the desk needs to shine its rays more like a long bulb and not in a cone", and "lets also tone way down
  the light shafts on the light and the window". Built as a test in the guard room, not merged or live:
  [the evening test](../forge-atmosphere-test.md).
- **Asked again:** 2026-12-27 (evening, New York), by the owner, after walking the bunker: "there are still tons of issues with the shadows moving and cliping and getting
  cut and all kinds of stuff. Also lights fad on and off as i walk under them like they are motion activated." Built as a test there, not merged or live:
  [light finished ahead of time](../forge-place-light.md).
- **State (2026-12-23):** live: light through leaves and the deep light with its choice (Forge bc9d3595, world format 19), and the
  shadow that goes along, with the darker shade (Forge 7d515215, 23:45 UTC). Bellwater on the laptop, at the Quest's eye size and on
  power-saver, graphics time at the fires: 21.9 ms before, 21.9 with the new shadows, 19.3 with them off, as a headset starts. Not
  measured on a Quest. The light kit is not started.
- **A Quest test of the shadows** (the owner, 24 December: "Switch them on in a new test when it's ready for me to run a test on the
  Quest."): built on `claude/forge-shadows-test`, not live yet. One press; at three places the shadows go on and off by themselves, and
  are redrawn as on a walk. It says what they cost and whether a walk would hitch.
- **Related:** [the lighting plan](../plans/forge-lighting-probes.md),
  [the building plan](../plans/forge-districts-and-buildings.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md), [forge-engine-areas](forge-engine-areas.md).

## What the Forge has today

- A sun, with shadows that can be switched on.
- Point lights: up to 64 in a 640 m world, at most four of them active at once.
- One spotlight with a shadow, made for the Pump House only. A builder can't place one.
- Global illumination as a preview: one bounce of light, worked out in a worker. Normal play doesn't use it.

## Why the light looks flat (found 23 December 2026)

- **The sun's shadow covers only the middle 94 metres of a map.** On a 640 m map that is 2 % of the land. Everywhere else nothing
  has a shadow, also with shadows switched on.
- Shadows are off until a builder switches them on. Palm Bay has none at all.
- The light that fills the shade is strong: 1.27 against a sun of 1.95 at noon, and a shadow takes away only 74 % of the sun. A
  shaded meadow keeps more than half the light of a sunny one. On a clear day outside it is nearer a fifth.
- Light from below is nearly the same grey as light from above, so undersides look like tops.

The deep light: with a high sun and a clear sky the sun is up to 60 % stronger and a little warmer, the fill up to a fifth weaker, and
light from below is the warm light of sunlit ground. A shadow takes away 84 % of the sun, less with a low sun, and hardly anything
under an overcast sky. Dusk and dawn keep their light from the sky. Night, airless worlds and flat skies stay as they are.

The shadow that goes along with the visitor (built 23 December): drawn again after 12 metres of walking, thinner over its last 9
metres, read once for each point of the picture instead of five times. On a computer it is on in every world with a time of day; on a
headset or a phone it is off until the visitor switches **Sun shadows · This device** on, and becomes the default on a headset once the
place stays smooth with it. Which device it is, is decided once when the page opens, so that nothing is built anew on the way into VR.
**Darker shade** (the owner, 23 December: "Can we increase contrast on the shadows", "Look up some crysis or farcry 3 screenshots"): the
darkest twentieth of the games' day pictures lies at 18 to 32 of 255, Forge's jungle at 40. The shade now also loses up to half of the
sky's light by day and a sixth at dusk, and the jungle lies at 27 by day. What is left to reach them: dark under the plants (next step) and light that is thrown back
between things (global illumination). A builder can switch it off and keep the stronger sun. Ferns, grass and other low plants cast none, for the cost.

## Wanted, in this order

0. **Depth in the sunlight** (from the owner's words of 23 December): light through leaves, then the shadow that goes along and the
   stronger sun. Both before the light kit.

   **A darker foot under small plants**, before god rays (the BitPortal Orchestrator, 23 December): ferns and grass cast no shadow and look
   set on top of the ground. Darken the ground a little where a plant stands, baked into the plant or the ground, not another shadow.
   It helps in the headset too, where the sun's shadows are off.

   **Leaves in the shade shouldn't glow** (the owner, 24 December), in one piece with "Dark deep in a wood" below, before the god rays.
   Read from the code, not yet compared in pictures:
   - The sun's shadow already switches the glow off, on whole trees and on their flat pictures. But only where that shadow is drawn:
     within 47 metres, while walking, with the shadows on. **On a headset they start off, so every leaf there glows as if it stood in
     full sun.** The same goes for trees farther away on a computer, and for the view from above.
   - Part of the glow (the 0.3 in `leaf-light.ts`) doesn't depend on where you look from. It lights every leaf turned away from the sun,
     which evens out the light and hides the effect.
   - **To do, for every device:** the number each plant is to get for how much open sky it has also dims the glow: none deep in a wood or low
     in a crown, all of it at the edge and the top. It needs no shadow map and no more texture reads. Where the sun's shadow is drawn, the
     darker of the two counts.
   - **To do:** less of the even part, more of the part that shows when you look toward the sun, so the difference can be seen.
   - The leaf light works on leaves only, told by their green. Red leaves, blossoms, cloth and thin curtains get none. A later step gives a
     material its own "light passes through" setting, with the same rule for shade.
   - Judge it by pictures of the same tree toward the sun and away from it, in the open and deep in a wood, with the shadows on and off,
     and by the frame time before and after.

   **God rays** (the owner, 23 December: "can we also add god rays?"), right after the shadows: beams of sunlight between trees and
   through gaps in the leaves.
   - They need the shadow that goes along: each beam looks up in the sun's shadow where the light gets through, so it ends where a
     trunk stands and moves when a tree does.
   - A small, fixed number of soft see-through sheets near the visitor, along the direction of the sun. They show most when looking
     toward the sun, and more in haze, at dusk and dawn. None at night, under heavy cloud or in an airless world.
   - Not the usual blur over the finished picture: on a Quest that means reading the picture back, for each eye.
   - See-through sheets drawn over each other are what costs on a Quest. So it is measured on the laptop first, in a wood and in
     Palm Bay, with a limit on how much of the view they may cover, then looked at on the Quest.
   - A builder gets one slider for their strength, a visitor the same switch as for the sun's shadows.
   - Window rays (step 3) can use the same beams later, in the shape of the window.

   **Dark deep in a wood, live since 2026-12-24, Forge 5c6571a6** (PR 2454; not yet tried on a Quest) (the owner, 23 December: "Can we add even deeper darks in the deeper areas of dense forests? Based like on
   how much sky is visible or something?"), in one piece with the darker foot under plants and before the god rays:
   - Today the ground gets darker under each tree's leaves. The trees, ferns and trunks standing there don't, and the middle of a wood
     is as light as its edge.
   - For each place in a wood: how much of the sky is still open, from the trees around it, not only the one above. Worked out once in
     the worker when the plants are placed, and again when they change. So a clearing and the edge stay light, and it gets darker with
     every few steps in.
   - The ground takes it from the leaf cover map it reads already. Each plant gets one number of its own: dark at the foot, light at
     the top of the crown. Neither needs one more read of a texture, so it is meant for the headset too, without the sun's shadows.
   - It takes away the light of the sky most, and only part of the sun, because sunbeams still reach the ground of a wood. Never quite
     black: a visitor can still find the way. Rooms, night and airless worlds stay as they are.
   - The measure: the darkest twentieth of the picture, 18 to 32 of 255 in the games by day. Pictures before and after at the edge, 10 and
     30 metres in, and in a clearing, by day, at dusk and in the rain, where shade gets too dark first. The cost on this laptop, then a look on the Quest.
   - A builder sets the strength with the slider for the shade of trees that is there already.
   - **State (2026-12-24):** built on `claude/forge-darker-woods` (`sites/forge/src/wood-shade.ts`), not live yet. In Palm Bay's densest
     wood at noon, without the sun's shadows, the darkest twentieth went from 33 to 24 of 255 and the middle from 69 to 48. With the
     shadows on it was dark enough already and stays as it was, because the darker of the two counts. Not tried on a Quest.

1. **The light kit.**
   - Spotlights a builder can place, with angle, soft edge, reach and colour.
   - A picture projected by a light, and a PNG as a mask: leaves, branches, a window's bars. A mask can move slowly.
   - A light pinned to an object or a character. It keeps its place and turn relative to it, and goes when it goes.
   - Light groups: a light falls only on the groups it is given. The first use: while the player talks to a character, a
     faint light on that character alone, without a shadow.
2. **The building designer**, as planned in [the building plan](../plans/forge-districts-and-buildings.md). Window rays
   need its real windows and walls. [Water](forge-water.md) comes after it, before step 3.
3. **Shadow types and window rays.** Each light gets one of: no shadow, a soft blob, a still shadow, a moving shadow.
   Window rays are see-through beams in the shape of the window they come through.
4. **Global illumination in normal play**, with moving shadows changing the bounced light.
5. **Real fog volumes** that the global illumination lights, with shadows falling through the fog. Tried in one small
   room and measured on a Quest before anybody is promised it there.

## The light budget

- Every kind of light has a richer and a cheaper version.
- The builder sees what the world's lights cost while building, and is told before publishing when it is too much for a
  Quest.
- Over the budget on a Quest, the Forge takes the cheaper version by itself. The builder can preview exactly that
  version, on a flat screen and in a headset.
- The first figures come from measuring on a Quest 3S, not from this page. A first guess to test: one moving shadow at a
  time.

## The kit's half

To be settled with the NSWP builder before step 1 is built: light groups, pinned lights and the budget are useful to any
world, not only the Forge's. The Forge's half is placing, editing, saving and previewing them.

## Done looks like

- Each step is live, with a before and after measured the same way on a Quest 3S at 72 Hz.
- Everything that can be set on a flat screen can be set in VR.
- Worlds saved before a step open unchanged, and look the same.

## It must not

- Light the rest of the scene from a light that was given a group.
- Make a world's frame time worse for a visitor because its builder didn't know a light's cost.
- Change the look of the owner's published worlds without the owner's yes.
