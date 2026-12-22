// scripts/site-names.mjs: what scripts/build-sites.mjs was asked to build. A name it doesn't build is said, and is an error.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILT_ELSEWHERE, sitesAsked } from "../../../scripts/site-names.mjs";

const root = join(import.meta.dirname, "../../..");
const known = ["gallery", "grove", "airlock"];

describe("the sites a build is asked for", () => {
  it("takes the names given, and all of them where none is", () => {
    expect(sitesAsked([], known)).toEqual(known);
    expect(sitesAsked(["airlock", "gallery"], known)).toEqual(["gallery", "airlock"]);
  });

  it("knows a flag from a name: building before the pictures builds every site", () => {
    expect(sitesAsked(["--before-pictures"], known)).toEqual(known);
    expect(sitesAsked(["grove", "--before-pictures"], known)).toEqual(["grove"]);
  });

  it("stops on a word it doesn't know, a right one beside it too, and says where the Forge is built", () => {
    expect(() => sitesAsked(["forge"], known)).toThrow(/Nothing was built.*"forge" has a build of its own: node sites\/forge\/build\.mjs/);
    expect(() => sitesAsked(["grove", "galery"], known)).toThrow(/"galery" is nothing this builds.*gallery, grove, airlock/);
    expect(() => sitesAsked(["--before-picture"], known)).toThrow(/"--before-picture"/);
    expect(() => sitesAsked(["constructor"], known)).toThrow(/"constructor" is nothing this builds/);
    expect(existsSync(join(root, "sites/forge/build.mjs"))).toBe(true);
    expect(Object.keys(BUILT_ELSEWHERE).filter((n) => known.includes(n))).toEqual([]);
  });

  it("ends the build itself with an error, before anything is built", () => {
    const run = spawnSync(process.execPath, ["scripts/build-sites.mjs", "forge"], { cwd: root, encoding: "utf8" });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("node sites/forge/build.mjs");
    expect(run.stdout).not.toContain("built sites/");
  });
});
