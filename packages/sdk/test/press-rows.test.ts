/**
 * Which rows of the menu a press just beside them may set off, in a headset (press-boxes.ts). Every row the kit adds is
 * decided: this reads them all from the source, and fails on one that is in neither list. Decide by what the row does,
 * never by its words: they are translated, and begin with people's and files' names.
 */
import { readdirSync, readFileSync } from "node:fs";
import { parseAst } from "vite";
import { describe, expect, it } from "vitest";
import { cardPresses, createCardModel, layCard } from "../src/crossing-card.js";
import { carefulRow, pressRows } from "../src/press-boxes.js";
import { LENT } from "../src/ui/lent-tab.js";

const SRC = new URL("../src/", import.meta.url);
type Node = { type: string; start: number; end: number } & Record<string, any>;

/** The rows a source adds whose id is worked out somewhere else than in the row: how many places, and what they are there. */
const NAMED_ELSEWHERE: Record<string, [places: number, ids: string[]]> = {
  "engine-menu.ts": [1, []], // An engine's own rows (`world-…`) go by their words, as any world's do.
  "front-room.ts": [1, ["gate-buy", "gate-buy-*"]],
  "offer.ts": [3, ["offer-*-show", "offer-*-not-now"]],
  "room-controls.ts": [2, ["person-*", "unblock-*"]],
  "sound.ts": [1, ["sound-effects", "sound-music", "sound-voices"]],
  "ui/app-tabs.ts": [1, ["wallet", "files"]],
  "ui/vr-wallet.ts": [1, ["files-*"]],
  "ui/vr-way.ts": [2, ["bitlogin-asks-*"]],
  "wavlake.ts": [1, ["wavlake-track-*"]],
};

