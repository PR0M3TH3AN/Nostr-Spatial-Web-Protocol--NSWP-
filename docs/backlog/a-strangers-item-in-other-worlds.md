# A stranger's item is an empty outline, in their own world and everyone else's

- **Found:** 2026-12-04, by the orchestrator, in stage B of the stranger's walk (`close-the-loop`): the first item
  made by someone who is not us, published and offered in their own live world.
- **Who:** the NSWP builder (the kit's half, ruled below); the owner (the wider question).
- **State:** decided by the owner on 2026-12-04 (below): files come from their makers' own sites, in any world
  where the item is allowed; nothing is hosted by us. The design is `docs/plans/item-files-from-their-makers.md`,
  its seven questions answered the same day ("Take your picks"). **Parts 1 and 2 are live in kit 0.128.0
  (2026-12-04):** the rule and its bounds (NSWP 1127), a card line for each cause and the redraw when the stricter
  choice is turned off (1146), `nswp check` holding a maker's files to the same bounds. Tried: a two-site trial
  sealed to this machine (an item on a maker's site drawn in the Gallery; never asked with the stricter choice on).
  **Seen live, 2026-12-04:** the stranger's own world, brought to kit 0.128.0 by its own `npm run update` and
  uploaded, draws the item in hand (below). Not seen by the orchestrator in someone else's live world: that needs
  the item in a signed-in visitor's Bag. Not run: the redraw in presence and the engine script (no harness), and Godot's (the owner's check 37).
  Still to come: part 3 (the sandboxed page that keeps the world's name from a maker's site; until then a maker's
  site learns which world asked) and part 4 (the template).

## What was seen

In the live world `https://the-tide-clock.vercel.app/`, as a fresh guest: the Bag lists "Pocket lighthouse, offered
here"; a press puts it in hand, and the page says "You are holding Pocket lighthouse. People here can see it." It is
drawn as an empty outline. The page asked `https://grove.bitblocks.network/items/<hash>.glb` (404) and never the
address the item's note names, `https://the-tide-clock.vercel.app/items/<hash>.glb`, which answers 200 with the
open header and the right hash.

**After kit 0.128.0, the same look, 2026-12-04.** The Tide Clock on kit 0.128.0, as a fresh guest, nothing published:
the Bag lists "Pocket lighthouse, offered here, not in your bag"; a press puts it in hand, and it is drawn: a small
lighthouse with a lit lamp, where the outline was. The page asked the item's file once, at the address its note
names, `https://the-tide-clock.vercel.app/items/<hash>.glb` (200), and never the Grove. No page error; two 404 lines
in the console that the look did not trace to a request of the page's own.

## Why

NSWP-17, "Where a file is fetched from": fetching a file tells the place that keeps it the viewer's address, and that
place was chosen by the item's maker. So a file is asked for only from the viewer's own file hosts (their list, kind
10063), then the kit's short default (`FILE_HOSTS`, one host of ours), and anywhere else only with the viewer's word
(the "files from anywhere" switch, off by default). A stranger can't put a file on our host, and a guest has no list.

## The kit's half, ruled by the orchestrator (rule 11)

A hint on the page's own site is always asked, first: the visitor is already loading the world from there, so asking
it tells nobody anything new. Then a maker's item is drawn in the maker's own world, which is the loop's "shows
something of their own". And `docs/making-an-item.md` says plainly what a maker's item looks like in their own world
and in someone else's; today it says the open header is "so that any world can fetch it", which is not what happens.

## The wider question, for the owner

In anyone else's world a stranger's item stays an outline for every visitor who hasn't turned on "files from
anywhere", which is nearly everyone. Three ways it could be drawn, each with what it costs:

- **A host of ours takes copies:** when an item is published (or first added to a bag), its files are copied to a
  file host we run, checked by hash. Everyone sees every item; we host other people's files, with what that brings
  (size, what is in them, taking them down).
- **The visitor's own hosts:** adding an item to a bag copies its files to the visitor's own file host (their
  sign-in address's). The holder always sees their own things, and others see them only if they share a host.
- **As now, said plainly:** a stranger's item is an outline until a visitor allows files from anywhere, and the menu
  says why beside the outline, with the switch.

## The owner's decision, 2026-12-04

Told what the 2026-11-22 rule was for, he first said "so i thought we already had this fugured out … where items
could be stored on any worlds site but still accessable to anyone in any other world", then decided: "using files
from someone elses computer requires the address of the user. This is a fact of the internet right? Im not going to
host others items. Their worlds can host items they make and anyone on anyworld if they are allowed should be able
to use them", and of the work: "yes design this carfuly. I thought this was already all done."

So: no host of ours takes copies of other people's files. An item's file is asked for at the address its note
names, on its maker's own site, in any world where the item is allowed. The 2026-11-22 rule
(`item-file-hosts`) becomes the visitor's own stricter choice, not the default. The bounds that protect a visitor
stay. The NSWP builder writes the design first (`docs/plans/item-files-from-their-makers.md`), then builds it.

## The design, and what the orchestrator asked to be added

`docs/plans/item-files-from-their-makers.md` says what there is today, the bounds that stay (each costing a visitor
nothing), what a maker's site learns (measured), the visitor's stricter choice, and seven questions for the owner.
The orchestrator's review, 2026-12-04, asked for three things to be written in before the build:

- **What a maker's site must answer with:** another world's page can read the file only if the maker's site allows
  it (`Access-Control-Allow-Origin`). The template's build does (asked of the live Tide Clock) and so does the
  Grove; `nswp check` and the guide tell a maker whose site doesn't.
- **The host is a public name:** a note can't make a visitor's browser ask a device on the visitor's own network
  (no bare addresses, no `localhost`, no names of a home network). It costs a visitor nothing.
- **Which fetches go through the sandboxed page,** if the owner says to build it: only a maker's site that is not
  the page's own, the visitor's hosts or the Grove.

## It must not

Have a host of ours take copies of other people's files (the owner: "Im not going to host others items"). Take
something away from a visitor to protect their privacy without the owner being asked first and told what the
visitor loses (docs/fleet.md, rule 18). Let a note choose anything about a request but the site and the folder its
file is in.
