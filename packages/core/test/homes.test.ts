import { describe, expect, it } from "vitest";
import { accessFor, buildLayoutEvent, buildWorldEvent, doorFor, encodeNpub, FOYER, homeAddress, homeDoors, homeKey, homePlaced, homeToDraw, homeWorlds, parseLayoutEvent, parseManifest, parseWorldEvent, siteMark, verifyOrigin, type Layout, type Manifest, type World } from "../src/index.js";

const ADA = "1e53e900c3bbc5ead295215efe27b2c8d5fbd15fb3dd810da3063674cb7213b2";
const BO = "2c0b7cf95324a07d05398b240174dc0c2be444d96b159aa6c7f7b1e668680991";
const SITE = "https://home.example";
const homes = { d: "public-home", entry: { url: `${SITE}/{npub}`, modes: ["immersive-vr"] }, capabilities: ["rooms"] };
const site = (over: Record<string, unknown> = {}) => parseManifest({ schema: "nswp/manifest/0.3", publishers: {}, worlds: {}, homes, ...over });
const read = (over?: Record<string, unknown>): Manifest => {
  const r = site(over);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const world = (d: string, over: Partial<Parameters<typeof buildWorldEvent>[0]> = {}, key = ADA): World => {
  const r = parseWorldEvent({ ...buildWorldEvent({ d, title: d, url: `https://${d}.example/`, createdAt: 1000, ...over }), pubkey: key });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const at = (d: string, key = ADA) => `37300:${key}:${d}`;
const layout = (over: Partial<Parameters<typeof buildLayoutEvent>[0]> = {}, key = ADA): Layout => {
  const r = parseLayoutEvent({ ...buildLayoutEvent({ d: "public-home", createdAt: 5000, room: { template: "foyer" }, worlds: "on", ...over }), pubkey: key });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const many = (n: number) => Array.from({ length: n }, (_, i) => world(`w${i + 1}`, { createdAt: 2000 - i }));

describe("a site of Homes", () => {
  it("gives everybody an address with their key in it, and reads the key back from exactly that", () => {
    const m = read();
    const ada = homeAddress(m.homes!, ADA);
    expect(ada).toBe(`${SITE}/${encodeNpub(ADA)}`);
    expect(homeKey(m, ada)).toBe(ADA);
    const npub = encodeNpub(ADA);
    for (const no of [`${SITE}/`, `${ada}/`, `${ada}?a=1`, `${ada}#x`, `${SITE}/${npub.toUpperCase()}`, `${SITE}/${ADA}`, `${SITE}/x/${npub}`, `https://other.example/${npub}`, `${SITE}/${npub.slice(0, -1)}q`, `${ada}${encodeNpub(BO)}`]) expect(homeKey(m, no), no).toBeNull();
    expect(homeKey(read({ homes: undefined }), ada)).toBeNull();
  });

  it("verifies a Home for the key in its address, and for no other", () => {
    const m = read();
    const from = `${SITE}/.well-known/nswp.json`;
    const say = (w: World, where = from) => verifyOrigin(w, m, where).checks.filter((c) => !c.ok).map((c) => c.name);
    const ada = homeAddress(m.homes!, ADA);
    expect(say(world("public-home", { url: ada }))).toEqual([]);
    expect(say(world("public-home", { url: ada }, BO))).toEqual(["publisher_listed"]);
    expect(say(world("home", { url: ada }))).toEqual(["world_listed"]);
    expect(say(world("public-home", { url: `${ada}?x=1` }))).toEqual(["publisher_listed", "entry_url_matches"]);
    expect(say(world("public-home", { url: ada }), "https://other.example/.well-known/nswp.json")).toEqual(["same_origin"]);
  });

  it("has its owner as its one keeper, and a door that names it", () => {
    const m = read({ relays: ["wss://relay.example"] });
    const ada = homeAddress(m.homes!, ADA);
    expect(accessFor(m, ada)).toMatchObject({ d: "public-home", listings: [], sellers: [ADA], keepers: [ADA], takesGuests: true });
    expect(accessFor(m, `${SITE}/`)).toBeNull();
    expect(doorFor(m, ada).naddr).toMatch(/^naddr1/);
    expect(doorFor(m, `${SITE}/`)).toEqual({ url: `${SITE}/` });
  });

  it("is remembered as a site of Homes, whoever's Home was visited", () => {
    expect(siteMark(read(), ADA)).toBe(siteMark(read(), BO));
    expect(siteMark(read({ homes: undefined }), ADA)).toBe(ADA);
  });

  it("isn't one where it vouches for keys too, or where its address could be read two ways", () => {
    const codes = (over: Record<string, unknown>) => {
      const r = site(over);
      expect(r.ok && r.value.homes).toBeUndefined();
      return r.warnings.map((w) => w.code);
    };
    expect(codes({ publishers: { [ADA]: { worlds: [] } } })).toEqual(["homes_not_alone"]);
    expect(codes({ worlds: { a: { entry: { url: `${SITE}/a` } } } })).toEqual(["homes_not_alone"]);
    for (const url of [`${SITE}/`, `${SITE}/{npub}/{npub}`, `https://{npub}.example/`, `${SITE}/?who={npub}`, `${SITE}/#{npub}`, `${SITE}/u-{npub}`, `http://home.example/{npub}`, `${SITE}/../{npub}`, `${SITE}/{npub}?a=1`, 7]) expect(codes({ homes: { ...homes, entry: { url } } }), String(url)).toEqual(["homes_address"]);
    expect(codes({ homes: { ...homes, d: "" } })).toEqual(["invalid_field"]);
    expect(codes({ homes: "yes" })).toEqual(["invalid_field"]);
  });
});

describe("what a Home's layout says", () => {
  it("is read back as written", () => {
    const l = layout({ status: "retired", talk: "signed-in", first: [at("a"), at("b")], hidden: [at("c")] });
    expect(l).toMatchObject({ status: "retired", talk: "signed-in", worlds: "on", first: [at("a"), at("b")], hidden: [at("c")], room: { template: "foyer" } });
  });

  it("takes no word it doesn't know, no world that isn't its owner's, and hides what is both hidden and first", () => {
    const r = parseLayoutEvent({ kind: 37302, pubkey: ADA, created_at: 1, content: "", tags: [["d", "public-home"], ["worlds", "maybe"], ["talk", "signed-in"], ["talk", "signed-in"], ["world-first", at("a")], ["world-first", at("a")], ["world-first", at("x", BO)], ["world-first", at("b")], ["world-hidden", at("b")]] });
    expect(r.ok && [r.value.worlds, r.value.talk, r.value.first, r.value.hidden]).toEqual([undefined, undefined, [at("a")], [at("b")]]);
    expect(r.warnings.map((w) => w.path).sort()).toEqual(["tags.talk", "tags.world-first", "tags.worlds"]);
  });
});

describe("which worlds a Home shows", () => {
  const names = (l: Layout, ws: World[]) => homeWorlds(l, ws).map((w) => w.d);

  it("puts first what its owner put first, then the newest by when each was first announced", () => {
    const old = world("old", { createdAt: 9000, publishedAt: 100 });
    const ws = [old, world("mid", { createdAt: 500 }), world("new", { createdAt: 800 }), world("pinned", { createdAt: 50 })];
    expect(names(layout(), ws)).toEqual(["new", "mid", "old", "pinned"]);
    expect(names(layout({ first: [at("pinned")] }), ws)).toEqual(["pinned", "new", "mid", "old"]);
    expect(names(layout({ first: [at("pinned")], worlds: "off" }), ws)).toEqual(["pinned"]);
    expect(names(layout({ worlds: undefined, first: [at("pinned")] }), ws)).toEqual([]);
  });

  it("leaves out the Home, the hidden, the retired, other people's, and older notes of the same world", () => {
    const ws = [world("public-home"), world("hid"), world("gone", { createdAt: 10 }), world("gone", { createdAt: 20, status: "retired" }), world("bo", {}, BO), world("a", { createdAt: 5, title: "older" }), world("a", { createdAt: 6 })];
    const got = homeWorlds(layout({ hidden: [at("hid")] }), ws);
    expect(got.map((w) => [w.d, w.createdAt])).toEqual([["a", 6]]);
  });

  it("never opens by itself what isn't open to everyone", () => {
    const ws = [world("asked", { byInvitation: true }), world("quiet", { discovery: "doors" }), world("open")];
    expect(names(layout(), ws)).toEqual(["open"]);
    expect(names(layout({ first: [at("quiet"), at("asked")] }), ws)).toEqual(["quiet", "asked", "open"]);
  });

  it("takes no date after the announcement itself", () => {
    expect(world("a", { createdAt: 5, publishedAt: 6 }).publishedAt).toBeUndefined();
    expect(world("a", { createdAt: 5, publishedAt: 5 }).publishedAt).toBe(5);
  });
});

describe("which door each world gets", () => {
  const places = (n: number, more: Partial<Parameters<typeof homeDoors>[0]> = {}) => {
    const got = homeDoors({ worlds: many(n), ...more });
    return [got.doors.map((d) => d.place), got.list];
  };

  it("fills the middle first, and never the way back's place", () => {
    expect(places(0)).toEqual([[], null]);
    expect(places(1)).toEqual([[1], null]);
    expect(places(10)).toEqual([[1, 2, 3, 4, 5, 7, 8, 9, 10, 11], null]);
    expect(FOYER.main).toBe(6);
  });

  it("has the list in sight of an upright phone, from the eleventh world on", () => {
    expect(places(11)).toEqual([[1, 2, 4, 5, 7, 8, 9, 10, 11], 3]);
    expect(places(100)).toEqual([[1, 2, 4, 5, 7, 8, 9, 10, 11], 3]);
    expect(places(11, { list: false })).toEqual([[1, 2, 3, 4, 5, 7, 8, 9, 10, 11], null]);
  });

  it("leaves the doors set by hand where they are, and gives their worlds no second one", () => {
    const l = layout({ items: [{ type: "portal", position: [2.5, 0, -5.8], args: [at("w1")] }, { type: "plant", position: [0, 0, 0] }, { type: "portal", position: [0, 0, -5.8], args: ["https://w2.example"] }] });
    const worlds = many(12);
    const placed = homePlaced(l, worlds);
    expect(placed.map((p) => p.item)).toEqual([0, 2]);
    const got = homeDoors({ worlds, placed });
    expect(got.doors.map((d) => [d.world.d, d.place])).toEqual([["w3", 2], ["w4", 4], ["w5", 5], ["w6", 7], ["w7", 8], ["w8", 9], ["w9", 10]]);
    expect(got.list).toBe(11);
  });

  it("moves a door set by hand out of the way back's place", () => {
    const placed = homePlaced(layout({ items: [{ type: "portal", position: [-6, 0, -2], args: ["https://friend.example/"] }] }), []);
    expect(homeDoors({ worlds: many(2), placed })).toMatchObject({ moved: [{ item: 0, place: 1 }], list: null });
    expect(homeDoors({ worlds: many(2), placed }).doors.map((d) => d.place)).toEqual([2, 3]);
  });

  it("takes away a door by hand to a world its owner hid or retired, by its name or its address, and no one else's", () => {
    const ws = [world("hid"), world("gone", { status: "retired" }), world("bo", { status: "retired" }, BO)];
    const door = (to: string) => ({ type: "portal", position: [0, 0, 0] as [number, number, number], args: [to] });
    const l = layout({ hidden: [at("hid")], items: [door(at("hid")), door("https://hid.example/"), door(at("gone")), door("https://gone.example"), door(at("bo", BO)), door("https://bo.example/")] });
    expect(homePlaced(l, ws).map((p) => p.item)).toEqual([4, 5]);
  });

  it("is drawn without the doors that lead nowhere now, the moved ones moved, and all else as it was", () => {
    const door = (x: number, z: number, to: string) => ({ type: "portal", position: [x, 0, z] as [number, number, number], rotation: 12, args: [to] });
    const l = layout({ hidden: [at("hid")], items: [door(1, 1, at("hid")), { type: "plant", position: [3, 0, 3] }, door(-6, -2, "https://friend.example/"), door(0, 3, "https://other.example/")] });
    const placed = homePlaced(l, []);
    const got = homeToDraw(l, placed, homeDoors({ worlds: many(0), placed }).moved);
    expect(got.items.map((i) => [i.source === "builtin" && i.type, i.position, i.rotation])).toEqual([["plant", [3, 0, 3], 0], ["portal", [0, 0, -5.8], 0], ["portal", [0, 0, 3], 12]]);
    expect(homeToDraw(l, placed, [{ item: 2, place: null }]).items).toHaveLength(2);
    expect(l.items).toHaveLength(4);
  });
});
