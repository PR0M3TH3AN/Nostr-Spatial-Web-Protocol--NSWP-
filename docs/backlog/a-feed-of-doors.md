# A place whose doors load like a social feed

- **Asked:** 2026-12-01, by the owner, to the orchestrator: "I'd also like
  to decide how we will build an environment that can load in doors like a
  social feed using announced worlds and bitfeed."
- **Who:** a decision by the owner first (the questions below). Then the
  kit (the place and its doors) and BitPortal (what feeds it).
- **State (2026-12-08):** live: the kit's hall of doors since kit 0.114.0 (NSWP 886, 887, 888; its end words, NSWP
  902, kit 0.115.0), and BitPortal feeds it in Cyberspace, a place off the visitor's room, whose three arms are the
  kit's halls (BitPortal 304 and 308, merged 2026-12-03).
  Earlier state: asked. A first reading and the choices are below; nothing is
  decided, briefed or named.

## What is already there

- **Announced worlds.** A world's announcement is a signed note
  (`WORLD_KIND`), and a list of worlds is a signed set
  (`CURATION_SET_KIND`). No new kind is needed to find worlds.
- **BitFeed is already in BitPortal** (`vendor/bitfeed/`, the core only).
  It ranks the lobby's shelves in a worker (`src/shared/rank.ts`,
  `shelves.ts`: start, gentle, new, plain), with BitPortal's own scorers
  (the curator's order, whether it runs on this device, the visitor's
  hashtags), and every door can say why it is there ("Here because ...").
- **The room draws doors** from the same ranking, on its walls, a fixed
  number of them, a least distance apart (`gate-size.ts`).
- **The flat lobby page already asks relays for any announced world**
  (200 at most). The room asks only for the worlds of the curator, the
  operators, and the lists and people the visitor follows.
- **BitFeed has more than BitPortal uses:** its Nostr part (follows,
  lists, hashtags, zaps, reactions, how far someone is from you), its
  BitGate part (a moderation policy as a filter), and cursors for the next
  page.

## The gap

Nothing endless. A room has four walls and one set of doors. A feed has a
next page, and doors that come and go as you move. And nothing reads
"worlds announced by the people you follow" as a source.

## A first reading: how it could be built

- **The kit: a hall of doors.** A place that takes doors from whatever
  gives them, a page at a time: it builds the next stretch as the visitor
  nears the end, takes away what is far behind, keeps the least distance,
  and costs the same however long the visitor walks. Any world could use
  it for any doors (a shop's own, a game's levels). It knows nothing about
  feeds.
- **BitPortal: what comes through it.** BitFeed composes each page in the
  worker from announced worlds; a recipe is data, so a wing of the hall is
  a recipe (Following, New, a list, a hashtag). Each door says why it is
  there, as now.
- **In a headset, on a phone and at a desk alike,** and no flat page: it
  is a place you walk.

## The questions for the owner

1. **The place's shape.** An endless hall (walk on and more doors come;
   recommended: it is how a feed reads, and it works the same in VR), a
   round room whose doors change when you ask, or floors of a tower.
2. **Where it is.** A hall off the visitor's own room, through a doorway
   of its own (recommended: the room stays theirs and small), or the
   room's own walls becoming the feed.
3. **What feeds it first.** The lists you follow, then worlds announced by
   people you follow, then the newest (recommended, each a wing); for a
   guest, the curator's list then the newest.
4. **Strangers' worlds.** Anyone can announce a world. By default show
   only worlds whose own site vouches for the announcement, with the rest
   behind the visitor's choice (recommended), or show everything that
   passes the moderation policy.

## To settle in the design, after

- A stranger's door picture is fetched from a stranger's server: it shows
  them the visitor's address, and it can be anything. Whether a door from
  outside the visitor's lists and follows shows a picture before they
  choose to see it.
- How many doors stand at once, on a phone and in a headset, and how fast
  a page must come for the hall never to end in a blank wall.
- Whether a visitor's recipe can be shared (BitFeed's recipes as notes is
  not built; BitPortal exports and imports a file until it is).
- What "people here now" may add as a signal. Nothing is said about where
  anyone is today, and nothing new may be said without the owner's word.
- How this meets `world-maps` (a map is the other way round: doors you
  found by walking).

## It must not

- Take a kind, a tag or a room word without the orchestrator giving it.
- Send what a visitor looks at, lingers by or walks past to anyone. The
  ranking runs on their device.
- Open a world without the Airlock, or make a stranger's door look vouched
  for.
- Put a paid placement among the doors without it saying so (the rule is
  in `ads-on-billboards`).

## 2026-12-02: the owner's answer

Asked with the orchestrator's recommendation and its reasons beside it, the
owner, 2026-12-02: "I agree to all. Yes".

**Decided.** The four choices, as recommended:

1. **Shape:** an endless hall: walk on and more doors come.
2. **Where:** a hall off the visitor's own room, through a doorway of its
   own. The room stays theirs and small.
3. **What feeds it first:** the lists they follow, then worlds announced by
   people they follow, then the newest, each a wing. A guest: the
   curator's list, then the newest.
4. **Strangers' worlds:** only worlds whose own site vouches for the
   announcement by default, the rest behind the visitor's choice; and a
   door's picture from outside their lists and follows is held until they
   choose to see it (a stranger's server would see their address).

**State:** decided; a design next (the kit's hall of doors, then what
BitPortal feeds through it). Not briefed yet: after the release and the
keys plan.

**2026-12-02, later: the kit's half is in, since kit 0.114.0.**
- **The hall** (`createDoorHall`, NSWP PR 886): one corridor that costs the same however far the visitor walks, never
  ending in a blank wall. A stranger's picture is held until its own door is pressed, and the signs carry the kit's
  words. Its end says "That's all for now" as soon as the feed has said so (PR 902, after 0.114.0).
- **The page's side** (`followHall`, PR 887): its doorways listed in "Doors here". A feeder may not make the kit's
  claims: what is said of another world comes only from what the kit checks itself (signed announcements and lists,
  the site's own manifest at the visitor's press, its own tally of ratings).
- **In our worlds' page** (`kit.useHall`, PR 888) and **the template's** (`ctx.useHall`, `ctx.dropPortals`, template
  PR 177). No live world stands a hall.
- **What is left is BitPortal's:** what feeds the hall (the wings: lists followed, worlds announced by people followed,
  the newest; a guest's curator list), and the hall off the visitor's own room.
