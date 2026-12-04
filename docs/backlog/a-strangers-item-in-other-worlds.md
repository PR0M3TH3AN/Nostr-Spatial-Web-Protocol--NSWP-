# A stranger's item is an empty outline, in their own world and everyone else's

- **Found:** 2026-12-04, by the orchestrator, in stage B of the stranger's walk (`close-the-loop`): the first item
  made by someone who is not us, published and offered in their own live world.
- **Who:** the NSWP builder (the kit's half, ruled below); the owner (the wider question).
- **State:** decided by the owner on 2026-12-04 (below): files come from their makers' own sites, in any world
  where the item is allowed; nothing is hosted by us. A design first, by the NSWP builder, then the build.

## What was seen

In the live world `https://the-tide-clock.vercel.app/`, as a fresh guest: the Bag lists "Pocket lighthouse, offered
here"; a press puts it in hand, and the page says "You are holding Pocket lighthouse. People here can see it." It is
drawn as an empty outline. The page asked `https://grove.bitblocks.network/items/<hash>.glb` (404) and never the
address the item's note names, `https://the-tide-clock.vercel.app/items/<hash>.glb`, which answers 200 with the
open header and the right hash.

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

## It must not

Fetch a file from a place a maker chose, for a visitor who hasn't allowed it, anywhere but the page's own site.
