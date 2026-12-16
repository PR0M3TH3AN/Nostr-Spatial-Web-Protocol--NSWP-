# The kit's voice: where its files come from

The files a world serves at `voice/kit/` when it switches the voice on (`nswp-sdk/voice`, `packages/sdk/src/voice/`;
docs/backlog/dialogue-into-the-kit.md, PR 4). A world that doesn't switch it on has none of them.

| File | What it is | From | Licence |
|---|---|---|---|
| `chimera.wasm` | CHIMERA, a vocal synthesizer: a model of a body speaking (the tract, the glottis, the lips), built for the browser as WebAssembly with nothing to reach outside itself | Jameson Hodge, [chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth) at commit `60ae9f923081de6e465f4b25f93d50a475d6c09f`, built with rustc 1.97.1 for `wasm32-unknown-unknown` | MIT, `CHIMERA-LICENSE.txt` |
| `cmudict.txt.gz` | The CMU Pronouncing Dictionary, gzipped: how English words are said, which the engine reads to turn words into sounds | Carnegie Mellon University, as shipped with CHIMERA | BSD-style, `CMUDICT-LICENSE.txt` |
| `processor.js` | The voice's script for the browser's audio thread: the kit's `src/voice/chimera-worklet.ts` and CHIMERA's wire code (`src/chimera/60ae9f9/wire.ts`, `types.ts`) in one file | Built by `scripts/voice-worklet.mjs`; the kit's test builds it again and fails if this one differs | MIT: the kit's, and CHIMERA's (`CHIMERA-LICENSE.txt`) |
| `CHIMERA-LICENSE.txt`, `CMUDICT-LICENSE.txt` | Their licences, served beside them | As above | — |

All of them came into the kit from nswp-agents (the playground's voice, `public/chimera/` and `vendor/chimera/`) at
commit `809e53ae7f`, byte for byte, on 2026-12-15. Each matches the SHA-256 that nswp-agents pinned for it when it
took CHIMERA (`vendor/chimera/provenance.json`), and the kit's test checks them again
(`packages/sdk/test/voice-files.test.ts`): They are the kit's one copy of CHIMERA, under `packages/sdk/assets/chimera/60ae9f9/` and
`packages/sdk/src/chimera/60ae9f9/` (its own `provenance.json` pins the same hashes), which the kit's other speech
(`chimera-render.ts`) uses too; a world that switches the voice on serves the four files above at `voice/kit/`, copied
there by its build beside `processor.js`.

| File | SHA-256 |
|---|---|
| `assets/chimera/60ae9f9/chimera.wasm` | `a6153a7c7bab6a6fa7fdf53f3c6438d1bd525237c1178cda9ff1c89264539de7` |
| `assets/chimera/60ae9f9/cmudict.txt.gz` | `336293a10a93c3ba183483308a22eab8e2b6a5e1ac91262dd0d3d4b85da285b5` |
| `assets/chimera/60ae9f9/CHIMERA-LICENSE.txt` | `0b8d6e0649e7b2068a8300cafb9ebded80d9a0fe99e699b96538ba0a8c5236b1` |
| `assets/chimera/60ae9f9/CMUDICT-LICENSE.txt` | `bd4ce8e44170a5f9f481310ca85c51de3c4f851a65e679b40e603b143bd3542a` |
| `src/chimera/60ae9f9/wire.ts` | `1f2d179eafffb3e07f026cf42d4aa38508753f9828c735a28295c7de24646967` |
| `src/chimera/60ae9f9/types.ts` | `697b8a9ff14fa13be4a0e95598f831f6307f14534cc67cd34b1bb3e179a5546a` |

The voice's own code (the speaker, the agent voice, the mood words, the engine's door and the audio-thread script)
is the owner's, released into the kit under its MIT licence: asked to release the voice's own code under MIT, to ship
CHIMERA (MIT) and CMUdict (BSD-style) with their licence texts, and to allow WebAssembly only in worlds that switch
the voice on, the Tour first, he answered "Yes to all" (2026-12-15).

To take a newer CHIMERA: build it at the commit named, check it imports nothing (`instantiateChimera` refuses one that
does), replace `chimera.wasm` and the wire code under `chimera/60ae9f9/` (a new folder for the new commit), change the commit and hashes here, in `provenance.json` and in the test, and bump
`version` in `speaker.ts`'s `MADE` so lines kept in browsers from the old engine aren't used.
