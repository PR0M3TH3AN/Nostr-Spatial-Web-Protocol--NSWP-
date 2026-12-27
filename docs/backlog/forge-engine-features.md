# The Forge: features seen in another web engine, for a Quest and for building in VR

- **Asked:** 2026-12-26, by the owner, with a comparison of the Forge and a video tour of another web engine: "This is some features from a
  rival web based engine i want to make sure we have equivalent features as well. Only things in our engine need to be tuned to run on
  quest 3S and highly performant and easy to create and use in the VR editor." Then: "delegate all this stuff to as many sessions as you
  think it needs".
- **Which of it matters most to the owner:** "some of it like subsurface and PBR and indoor dynamic lighting from  exteriour sunlight and
  the volumetric sky/clouds and also the AI scripting system was pretty cool".
- **State:** divided on the same evening. Ideas only: no code, name or picture of the other engine comes into ours.

## Being built, each in a session of its own

| Wish | What it means here | State |
|---|---|---|
| Sunlight in rooms, bounced light, reflections, light through stained glass, shutters, soft light from areas | [Rooms with depth](forge-rooms-light-and-reflections.md) | building; the first two rounds are done, off |
| Materials: fine detail up close, PBR, clear coat, brushed metal, light through wax and skin, glass, variations | [Close-up detail](forge-close-up-detail.md), [PBR](forge-pbr-materials.md), [depth](forge-parallax-depth.md); in the layer editor, never only in a node editor | begun 2026-12-26 |
| **Fog and sky as one air.** The owner, 2026-12-27, about a picture of the storm: "the fog and the sky do not look unified correctly" | Fog takes one colour for every direction, while the sky behind it has another in each. Far ground, trees and rain must fade into exactly the sky behind them, by day, at sunset and in a storm. The live Forge has the same fault in rain and fog | begun 2026-12-27, goes out before the storm |
| Clouds with a body, their shadows on the land, fog in valleys, storm fronts, looks at one press | The whole world answers when a cloud passes over the sun | begun 2026-12-26 |
| Agents that build and script | Search everything there is, build in many steps with one Undo, know what it costs a Quest and take something back, rules with conditions and delays: [agents build too](forge-agents-build-too.md) | begun 2026-12-26; the door for real agents stays shut until streamed saves are in |

## Later, in this order

These begin when a session above has finished, because they need the same files or depend on it.

1. **Ways to look:** shape, roughness, depth, light and reflections one at a time, and a measure of what each part of a picture costs, on the
   wrist too. It helps every session above.
2. **Rocks** made one at a time and changed by hand (with the [landscape wishes](forge-landscape-wishes.md)).
3. **Movement for characters:** begun on 26 December in a session of its own, see [characters that move](forge-characters-move.md).
4. **Things that break:** today's breakable things, for models made in the Studio too.
5. **Sounds made in the Forge.**
6. **Vehicles:** suspension, gears and engine, for the [island game](forge-island-game.md).
7. **Films:** cameras, shots in a row and a finished film.
8. **One look at a screen for desk, phone and wrist together,** with the [game UI editor](forge-game-ui-editor.md).

The other engine's terrain, plants, roads and physics are no reason to build ours anew.

## It must

- Hold 72 pictures a second on a Quest 3S, with a cheaper version there by itself.
- Be made and changed in the headset as easily as at a desk, and by an agent with the same command.
- Leave an old world as it looks until its maker presses something.
- Stay behind terrain sculpting and streamed saves, which come first.
