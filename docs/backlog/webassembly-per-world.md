# WebAssembly, on per world by one line

- **Asked:** 2026-12-03, in the orchestrator's session. The owner: "why would we not want webassembly on all the time
  for all worlds?" Then, to the answer (off by default as one more layer of defence, since only engines shipped as
  WebAssembly need it; a one-line setting so a builder turns it on as easily as if it were always on): "Yes, add the
  per-world setting to the template".
- **Who:** the NSWP builder (template, kit docs, the plugin's skill).
- **The name** (rule 11): `"webassembly": true` at the top level of a template world's `world.json`, beside `world`.
  It is the site's own setting, not part of the signed announcement. Absent or false means off.
- **What it does:** adds `'wasm-unsafe-eval'` to `script-src` in that world's own content rules, and nothing else.
  `'unsafe-eval'` stays refused whatever is set. The kit's default and every world without the line are unchanged.
- **Why off by default:** WebAssembly runs in the same browser sandbox as JavaScript, so allowing it opens no new reach
  into a visitor's machine. But it lets a page compile code at runtime from bytes it fetched, beyond the files it
  shipped and the kit checks by hash. If something were ever injected, it would gain a fast engine that's hard to read.
  Most worlds don't need it. Godot (the Foundry), an agent's voice engine or a physics engine do.
- **State:** briefed to the builder.
