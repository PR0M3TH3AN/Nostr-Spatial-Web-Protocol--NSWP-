import { DEFAULT_RELAYS, getTagValue, publishEvent, queryRelays, verifyEvent, type NostrEvent } from "@nswp/core";
import { relaysOf } from "../../../packages/sdk/src/relay-book.js";
import { askAnew, takenDown, tookDown } from "./taken-down.js";

// Taking a published world down (docs/plans/as-the-person-uses-it.md). Every publishing is a post of its own under one name, so
// one deletion names them all: with only the newest gone, the one before it would open again. Afterwards each relay is asked
// itself what it still has, and only that is said.

/** Most relays that are asked, and most rounds with one that hands out its posts in small parts. */
const MOST_RELAYS = 24, MOST_ROUNDS = 20, PART = 100;
/** After a week nobody is told of it any more, and nothing is tried by itself. */
export const WEEK_MS = 7 * 86_400_000;
const MOST_KEPT = 64;
/** The most posts that one question of BitLogin's names inside a headset. */
export const HEADSET_MOST = 20;

export interface Out {
  /** Every post of this world that stands, the newest first. */
  posts: NostrEvent[];
  /** Where they stand. */
  at: string[];
  /** Relays that gave no answer. */
  silent: string[];
  /** False where nobody answered at all. */
  reached: boolean;
  /** Posts of it that were taken down before. */
  before: boolean;
}
/** What became of a world that was taken down, kept on this device. */
export interface Down {
  world: string;
  name: string;
  event: NostrEvent;
  /** Its posts, all named in the deletion. */
  ids: string[];
  /** Relays that keep one, as far as is known. */
  wait: string[];
  silent: string[];
  at: number;
  /** A relay that the Forge asks says it is deleted: the link opens nothing any more. */
  closed: boolean;
  /** Some relay took the deletion. */
  took: boolean;
  /** "Fine": nobody has to hear of it again. */
  fine?: boolean;
  /** Posts of this world that a relay came back with and the deletion doesn't name: it is public again, and needs another yes. */
  more?: string[];
  /** It was published anew since, on purpose. */
  again?: boolean;
}

export async function placesOf(me: string): Promise<string[]> {
  const own = await relaysOf(me, { usual: DEFAULT_RELAYS, mine: true }).catch(() => []);
  return [...new Set([...DEFAULT_RELAYS, ...own])].slice(0, MOST_RELAYS);
}
/** One relay's own answer, or nothing where it gave none to the end. */
async function askOne(url: string, filter: Parameters<typeof queryRelays>[1]): Promise<NostrEvent[] | undefined> {
  const got = await queryRelays([url], filter).catch(() => undefined);
  return got && Object.values(got.relays)[0] === "eose" ? got.events : undefined;
}
/** Every post of this world on one relay. `whole`: it answered to the end. */
async function allOn(url: string, me: string, world: string): Promise<{ posts: NostrEvent[]; answered: boolean; whole: boolean }> {
  const d = "forge-" + world, here = new Map<string, NostrEvent>();
  let until: number | undefined, answered = false;
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const got = await askOne(url, { kinds: [1], authors: [me], "#d": [d], limit: PART, ...(until === undefined ? {} : { until }) });
    if (!got) return { posts: [...here.values()], answered, whole: false };
    answered = true;
    const fresh = got.filter((e) => !here.has(e.id) && e.kind === 1 && e.pubkey === me && getTagValue(e, "d") === d && verifyEvent(e));
    if (!fresh.length) break;
    for (const e of fresh) here.set(e.id, e);
    // A relay may hand out fewer than it has: the next round goes on from the oldest.
    until = Math.min(...fresh.map((e) => e.created_at));
  }
  return { posts: [...here.values()], answered, whole: true };
}
/** Looks on every relay for every post of this world. */
export async function lookOut(me: string, world: string): Promise<Out> {
  const found = new Map<string, NostrEvent>(), at = new Map<string, string[]>(), silent: string[] = [];
  let answered = 0;
  await Promise.all((await placesOf(me)).map(async (url) => {
    const got = await allOn(url, me, world);
    if (got.answered) answered++;
    if (!got.whole) silent.push(url);
    for (const e of got.posts) found.set(e.id, e);
    if (got.posts.length) at.set(url, got.posts.map((e) => e.id));
  }));
  const all = [...found.values()], gone = await takenDown(all), posts = all.filter((e) => !gone.has(e.id)).sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
  const standing = new Set(posts.map((e) => e.id));
  return { posts, at: [...at].filter(([, ids]) => ids.some((id) => standing.has(id))).map(([url]) => url), silent, reached: answered > 0, before: gone.size > 0 };
}
/** What BitLogin is asked to sign: one deletion for all of them. */
export const deletionOf = (posts: readonly Pick<NostrEvent, "id">[]) => ({ kind: 5, content: "", tags: [...posts.map((p) => ["e", p.id]), ["k", "1"]] });
/** A signed deletion by them, of these posts and nothing else. */
export function isDeletionOf(e: NostrEvent | null, me: string, posts: readonly Pick<NostrEvent, "id">[]): e is NostrEvent {
  if (!e || e.kind !== 5 || e.pubkey !== me || e.tags.some((t) => t[0] === "a")) return false;
  const named = e.tags.filter((t) => t[0] === "e").map((t) => t[1]!);
  return named.length === posts.length && posts.every((p) => named.includes(p.id)) && verifyEvent(e);
}
/** Sends it to every place that may have one, and asks each what it has now. The very same deletion again asks nobody anything. */
export async function sendDown(down: Down): Promise<Down> {
  const me = down.event.pubkey, all = await placesOf(me), to = [...new Set([...down.wait, ...down.silent, ...(down.closed ? [] : all)])];
  const sent = to.length ? await publishEvent(to, down.event).catch(() => ({ relays: {} as Record<string, string> })) : { relays: {} };
  const wait: string[] = [], silent: string[] = [], more = new Set(down.more);
  const look = async (url: string) => {
    // One that said nothing before, or broke off, may have more than anybody knew: it is asked for the world, and not for the
    // posts already named, until it has answered to the end once. What it was known to keep it keeps until then.
    const known = down.wait.includes(url);
    if (!known || down.silent.includes(url)) {
      const all = await allOn(url, me, down.world);
      if (!all.whole) silent.push(url);
      if (all.posts.some((e) => down.ids.includes(e.id)) || (known && !all.whole)) wait.push(url);
      for (const e of all.posts) if (!down.ids.includes(e.id) && e.created_at <= down.event.created_at) more.add(e.id);
      return;
    }
    const got = await askOne(url, { kinds: [1], authors: [me], ids: down.ids, limit: down.ids.length });
    if (!got || got.some((e) => down.ids.includes(e.id))) wait.push(url);
  };
  await Promise.all([...new Set([...down.wait, ...down.silent])].map(look));
  const took = down.took || Object.values(sent.relays).includes("ok");
  // Read back from the relays that a link asks, and not taken from what was sent.
  const heard = down.closed || (took && (await askAnew(down.ids.map((id) => ({ id, pubkey: me })))).size === down.ids.length);
  // Nor does it open anything where no relay has it any more.
  const closed = heard || (took && !wait.length && !silent.length);
  if (closed) tookDown(down.ids);
  return { ...down, wait: [...new Set(wait)], silent, took, closed, ...(more.size && !down.again ? { more: [...more] } : {}) };
}

