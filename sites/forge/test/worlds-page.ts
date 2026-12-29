// My Worlds itself (worlds.ts) without a browser: the real panel, its list of saves and its way to the account, over a made-up
// Forge that only knows which drawing is open, and a made-up account. Call `vi.stubGlobal` for the stores before `open()`.
import { vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import type { Recipe } from "../src/voxel/recipe.js";
import { madeUpFolder } from "./own-folder.js";

const key = crypto.getRandomValues(new Uint8Array(32)), site = "https://forge.bitblocks.network";
export const pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey);
let clock = Math.floor(Date.now() / 1000) - 5000;
export const slotOf = (e: NostrEvent) => openSave(e, { conversationKey, world: site, pubkey })!.slot;
/**
 * The account: the newest save at each address, for every relay. `hide`: not shown for this question. `silent`: no relay answers it.
 * `refuse`: BitLogin gives no signature; `slow`: and says that it was only too often. `lost`: it can't say where this slot is.
 * `asks`: what it was asked to sign, given or not. `answer`: no relay says anything before this is done.
 */
export const account = {
  db: new Map<string, NostrEvent>(), asked: [] as Filter[], signed: [] as string[], asks: [] as string[], slow: false, answer: undefined as Promise<unknown> | undefined,
  /** What each relay says to a save. */ says: (_url: string): string => "ok",
  hide: (_slot: string, _f: Filter): boolean => false, silent: (_f: Filter): boolean => false, refuse: (_slot: string): boolean => false, lost: (_slot: string): boolean => false,
  write(slot: string, data: string) { const e = finalizeEvent(sealSave({ conversationKey, world: site, slot, data, now: ++clock })!, key); account.db.set(getTagValue(e, "d")!, e); return e; },
  read: (slot: string) => { const e = account.db.get(saveAddress(conversationKey, site, slot)!); return e && openSave(e, { conversationKey, world: site, pubkey })!.data; },
  reset() { account.db.clear(); account.asked.length = account.signed.length = account.asks.length = 0; account.slow = false; account.answer = undefined; account.says = () => "ok"; account.hide = account.silent = account.refuse = account.lost = () => false; },
};
/** Their own folder at BitLogin, which they haven't allowed unless a test says so. */
export const folder = madeUpFolder();
let heardOf: (() => void)[] = [];
/** BitLogin's first answer, where a test lets it take a moment. */
export const first: { answer?: Promise<void> } = {};
const signerOf = () => ({
  whenAnswered: async (_ms: number) => first.answer,
  own: folder.own, useOwnFiles() {}, state: "unlocked", pubkey, guest: false, device: false, more: [] as string[], onChange(f: () => void) { heardOf.push(f); }, vr: [] as string[], sign: async () => null, propose: async (note: { kind: number; content: string; tags?: string[][] }) => (net.propose ? net.propose(note) : null),
  find: async (slot: string) => account.lost(slot) ? null : saveAddress(conversationKey, site, slot), open: async (e: NostrEvent) => openSave(e, { conversationKey, world: site, pubkey }),
  save: async (slot: string, data: string) => (account.asks.push(slot), account.refuse(slot)) ? null : (account.signed.push(slot), finalizeEvent(sealSave({ conversationKey, world: site, slot, data, now: ++clock })!, key)),
});
export let signer = signerOf();
/** Relays that differ from each other, for posts and their deletions: a test puts them here, and they answer for themselves. */
export const net: { ask?: (url: string, f: Filter) => NostrEvent[] | "silent" | undefined; send?: (url: string, e: NostrEvent) => string | undefined; propose?: (note: { kind: number; content: string; tags?: string[][] }) => Promise<NostrEvent | null> } = {};
export const signed = (kind: number, tags: string[][], content = "", at = ++clock) => finalizeEvent({ kind, tags, content, created_at: at }, key);
const query = async (urls: string[], filter: Filter | Filter[]) => {
  if (net.ask) {
    const said = urls.map((u) => [u, net.ask!(u, Array.isArray(filter) ? filter[0]! : filter)] as const);
    if (said.every(([, a]) => a !== undefined)) return { relays: Object.fromEntries(said.map(([u, a]) => [u, a === "silent" ? "timeout" : "eose"])),
      events: [...new Map(said.flatMap(([, a]) => (a === "silent" ? [] : a!)).map((e) => [e.id, e])).values()] };
  }
  const f = Array.isArray(filter) ? filter[0]! : filter, quiet = account.silent(f);
  account.asked.push(f);
  await account.answer;
  return { relays: Object.fromEntries(urls.map((u) => [u, quiet ? "timeout" : "eose"])), events: quiet ? [] : [...account.db.values()].filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)) && !account.hide(e.kind === 1 ? "" : slotOf(e), f)) };
};
const publish = async (urls: string[], e: NostrEvent) => { if (net.send && (e.kind === 1 || e.kind === 5)) return { relays: Object.fromEntries(urls.map((u) => [u, net.send!(u, e) ?? "timeout"])) }; account.db.set(getTagValue(e, "d")!, e); return { relays: Object.fromEntries(urls.map((u) => [u, account.says(u)])) }; };
/** How BitLogin's screen comes up out of a headset; straight away where a test says nothing else. */
export const aside: { way?: (c: unknown, put: () => { shown: boolean; gone: Promise<void> }) => { shown: boolean; gone: Promise<void> } } = {};
vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), outOfVr: (c: unknown, put: () => { shown: boolean; gone: Promise<void> }) => (aside.way ? aside.way(c, put) : put()), worldSigner: () => signer, refusedForNow: () => account.slow }));
vi.mock("@nswp/core", async (real) => ({ ...(await real<object>()), queryRelays: (...a: [string[], Filter]) => query(...a), publishEvent: (...a: [string[], NostrEvent]) => publish(...a) }));

