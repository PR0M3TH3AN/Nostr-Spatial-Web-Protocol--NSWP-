// The voice's audio-thread script (docs/backlog/dialogue-into-the-kit.md, PR 4): packages/sdk/src/voice/chimera-worklet.ts
// and CHIMERA's own wire code bundled into one file, which a world serves at voice/kit/processor.js beside the engine.
// It is kept built in packages/sdk/assets/voice/ so every world, ours and the template's, serves the same bytes; the
// kit's test (packages/sdk/test/voice-files.test.ts) builds it again and fails if the kept one differs.
//
//   node scripts/voice-worklet.mjs          writes it
//   node scripts/voice-worklet.mjs --check  says whether the kept one is what the source builds
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
export const WORKLET_SOURCE = `${root}packages/sdk/src/voice/chimera-worklet.ts`;
export const WORKLET_FILE = `${root}packages/sdk/assets/voice/processor.js`;

/** The script as the source builds it now. */
export async function voiceWorklet() {
  const out = await build({
    entryPoints: [WORKLET_SOURCE],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    legalComments: "none",
    charset: "utf8",
    logLevel: "silent",
  });
  const head = "// The kit's voice on the audio thread: packages/sdk/src/voice/chimera-worklet.ts with CHIMERA's wire code\n// (MIT, CHIMERA-LICENSE.txt beside this file). Built by scripts/voice-worklet.mjs; not edited by hand.\n";
  return head + out.outputFiles[0].text.replace(/^\/\/ .*\n/gm, "");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = await voiceWorklet();
  if (process.argv.includes("--check")) {
    const kept = readFileSync(WORKLET_FILE, "utf8");
    if (kept !== made) {
      console.error("packages/sdk/assets/voice/processor.js is not what its source builds: run node scripts/voice-worklet.mjs");
      process.exit(1);
    }
    console.log("voice worklet: the kept processor.js is what its source builds");
  } else {
    writeFileSync(WORKLET_FILE, made);
    console.log(`voice worklet: wrote ${made.length} bytes`);
  }
}
