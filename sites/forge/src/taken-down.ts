import { cleanName, DEFAULT_RELAYS, queryRelays, verifyEvent, type NostrEvent } from "@nswp/core";
import { isTestMap, type TestMap } from "./test-maps.js";
import { askOwn } from "../../../packages/sdk/src/relay-book.js";

// A published world is a public post. Its maker takes it down with a deletion (NIP-09), and some relays keep the post all the
// same: so the Forge asks for the deletion too, beside the post. Without an answer a world opens as before.

/** So long a world that is there waits for the answer, from the moment its post is here. Asked together, both mostly come at once. */
export const TAKEN_MS = 1500;
type Post = Pick<NostrEvent, "id" | "pubkey">;

export class TakenDown extends Error {
  /** `post`: where a relay still had it. */
  constructor(readonly author: string, readonly id: string, readonly post?: NostrEvent) { super(takenWords("")); }
}
/** No relay has the post, and none says that it was deleted. */
export class Missing extends Error {
  constructor(readonly id: string) { super("Could not find this Forge post."); }
}
export const takenWords = (name: string) => (name || "Its maker") + " has taken this world down.";
export const STILL_YOURS = "What you built here is still yours. Save a full copy.";

/** Which of these posts are deleted: only by a signed deletion of the post's own author that names it. */
export function deletedBy(events: readonly NostrEvent[], posts: readonly Post[]): Set<string> {
  const gone = new Set<string>();
  for (const e of events) {
    if (e.kind !== 5) continue;
    const named = posts.filter((p) => p.pubkey === e.pubkey && !gone.has(p.id) && e.tags.some((t) => t[0] === "e" && t[1] === p.id));
    if (named.length && verifyEvent(e)) for (const p of named) gone.add(p.id);
  }
  return gone;
}
async function ask(posts: readonly Post[]): Promise<{ events: NostrEvent[]; answered: boolean }> {
  const authors = [...new Set(posts.map((p) => p.pubkey))], filter = { kinds: [5], authors, "#e": posts.map((p) => p.id) };
  if (authors.length === 1) {
    const got = await askOwn(filter, authors[0]!, { usual: DEFAULT_RELAYS });
    return { events: got.events, answered: got.state !== "unreached" };
  }
  const got = await queryRelays(DEFAULT_RELAYS, filter);
  return { events: got.events, answered: Object.values(got.relays).some((said) => said === "eose") };
}
/** Until when an answer holds, by post. A deletion can't be undone. */
const known = new Map<string, number>();
/** Which of these were taken down, as far as the relays say. Never fails. */
export async function takenDown(posts: readonly Post[]): Promise<Set<string>> {
  const now = Date.now(), open = posts.filter((p) => !((known.get(p.id) ?? 0) > now));
  if (open.length) try {
    const { events, answered } = await ask(open), gone = deletedBy(events, open);
    for (const p of open) if (gone.has(p.id)) known.set(p.id, Infinity); else if (answered) known.set(p.id, now + 60_000);
  } catch {
    /* Nobody can say: it opens as before. */
  }
  return new Set(posts.filter((p) => known.get(p.id) === Infinity).map((p) => p.id));
}
/** The same, asked again now: what was heard a moment ago doesn't count. */
export function askAnew(posts: readonly Post[]): Promise<Set<string>> {
  for (const p of posts) if (known.get(p.id) !== Infinity) known.delete(p.id);
  return takenDown(posts);
}
/** These were taken down from here. */
export const tookDown = (ids: readonly string[]) => { for (const id of ids) known.set(id, Infinity); };
/** The answer, or none once the limit is over. */
export function within(answer: Promise<Set<string>>, ms = TAKEN_MS): Promise<Set<string>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([answer, new Promise<Set<string>>((done) => { timer = setTimeout(() => done(new Set()), ms); })]).finally(() => clearTimeout(timer));
}
/** Throws where it was taken down. */
export async function stillThere(e: NostrEvent) {
  if ((await within(takenDown([e]))).has(e.id)) throw new TakenDown(e.pubkey, e.id, e);
}
/** What the maker calls themselves, from their own signed profile, or nothing after two seconds. */
export async function makerName(author: string): Promise<string> {
  const read = queryRelays(DEFAULT_RELAYS, { kinds: [0], authors: [author], limit: 2 }).then((got) => {
    const e = got.events.filter((e) => e.kind === 0 && e.pubkey === author && verifyEvent(e)).sort((a, b) => b.created_at - a.created_at)[0];
    const about = e && JSON.parse(e.content);
    return cleanName(String(about?.name || about?.display_name || ""));
  }).catch(() => "");
  return Promise.race([read, new Promise<string>((done) => setTimeout(() => done(""), 2000))]);
}
/** What is kept beside somebody's strokes on a shared world, so that they find it again without any relay. */
/** `home`: in whose place on this device the strokes are, where it isn't the one of who is signed in. */
/** `map`: one of the Forge's own landscapes, which has no post. */
export interface From { root: string; name: string; post?: NostrEvent; map?: TestMap; home?: string }
export function readFrom(root: string, text: string | null): From | undefined {
  try {
    const { name, post, map } = JSON.parse(text ?? "null") as From;
    if (typeof name === "string" && !post && isTestMap(map)) return { root, name: name.slice(0, 80), map };
    if (typeof name === "string" && post?.tags.some((t) => t[0] === "x" && t[1] === root) && verifyEvent(post)) return { root, name: name.slice(0, 80), post };
  } catch {
    /* Damaged. */
  }
}
