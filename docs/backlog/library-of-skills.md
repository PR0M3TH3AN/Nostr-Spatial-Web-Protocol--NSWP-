# The Library is where skills are found: a book for each skill, searched and filtered

- **Asked:** 2026-12-03, by the owner: "It would be cool to make the
  library world a repository with a search function for books that are
  titled "Skills" and the skills title. with an overview of what each
  skill does and its code. So users can see whats available. Skills
  should also be searchable and filterable. by tags and other metadata.
  Like creator name category etc. The library could be a shopping
  location for finding skills for NPCs that are available to use or add
  to."
- **Who:** the agents session (the skills standard: what a skill says of
  itself so it can be searched); the NSWP builder (the Library world,
  `sites/library`, and the kit's books and shelves); BitFeed and BitGate
  (searching, ranking and the operators' lists); BitUnlock later, for
  skills that are sold.
- **State (2026-12-08):** asked. The skills standard it waited on is designed and its first skills are published
  (`agent-skills-where-they-live`, 2026-12-04). The library itself is not built, and where it lives beyond Tessera is
  not yet said.
  Earlier state: asked 2026-12-03. It waits on the skills standard
  (`agent-skills-where-they-live`), which is being designed; the
  standard's design is told what this needs.

## Wanted

- **The Library world holds the skills there are.** Each published skill
  is a book on a shelf, its spine saying "Skills" and the skill's title.
- **Opened, a book shows** an overview of what the skill does, who made
  it, its category and tags, what it needs of a place and of an item,
  its versions, and its own file: the data a runner reads, shown as it
  is, so anyone can see exactly what it would do.
- **Search and filters:** by words, and by tags, creator, category and
  the rest of what a skill says of itself. The shelves show what was
  found.
- **A place to shop for an NPC's skills:** from a book, a skill is added
  to a set one is making for an agent, or to one already made; sets are
  books too. Where a skill is sold, it is bought there, the way a paid
  item is.
- **The same from anywhere:** the search is the kit's and the client's
  too, so skills can be found from a menu without walking to the
  Library; the Library is its place in the world.

## What it stands on

- `agent-skills-where-they-live` (the standard: a skill is a signed note
  naming its files by hash; a set is a second signed note).
- `books-and-shelves` (books bound to notes, read page by page; shelves
  with a fixed number of places). The owner, the same day: "kinda a
  practical use of the earlyer book concept in the backlog". So this is
  the first real use that design is made for.
- Cyberspace's search and halls, and BitFeed's ranking, for how a search
  fills a place.
- `item-allow-and-block-lists`: a blocked skill or maker is on no shelf.

## For the design to answer

- What a skill says of itself for this: title, overview, category from a
  short list, tags, maker; whether a category list is ours or open.
- Shelves have a fixed number of places and there may be thousands of
  skills: how a search pages through them, and what stands on the
  shelves before anyone searches.
- Showing a stranger's words: a skill's overview and file are a
  stranger's text, shown as text and never run, never handed to a model.
- What "add to" needs before it is offered: a signed-in maker, and where
  the set they are making is kept.

## It must not

Run or load a skill because its book was opened, or show a skill the
operators block.
