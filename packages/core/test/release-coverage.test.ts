import { describe, expect, it, vi } from "vitest";
// @ts-expect-error the release CLI is plain JavaScript
import { classify, separate, verify } from "../../../scripts/release-coverage.mjs";

describe("managed world coverage", () => {
  it("finds missing first-party worlds without adding unreviewed deployments", () => {
    const catalog = ["https://playground.bitblocks.network/", "https://new.bitblocks.network/path",
      "https://new.bitblocks.network/", "https://else.bitportal.network/", "https://bitblocks.network.example.org/"];
    expect(classify(separate, catalog)).toEqual({
      missing: ["https://else.bitportal.network", "https://new.bitblocks.network"],
      independent: ["https://bitblocks.network.example.org"],
    });
    expect(classify([], catalog).missing).toContain("https://playground.bitblocks.network");
    expect(() => classify([], ["http://new.bitblocks.network/"])).toThrow();
  });

  it("counts unreachable and old versions, even with the synchronized group up to date", async () => {
    const read = vi.fn(async (url: string) => url.includes("playground.") ? "0.147.0" : "0.170.0");
    expect(await verify(separate, "0.170.0", read)).toEqual(["playground"]);
    expect(read).toHaveBeenCalledTimes(2);
    expect(await verify(separate, "0.170.0", async () => null)).toEqual(["forge", "playground"]);
    expect(await verify(separate, "0.170.0", async () => "0.170.0")).toEqual([]);
  });
});
