import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { cleanSettings, cleanFileHost, fileAt, fileExtension, FILE_HOST_LIMITS, FILE_HOST_LIST_KIND, FILE_HOSTS, finalizeEvent, onceEachHost, SAME_FILES, getPublicKey, hintProblem, onFileHost, publicAddressProblem, parseFileHostList } from "../src/index.js";

const KEY = sha256(utf8ToBytes("nswp core file hosts test key"));
const me = getPublicKey(KEY);
const H = "a".repeat(64);

describe("file hosts", () => {
  it("are kept to the visitor's own hosts by a link only the stricter way: filesOwnHosts true travels, false never", () => {
    expect(cleanSettings({ filesOwnHosts: true })).toEqual({ filesOwnHosts: true });
    expect(cleanSettings({ filesOwnHosts: false })).toEqual({});
    expect(cleanSettings({ filesOwnHosts: "yes" })).toEqual({});
    // The old switch's words are read as they always were.
    expect(cleanSettings({ filesAnywhere: true })).toEqual({});
    expect(cleanSettings({ filesAnywhere: false })).toEqual({ filesAnywhere: false });
  });

  it("hold any address someone else wrote to https, no name or password, a public name and the default port: the hint's own rule without the hash", () => {
    expect(publicAddressProblem("https://pictures.example/a.webp")).toBeNull();
    expect(publicAddressProblem("https://pictures.example:443/a.webp?x#y")).toBeNull();
    const said: [unknown, string][] = [
      ["http://pictures.example/a.webp", "address"],
      ["https://u:p@pictures.example/a.webp", "address"],
      ["https://u@pictures.example/a.webp", "address"],
      ["nonsense", "address"],
      [null, "address"],
      ["https://10.0.0.2/a.webp", "name"],
      ["https://127.0.0.1/a.webp", "name"],
      ["https://[::1]/a.webp", "name"],
      ["https://localhost/a.webp", "name"],
      ["https://localhost./a.webp", "name"],
      ["https://pictures.example./a.webp", "name"],
      ["https://nas/a.webp", "name"],
      ["https://box.local/a.webp", "name"],
      ["https://w.test/a.webp", "name"],
      ["https://pictures.example:8443/a.webp", "port"],
    ];
    for (const [url, problem] of said) expect(publicAddressProblem(url as string), String(url)).toBe(problem);
  });

  it("ask the address a note gives only where it names the file by its hash, on a public name and port 443", () => {
    expect(hintProblem(`https://maker.example/items/${H}.glb`, H)).toBeNull();
    expect(hintProblem(`https://maker.example/${H}`, H)).toBeNull();
    expect(hintProblem(`https://maker.example:443/${H}.ogg`, H)).toBeNull();
    const said: [string, string][] = [
      [`https://maker.example/items/${H}.glb?x`, "address"],
      [`https://maker.example/items/${H}.glb?`, "address"],
      [`https://maker.example/items/${H}.glb#x`, "address"],
      [`http://maker.example/items/${H}.glb`, "address"],
      [`https://u:p@maker.example/items/${H}.glb`, "address"],
      ["nonsense", "address"],
      [`https://maker.example/items/${"b".repeat(64)}.glb`, "not-hash"],
      [`https://maker.example/items/${H}.glb/x`, "not-hash"],
      [`https://maker.example/items/x${H}.glb`, "not-hash"],
      [`https://10.0.0.2/${H}.glb`, "name"],
      [`https://[2001:db8::1]/${H}.glb`, "name"],
      [`https://localhost/${H}.glb`, "name"],
      [`https://nas/${H}.glb`, "name"],
      [`https://box.local/${H}.glb`, "name"],
      [`https://x.localhost/${H}.glb`, "name"],
      [`https://svc.internal/${H}.glb`, "name"],
      [`https://w.test/${H}.glb`, "name"],
      [`https://home.arpa/${H}.glb`, "name"],
      [`https://r.home.arpa/${H}.glb`, "name"],
      [`https://maker.example:8443/${H}.glb`, "port"],
      // A trailing dot is the same name to a resolver (found by the orchestrator, NSWP 1127).
      [`https://localhost./${H}.glb`, "name"],
      [`https://LOCALHOST./${H}.glb`, "name"],
      [`https://printer.local./${H}.glb`, "name"],
      [`https://a.internal./${H}.glb`, "name"],
      [`https://maker.example./${H}.glb`, "name"],
      [`https://127.0.0.1./${H}.glb`, "name"],
      // An address a browser reads as an IP in other ways.
      [`https://192.168.1.1/${H}.glb`, "name"],
      [`https://2130706433/${H}.glb`, "name"],
      [`https://0x7f.1/${H}.glb`, "name"],
      [`https://[::1]/${H}.glb`, "name"],
      [`https://router/${H}.glb`, "name"],
      [`https://maker.example:1/${H}.glb`, "port"],
      [`https://maker.example/${H}.glb?q`, "address"],
      [`https://user@maker.example/${H}.glb`, "address"],
      [`http://maker.example/${H}.glb`, "address"],
      [`https://maker.example/other.glb`, "not-hash"],
    ];
    for (const [url, why] of said) expect(hintProblem(url, H), url).toBe(why);
    expect(hintProblem(`https://maker.example/${H}.glb`, "not a hash")).toBe("not-hash");
  });

  it("are https prefixes ending in a slash, with nothing else in them", () => {
    expect(cleanFileHost("https://files.example")).toBe("https://files.example/");
    expect(cleanFileHost("https://files.example/items?x=1#y")).toBe("https://files.example/items/");
    expect(cleanFileHost("http://files.example/")).toBeNull();
    expect(cleanFileHost("https://me:pw@files.example/")).toBeNull();
    expect(cleanFileHost(`https://files.example/${"x".repeat(FILE_HOST_LIMITS.url)}`)).toBeNull();
    expect(FILE_HOSTS.every((h) => cleanFileHost(h) === h)).toBe(true);
  });

  it("one host under two names is asked once: the first of its names, or the one a file's own address names", () => {
    const [old, moved] = SAME_FILES[0]!;
    const h = "a".repeat(64);
    expect(FILE_HOSTS).toEqual([old, moved, "https://blossom.bitblocks.network/"]);
    expect(onceEachHost([`${old}${h}.glb`, `${moved}${h}.glb`])).toEqual([`${old}${h}.glb`]);
    expect(onceEachHost([`${moved}${h}.glb`, `${old}${h}.glb`])).toEqual([`${moved}${h}.glb`]);
    // Other hosts are each asked, in their order, and nothing twice.
    expect(onceEachHost([`https://maker.example/${h}.glb`, `${old}${h}.glb`, `https://files.example/${h}.glb`, `${moved}${h}.glb`, `https://maker.example/${h}.glb`])).toEqual([`https://maker.example/${h}.glb`, `${old}${h}.glb`, `https://files.example/${h}.glb`]);
  });

  it("take a file someone saved to BitBlocks' Blossom server: its address is on a default host, and asked there by its hash", () => {
    const h = "b".repeat(64);
    const saved = `https://blossom.bitblocks.network/${h}.glb`;
    expect(onFileHost(saved, FILE_HOSTS)).toBe(true);
    expect(hintProblem(saved, h)).toBeNull();
    expect(fileAt("https://blossom.bitblocks.network/", h, saved)).toBe(saved);
    // It is its own host, not another name for the Grove: asked beside it, not instead.
    expect(onceEachHost([`${FILE_HOSTS[0]}${h}.glb`, saved])).toEqual([`${FILE_HOSTS[0]}${h}.glb`, saved]);
  });

  it("serve a file at <host><sha256><ext>, the extension from the hint", () => {
    expect(fileExtension("https://x.example/a/b.GLB")).toBe(".glb");
    expect(fileExtension("https://x.example/a/b")).toBe("");
    expect(fileExtension("not a url")).toBe("");
    expect(fileAt("https://files.example/", H, "https://elsewhere.example/thing.ogg")).toBe(`https://files.example/${H}.ogg`);
    expect(onFileHost(`https://files.example/items/${H}.glb`, ["https://files.example/items/"])).toBe(true);
    expect(onFileHost(`https://files.example/other/${H}.glb`, ["https://files.example/items/"])).toBe(false);
    expect(onFileHost(`https://files.example.evil/items/${H}.glb`, ["https://files.example/"])).toBe(false);
  });

  it("are read from a person's own newest list, six at most", () => {
    const list = (servers: string[], at: number) => finalizeEvent({ kind: FILE_HOST_LIST_KIND, created_at: at, tags: servers.map((s) => ["server", s]), content: "" }, KEY);
    const many = Array.from({ length: 9 }, (_, i) => `https://f${i}.example`);
    expect(parseFileHostList([list(["https://old.example"], 1), list(many, 2)], me)).toEqual(many.slice(0, 6).map((h) => `${h}/`));
    expect(parseFileHostList([{ ...list(["https://forged.example"], 3), pubkey: "b".repeat(64) }], "b".repeat(64))).toEqual([]);
    expect(parseFileHostList([], me)).toEqual([]);
  });
});
