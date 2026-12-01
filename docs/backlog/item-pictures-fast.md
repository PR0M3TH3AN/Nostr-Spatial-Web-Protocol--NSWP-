# An item's picture in the menu at once, kept on the device, and fresh when the item changes

- **Asked:** 2026-11-30, by the owner, on the live sites (kit 0.102.0):
  "the models for the items in the menu dont load in. Or they load in
  very slowly. Can we fix that so inventory items can be seen in the UI
  menu really fast without duplicating the item to more than its original
  location? Cache maybe but it should be updated when the item gets
  updated".
- **Who:** the kit (the Bag's tiles, the items' fetching); BitPortal's
  shell by vendoring. Briefed the same day, ahead of the Docent's next
  slice.
- **State:** a live fault; not built.

## How it is today (read from the kit)

A tile's picture is drawn on the device from the item's whole model, every
time: the item's note is asked of relays, the model fetched from where the
note says (up to 2 MB), read, and a still drawn from it (`previews.still`).
Nothing is kept between visits. An item's note may already name a small
picture of it by its hash (`thumb`, NSWP-17), which the Bag doesn't use.

## Wanted

1. **A picture at once.** On a second visit, from the device, before any
   network answers. On a first, the item's own small picture (`thumb`)
   where its maker gave one, long before its model is in.
2. **Nothing duplicated.** No mirror and no second host: only what the
   visitor's own browser keeps of what it fetched from the item's own
   place.
3. **Fresh when the item changes.** Files are named by their hash, so a
   kept file can never be an old one: a changed item has a new hash. What
   can go stale is the note that says which hash is current, so the kept
   note is shown at once and asked for again in the background, and the
   tile changes when a newer note comes.
4. **Bounded:** a size for what is kept and the least recently used
   dropped first; nothing kept where the visitor has items off; cleared
   with the site's data.

## To find out first

Where the time goes today for a fresh guest opening the Bag in
BitPortal's shell and in a world alone: the note from relays, the model's
fetch, reading it, drawing the still. And whether some tiles never get a
picture at all, and why.
