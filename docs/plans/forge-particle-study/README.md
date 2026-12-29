# How the particle editor was drawn and compared without a browser

Study scripts from the cloud machine, kept as a record. They are no part of the build or the tests, and expect that machine's tools: Mesa's software OpenGL ES driver, `xvfb-run`, Python with `cffi`, and `@napi-rs/canvas` in `/opt/node-tools`.

- `webgl.mjs`, `server.py`: a WebGL 2 object for Three.js that passes each call to the Mesa driver. `gen.mjs` made `sigs.json` and `consts.json` from TypeScript's DOM types.
- `stage-try.mts`: one effect on the editor's preview stage.
- `panel-draw.mts`, `wrist-draw.mts`: the pictures here. The effect is drawn by Forge's own code. The panel around it is redrawn from its settings, so it is not a screenshot.
- `old-new.mts`: draws old worlds' effects with the code in a given `src` folder, to compare 9eaec9d5e with this branch pixel by pixel.
