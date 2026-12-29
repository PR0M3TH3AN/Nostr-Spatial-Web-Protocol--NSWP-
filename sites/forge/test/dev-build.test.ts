// What build.mjs does with the pages of the dev world, done here: neither the types nor a page's own tests see the scripts that build it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { devList, devPage, emptyRoom } from "../dev-page.mjs";

const dir = join(__dirname, ".."), root = join(dir, "../.."), json = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const common = { define: { __forgeLayers: "false" }, bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", logLevel: "error" };
let out: string;
beforeEach(() => { out = mkdtempSync(join(tmpdir(), "forge-build-")); });
afterEach(() => rmSync(out, { recursive: true, force: true }));

it("names nothing in the build's scripts that isn't there, and imports nothing that isn't exported", () => {
  const files = ["build.mjs", "dev-page.mjs", "dev-doors.mjs"].map((f) => "sites/forge/" + f);
  const { stdout, error } = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--noEmit", "--allowJs", "--checkJs", "--strict", "false", "--skipLibCheck",
    "--target", "esnext", "--module", "esnext", "--moduleResolution", "bundler", "--types", "node", ...files], { cwd: root, encoding: "utf8", maxBuffer: 1 << 24 });
  expect(error).toBeUndefined();
  // Names that don't exist, and names a file doesn't export. Loose types are fine in these scripts.
  expect(stdout.split("\n").filter((l) => /^sites\/forge\/(build|dev-page|dev-doors)\.mjs.* error TS(2304|2305|2552|2614|2724|18004):/.test(l))).toEqual([]);
  // It did look: these scripts have loose types that the same run reports.
  expect(stdout).toContain("sites/forge/build.mjs(");
}, 60_000);

it("builds the dev world's page and the Empty room, and an Empty room without the dev world", async () => {
  const list = await devList({ dir, root, out, common, sites: json(join(root, "sites/sites.json")), world: json(join(dir, "door/world.json")) });
  await devPage({ dir, root, out, common, list });
  expect(readFileSync(join(out, "dev/index.html"), "utf8")).toMatch(/src="\.\/app\.js\?v=[0-9a-f]{16}"/);
  await emptyRoom({ dir, out, common, list });
  const page = readFileSync(join(out, "empty-room/index.html"), "utf8");
  expect(page).toMatch(/src="\.\/room\.js\?v=[0-9a-f]{16}"/);
  expect(page).toContain('href="/dev/"');
  const plain = join(out, "plain");
  mkdirSync(plain);
  await emptyRoom({ dir, out: plain, common, list: null });
  expect(readFileSync(join(plain, "empty-room/index.html"), "utf8")).not.toContain("/dev/");
}, 60_000);
