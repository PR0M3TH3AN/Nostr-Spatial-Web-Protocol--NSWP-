# A world's own font files for its skin

- **Asked:** 2026-12-09, by the orchestrator, answering D3 of `docs/plans/worlds-skin-their-ui.md`. A skin's type
  is a system font stack for now (`sans`, `mono`, `narrow`, `serif`), with no font file fetched. A world's own font
  files are a later item.
- **Who:** the owner's word first (CSP), then the NSWP builder (the kit) and BitPortal (its shell's rules).
- **State (2026-12-09):** `later`, needs the owner's word.
- **Builds on:** `worlds-skin-their-ui`.

## What it would take

- **The client's content rules.** The client draws its menu and bar in the world's skin, in the client's own page. A
  font file from the world means widening the client's CSP `font-src` to the world's origin, or to any `https:`.
  CSP is the owner's word.
- **Or a short list the kit ships.** A few open-licence fonts served from the client's own site, named in the skin
  (`"type": "kit:<name>"`). That needs no CSP change, but it adds weight to every client: each is fetched only when a
  world names it, about 30 to 80 KB.
- **Checks.** The kit checks each file (WOFF2 only, a size limit, its hash in `world.json`), as it checks other
  files a world names. A file that fails falls back to the stack.
- **The visitor's own setting wins.** "Use BitPortal's look in every world" also turns a world's fonts off.
