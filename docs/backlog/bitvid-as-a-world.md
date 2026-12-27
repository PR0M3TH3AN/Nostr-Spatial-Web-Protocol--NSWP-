# BitVid as a 3D world: a video feed walked through, and a large theater

- **Asked:** 2026-12-03, by the owner, as a question: "I want to ask, with
  no intention of doing this at the moment, but could Bitvid be a 3D
  world with a video feed algo in 3D and a large theater? Would we need
  to refactor bitvid to do this from its main domain so it serves the 2D
  site and this 3D world in the same domain?"
- **Asked again:** 2026-12-26, by the owner: "just wondering, could bitvid also be a bitportal world where we can see and play videos
  with other users all synced together in the room watching the same video? On a large screen or something?" Answered yes, with the
  approach below. First step: one theater, one video, two people in step, tried on the Quest. After terrain and streamed saves.
- **Who:** nobody yet. BitVid's own repo and session when it is taken up;
  the NSWP builder for what the kit lacks (video on a screen, a hall of
  posters, playback kept in step).
- **State:** the approach is decided, and it waits. The owner,
  2026-12-03, on the answer below and the four ways of showing video:
  "nice! Document this as the approach id like to take when we get into
  bitvid once all this is built out." So when BitVid is taken up, this
  file is the plan to start from: the world at a path of BitVid's own
  domain beside the 2D site, and video shown by the host's permission
  where there is one, a media layer in a headset where there isn't, a
  cut-through on a flat screen, and no relay of ours. Not briefed: it
  comes after what is being built now.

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

## Video from a host that doesn't allow it, in a headset (asked the same day)

The owner: "so are there any solutions to the html video streams in vr? I
cant assume all hosts will just allow videos to bitportal. They are
already allowed in bitvid. So they are openly accessable videos. Is there
a reliable way to port them in somehow?"

Answered, from the browsers' own documents, not yet tried on a headset:

1. **A host that allows it** (CORS): the video is drawn as part of the
   world, like any picture. Blossom servers must send that header on
   every response by their own rule (BUD-01), and BitVid's torrent road
   through its service worker counts as the same site.
2. **A host that doesn't, in a headset: a media layer.** WebXR Layers lets
   a page hand the plain video element to the headset's own compositor,
   which shows it on a flat or curved screen in the world. The page never
   reads the picture, so the host's permission isn't needed: Meta's
   documentation for the Quest browser says any video works, cross-origin
   and streaming included. It is also sharper than a video drawn into the
   world. Not every browser has it, and the kit has none of it today.
3. **A host that doesn't, on a flat screen:** the real video element sits
   behind the world's canvas and the theater's screen is a hole cut
   through to it. No permission needed, and things in front still cover
   it.
4. **Not recommended: a relay of ours** that fetches each video and
   serves it again with the header. It works everywhere, but we would pay
   for every byte of video and become the one serving it.

What a media layer and a cut-through can't do: the world can't read the
picture, so no light from the screen on the room, no reflection, and no
still taken from it. Stills for the hall of posters have the same
permission problem and no media layer to fall back on: a poster without
permission shows the title on a plain card.

To be checked when this is taken up: on the owner's Quest 3S, that a
video from a host with no CORS header plays in a media layer; and which
other headset browsers have media layers.
