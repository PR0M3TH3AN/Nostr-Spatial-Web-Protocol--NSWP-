# A flashlight on a held thing, with real moving shadows

What counts is the look: hard shadows of everything in the cone, sliding over the walls as the hand turns. Which held
thing has a lamp, and whether it is on, comes from the kit (`packages/sdk/src/held-lamp.ts`).

## The Forge

**How its light gets to every material.** As one of three's own spotlights. Three writes its place, direction and
color for each eye and gives every lit material (walls, ground, plants, characters, items, hands) a program with one
spotlight more. So nothing is added to any material by hand, and a program without the flashlight has no line of it.
Three's spotlight code is not run for it: a mark on the light (`decay` below 0) sends it to ours.

**How the depth gets in without a new picture.** As proposed: a tile beside the sun's own depth picture, read by the
sun's own comparing sampler. Three's shadow pass can draw several views into one picture, so the flashlight is the
sun's second view: it takes along what casts, cut-out leaves, bones and instances as they are. The sun's part is not
drawn again: the pass is cut to the tile (scissor), and the sun keeps its cached picture. Where the sun throws no shadow
(at night, on a headset) the flashlight has the sampler to itself.

A wall at night has sixteen pictures already, without the sun's. One goes out of the lit program: the mirror picture of
the room somebody just left, which is only read for the moment in which one room's reflection takes over from another's.
With the light on, the new one comes up without the old one under it.

- The tile's place comes from the picture's size (`textureSize`), its axes from the lamp's direction. No uniform is
  added but the seven rows of a three spotlight, no uniform array of our own.
- 512 points on a headset (4 reads), 1024 on a computer (9 reads). One drawing for both eyes.

**The beam** in fog, rain and dust is worked out in the pixel of whatever stands behind it: how much of the cone lies
between the eye and that surface, with a few looks into the same tile, so that things throw shafts of shade in the air.
No shell, nothing laid over the picture, nothing read from the finished picture.

**Off** it costs nothing: the light is not in the scene, so the programs are the ones from before, and the sun has its
old picture back.

**The first press.** As soon as a thing with a lamp lies within 8 m for the taking (`kit.layItem`), or somebody takes one, the second set of programs is made beside the one in
use, one in a picture, and the drawing of depths is made ready as well. Each is also drawn with once where it covers
nothing: a browser that is new to a program ends its work on it only when it is used again after its first drawing. Pressed
earlier, the lens glows, "Flashlight warming up…" says for up to five seconds why it is dark, and the light comes by itself; pressed again, it is off
(`HeldLamps.ready`, which whoever makes the light sets; `awaits` and `nearby` for what lies there).

**Who casts:** everything solid the lamp lights, however the sun treats it: `castingBodies` lends a shadow to what the sun's
picture leaves out for its cost (furniture, room pieces, small things, low plants, visitors, items) and takes it back before any
other light's depths are drawn. `flashlight-casters.ts` holds the exceptions and the shapes: leaves, ferns and flowers throw their cut
shape and sway as they are seen to, and a tree's far picture is turned to the lamp for it. Left out: grass, what one sees through, the
inside of a crater (its wall throws one), the thing the lamp is on, and this visitor's own hands and controllers. Whatever says `nswpNoLampShadow` in its
`userData`, and all that hangs on it, is left out too. Two things of the same material share which of their sides are
drawn, so a wall's material is never turned for a shelf that is made of it.

**Where the light starts:** at the lens. In a headset the hand has it there. At a desk and on a phone it is where the lens is drawn, so light, beam,
glow and shadows agree while the thing sways, is turned or is reloaded (`atLens`), but for three things. With the sights up the lens is all
but on the line of sight, where every shadow hides behind what throws it: there the light stands 13 cm beside that line, to the lamp's own side.
Near a wall or a piece of furniture, or drawn into one, it steps back along the line from the eye, so it is still seen where the lens is. And its middle meets what is looked at.

**Its shape:** one light, one depth picture. A bright middle of some 30 degrees runs out into a weak spill of 68, with no edge.

**No ripples, no gaps:** a point is held off the face that is really there, not off its smoothed normal, by what the reads reach along the
slope (the sine of the angle): a centimeter at a slant at 2 m, next to nothing from straight ahead. So a thing 2 cm thick shows.

**Other people's:** the nearest two, without shadows, as two more spotlights (a set of programs of its own, made only
when somebody else here has a lamp). Their reach ends behind the wall they point at.
**Still open there:** only the middle of the cone is looked along (`wallAhead` in `flashlight.ts`), so in a passage their light also falls on what is behind
its side walls. The shortest of five looks is no way out: one of them always meets the floor some 3 m ahead, and a lamp before a doorway would go dark behind it.
What would do: four more looks along the cone's edge, up, down and to both sides, and in `fgTorchLight` a light that ends to each side at the plane
its own look met, softened over some 20 cm. That is one more vec4 for each of the two in every lit program, with the headset at 194 of 224.

