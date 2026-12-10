# The music check refuses a served singer with no notes

- **Asked:** 2026-12-09, by the orchestrator, from the Worlds session's finding (NSWP 1449): three of the Cathedral's
  carols went live on 2026-12-07 with every singer at 0 notes and 0 syllables. They still sang, from their served
  parts, but no face ever changed, and nothing caught it for two days.
- **Who:** the NSWP builder (`nswp music check`, the CLI).
- **State:** building (2026-12-10, branch music-check-silent-singers): `unheardPerformers` in core, `nswp music check`
  and the sites' build refuse such a work; a performer resting the whole work says `"rests": true`. Checked: on main
  before 1449 (0308cc07^1) O Come, Of the Father's Love and What Child fail; on main all seven pass.

## Wanted

- `nswp music check` fails a work whose `performance.json` gives a performer (a singer above all) no notes, or a
  singer notes with no syllables, naming the work and the performer. A part meant to rest the whole work says so
  outright, and passes.
- The release gate runs it on every served work, as it does now.

## Done looks like

- On a copy of main before 1449, the check fails on O Come, Of the Father's Love and What Child; on main after it,
  it passes for all seven of the Cathedral's works.
