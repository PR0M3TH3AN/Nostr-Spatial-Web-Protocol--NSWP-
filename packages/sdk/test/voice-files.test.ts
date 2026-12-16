// The voice's files (packages/sdk/assets/voice/PROVENANCE.md): each the one nswp-agents pinned, byte for byte, with
// its licence beside it; the audio thread's script what its source builds; and the engine itself, on this machine,
// planning a line from its words with nothing to reach outside itself.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { instantiateChimera } from "../src/voice/chimera-engine.js";

const sdk = join(__dirname, "..");
const root = join(sdk, "..", "..");
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** As nswp-agents pinned them (vendor/chimera/provenance.json, at 809e53ae7f), and PROVENANCE.md says. */
const PINNED: Record<string, string> = {
  "assets/chimera/60ae9f9/chimera.wasm": "a6153a7c7bab6a6fa7fdf53f3c6438d1bd525237c1178cda9ff1c89264539de7",
  "assets/chimera/60ae9f9/cmudict.txt.gz": "336293a10a93c3ba183483308a22eab8e2b6a5e1ac91262dd0d3d4b85da285b5",
  "assets/chimera/60ae9f9/CHIMERA-LICENSE.txt": "0b8d6e0649e7b2068a8300cafb9ebded80d9a0fe99e699b96538ba0a8c5236b1",
  "assets/chimera/60ae9f9/CMUDICT-LICENSE.txt": "bd4ce8e44170a5f9f481310ca85c51de3c4f851a65e679b40e603b143bd3542a",
  "src/chimera/60ae9f9/wire.ts": "1f2d179eafffb3e07f026cf42d4aa38508753f9828c735a28295c7de24646967",
  "src/chimera/60ae9f9/types.ts": "697b8a9ff14fa13be4a0e95598f831f6307f14534cc67cd34b1bb3e179a5546a",
};

describe("the voice's files", () => {
  it("are each the one pinned, and PROVENANCE.md names the same", () => {
    const provenance = readFileSync(join(sdk, "assets", "voice", "PROVENANCE.md"), "utf8");
    for (const [file, hash] of Object.entries(PINNED)) {
      expect(sha(join(sdk, file)), file).toBe(hash);
      expect(provenance, file).toContain(hash);
    }
  });

  it("carry their licences: MIT for CHIMERA, CMU's for the dictionary", () => {
    expect(readFileSync(join(sdk, "assets", "chimera", "60ae9f9", "CHIMERA-LICENSE.txt"), "utf8")).toMatch(/^MIT License[\s\S]*Jameson Hodge/);
    expect(readFileSync(join(sdk, "assets", "chimera", "60ae9f9", "CMUDICT-LICENSE.txt"), "utf8")).toMatch(/Carnegie Mellon University/);
  });

  it("serve an audio-thread script that is what its source builds", async () => {
    // @ts-expect-error: a script of the repository's, plain JavaScript
    const { voiceWorklet, WORKLET_FILE } = await import("../../../scripts/voice-worklet.mjs");
    expect(readFileSync(WORKLET_FILE, "utf8")).toBe(await voiceWorklet());
    expect(WORKLET_FILE).toBe(join(root, "packages", "sdk", "assets", "voice", "processor.js"));
  }, 30_000);

  it("hold an engine that asks for nothing and plans a line from its words", async () => {
    const planner = await instantiateChimera(readFileSync(join(sdk, "assets", "chimera", "60ae9f9", "chimera.wasm")));
    expect(WebAssembly.Module.imports(planner.module)).toEqual([]);
    planner.call("g2pLoad", { text: gunzipSync(readFileSync(join(sdk, "assets", "chimera", "60ae9f9", "cmudict.txt.gz"))).toString("utf8") });
    const plan = planner.plan("Welcome to the Tour.", { pitch: 136, rate: 1.16, body: { female: 0, child: 0 } });
    expect(plan.gestures.length).toBeGreaterThan(5);
    expect(plan.end).toBeGreaterThan(0.5);
    expect(plan.end).toBeLessThan(5);
  }, 60_000);

  it("refuse an engine that would ask the page for anything", async () => {
    // The smallest module that imports one function from its host.
    const asks = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, 7, 1, 1, 101, 1, 102, 0, 0]);
    await expect(instantiateChimera(asks)).rejects.toThrow(/must not import/);
  });
});
