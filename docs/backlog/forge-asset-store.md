# A community asset store in the Forge: make, share and sell building pieces

- **Asked:** 2026-12-16, by the owner: "Id like a process for makeing and sharing and even selling mesh kit items in a
  community store built into Forge. Kinda like the Unity or Unreal Asset store. Users can make meshes with Forge and
  share them in the store for free or paid. With catagories and tags. Like scatter items, room sets, pipes or other
  decor."
- **Who:**
  - Astra and the owner: the store inside the Forge.
  - The kit (NSWP builder): the kit-piece kind, packs and the store's list.
  - BitLogin: one-press publish and buy.
  - BitRoad and BitUnlock: the shop and its terms
    ([bitroad-and-bitportal-one-shop.md](bitroad-and-bitportal-one-shop.md)).
  - BitRelay: Blossom room for the files.
- **State:** asked, not started. Briefed to Astra on 2026-12-16.

## What exists to build on

- **Items (NSWP-17):** a signed description naming files on Blossom by hash. `makeItem` (1843) makes one from a model
  on a page, and BitLogin signs it at one press (234). `placed` items exist.
- **Selling:** a price, days or for good, a shop's share and the platform's signed terms already go in an item's note
  ([making-an-item.md](../making-an-item.md), "Selling it"; vectors in 1844). Selling stays closed until the owner
  opens it (`SELLING_OPEN`). One shop with two doors, BitRoad on the web and BitPortal in the world, is the plan.
- **Modelling in the Forge** ([forge-mesh-modelling.md](forge-mesh-modelling.md)), its recipe and budget meter, and
  worlds that load models by hash ([forge-worlds-grow.md](forge-worlds-grow.md)).
- **Tessera:** listings, versions, ratings and comments over Nostr, the same shape a store needs.

## What is asked

1. **A store inside the Forge,** a third door to the one shop: browse, preview at full size in the world you're
   building, and place with a press.
2. **Kit pieces:** building parts made for level makers, such as scatter (rocks, grass, debris), room sets (walls,
   floors, doors and corners that snap), pipes and cables, decor, lights and props.
3. **Packs:** a set sold or shared together (a "sci-fi corridor set"), each piece still its own item by hash.
4. **Categories and tags:** a fixed set of categories (scatter, architecture and room sets, pipes and industrial,
   decor, nature, lights, props, characters, effects) plus free tags, so search and browsing work.
5. **Free or paid:** free pieces anyone may use in their worlds; paid pieces through the shop's existing sale terms.
6. **Ratings, comments and the maker's name,** as Tessera does.

## Pieces it needs (to settle in design)

- **A kit-piece's description:**
  - snap points and a grid size, so room sets fit together;
  - its pivot and bounds;
  - variants (colour and material);
  - its cost against the Quest budget (triangles and draws), shown before you place it;
  - whether it instances well, so a scatter of 500 is one draw.
- **What buying means for a world:** a buyer may place a paid piece in their worlds, and a visitor sees it without
  buying. That is a licence to build with, not a thing to wear. It differs from a hat, and the platform's terms must
  say it.
- **The store's list:** a curated or signed index of listings with categories and tags, so the store opens fast and
  spam stays out. Who curates it, and how, is to decide (the official key, ratings, or both).
- **Moderation and takedown:** the same block lists worlds already use.
- **Prices in the Forge** follow what the shop's terms allow once selling opens. Free sharing can start first.

## Widened on 22 December 2026: worlds, characters, materials, skills and directors too

The owner: "We also need a way to create worlds, items, character skins or models, materials or even NPC skills or recipes
of skills and director recipies as items for sale and list them in a community marketplace in forge as well as show up in
bitroad." Part of [agents build in the Forge](forge-agents-build-too.md).

| For sale | What there is to build on |
|---|---|
| Items | A signed note with its files by hash; a price and terms can already be in it |
| Worlds | A Forge world is a signed recipe. A copy to build on is not the same as a ticket to visit ([sealed-things](sealed-things.md)) |
| Character skins and models | Looks, made and saved from a page |
| Materials | A layer recipe in the Forge. It has no note of its own yet |
| NPC skills, and recipes of several | Tessera plugins ([one skill system](agent-skills-one-system.md)) |
| Director recipes | Data-only Tessera plugins ([designed](directors-on-tessera.md)) |

- One listing for each, shown in the Forge and on BitRoad, as approved in
  [one shop](bitroad-and-bitportal-one-shop.md).
- To settle: materials, skills and director recipes are easy to copy once somebody has them. So what is sold is the right
  to use them, and the terms have to say it.
- Selling itself stays closed until the owner opens it. Free sharing can come first.

## Suggested order

1. Free kit pieces: make in the Forge, publish with one press, list with categories and tags, browse and place.
2. Packs, ratings and comments.
3. Paid pieces, when the owner opens selling, through the one shop.

## Must not

- Publish or sell without the maker's press.
- Load a piece whose hash its signed listing doesn't name.
- Let a world show a paid piece as owned by someone who didn't buy the right to build with it.
