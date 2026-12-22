# "There is none" only from the relays a person's notes go to

- **Asked:** 2026-12-22, by BitPortal: hand out `surelyNone` from `nswp-sdk/ui`, let it count only the person's own relays,
  and look wherever the kit writes after finding nothing. BitPortal had mended the same in its settings note (its PR 691).
- **Who:** the NSWP builder, `packages/sdk/src/relay-book.ts`.

Found on main at 522d06de, with stand-in relays: with every relay of someone's silent and four backups saying they had
nothing, their Bag was "empty" and a new one would be started over it. The same with three of six silent.

- A backup's "nothing" counts nowhere in `askOwn`. What a backup does have is still taken.
- The visitor's own notes go by one rule, `surelyNone`: the Bag, the follow list, the relays for messages, and saves.
- With a person's relays given, every one of them must have answered, but for one long silent.

**Left:** Forge asks for its owner's library with `mine: false`, so half is still enough there. Told to Forge.
