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
  },
});
