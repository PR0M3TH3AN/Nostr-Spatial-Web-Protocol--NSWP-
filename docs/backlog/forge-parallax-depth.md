# Forge: real-looking depth in surfaces up close (parallax)

- **Asked:** 2026-12-24, by the owner, in the Forge session: "I wonder if we can support in our procedural physically based
  material system and our old standard material system, if we can support generated normal maps, bump maps, and specular
  maps, and roughness, and all that sort of thing. And I'm sure we probably do already, but I'm just making sure. And then
  I wonder if we could also support parallax occlusion mapping. That's a really cool effect, and if it's within our budget
  to do some of that stuff on really close textures, and related to the Unreal detail that I wanted to add at some point,
  that would be really cool, and make things like sand or snow textures or bullet holes in concrete or something. Give them
  all a little bit more depth and interest as the player is looking at them nearby?"
- **Who:** the Forge session.
- **Moved up:** 2026-12-27, by the owner, for brick, cracks, chipped concrete, plaster breaking off, bullet holes and tiles, then ground, mud,
  snow and sand.
- **State (2026-12-28):** concrete, brick, tiles and damage are built for the guard room on `claude/forge-close-up-materials-xrwded`, in
  another way than proposed below: holes worked out exactly instead of searched for, and damage as real shapes. See
  [the close-up test](../forge-close-up-test.md). Ground, mud, snow and sand are not built.
- **Asked again for the ground:** 2026-12-28, by the owner: "Can we make sure our ground material also has a nice detail layer for the very
  close LOD. And we talked about some materials like rocks, sand, some grases or moss and stuff also have a paralax map so ground could look
  really nice near the player?" Given to the materials chat the same day: depth within about 2.5 m, bumps to 6 m, beyond that today's ground;
  pebbles, sand, broken rock and moss first. Every world gets it and no saved world changes. A material's `depth` is in world format 36.
- **Related:** the fine detail layer in [forge-paint-like-a-brush](forge-paint-like-a-brush.md), which should come first;
  [forge-pbr-materials](forge-pbr-materials.md); [forge-lights](forge-lights.md).

## What the Forge has today (read from the code)

| | Layered materials (ground, buildings) | Studio models (PBR, Enamel finish only) |
|---|---|---|
| Color | yes, generated | yes, generated |
| Bump | yes: a height for each pixel, generated | yes, generated |
| Roughness | yes, generated | yes, generated |
| Specular | yes, generated | no, metal instead |
| Reflection | yes, generated | no |
| Metal | no | yes, generated |
| Normal map | no: worked out from the height as the picture is drawn | no: the same |
| Depth that shifts as you move (parallax) | no | no |

- PBR for ground and buildings is decided but not built.
- Marks such as "Impact" and the cracks are flat pictures. They have no bump, no shine and no depth.
- Normal maps from other programs can't be imported.

**The good news:** every generated material already carries its height, which is what parallax needs. Worlds wouldn't grow
for it, because the device makes the pictures itself.

## Wanted

1. **Sharper bumps, close up.** Today's bumps come from pictures of 128 × 128 pixels over 4 m. The fine detail layer
   brings the sharpness; without it, parallax would only shift something soft.
2. **Depth in marks first: bullet holes, chips, cracks, potholes.** They cover few pixels, so the cost stays small, and a
   hole gains the most from depth.
3. **Then sand, snow, brick, cobbles and rock,** on the ground and walls within a few metres of the person.
4. **A "Depth" slider** beside Bump in the layer editor, for both kinds of material. At 0 nothing is drawn differently and
   nothing costs more.

## How (a proposal, not tried)

- **Simple parallax** shifts the picture once by its height: about one more picture read. Unreal calls it Bump Offset. It
  suits sand and snow.
- **Parallax occlusion** feels its way into the height in several steps, so that a brick hides the joint behind it. Each
  step is one more read. It suits bullet holes and deep joints.
- Both fade to today's bumps after 2 to 3 m, and at flat angles, where the trick breaks down.
- Each eye works out its own shift. In VR that is what gives real depth, and it also shows a wrong shift at once.
- Over its budget on a Quest, a world takes fewer steps, then only bumps. The builder can preview that.
- Limits that stay: outlines don't change (the edge of a wall stays straight), and feet stand on the flat ground.

## What others say

- Meta's list for Quest and PC headsets names parallax mapping among the effects to avoid, as inefficient
  ([Meta][meta]). It gives no figures. So: small areas, close up only, measured before it is offered widely.
- Epic warns that too strong a shift makes a picture "swim", and that the illusion can break down when you look along the
  surface ([Epic][epic]).

[meta]: https://developers.meta.com/vr/documentation/unity/unity-best-practices-intro/
[epic]: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-bump-offset-in-unreal-engine

## Judge it by

- One wall with bullet holes, one patch of sand and one of snow: pictures at 30 cm, 1 m and 3 m, before and after.
- The time for a frame with the surface filling the view: bumps alone, simple parallax, and 4, 8 and 16 steps. On the
  laptop to rank them, then on a Quest 3S, which decides.
- In the headset: does it look like depth with both eyes, without swimming, and with no visible line where it fades?
- A world saved before this looks the same.
