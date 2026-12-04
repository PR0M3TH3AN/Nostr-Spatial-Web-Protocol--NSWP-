# BitVid as a 3D world: a video feed walked through, and a large theater

- **Asked:** 2026-12-03, by the owner, as a question: "I want to ask, with
  no intention of doing this at the moment, but could Bitvid be a 3D
  world with a video feed algo in 3D and a large theater? Would we need
  to refactor bitvid to do this from its main domain so it serves the 2D
  site and this 3D world in the same domain?"
- **Who:** nobody yet. BitVid's own repo and session when it is taken up;
  the NSWP builder for what the kit lacks (video on a screen, a hall of
  posters, playback kept in step).
- **State:** an idea, answered the same day. Not to be done now, by his
  word. Not briefed.

## The answer given (read at bitvid 59c2c1cf, kit 2bc285a0)

**Yes, and without refactoring the 2D site.** BitVid is a static site of
plain pages built to `dist` (no framework), with a service worker for its
torrent playback and BitLogin vendored. A world is one more page at a
path of the same domain, built from the kit, sitting beside the pages
there are.

What it needs:

- **A page at a path** (say `/world/`), added to BitVid's own build; the
  domain's `/.well-known/nswp.json`, which is how a world's site vouches
  for it and is one file for the whole domain; and a signed announcement.
- **Content rules for that path only.** BitVid sends one rule today
  (`frame-ancestors *`); the world's page gets its own row, and the 2D
  site's stays as it is.
- **Video on a screen in the world.** A video drawn in 3D must come from
  the same site or from a host that allows it (CORS), or the browser
  refuses to draw it. BitVid's torrent playback comes through its own
  service worker, so that road works as it is; a video straight from a
  maker's own host works only where that host allows it. In a headset
  there is no flat page to fall back on, so this decides what can play
  there.
- **The feed as a place:** the kit's hall of doors is the pattern: a hall
  of posters, each a video's still, the nearest few lit; walked up to and
  pressed, a video plays there or is sent to the theater. BitVid's own
  feed engine ranks it.
- **A theater everyone watches together:** the kit's rooms carry who is
  there; what is new is keeping playback in step. Best by the clock (a
  programme with start times, each viewer working out where it is), so
  it holds with a full house and nobody has to be the projectionist.
- **One video playing at a time** near a visitor, stills for the rest:
  decoding video beside drawing a world is the cost on a phone and a
  headset.
- **BitVid's own moderation and block lists** apply in the world as on
  the site.

Kept in mind for then: BitVid's service worker covers the whole domain,
so it must not keep the world's files wrongly; BitVid's own lints (file
size, inline styles) need the vendored kit left out; and its other way
of deploying (the site as one archive) must carry the world too.

A sub-domain of its own would also work and keeps the two apart, but his
question was the same domain, and the same domain keeps the torrent
service worker and is one place to find.
