# Watching a signed asset: a chosen author and address, kept current

- **Asked:** 2026-12-16, by Astra (the Forge), through the orchestrator: "Please expose a cancellable subscription to
  a chosen author and address with verified event ID, timestamp, file digest, format, budget verdict and a loader
  respecting host policy. Keep a last-good version and reject stale or mismatched completions." (Astra's bridge note
  2026-12-16-1600.)
- **Who:** the kit (NSWP builder). The Forge uses it for the pieces a level or the Studio places by reference.
- **State:** asked, not started. It comes after `publishItem`, unless the orchestrator orders it otherwise.

## What exists to build on

- `packages/sdk/src/item-store.ts` keeps items by coordinate. It fetches the newest note from relays, checks the
  signature, keeps a fault per file (`fault()`), and asks again on a schedule (`ITEM_ASK_AGAIN`).
- `packages/sdk/src/look-models.ts` fetches a look's model by hash and checks it against a budget (`readGlb`), keeping
  refusals.
- `packages/sdk/src/file-hosts.ts` (`fetchByHash`) is the loader that keeps the viewer's host policy: their own file
  host list (10063), `FILE_HOSTS`, and their "only load files from hosts I use" choice.

None of them is a single cancellable watch on one address that a page holds.

## What is asked

`watchAsset({ author, kind, d }, o)` in the sdk:

- It returns `stop()`, which cancels it.
- It calls back with `{ id, created_at, sha256, format, verdict, load() }`:
  - `verdict` is the budget result with its words;
  - `load()` fetches the file by hash under host policy.
- It keeps the last good version.
- It ignores any answer that is stale or mismatched: an older `created_at`, another author or address, or bytes that
  don't match the hash.
- It never replaces a good version with a broken one.
- Kinds: 37303 (items) and 37301 (looks) first. The Forge's Studio recipe once its kind exists.

## Done looks like

- Unit tests with stand-in relays and hosts: a newer version replaces the kept one, and an older or mismatched one
  doesn't; a broken file keeps the last good; `stop()` ends every fetch and callback.
- One page in the Forge (Astra's) places a piece by reference, and sees its revision arrive without a reload.

## Must not

- Fetch from a host the viewer's policy doesn't allow.
- Show a version that wasn't checked: its signature, its author, its address, and its file's hash and budget.
