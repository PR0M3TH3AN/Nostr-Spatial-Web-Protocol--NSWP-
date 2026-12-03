# Someone making their first item can't try it, check it, or find its address

- **Found:** 2026-12-01, by the NSWP builder, writing `docs/making-an-item.md`
  (`guides-for-items-and-games`). Not asked by the owner: found.
- **Who:** the NSWP builder (the kit's command-line tool and the kit).
- **State:** merged, all four slices (NSWP 968, 969, 970, 973; template 188). Live from kit 0.118.0.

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
  says they aren't yet. **Done 2026-12-03:** NSWP-17 lists what is built and
  says glowing, its own state and its own words to the world are not asks
  yet. Building them stays asked.

## It must not

Read, print or send a key; publish anything; or make a world trust an unsigned
item outside the builder's own machine.

## The plan (approved 2026-12-03)

1. **Docs:** NSWP-17's list of what a script may ask agrees with `ITEM_ASKS`. Merged (NSWP 968).
2. **Kit, core and CLI:** merged (NSWP 969), in kit 0.117.0.
   - `itemProblems(input)` in core: every word refused, and why. `buildItem` is null exactly where it finds an error.
   - `nswp validate` takes an item's words or its signed note, and with `--model <file.glb>` checks the model too.
   - `sign-item` says each word it refused, and once signed prints the coordinate and the `naddr1…`.
   - `nswp address <item.event.json>` prints the same two for an item signed already.
3. **Kit, sdk:** merged (NSWP 970), in kit 0.117.0; on a page served over plain http from NSWP 973, kit 0.118.0. `createItems({ trying })` takes unsigned descriptions on the builder's own machine only. They sit under the maker `TRYING_MAKER` (64 zeros).
   - Allowed hosts, and no other: localhost, 127.0.0.1, [::1], `*.localhost`, `*.test`, and the private network address `serve-local --lan --https` serves on, so it works on a headset against a LAN build. The list is pinned in a test.
   - A trying item gets the same checks and the same box for its script. The Bag says it is seen only by you, and it is never said to the room.
4. **Template:** merged (template 188, with NSWP 973), from kit 0.118.0.
   - `npm run try-item` serves an unsigned item to the dev server.
   - `npm run sign-item` signs with the world's own key by default, or `--key-file` for a separate items key, and prints the coordinate and naddr. The README says that items under one key read as one maker everywhere.
