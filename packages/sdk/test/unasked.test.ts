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

  // A live fault in kit 0.128.0: BitPortal's halls hand doors their pictures as the portal's own copies,
  // `/previews/<hash>.webp`, and every one was refused, so no hall showed a 360 picture.
  it("is always asked on the page's own site, read as the browser reads it against the page's own address", () => {
    const page = "https://portal.bitblocks.network/walk/";
    const host = "portal.bitblocks.network";
    for (const own of ["/previews/3f6c.webp", "previews/3f6c.webp", "../previews/3f6c.webp", "https://portal.bitblocks.network/previews/3f6c.webp", "blob:https://portal.bitblocks.network/5c1e-4a"]) {
      expect(mayFetchUnasked(own, host, page), own).toBe(true);
    }
    // The page's own site on the builder's machine, at its own port, and over http as a dev server serves it.
    expect(mayFetchUnasked("/previews/a.webp", "192.168.1.4", "https://192.168.1.4:5300/walk/")).toBe(true);
    expect(mayFetchUnasked("/previews/a.webp", "127.0.0.1", "http://127.0.0.1:5173/")).toBe(true);
  });

  it("holds anything that goes to another site to the rule, however it is written", () => {
    const page = "https://portal.bitblocks.network/walk/";
    const host = "portal.bitblocks.network";
    // Another site written without its scheme goes to that site: held to the rule.
    expect(mayFetchUnasked("//pictures.example/a.webp", host, page)).toBe(true);
    for (const other of ["//box.local/a.webp", "//10.0.0.2/a.webp", "//pictures.example:8443/a.webp", "https://box.local/a.webp", "https://10.0.0.2/a.webp", "https://pictures.example:8443/a.webp", "https://portal.bitblocks.network:8443/a.webp", "http://portal.bitblocks.network/a.webp", "data:image/webp;base64,AAAA", "blob:https://elsewhere.example/5c1e"]) {
      expect(mayFetchUnasked(other, host, page), other).toBe(false);
    }
    // Outside a browser there is no own site: a relative address is no address at all.
    expect(mayFetchUnasked("/previews/a.webp", "", "")).toBe(false);
    expect(mayFetchUnasked("", host, page)).toBe(false);
  });

  it("refuses a name or password in an address on the page's own site too, as the rule does everywhere", () => {
    const page = "https://portal.bitblocks.network/walk/";
    const host = "portal.bitblocks.network";
    expect(mayFetchUnasked("https://user@portal.bitblocks.network/a.webp", host, page)).toBe(false);
    expect(mayFetchUnasked("https://user:pass@portal.bitblocks.network/a.webp", host, page)).toBe(false);
    expect(mayFetchUnasked("//user@portal.bitblocks.network/a.webp", host, page)).toBe(false);
    expect(mayFetchUnasked("https://portal.bitblocks.network/a.webp", host, page)).toBe(true);
  });

  it("reads a relative address against the document's base, as the fetch does, and judges where it lands", () => {
    const page = "https://portal.bitblocks.network/walk/";
    const host = "portal.bitblocks.network";
    // A <base> on the page's own site: its own still.
    expect(mayFetchUnasked("previews/a.webp", host, page, "https://portal.bitblocks.network/elsewhere/")).toBe(true);
    // A <base> on another site sends a relative address there: held to the rule.
    expect(mayFetchUnasked("/previews/a.webp", host, page, "https://box.local/")).toBe(false);
    expect(mayFetchUnasked("/previews/a.webp", host, page, "https://pictures.example/")).toBe(true);
    expect(mayFetchUnasked("/previews/a.webp", host, page, "https://pictures.example:8443/")).toBe(false);
  });
});
