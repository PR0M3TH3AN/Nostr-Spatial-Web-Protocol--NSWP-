# The Forge: light with depth in rooms, and true reflections

- **Asked:** 2026-12-26, by the owner: "can we do our global illumination indoors as well? Why do interiors look so light and flat? And
  whats the statous of reflections? Are we going the cube map sphere sample route for simulated accurate reflections or is there a better
  and more performant route for our threejs engine?" Just before, about the first pictures of the building tools: "the interior ambient
  occlusion looks so bad. lol Like bad eye liner". The soft corners are built and wait for tests.
- **Moved up:** 2026-12-27, by the owner ("cubemap reflections"), for the guard room.
- **State (2026-12-28):** the room's own cube picture exists (`room-capture.ts`). A wet floor and glazed tiles that use it are drafted on
  `claude/forge-close-up-materials-xrwded` and switched off until the room's light is steady and fast enough
  ([the close-up test](../forge-close-up-test.md)).
- **Related:** [forge-lights](forge-lights.md) (its steps 3 and 4, for rooms first), [forge-building-designer](forge-building-designer.md),
  [the lighting plan](../plans/forge-lighting-probes.md).

## Why rooms look light and flat (read from the code, 26 December 2026)

- **No sunlight comes through a window.** Under a roof `shade.ts` takes away over 99 % of the sun, wherever the windows are.
- **Lamps have no shadows and shine through walls.** (Since 29 December every lamp stops at walls, on walls, models and people. Not yet on
  the ground and on plants.) One lamp, made for the Pump House, is the exception. So every side of a room gets
  much the same light.
- **The bounced light is a preview only** (since 29 December it is on everywhere, with a direction), and normal play doesn't use it. It is one color for each place, without a direction, so it
  makes a room warmer and brighter, not deeper. It also gives up where more than 96 walls and beams stand near: the bunker gets none.
- Shiny things in a room without a reflection probe reflect the color of the sky.

## What reflections do today

- A cube picture of the room, 128 pixels a side, corrected for the room's walls (box projection), so a reflection sits where the thing
  stands. Metal, glass and shiny surfaces read it once for each point.
- Only one for a whole world, placed and baked by hand. It is taken with two made-up lights, not the room's own lamps, and holds only
  the building, not the furniture. Rough surfaces use plain smaller copies of the picture, not properly blurred ones.

## The way chosen

Keep the cube picture with box projection, and make it automatic and true. The Forge knows each room's exact box, which this method needs.

- **Not reflections worked out from the finished picture** (screen-space): they need extra passes for each eye, miss everything outside the
  view, and can differ between the eyes.
- **A real mirror** draws the room again. At most one, for a mirror a builder places on purpose, after it is measured on a Quest.
- three.js decided against a reflection-probe system of its own in October 2026 (its issue 34846), so this stays our code. Its light-probe
  grid has a WebGL version: compare it with ours before extending ours, above all for light that leaks through walls.

## Steps, in this order

1. **Contrast.** Sunlight falls through real windows and doors as a patch on the floor. A lamp stops at the wall. A lamp that stands still
   gets a still shadow, drawn once and again only after a change. Less even fill.
2. **Bounced light in normal play**, with a direction, so the side of a chair away from the window is darker and a red floor tints the wall
   above it. It replaces the even fill and isn't added on top. It works in the bunker too, and doesn't leak through walls or floors.
3. **Reflections for each room by themselves.** Taken with the room's own light and furniture, blurred properly for rough surfaces, a few
   pixels' work in each frame after a change. At a doorway the two rooms' pictures blend. At most two reads for each point.

## Done looks like

- Before and after, from the same places, in the cabin by day and at dusk, and in the bunker, looked at by the owner.
- On a Quest 3S at 72 pictures a second, each step measured on and off. What costs too much gets a cheaper version there.
- Nothing is baked by hand, and a moved wall or lamp shows the new light within a second.

## It must not

- Slow a terrain stroke or the opening of a world.
- Change a saved world's data. A world keeps its light sliders.
- Make a room too dark to find the way.
