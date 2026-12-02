# Someone making their first item can't try it, check it, or find its address

- **Found:** 2026-12-01, by the NSWP builder, writing `docs/making-an-item.md`
  (`guides-for-items-and-games`). Not asked by the owner: found.
- **Who:** the NSWP builder (the kit's command-line tool and the kit).
- **State:** asked

## What a stranger meets today

- **No way to try an item before it is signed and published.** The kit's own
  trials sign a copy with a key made for the run and stand in for the relay
  (`trials/blaster-rounds.mjs`); nothing a builder runs does that.
- **`nswp validate` doesn't take items:** a description can only be checked
  by signing it.
- **`nswp sign-item` doesn't say which word it refused.** It says what an item
  needs at the least, whatever was wrong.
- **Nothing prints an item's address** (`naddr1…`), which is what the Bag tab
  asks for to put it in a bag.
- **NSWP-17 names script asks that aren't built:** glowing, changing its own
  state, saying what happened to the world. `ITEM_ASKS` has `play`, `clip`,
  `send`, `show` and `reload`.

## Done looks like

- A way to hold an unsigned item in a world on your own machine, under the
  same rules and the same box for its script, saying plainly it isn't
  published.
- `nswp validate` takes an item, and says each word it refuses, and why.
- `sign-item` prints the address once it has signed.
- NSWP-17 and `ITEM_ASKS` agree: either the asks are built, or the document
  says they aren't yet.

## It must not

Read, print or send a key; publish anything; or make a world trust an unsigned
item outside the builder's own machine.
