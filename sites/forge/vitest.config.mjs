// The Forge's own tests (sites/forge/test): `npm run test:forge`. Kept out of `npm test` and the gate while the Forge is
// a proof of concept (the orchestrator, 2026-12-10); they join the kit's when its pieces move into the kit.
import { defineConfig } from "vitest/config";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export default defineConfig({
  root,
  test: {
    include: ["sites/forge/test/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/.git/**"],
    // Nothing beyond this machine, as for the kit's own tests (vitest.config.mjs, docs/fleet.md rule 3): a test that
    // opens a WebSocket or fetches anything but loopback is refused at once and fails.
    setupFiles: ["scripts/vitest-loopback-only.mjs"],
  },
});
