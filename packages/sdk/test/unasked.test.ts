// An address someone else wrote, fetched unasked (unasked.ts): core's public-name rule, with the builder's own machine
// still able to fetch its own local worlds.
import { describe, expect, it } from "vitest";
import { mayFetchUnasked } from "../src/unasked.js";

describe("an address fetched unasked", () => {
  it("is asked on a public name and the default port, from any page", () => {
    for (const host of ["", "bitblocks.network", "localhost"]) expect(mayFetchUnasked("https://pictures.example/a.webp", host), host).toBe(true);
  });
  it("is not asked on a local name or another port from a public page, or outside a browser", () => {
    for (const url of ["https://127.0.0.1/a.webp", "https://192.168.1.4/a.webp", "https://box.local/a.webp", "https://pictures.example:8443/a.webp", "https://pictures.example./a.webp"]) {
      expect(mayFetchUnasked(url, "bitblocks.network"), url).toBe(false);
      expect(mayFetchUnasked(url, ""), url).toBe(false);
    }
  });
  it("is asked on a local name from the builder's own machine, where its worlds are served, but never over http or with a password", () => {
    expect(mayFetchUnasked("https://192.168.1.4:5173/a.webp", "192.168.1.4")).toBe(true);
    expect(mayFetchUnasked("https://localhost:5300/a.webp", "localhost")).toBe(true);
    expect(mayFetchUnasked("http://192.168.1.4:5173/a.webp", "192.168.1.4")).toBe(false);
    expect(mayFetchUnasked("https://u:p@localhost/a.webp", "localhost")).toBe(false);
  });
});
