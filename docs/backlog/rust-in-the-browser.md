# Would Rust in the browser make the Forge faster?

- **Asked:** 2026-12-25, by the owner: "Is any of this worth asking performance session to do? We need evidence beyond an initial
  assessment. I'm looking for any performance edge I can." With it came another AI's assessment, which expects much from Rust compiled
  to WebAssembly for terrain, meshing and collision, and says that none of it is measured.
- **Who:** Performance measures; the Forge would build.
- **State (2026-12-25):** stage 1 is with Performance. Nothing is measured yet. The owner on what a Rust prototype would need on the
  laptop: "Yes. If its worth doing". So that is added only if stage 1 leaves room by the table below.
- **Related:** [ten-times-faster-on-the-quest](ten-times-faster-on-the-quest.md),
  [bitbrowser-as-smooth-as-the-quest-browser](bitbrowser-as-smooth-as-the-quest-browser.md),
  [webassembly-per-world](webassembly-per-world.md).

## What is known already

- **Frames a second:** in the owner's runs on a Quest 3S the graphics chip was the limit in every view. Faster page code can hardly
  add frames there until the graphics work is smaller.
- **Waiting while sculpting** is different: that is page code, in helpers. Most of it is older strokes worked out again. Keeping the
  finished ground saves far more than a faster language could, so that comes first.
- **A new TypeScript compiler** changes how fast we build, not how a world runs.

## The two stages

1. **Reading and a profile:** what share of a first touch, a finished stroke and a world's first open each part takes, and so the most a
   faster kernel could win.
2. **One kernel, three ways,** only if stage 1 leaves room: as it is, the same in tidied JavaScript, and in Rust, on the same recorded
   inputs. A prototype on a branch.

## What decides, fixed before any run

| Result | Then |
|---|---|
| Under 1.5 times against the tidied JavaScript, or under 20% off the whole wait | No. The question is closed |
| 2 times or more, 30% or more off the whole wait, and the same ground to the last bit | Worth a real plan |
| In between | Written down; the kept ground goes first |

- **The same ground to the last bit** is a condition: pieces must meet without seams, and everybody in a world must stand on the same
  ground.
- A desktop figure only decides whether a trial on a Quest is worth building. Nobody says "faster on the Quest" before a run there.
