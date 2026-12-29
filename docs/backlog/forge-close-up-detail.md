# The Forge: more detail close to the player

- **Asked:** 2026-12-26, by the owner, after the first pictures of the building tools: "Can we increase detail closer to the player for
  things like shadow maps, texture/materials and  mesh details for areas like indoors where the player will be up close to things?"
- **Moved up:** 2026-12-27, by the owner, with parallax, cubemap reflections and decals, for the guard room first: "Can we move that up to
  the todo list so you can work some of that into this room? It should work with the LOD system so that its only seen when the user is
  close to something."
- **State (2026-12-28):** grain, holes with depth and wall damage are built for the guard room on `claude/forge-close-up-materials-xrwded`,
  not merged and not timed. See [the close-up test](../forge-close-up-test.md). The shadows and the bevels below are not part of it.
- **Who:** shadows in the session for light in rooms, materials and shapes in the building session, after the work each has in hand.
- **Related:** [forge-rooms-light-and-reflections](forge-rooms-light-and-reflections.md), [forge-building-designer](forge-building-designer.md),
  the fine detail layer in [forge-paint-like-a-brush](forge-paint-like-a-brush.md), [forge-parallax-depth](forge-parallax-depth.md).

## Up close today (read from the code, 26 December 2026)

- **Materials are the weakest part.** A layered material is a picture of 128 × 128 pixels over 4 m: one pixel for every 3 cm. The built-in
  boards and bricks have one for about every 1.5 cm. At arm's length each pixel is as wide as a finger, and it blurs.
- **Shadows:** the sun's shadow map outdoors has cells of about 9 cm. The one being built for windows has about 4 cm. A lamp's shadow has
  64 × 64 cells for each of six directions, so its edge looks like steps.
- **Shapes:** a wall, beam or shelf is a plain box with razor-sharp edges, near and far. Trim already disappears with distance, but
  nothing gets finer when you come near.

## Wanted

The nearer you are, the finer it gets, without seeing it change. The room you stand in gets the most. What is far or behind a wall pays
for it.

1. **Materials, first, because it shows most.** A second, fine picture for each kind of material (wood fibre, pores in stone, scratches in
   metal, weave) that repeats every half metre and fades in within about 3 m. It changes color a little, and bump and shine more. The
   device makes it, so worlds don't grow. Buildings first: the shader for the ground has almost no room for another picture.
2. **Shadows.** The same amount of memory, spent nearer: the window's sun map covers the room you are in and not 16 m around you, and the
   nearest lamp gets larger faces than the others. Soft edges, sharper where the thing touches the floor.
3. **Shapes.** Close pieces get a small bevel that catches light, rounder pipes and rails, and the fine parts of trim. A few metres away
   they go back to the simple shape. It works for what a room is built from, not for each model by hand.
4. **Later: depth in brick and stone** that shifts as you move, on top of the fine picture.

## Done looks like

- Before and after at 0.5 m, 1.5 m and 4 m from a wooden wall, a stone wall, a door, a shelf and a lamp, looked at by the owner.
- Walking from 6 m to a wall shows no jump, no shimmer and no line where the detail begins.
- On a Quest 3S at 72 pictures a second in the cabin and the bunker, each part measured on and off. What costs too much gets a cheaper
  version there by itself.

## It must not

- Grow a saved world or change how an old world looks from a distance.
- Slow a terrain stroke or the opening of a world.
- Need work by hand: a builder gets it for every wall without a setting.