const places = (n: number) => (n === 1 ? "1 place still keeps it" : n + " places still keep it");
/** Every place that had it says it is gone. Others may have said nothing yet: those are asked on (`stillTried`). */
export const allGone = (d: Down) => d.closed && !d.wait.length && !d.more?.length;
export const nobodyReached = (name: string) => name + " is still public. Nobody could be reached. Check your connection.";
export const earlierPublic = (name: string) => "An earlier version of " + name + " is still public.";
export function downWords(d: Down): string {
  if (d.more?.length) return earlierPublic(d.name);
  if (allGone(d)) return d.name + " is taken down.";
  if (d.closed) return "The link no longer opens " + d.name + ". " + places(d.wait.length) + ", so other apps may still show it.";
  return d.took ? d.name + " is still public. The places that keep it haven't answered yet." : nobodyReached(d.name);
}
/** Whether it is still sent again by itself, and whether somebody is still told of it. */
export const stillTried = (d: Down, now = Date.now()) => (!d.closed || d.wait.length + d.silent.length > 0) && now - d.at < WEEK_MS;
export const stillTold = (d: Down, now = Date.now()) => !d.again && (!!d.more?.length || (!allGone(d) && !d.fine && now - d.at < WEEK_MS));
/** `large`: its files lie on a file server, under addresses of their own. */
export const downQuestion = (name: string, large: boolean) =>
  "Take " + name + " down? The link stops working. Copies others made stay." +
  (large ? " Its files stay on the web. Whoever kept their addresses can still load them. The Forge can't remove them yet." : "") +
  " If something private was in it, treat it as seen.";

const text = (v: unknown, most: number): v is string => typeof v === "string" && v.length <= most;
const list = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 500 && v.every((s) => text(s, 300));
export function readDowns(kept: string | null, me: string): Down[] {
  try {
    const all = JSON.parse(kept ?? "[]") as Down[];
    return (Array.isArray(all) ? all : []).filter((d) => d && text(d.world, 64) && text(d.name, 120) && list(d.ids) && d.ids.length > 0 && list(d.wait) && list(d.silent) && (d.more === undefined || list(d.more)) && Number.isFinite(d.at) &&
      isDeletionOf(d.event, me, d.ids.map((id) => ({ id })))).slice(0, MOST_KEPT);
  } catch {
    return [];
  }
}
/** The newest of each world first. The oldest go when there are too many. */
export const withDown = (all: readonly Down[], d: Down) => [d, ...all.filter((o) => o.event.id !== d.event.id)].slice(0, MOST_KEPT);