**What comes and goes while a lamp shines** has its other programs made as well, for the picture the lamp goes out in, and for somebody else's going on or off. The scene
is gone through for that only once something new was drawn (`drawnSoFar` in `lit-ready.ts`). As soon as a picture is drawn, the sun and all that was
lent a shadow are as they were (`undo`), so what the world changes before the next picture stays.

**A photo** taken with the kit's camera is lit as the visitor saw it a moment before, from where their light stood then (`isPhoto`). A mirror's or a thumbnail's picture isn't.

**What isn't lit by three's lights** reads one set of numbers for this visitor's own lamp, with one question a pixel or
corner while it is off: the sky (the beam before it), water (glint, foam, beam), falling rain and snow, and the puddles,
where the round light on the wall ahead glows like any other lamp.

**Shared files touched:** `light-lod.ts` (one import), `forge.ts` (the calls once a picture), `atmosphere.ts`, `water.ts`,
`weather.ts`, `wet-floor.ts` (as above), `glazing.ts` (a wheel's own look at the first spotlight), `room-capture.ts` (the
picture that goes out), `main.ts` and `preview-main.ts` (the kit makes no light here). All else is in `flashlight.ts` and
`flashlight-shader.ts`.

## Kit worlds

The same light as a plain three spotlight with three's own shadow, and a small picture for the lens (bright middle, faint
ring, soft edge). Made ready when somebody takes a thing with a lamp, by the same rule: the programs first, then the light.

## Limits it is held to

224 fragment vectors, 256 vertex vectors, 16 pictures (`trials/forge-headset-limits.mjs`), at most 1.5 ms of graphics on a
Quest 3S while on. A computer can only give the share of a picture's time, measured on and off in one page.

## Figures

Measured on a laptop with other work on it, 2026-12-29. **Nothing here was measured on a Quest 3S**, so whether the 1.5 ms
are kept isn't known. The share a picture gets dearer is the only thing to carry over, and only roughly.

| Graphics time the lit lamp adds to one frozen picture | computer, before | computer, now | headset, before | headset, now |
|---|---|---|---|---|
| Guard room | 2.1 ms | 1.8 ms | 1.7 ms | 1.8 ms |
| Cabin at night | 1.3 ms | 1.7 ms | 1.1 ms | 1.2 ms |
| Woodland at night | 4.6 ms | 3.7 ms | 4.2 ms | 2.4 ms |
| Four characters on open ground at night | 1.4 ms | 0.9 ms | 0.9 ms | 0.7 ms |

"Before" threw only the sun's own shadows, from the lens, in a cone of 45 degrees. "Now" everything solid throws one, in a cone of 68. The
headset is a simulated one, on the laptop. The headset's columns are the middle of two rounds each, old, new, new, old; the computer's "now" was taken later the same
day, after the beam had been made cheaper. More that casts means 21 more draws and 26,000 more triangles in the guard room, and 4 and 18,000 in the woodland.

What was dear at a computer was not the shadows but the beam in clear air, which nobody notices: seven looks into the depth picture for each of the
leaves that lie one behind the other. That was 5.4 of 7.5 ms in the woodland. Clear air now has three looks and asks for no shadow, fog has five.

- **Off:** 0 numbers of the picture differ, at a computer, by day and in a simulated headset.
- **First press**, in a browser new to the page: the first lit picture took 143 ms in the simulated headset before each program
  was drawn with beforehand, and 33 ms after. In the trial the longest picture at the press is 34 ms at a computer (33 with
  nothing pressed) and 48 ms in the headset (50 with nothing pressed).
- **Most in one program,** with three lamps lit, in 35 places (17 of them last checked before main was joined): 203 of 224 fragment vectors (cabin), 92 of 256 vertex vectors
  (Bellwater), 16 of 16 pictures (the guard room with everything on, and daylight).

## To hold it before its item is signed

`node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --library --build-mode --rifle-to-try=https://<a preview>/<folder>/` builds into
`.shots/forge-rifle-to-try`: the folder, to lie beside what that preview has already, and a `vercel.json` with the rules for it (each starts with the folder's
name; they go after the preview's own). `https://<a preview>/<folder>/` is the guard quarters, with the rifle on the desk to pick up, fire, reload and light. The slash at
the end is needed. The item is signed as it is built, by a key made for that build and forgotten, and lies in the build's own files with its model, script and sounds. The
kit checks it as it checks one from a relay; it is only asked for in the page first (`sites/shared/item-notes.ts`). No relay is asked about it. At any other
address than the one named, and in every other build, the rifle on the desk is only to look at. `trials/forge-rifle-to-try.mjs` tries it at a desk and in a
simulated headset.

- Nobody's bag is used on that page, whoever is signed in: it isn't read, nothing is put in it, and nothing goes along through a door (`itemNotes` in
  `sites/shared/world.ts`). The rifle lasts as long as the visit, and other worlds don't know it.
- The page is the guard quarters in everything, their finished light too: `sites/forge/src/address.ts` says which page this is, and what needs to know asks there.
