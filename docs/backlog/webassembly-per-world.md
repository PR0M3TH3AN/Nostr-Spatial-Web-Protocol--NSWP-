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
- **State (2026-12-08):** live: the template's setting (template 190 and 191, merged 2026-12-03), and the kit's docs
  and the plugin's skill in kit 0.119.0 (CHANGELOG). The Agent Playground sets it (nswp-agents PR 4). The Starter Home
  doesn't.
  Earlier state: built, 2026-12-03, not merged.
  - **The template:** template PR 190, which says which way the setting is in `npm run check` and refuses a value
    that isn't `true` or `false`. With the line absent, the build is byte-identical to before.
  - **The kit's docs and the plugin's skill:** the NSWP PR that goes with it (`docs/other-engines.md`,
    `docs/controls-kit.md`, `start-a-world`).
  - **The Starter Home doesn't set it,** so nothing live changes.
- **For later: the Foundry reading the same name.** `scripts/build-godot-example.mjs` writes the Foundry's rules
  itself, with `'wasm-unsafe-eval'` always, since Godot needs it. Its `engines/godot/world.json` holds the
  announcement's own fields, with no `world` to sit beside, so the setting has no place there that isn't among what
  is signed. That needs the file split first, which isn't small. Until then its rules say it in code, with the reason.
