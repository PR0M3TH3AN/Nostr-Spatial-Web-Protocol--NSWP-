import { afterEach, describe, expect, it, vi } from "vitest";
import { arrival, configure, signerForPage, underBitPortal } from "../src/index.js";

// BitLogin under bitportal.network is at its second address, login.bitportal.network, on the page's own site (BitLogin's
// docs/one-site-login.md; docs/backlog/guest-accounts.md): the shell and every world under bitportal.network; every other
// page keeps bitlogin.network, and a signer that isn't BitLogin's is never changed.
describe("BitLogin's address for the page", () => {
  it("is login.bitportal.network under bitportal.network, and bitlogin.network everywhere else", () => {
    for (const host of ["bitportal.network", "www.bitportal.network", "gallery.bitportal.network", "GROVE.BitPortal.Network", "grove.bitportal.network."]) {
      expect(underBitPortal(host), host).toBe(true);
      expect(signerForPage("https://bitlogin.network/", host), host).toBe("https://login.bitportal.network/");
    }
    for (const host of ["gallery.bitblocks.network", "portal.bitblocks.network", "bitportal.network.example", "notbitportal.network", "localhost", "grove.test", ""]) {
      expect(underBitPortal(host), host).toBe(false);
      expect(signerForPage("https://bitlogin.network/", host), host).toBe("https://bitlogin.network/");
    }
  });

  it("keeps the path, and changes no other signer", () => {
    expect(signerForPage("https://bitlogin.network/beta/", "grove.bitportal.network")).toBe("https://login.bitportal.network/beta/");
    expect(signerForPage("https://bitlogin.network", "grove.bitportal.network")).toBe("https://login.bitportal.network/");
    for (const other of ["https://sign.example/", "https://beta.bitlogin.network/", "https://login.bitportal.network/", "https://bitlogin.network.example/", "not an address"]) {
      expect(signerForPage(other, "grove.bitportal.network")).toBe(other);
    }
  });

  describe("configure({ defaultSigner }), on the page", () => {
    const kept = new Map<string, string>();
    const at = (hostname: string) => {
      kept.clear();
      vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
      vi.stubGlobal("location", { origin: `https://${hostname}`, hostname, href: `https://${hostname}/` });
      configure({ defaultAirlock: "https://portal.bitblocks.network/go/", defaultSigner: "https://bitlogin.network/", trustedClients: ["https://bitportal.network"] });
    };
    afterEach(() => {
      vi.unstubAllGlobals();
      configure({ defaultSigner: null, trustedClients: null });
    });

    it("a world under bitportal.network offers login.bitportal.network", () => {
      at("gallery.bitportal.network");
      expect(arrival.signer()).toBe("https://login.bitportal.network/");
    });

    it("the shell itself, at bitportal.network, gets the same", () => {
      at("bitportal.network");
      expect(arrival.signer()).toBe("https://login.bitportal.network/");
    });

    it("a world under bitblocks.network keeps bitlogin.network", () => {
      at("gallery.bitblocks.network");
      expect(arrival.signer()).toBe("https://bitlogin.network/");
    });

    it("under bitportal.network, an arrival naming bitlogin.network is not the page's own: its login.bitportal.network stands", () => {
      at("gallery.bitportal.network");
      kept.set("nswp:signer", "https://bitlogin.network/");
      expect(arrival.signer()).toBe("https://login.bitportal.network/");
    });
  });
});