/** Every row in a source: an object with an id and something it does, that isn't a line to read. */
function rowsOf(code: string): { ids: string[]; elsewhere: number } {
  const ids: string[] = [];
  let elsewhere = 0;
  const idOf = (n: Node): string | null => {
    if (n.type === "Literal") return String(n.value);
    if (n.type === "TemplateLiteral") return n.quasis.map((q: Node, i: number) => q.value.cooked + (n.expressions[i] ? (n.expressions[i].name === "LENT" ? LENT : "*") : "")).join("");
    // `…`.slice(0, 60)
    if (n.type === "CallExpression" && n.callee.type === "MemberExpression") return idOf(n.callee.object);
    return null;
  };
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    const node = n as Node;
    if (node.type === "ObjectExpression") {
      const has = new Map<string, Node>(node.properties.filter((p: Node) => p.type !== "SpreadElement").map((p: Node) => [p.key.name ?? p.key.value, p.value]));
      if (has.has("id") && has.has("act") && !has.has("careful") && has.get("kind")?.value !== "line" && has.get("kind")?.expression?.value !== "line") {
        const id = idOf(has.get("id")!);
        if (id === null) elsewhere++;
        else ids.push(id);
      }
    }
    for (const k in node) walk(node[k]);
  };
  walk((parseAst(code, { lang: "ts" }) as unknown as Node).body);
  return { ids, elsewhere };
}
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"));
const found = [...files.map((f) => ({ f, ...rowsOf(readFileSync(new URL(f, SRC), "utf8")) })), { f: "world.ts", ...rowsOf(readFileSync(new URL("../../../sites/shared/world.ts", import.meta.url), "utf8")) }];
const rows = new Set([...found.flatMap((x) => x.ids), ...Object.values(NAMED_ELSEWHERE).flatMap(([, ids]) => ids)]);
const { beside, exact } = pressRows();
/** As the source has it: whatever is filled in is "*". */
const plain = (id: string) => id.replace(/[#&]/g, "*");

describe("a press just beside a row of the menu, in a headset", () => {
  it("every row the kit adds is in one of the two lists", () => {
    expect(rows.size).toBeGreaterThan(160);
    const decided = new Set([...beside, ...exact].map(plain));
    expect([...rows].filter((id) => !decided.has(id))).toEqual([]);
  });

  it("a source whose rows are named somewhere else says here what they are", () => {
    const places = Object.fromEntries(Object.entries(NAMED_ELSEWHERE).map(([f, [n]]) => [f, n]));
    expect(Object.fromEntries(found.filter((x) => x.elsewhere > 0).map((x) => [x.f, x.elsewhere]))).toEqual(places);
  });

  it("none is in both lists, or twice in one, or left behind by a row that is gone", () => {
    const all = [...beside, ...exact].map(plain);
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
    expect(all.filter((id) => !rows.has(id))).toEqual([]);
  });

  it("the harmless list is never wide enough to take in a world's own row", () => {
    expect(beside.filter((id) => id.includes("*"))).toEqual([]);
    for (const id of ["song-buy-3", "look-buy", "sessions-end", "achievements-sell", "scores-send-all", "your-look-gift-1", "files-delete", "person-pay", "messages-send"]) expect(carefulRow({ id, label: "Buy it" }), id).toBe(true);
  });

  it("each is read as its list says, with something in each place that is filled in", () => {
    const real = (id: string) => id.replace(/#/g, "12").replace(/&/g, "ab54e8d3e1a7").replace(/\*/g, "Q7");
    // The words say the opposite each time: they never decide.
    expect(exact.filter((id) => !carefulRow({ id: real(id), label: "Show more" }))).toEqual([]);
    expect(beside.filter((id) => carefulRow({ id: real(id), label: "Delete and pay 21 sats" }))).toEqual([]);
  });

  it("what pays, signs, sends or allows is only pressed on itself, whatever it says", () => {
    for (const [id, label] of [["bitlogin-asks-yes", "Sign it"], ["bitlogin-asks-yes", "Take 21 sats"], ["bitlogin-asks-file-0", "holiday.png · 2 MB"], ["bitlogin-asks-as-1", "As Ada"], ["person-tip-21", "21 sats to Ada"], ["person-follow", "Unfollow Ada"], ["unblock-ab54e8d3e1a7", "Unblock Ada"], ["room-mic", "Turn microphone on"], ["room-screen", "Share your screen"], ["room-invite", "Make a private room"], ["guests-allow-ab54e8d3e1a7", "Let Ada in"], ["wallet-take", "Take a token you were given"], ["messages-let", "Let me send and read private messages here"], ["following-toggle", "Follow Ada"], ["bag-hold", "Let it run, and hold Lamp"], ["bag-remove", "Take Lamp out of my bag"], ["juke-remove", "Take out Waltz"], ["camera-clip", "Record a clip"], ["identity", "Here as Ada. Switch profile, or go as a guest"], ["keep-guest", "Keep this guest as your account"], ["vr", "Laisser la VR"]] as const)
      expect(carefulRow({ id, label }), `${id}: ${label}`).toBe(true);
  });

  it("somebody called Stop, or a song called Leave, makes no row a careful one", () => {
    for (const [id, label] of [["person-ab54e8d3e1a7", "Stop"], ["messages-ab54e8d3e1a7b2c4", "Pay Me, 2 new"], ["wavlake-track-7", "Leave"], ["door-detail:3", "Block 9"], ["files-0", "delete-me.txt · 1 kB"]] as const)
      expect(carefulRow({ id, label }), `${id}: ${label}`).toBe(false);
  });

  it("a world's own row takes only a press on itself, until it says it is harmless", () => {
    for (const row of [{ id: "ride", label: "One more ride" }, { id: "map", label: "Show the map" }, { id: "files-shared", label: "What we share" }, { label: "Settings" }]) {
      expect(carefulRow(row), row.label).toBe(true);
      expect(carefulRow({ ...row, careful: false }), row.label).toBe(false);
    }
    // A bar is moved along: harmless by what it is.
    expect(carefulRow({ id: "wind", label: "Wind", kind: "slider" })).toBe(false);
    expect(carefulRow({ id: "wind", label: "Wind", kind: "slider", tone: "warn" })).toBe(true);
    // And that holds for a row of the kit's as well, given again by a world.
    expect(carefulRow({ id: "vr", label: "Leave VR", careful: false })).toBe(false);
    expect(carefulRow({ id: "juke-next", label: "Next song", careful: true })).toBe(true);
  });
});

describe("a press just beside a button on the crossing's card", () => {
  it("is nobody's, unless the card says the button is a harmless one", () => {
    const m = createCardModel();
    void m.ask({ title: "Harbour", address: "https://harbour.example", buttons: [{ id: "back", label: "Back", careful: false }, { id: "in", label: "Walk in" }] }, 0);
    const L = layCard(m, null, (s) => s.length * 8);
    const of = (id: string) => cardPresses(L, 0).find((b) => b.id === `button:${id}`)!;
    expect(of("in").careful).toBe(true);
    expect(of("back").careful).toBeUndefined();
  });
});
