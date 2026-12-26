import { describe, expect, it } from "vitest";
import { cleanMore, cleanOwnPut, OWN_FILES, readSignerReply, readSignerRequest, signerMessage } from "../src/index.js";

const bytes = new Uint8Array([1, 2, 3]);
const hash = "ab".repeat(32);
const asked = (m: object) => readSignerRequest(signerMessage(m as never));
const said = (m: object) => readSignerReply(signerMessage(m as never));
const version = { file: "v1", sha256: hash, size: 3, at: 9, listed: true };

describe("a site's own folder: what is asked", () => {
  it("a version to keep, whole", () => {
    const put = { t: "own-put", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: " Palm Bay ", bytes, type: "application/gzip", open: "v0", checkpoint: "Before the flood", uses: ["v0", "v0", "f-1"], base: "v0" };
    expect(asked(put)).toEqual({ ...put, name: "Palm Bay", uses: ["v0", "f-1"] });
    expect(asked({ t: "own-put", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "n", bytes, type: "?" })).toEqual({ t: "own-put", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "n", bytes, type: "application/octet-stream" });
  });

  it("and nothing at all where a part of it isn't sound: a file left out of `uses` could be cleared away", () => {
    const put = { key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "n", bytes, type: "a/b" };
    expect(cleanOwnPut(put)).not.toBeNull();
    for (const bad of [{ key: "a b" }, { key: "" }, { key: "0a1b" }, { key: "0A1B".repeat(6) }, { uses: Array.from({ length: 41 }, (_, i) => `f${i}`) }, { name: "/" }, { bytes: new Uint8Array() }, { bytes: "x" }, { uses: ["ok", "not ok"] }, { uses: "v0" }, { uses: Array.from({ length: OWN_FILES.uses + 1 }, (_, i) => `f${i}`) }, { base: "" }, { base: 3 }, { open: "../x" }, { checkpoint: "" }]) expect(cleanOwnPut({ ...put, ...bad }), JSON.stringify(bad)).toBeNull();
  });

  it("lists, a file, a name and the bin", () => {
    for (const m of [{ t: "own-list", id: "a" }, { t: "own-list", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b" }, { t: "own-get", id: "a", file: "v1" }, { t: "own-name", id: "a", file: "v1", name: "" }, { t: "own-name", id: "a", file: "v1", name: "Done" }, { t: "own-remove", id: "a", file: "v1" }]) expect(asked(m)).toEqual(m);
    for (const m of [{ t: "own-list", id: "a", key: "a/b" }, { t: "own-get", id: "a" }, { t: "own-name", id: "a", file: "v1" }, { t: "own-name", id: "a", file: "v1", name: "/" }, { t: "own-remove", id: "a", file: "a b" }, { t: "own-else", id: "a" }]) expect(asked(m)).toBeNull();
  });

  it("is a permission of its own", () => expect(cleanMore(["own-files", "all-files"])).toEqual(["own-files"]));
});

describe("a site's own folder: what is answered", () => {
  it("the steps, and what was kept", () => {
    expect(said({ t: "own-saving", id: "a", step: "checking" })).toEqual({ t: "own-saving", id: "a", step: "checking" });
    expect(said({ t: "own-saving", id: "a", step: "dancing" })).toBeNull();
    const kept = { t: "own-saved", id: "a", file: "v1", sha256: hash, size: 3, at: 9, listed: false, servers: ["files.example"], room: { used: 5, of: 25, versions: 3, rest: 2 }, today: { used: 4, of: 60 }, already: true };
    expect(said(kept)).toEqual(kept);
    expect(said({ ...kept, servers: undefined, room: { used: -1, of: 25 }, today: 4, already: "yes" })).toEqual({ t: "own-saved", id: "a", file: "v1", sha256: hash, size: 3, at: 9, listed: false, servers: [] });
    expect(said({ ...kept, sha256: "ab" })).toBeNull();
  });

  it("worlds, and one world's versions with what they came from", () => {
    const worlds = { t: "own-worlds", id: "a", worlds: [{ key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "Palm Bay", versions: 2, size: 6, at: 9 }], room: { used: 5, of: 25 } };
    expect(said({ ...worlds, worlds: [...worlds.worlds, { key: "a b" }, null] })).toEqual(worlds);
    const versions = { t: "own-versions", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "Palm Bay", versions: [{ ...version, checkpoint: "Done", uses: ["v0"], base: "v0" }, version], newest: "v1", today: { used: 1, of: 60 } };
    expect(said({ ...versions, versions: [...versions.versions, { ...version, sha256: "?" }] })).toEqual(versions);
  });

  it("a key that is named and can't be read is never taken for the person's own", () => {
    const sealed = (v: unknown) => (said({ t: "own-versions", id: "a", key: "0a1b0a1b0a1b0a1b0a1b0a1b", name: "", versions: [{ ...version, sealed: v }] }) as { versions: { sealed?: string }[] }).versions[0]!.sealed;
    expect([sealed("project-1"), sealed({ odd: true }), sealed(""), sealed(undefined)]).toEqual(["project-1", "unknown", "unknown", undefined]);
  });

  it("a no, with what it carries", () => {
    expect(said({ t: "refused", id: "a", why: "newer", files: ["v7", "a b"] })).toEqual({ t: "refused", id: "a", why: "newer", files: ["v7"] });
    expect(said({ t: "refused", id: "a", why: "full", room: { used: 25, of: 25 } })).toEqual({ t: "refused", id: "a", why: "full", room: { used: 25, of: 25 } });
    expect(said({ t: "refused", id: "a", why: "too-many-today", after: 3600, today: { used: 60, of: 60 } })).toEqual({ t: "refused", id: "a", why: "too-many-today", after: 3600, today: { used: 60, of: 60 } });
    expect(said({ t: "refused", id: "a", why: "no-fitting-server" })).toEqual({ t: "refused", id: "a", why: "no-fitting-server" });
    expect(said({ t: "refused", id: "a", why: "something new", limit: 5 })).toEqual({ t: "refused", id: "a", limit: 5 });
  });
});
