import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error A script of the build.
import { beside, folderAt } from "../beside.mjs";

it("puts a build in a folder of its own beside a preview, from where it asks no other site for anything", () => {
  expect(folderAt("https://a-preview.example/acting/")).toBe("acting");
  for (const no of [undefined, "https://forge.bitblocks.network/acting/", "https://a-preview.example/", "http://a-preview.example/acting/"]) expect(folderAt(no)).toBeUndefined();
  const top = mkdtempSync(join(tmpdir(), "beside-")), out = join(top, "acting");
  try {
    mkdirSync(join(out, "places"), { recursive: true });
    writeFileSync(join(out, "index.html"), '<script type="module" src="./saving-door.js"></script>'); writeFileSync(join(out, "vercel.json"), "{}"); writeFileSync(join(out, "app.js"), "");
    const policy = "img-src 'self' data: https:; connect-src 'self' blob: wss: https://files.example; frame-src 'self' https:; frame-ancestors 'self' https://portal.example";
    const rules = beside(out, "acting", [{ source: "/", headers: [{ key: "Content-Security-Policy", value: policy }] }, { source: "/places/(.*)", headers: [] }]);
    expect(rules).toEqual([{ source: "/acting/", headers: [{ key: "Content-Security-Policy", value: "img-src 'self' data:; connect-src 'self' blob:; frame-src 'self'; frame-ancestors 'self' https://portal.example" }] }]);
    expect(JSON.parse(readFileSync(join(top, "vercel.json"), "utf8"))).toEqual({ headers: rules });
    expect(readFileSync(join(out, "index.html"), "utf8")).toMatch(/^<script src="\.\/beside\.js"><\/script>\n<script type="module"/);
    expect(readFileSync(join(out, "beside.js"), "utf8")).toContain('"app.js"');
  } finally { rmSync(top, { recursive: true, force: true }); }
});
