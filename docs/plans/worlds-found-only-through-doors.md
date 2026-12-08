# Worlds found only through doors

Asked by the owner on 2026-12-08:

> "Some worlds might not want to show up in a search or feed and only be seen from a door in another world. Games
> that have a long campaign for instance and are spread out over multiple domains. So we need a clear way to respect
> that."

Settled by the orchestrator the same day, on the owner's word to go with the recommendation that serves players and
makers best.

## The tag

One new tag on the world's announcement (kind `37300`, [NSWP-01](../../protocol/01-worlds.md)):

```text
["discovery", "doors"]    found only through doors
["discovery", "open"]     found everywhere (the same as leaving it out)
```

Left out, a world is `open`, as every world is today. The announcement is the place for it because every feed,
search and shelf already reads announcements, and none asks a world's site anything before showing it ("Looking is
private", [NSWP-08](../../protocol/08-lists.md)). A maker changes it by announcing again, like any other tag. A word a
reader doesn't know is read as `doors`, with a warning: it keeps the maker's narrower wish, and a value added later
fails safe in a reader that came before it (the orchestrator, 2026-12-08).

## What a compliant client does with a `doors` world

**Left out of everything that gathers worlds:**

- search by words, topics or a maker's name;
- every feed and its sorts (hashtags, friends' saves, ratings), BitFeed's included;
- halls built by ranking, Cyberspace's Feed and search hall among them;
- starter sets, and lists (NSWP-08) by anyone but the world's own key;
- shop and catalogue browsing (BitRoad).

**Still shown, as any world is:**

- **a door that names it,** in any world, from any key: the campaign's own doors, and a door a friend's world puts
  up for it. Its door, door title and details are drawn as for any world;
- **a list by the world's own key:** a campaign can publish its own map of chapters;
- **the visitor's own things:** Saved Doors and where they have been. Once someone has walked through, it is theirs
  to return to;
- **its exact address:** an `naddr` or a link pasted into Travel or the Airlock (`/go/#to=`) goes there, and its
  store page on BitRoad answers its own address, so a door's **Buy** still works.

Ratings, comments and everything else about the world behave as for an open world.

## A campaign over several sites

The first chapter is `open`, so people find the game. Every later chapter is `doors`, reached by the doors the
chapter before puts up. Chapters on other domains, under the same key or another, work the same way: a door names
the next chapter's coordinate, and the Airlock checks that world as it checks any.

## What it is, and isn't

It is the maker's wish, which compliant clients keep. It is not secrecy: the announcement is public on relays, and a
client that ignores the tag can still list it. A world that must be closed to people uses an invitation list
([`private-worlds-by-invitation`](../backlog/private-worlds-by-invitation.md)). The maker's docs say this in one
line, so nobody mistakes it for a lock. A site that also wants other people's listings of it dropped already has
`"listing": "deny"` in its manifest (NSWP-08).

## Who and in what order

1. **The NSWP builder:** NSWP-01's tag table and NSWP-08's client rules; core's reader (`discoveryOf(world)`, and one
   filter every gatherer uses, so a new feed can't forget it); vectors from the generator; `nswp` to announce it and
   `nswp check` to say which it is; the kit's halls and lists; the maker's docs, the template's README and RULES.md,
   and the bitportal-kit skills. Small, and it needs nothing else first: it is taken now, while the release waits on
   the Cathedral's memory, and rides that release if it is ready in time.
2. **BitFeed:** its feeds leave `doors` worlds out, with a test. Brief:
   [`worlds-found-only-through-doors-bitfeed.md`](worlds-found-only-through-doors-bitfeed.md).
3. **BitPortal:** Cyberspace's Feed, search and halls through core's filter; Saved Doors and Travel unchanged.
4. **BitRoad:** shop browsing leaves them out; a world's own store page still answers its address. Brief:
   [`worlds-found-only-through-doors-bitroad.md`](worlds-found-only-through-doors-bitroad.md).
