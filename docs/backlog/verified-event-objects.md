# An event object already verified is not hashed again

- **Asked:** 2026-12-16, by the Performance session, passing on BitPortal's measurement (Kit first). Cyberspace's
  search in BitPortal 549, in a made-up Quest 3 with the processor four times slower, had about 25 ms frames.
  `runSearch` → `buildCatalog` → core's `verifyEvent` → `getEventHash` / `serializeEvent` took about 2.6 ms of each
  slow frame on average, hashing again events it had already verified.
- **Who:** the NSWP builder (`packages/core/src/event.ts`). Performance measures before and after.
- **State (2026-12-16):** built in the NSWP PR after 1819: a `WeakMap` to what was found good, compared field by field (tags string by string). Tests in `packages/core/test/verify-once.test.ts`. Performance to measure before and after. BitPortal worked round it in its PR 550
  (`src/shared/verified.ts`, verified events remembered by object). It drops that once a kit release has this.

## Today

`verifyEvent` remembers good signatures (`id + sig + pubkey`, at most 4096), so the BIP-340 check runs once per event.
But it recomputes the id from the content on every call (`getEventHash`: serialize, then SHA-256), so that a copy with
different content never passes. Every catalog or feed rebuild pays that again for every event it holds.

## The ask

A fast path for an event **object** the kit has already verified, so every world's catalog and feed rebuilds skip the
hash. It is safe only if an object changed after it was verified doesn't pass on its identity alone. nostr-tools'
`verifiedSymbol` has exactly that hole: a flag on the object, kept through any later change.

## How (to decide when built)

- A `WeakMap` from the verified object to a snapshot of what was verified: `id`, `sig`, `pubkey`, `kind`,
  `created_at`, `content`, and `tags` as they were (the outer array, each tag array, and each string in them).
- On a later call with the same object, compare it field by field with `===`, including every tag string. An
  unchanged string is the same string, so the comparison costs a walk of the tags and no serializing or hashing.
- Any difference: the full path as today (hash, signature memory, check), and the snapshot is replaced only if it passes.
- The object's own fields only; nothing is added to the caller's object, and nothing is frozen.
- `verifyCounts` gains a count for this path, so a trial or a test can tell which path ran.
- Tests:
  - the same object passes without a hash (counted);
  - a changed `content`, `created_at`, tag value, pushed tag or replaced `tags` array falls back to the full path and
    fails where the id no longer matches;
  - a structured clone of a good event takes the full path once, then the fast one.

## Done when

- The tests above pass in `packages/core`.
- Performance's before-and-after on the same search frame shows the hash gone from `buildCatalog`.
- BitPortal is told it can drop its own `verified.ts`.
