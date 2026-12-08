# The Cyberspace door: hyperspace inside, warm neon art deco round it

Asked by the owner on 2026-12-08, with a picture
([`pictures/cyberspace-door-owner.webp`](pictures/cyberspace-door-owner.webp)):

> "Id like for the door to Cyberspace to look unique and different that the other doors. This one should look like
> going into hyperspace inside it and it should adjust based on the angle its being seen from. And i want it a bit
> taller by default than the other doors. And this door should look consistent from the home or any other world that
> links to it. Like a cyber art-deco hyperspace door."
>
> "with the warm neon"

## Which door it is

The door to the visitor's **main place**: the place a client names as `main` in the arrival it writes
([`cyberspace-is-the-main-world`](../backlog/cyberspace-is-the-main-world.md); BitPortal's is Cyberspace). The kit
already knows that address for the Travel tab's first row, so it draws this door wherever a door leads there: in
the Room (Home), in any world's hall or own doors, under the shell or opened by itself, and in the engine script and
Godot. The kit still never names BitPortal: whatever a client's main place is gets this door. A world opened with
no client above it uses `sites.json`'s main place, as its Travel tab does.

It is the one door that does not follow `DOOR_LOOK` ([`door-title-and-world-details`](door-title-and-world-details.md)):
every other door changes when that switch does; this one stays itself.

## What it looks like

As in the owner's picture:

- **The frame:** a tall round arch of brushed metal, with a second, lower arch standing either side of it like
  wings, and three short stepped spires rising from its crown. Every edge is a line of **warm neon**: amber to soft
  gold, the light of the picture's frame, never the cool cyan of the rest of Cyberspace. It lights the floor
  beneath it with that warm colour.
- **Inside:** hyperspace. Streaks of blue-white light rushing out of a dark centre, a tunnel of stars seen from the
  inside, with a blue glow where the opening meets the floor.
- **Taller:** 1.25 times the height of a standard door, the same width. Its door title stands above the spires.
- **Its title:** "Cyberspace", or the main place's own logo when its announcement gives one (the door title
  design), in the same warm neon. Pointing at it opens the details, as for every door.

## Seen from any angle

The tunnel is drawn as depth behind the opening, not as a picture on it. Its streaks are found along the eye's own
line through the door, so walking round it shows the tunnel turn, its centre stays deep inside, and from the side
the far end is hidden by the near rim. In a headset each eye looks along its own line, so the depth is real. One
drawing for every mode, sized to the device:

- **Desk and headset:** the full tunnel, a few hundred streaks.
- **Phone, or a device the world marks as its weakest:** fewer streaks, the same look.
- **Reduced motion** (the page's or the visitor's setting): the streaks stand still; the turning with the angle
  stays, since it moves only when the visitor does.
- **Godot, or anywhere the drawing can't run:** a still picture of the tunnel in the same frame, the same height.

Going through it is going through any door: the same press, the same walk-in, the same way across.

## Who and in what order

1. **The NSWP builder, in the kit:** the main place's door (frame, tunnel, height, warm neon) in the Three.js
   page, the engine script and Godot, with a trial that looks at it straight on, from the side and from close in, at
   a desk, on a phone and in the made-up headset. The kit docs, the template's README and the bitportal-kit skills
   say which door it is. It goes with `DOOR_LOOK`, since both change the door drawing, after the kit release that is
   waiting on the Cathedral's memory.
2. **BitPortal** takes it in the Room and Cyberspace's own doors once that kit is vendored; Cyberspace itself has
   no door to itself.
3. **The owner's Quest 3S** has the last look: the depth in a headset is what this is for.
