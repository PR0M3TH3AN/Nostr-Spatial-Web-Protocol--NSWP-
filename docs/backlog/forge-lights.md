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
- **State (2026-12-22):** asked. Nothing is built. It comes after the performance work.
- **Related:** [the lighting plan](../plans/forge-lighting-probes.md),
  [the building plan](../plans/forge-districts-and-buildings.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md), [forge-engine-areas](forge-engine-areas.md).

## What the Forge has today

- A sun, with shadows that can be switched on.
- Point lights: up to 64 in a 640 m world, at most four of them active at once.
- One spotlight with a shadow, made for the Pump House only. A builder can't place one.
- Global illumination as a preview: one bounce of light, worked out in a worker. Normal play doesn't use it.

## Wanted, in this order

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