/** Whatever the panel asks of a part that plays no role here: nothing there, and calling it does nothing. */
const nothing = (own: object): any => new Proxy(own, { get: (o: any, k) => (k in o ? o[k] : k === "then" || typeof k === "symbol" ? undefined : () => undefined) });
/** A page opens, and the one before it is gone: it knows nothing of what that one had read. `guest`: nobody has signed in yet. `offer`: the empty map, which offers a world to go on with. */
export async function open(start: Recipe, guest = false, offer = false, search = "") {
  signer.state = "locked";
  heardOf = [];
  signer = Object.assign(signerOf(), { guest });
  vi.resetModules();
  vi.stubGlobal("location", new URL(site + "/" + search));
  vi.stubGlobal("document", { hidden: true, baseURI: site + "/", createElement: () => nothing({ getContext: () => nothing({}) }) });
  vi.stubGlobal("window", { history: { state: null, replaceState() {} } });
  const heard: Record<string, () => void> = {};
  vi.stubGlobal("addEventListener", (name: string, f: () => void) => { heard[name] = f; });
  vi.stubGlobal("Worker", class { postMessage() { setTimeout(() => (this as any).onerror?.()); } terminate() {} });
  const { myWorlds } = await import("../src/worlds.js"), { stateRoot } = await import("../src/voxel/recipe.js"), { thumbnail } = await import("../src/library.js");
  const actions: any[] = [], said: string[] = [], warned: string[] = [];
  const state = { recipe: start, root: await stateRoot(start) };
  const f: any = {
    ready: true, prefix: "forge:", strokes: 0, playing: false, exploring: false, panel: "", mapSide: 64, performanceSample: undefined, stream: undefined, hydrating: false, unfinished: false, placing: undefined, team: undefined, inXR: false,
    blockout: { state: {} }, issues: nothing({}), wrist: nothing({}), mechanics: nothing({}), view: {}, pen: nothing({ unsaved: false, enabled: false, speaking: false, book: undefined, reviews: nothing({}) }),
    get root() { return state.root; }, recipe: () => state.recipe, world: () => state.recipe, groundWaits: undefined as string | undefined, bring: async (_pressed?: boolean) => {}, snapshot: () => ({ root: state.root, recipe: state.recipe, thumb: thumbnail([]) }),
    async load(recipe: Recipe, prefix: string) { state.recipe = recipe; state.root = await stateRoot(recipe); f.strokes = recipe.edits.length; f.prefix = prefix; },
    openSample() {}, mapNamed() {}, arrivePublished() {}, inspectEntrance() {}, explore() {}, setMode() {}, closeWorlds: undefined, warning: (text: string) => void warned.push(text), refuse: (text: string) => void warned.push(text),
  };
  // BitLogin's own row is the kit's: it is there, and asks them.
  const told: ((name: string) => void)[] = [];
  const controls = nothing({ onSignal: (f: (name: string) => void) => void told.push(f), signal: (name: string) => { for (const f of told) f(name); }, run: (id: string) => id === "signer", add: (...a: any[]) => void actions.push(...a.filter((x) => x?.id)), addSection: (s: any) => void actions.push({ ...s, id: "section-" + s.id }), say: (text: string) => void said.push(text) });
  const kit: any = { controls, editMenu() {}, closeEditor() {} };
  myWorlds(kit, f, undefined, offer);
  const label = (id: string) => { const a = actions.find((x) => x.id === id); return !a || a.hidden?.() ? "" : String(typeof a.label === "function" ? a.label() : a.label); };
  const page = {
    /** Every line and button the panel shows now. */
    all: () => actions.filter((a) => a.section === "my-worlds" && !a.hidden?.()).map((a) => label(a.id)).filter(Boolean),
    /** Every row of My Worlds in its order, shown now or not. */
    order: () => actions.filter((a) => a.section === "my-worlds").map((a) => String(a.id)),
    /** The guest signs in with BitLogin while the page stays open. */
    signIn() { signer.guest = false; for (const f of heardOf) f(); },
    said, warned, f, kit, label, online: () => heard.online!(), /** The page is hidden, or closed. */ leaves: () => heard.pagehide!(), root: () => state.root,
    /** The bright one of the panel's buttons, or several. */
    bright: () => actions.filter((a) => a.section === "my-worlds" && !a.hidden?.() && (typeof a.tone === "function" ? a.tone() : a.tone) === "primary").map((a) => label(a.id)),
    line: () => String(actions.find((x) => x.id === "section-my-worlds").note()),
    /** By a hand: rows that take each other's place don't count in the first moment. */
    async press(id: string, value?: unknown) {
      if (/^fg-(since|undone)-/.test(id)) await new Promise((r) => setTimeout(r, 520));
      return actions.find((x) => x.id === id).act(value);
    },
    /** The small words under a row. */
    detail: (id: string) => { const d = actions.find((x) => x.id === id)?.detail; return typeof d === "function" ? d() : d ?? ""; },
    /** Right away, as a second press of the same hand comes. */
    again: (id: string) => { const a = actions.find((x) => x.id === id); if (!a.hidden?.()) return a.act(); },
    async draw(recipe: Recipe) { state.recipe = recipe; state.root = await stateRoot(recipe); f.strokes = recipe.edits.length; },
    /** So long in real time. A stop of the whole computer (heat, sleep) counts as a tenth of a second: nothing here went on meanwhile. */
    async until(ok: () => unknown, ms = 15_000) {
      for (let left = ms, was = Date.now(); left > 0; ) {
        if (ok()) return true;
        await new Promise((r) => setTimeout(r, 10));
        left -= Math.min(100, Date.now() - was);
        was = Date.now();
      }
      return !!ok();
    },
    async openWorld(name: string) {
      await page.until(() => [0, 1, 2, 3].some((i) => label("fg-tile-" + i).startsWith(name + " ·")));
      const i = [0, 1, 2, 3].find((i) => label("fg-tile-" + i).startsWith(name + " ·"));
      if (i === undefined) throw Error("Not on the list: " + name + " (" + [0, 1, 2, 3].map((i) => label("fg-tile-" + i)).join(" | ") + ") " + page.line());
      await page.press("fg-tile-" + i);
      await page.press("fg-open");
    },
  };
  return page;
}
