# Cyberspace: a world just for search, laid out as a crossroads of doors

- **Asked:** 2026-12-02, by the owner, with a pencil sketch: "Can we make a
  new world just for search called "Cyberspace" and let's make it look like
  this. The wireframe neon cyber look please".
- **Who:** a design first: where it lives (below), then the scene. The kit's
  hall of doors (`a-feed-of-doors`) is what lines its corridors.
- **State (2026-12-08):** live since kit 0.114.0 (BitPortal 303 to 306,
  merged 2026-12-03), its three arms the kit's halls of doors since
  BitPortal 308, and its own address since kit 0.115.0 (`enter-cyberspace`).
  Earlier state: briefed 2026-12-02, first in the order. The owner: "Let's focus on
  this first next. Getting the feed algo, hashtags, user raiting and search and
  stuff working next." Taken as a place of BitPortal's (the recommended answer
  below; he can still say otherwise). BitPortal writes the plan for the place,
  the search and the ranking; the NSWP builder proposes the kit's hall of doors;
  the orchestrator puts the two together and gives the names.

## The sketch, in words

Seen from above at an angle, on a grid floor:

- **Two long corridors crossing,** each lined on both sides with arched
  doorways close together, running off into the distance.
- **Spawn:** a rounded platform at the foot of one arm, near the crossing,
  where a visitor arrives.
- **A search panel** standing at the crossing, with a box to type in and a
  few round buttons.
- **Arrows from the panel** down three of the arms:
  - **"Saved Doors"**: the arm to the left of the panel.
  - **"Feed"**, labelled with what sorts it: "Hash tags", "Friends saves",
    "User raiting" (the arm to the right of the panel).
  - **A third arm**, unlabelled, beyond the spawn: read here as the search's
    own results, lined with the doors a search found.
- **The look:** "wireframe neon cyber": a glowing grid floor and doorways
  drawn as lit edges on dark.

## What is already there to build on

- Announced worlds and lists of worlds are signed notes; BitFeed already
  ranks the portal's doors (`a-feed-of-doors`, "What is already there").
- Door ratings are in the kit (`createDoorRatings`, a rating kind).
- A visitor's saved doors and the lists and people they follow are kept by
  BitPortal, on their device and their relays.
- The feed of doors was decided on 2026-12-02 as an endless hall: the
  lists they follow, then worlds announced by people they follow, then the
  newest; strangers' worlds only where their site vouches; a stranger's
  door picture held until asked for. Cyberspace is its shape.

## The question for the owner

Where it lives:

1. **A place of BitPortal's** (a door in the visitor's room leads there, at
   the portal's own address). Recommended: it knows their saved doors,
   follows and ratings as the room does, with no world given anything new.
2. **A world of its own** at its own address, like the Grove. Then it is
   another site, and reading someone's saved doors or follows would be a
   new permission at their sign-in address.

## It must not

Send what anyone searches for, looks at or walks past to anyone (the
ranking and the search run on their device, as the feed's do); show a
stranger's door as vouched for; or open a world without the Airlock.

## 2026-12-02: built and live; the owner's later answers

- **Live since kit 0.114.0** (BitPortal PRs 303 to 306): a place of
  BitPortal's (a second scene of /walk/), its doorway in the room, the
  search panel (search on the device, nothing typed sent), the Feed arm
  (Hash tags, Friends saves as public signals, User rating; BitFeed
  recipes), Saved Doors. Its doors are still the room's own; the kit's
  halls (`createDoorHall`, `followHall`, live in 0.114.0) are BitPortal's
  step 4.
- **Strangers:** the owner, shown that this copy shows only the operator's
  listed worlds: "yes go with your recommendations". Cyberspace's
  "Include worlds from strangers" switch, off by default, adds announced
  worlds whose own site vouches for them, none marked for adults, pictures
  held. Everything outside the switch keeps `allowListOnly`. Built on a
  branch, held until the operator's block list applies through BitFeed.
- **BitFeed:** the owner, asked about admin lists: "as an admin, i should
  be able to maintain a list that bitfeed looks at for allowance", "I want
  to keep it a vendored tool like we do bitlogin", and "i want bitfeed to
  be its own feed alog and access control system that any app can use
  including bitportal and update it and bitportal so that bitfeed is as
  good as it can be and bitportal takes advantage of its features and
  benefits from bitfeeds advancemetns." A BitFeed session was started the
  same day; its plan is approved (versioned releases like BitLogin's, an
  `enforce` stage no recipe can remove, `@bitfeed/access` reading BitGate's
  signed lists, BitPortal's scorers moved into BitFeed as shared
  providers). PRs go to BitFeed's `next` branch; merging to its main
  deploys feed.bitblocks.network and is the owner's word.

- **The feed holds still while you walk** (the owner, 2026-12-08): "the
  feed in the cyberspace seems to refresh and load all the doors again
  when i press to walk forward or move in the world. Can we make sure this
  shutter or refresh only happens in the initial load unless the user
  clicks a refresh button on the feed controls? (add a refresh button as
  well)". So the Feed's doors are fetched and laid out once, on arrival.
  Walking, turning or any other move never reloads them, and no door
  flickers or is drawn again from nothing. New doors come only from a
  **Refresh** control in the Feed's own controls, pressed by the visitor,
  in every mode (desk, phone, headset). Doors coming nearer still sharpen
  as before ("always soft" stays). With BitPortal.
