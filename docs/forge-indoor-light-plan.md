# Forge indoor light: the plan to try in one room

**Built for the guard room on 28 December, see New shadows in `forge-room-shadow-test.md`, with these changes:** the real map is a cube, redrawn a face at a time, and not one wide view, because the ceiling lamp lights things all round it. The shaders use 15 fragment textures and 17 in all, not 16. Memory is 15 MB for the room's surfaces, not 3.8 MB a picture, since four lamps' shares, furniture volumes and two pictures of light add up.

The plan as it was. It answers the laptop run of `forge-room-shadow-test.md` and what was wrong with the look of both kinds of shadow. Base: `codex/forge-quest-join` at 9eaec9d5e.

## Why the shadows look wrong

- **Furniture casts one box.** `roomCasters` (`studio-instances.ts`) hands over a single box for each placed model, from the whole model's half size. In the guard room the bunk, desk, locker and radio are placed models, of 42 to 51 parts each. The bunk is a solid block to every lamp: its beds are inside their own shadow and the wall behind it is black. The baked picture used the same boxes, so it looked the same. A model tilted off upright gets a still larger box along the axes.
- **Walls and thin brushes keep their own boxes**, turned about Y, and are never merged. Two gaps: a ramp counts as its whole box, and free shapes (`sketch`) cast no lamp shadow at all. The guard tour has neither.
- **Too few samples.** A lamp's face has 48 samples, or 95 for the lamp in focus: 12.5 or 6.3 cm apart at 3 m. The baked picture has 4 cm cells. A 3 cm rail falls between.
- **Moved off the contact.** The live map lets light in over the first 0.5 to 4.5 cm behind an edge, and the baked read starts a whole cell (4 cm) off the surface. Both lift a shadow off its foot.

`Now` and `true shapes` were drawn side by side with the room's own shaders in software. With true triangles the beds are lit and the ladder and rails cast their own shadows.

## The design

1. **Fixed lamps on fixed things are baked, with true triangles.** Two pictures on the surfaces: the light of all fixed lamps with its bounce, and, for up to four lamps at each place, how much of that lamp gets there. 2 cm a sample. The guard room has at most 230 m2 of brush faces, hidden ones included, and 56 m2 of furniture: at most 3.8 MB a picture without compression, mipmaps included, and about a quarter of that with it. The 4 cm volume was 35 MB for three rooms.
2. **Near you, one lamp is real.** The lamp that gives most light around the player gets one 1024 map, drawn by the graphics chip from the real meshes, fixed and moving, through one wide view (about 110 degrees) aimed at the space around the player. Six faces are not needed. From a ceiling lamp that is about 6 mm a sample on the floor. It is read with hardware depth comparison and four taps, and drawn again only when a caster in it, the lamp or its aim moves.
3. **It gets cheaper with distance.** Sharp up to about 3 m, blended into the baked picture by 5 m, and for moving things into the soft box or contact blob, gone by about 8 m. The blend is a weight on distance and on the edge of the view, so nothing switches.

### Not dark twice

    light = baked(all fixed lamps) + chosen lamp x (seen now - seen when baked) x near

`seen when baked` is that lamp's own channel, `seen now` is the real map, `near` runs from 1 to 0. Where both say shadow the difference is 0. Where a crate has moved away, the lamp's light comes back. Only one lamp is worked out for each pixel instead of four.

### Changing lamps without a flash

Today a lamp whose map isn't ready is drawn dark (`if(source.w<0.)return 0.`). Here `near` goes to 0 over about a quarter of a second, the map changes lamp, and `near` comes back. What shows in between is the baked picture. The worst that can happen is that a moving thing has a soft shadow for a moment.

### Textures

The wall shader is at the limit of 16. Three go (the live lamp maps, the bounced light and the 4 cm volume) and three come (light, lamp shares, the real map). So it stays at 16.

### On Quest

- The extra pass has to come before the eyes are drawn, never between. Leaving and coming back to the eyes' picture costs a copy each time. Meta gives about half a millisecond an eye for that on the first Quest.
- Meta's WebXR guide warns of lamps that cast shadows in all directions, since each needs six maps, and suggests one directional or point light beside costly materials. One lamp with one view fits that.
- Meta's rendering sample keeps baked shadow edges sharp close up by storing them as a distance, for the same memory as an ordinary light picture. With a real map near by, the 2 cm picture isn't seen from close, so this is the fallback if the real map costs too much.

### Budget, not measured on Quest

1.5 ms of graphics time for near shadows in the guard room on Quest 3S: 0.7 for drawing the map while something moves, 0.8 for reading it. Over 2 ms, or a missed frame while a crate slides, and the real map is given up for the distance picture with soft boxes for what moves.

## Libraries

- **three-mesh-bvh:** useful now that exact triangles count, for the rays of the bake. The room has 12,792 triangles, and a tree of thirty lines did 5 million rays in 20 s, so it isn't needed for the first room.
- **xatlas-three:** only for curved furniture, whose surfaces have no flat layout of their own. Walls and floors are rectangles.
- **A ready baker:** still no. It knows nothing of Forge's surfaces, stained glass or bounced light.

## Order

1. `sh trials/forge-room-parts.sh` on the laptop: what the walls cost before any lamp shadow.
2. The design above in the guard room only, beside live, baked and none in the same switch.
3. The same room timed on Quest. Only then other rooms.
4. The largest part of the wall shader's own cost that step 1 shows.
