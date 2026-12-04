# A page that never says how the visitor plays gets no sign of it

- **Asked:** 2026-12-04, by the orchestrator, from BitPortal's "Your look" in a headset: a page that makes its own
  controls and forgets `controls.setMoving(...)` gets no sign of it, and it took a trial in another repository to find
  (BitPortal's room: `moving()` stayed `casual` in its headset, so "Your look" drew its small view as well as the body
  beside the menu). "Kit first: either the controls work it out where they can … or the look editor and the headset
  parts warn once in the console when a headset session is presenting and `moving()` has never been set. Write down
  which you would do and what it costs; don't build it yet."
- **Who:** the NSWP builder.
- **What I would do: warn once, from the headset's input.** `createXrInput` is handed the renderer and the controls in
  every page that has a headset at all, and runs each frame. Where `renderer.xr.isPresenting` has been true for a
  second and `controls.moving()` still isn't `"headset"`, it says once in the console: "nswp: a headset session is
  presenting and the controls were never told: call controls.setMoving(...) each frame (docs/controls-kit.md, "How
  the visitor plays")." The look editor needs nothing of its own then.
  - **Cost:** a few lines in `xr-input.ts` and one SDK test (a stand-in renderer presenting, `moving()` unset: one
    warning, once; set: none). No change to any page that already sets it (ours, the template's, the engine's).
- **Why not have the controls work it out:** the headset is the one mode the kit could tell for itself, but the desk's
  two (casual, intense) and touch are the page's to say, and a kit that set `"headset"` while the page set the rest
  would have two writers of one value. A page that sets it every frame would also overwrite the kit's. The warning
  points at the one place to fix, and changes nothing.
- **Done looks like:** the warning, its test, and a line in docs/controls-kit.md under "How the visitor plays" that a
  page making its own controls says it each frame (the template's and our worlds' pages do).
- **State:** asked (written down; not built, as asked).
