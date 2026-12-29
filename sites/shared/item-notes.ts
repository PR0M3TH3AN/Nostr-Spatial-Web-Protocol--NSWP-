/**
 * Items whose signed descriptions a page carries in its own files, for a test of one before its maker publishes it. The kit's item
 * store asks its question here first (`createItems({ query })`) and checks what it gets as it checks a relay's answer: the
 * signature, the maker, the name, and each file by its hash. What is asked about these makers is answered here alone, so no
 * relay hears of them; every other question goes on to the relays as it is.
 */
import { ITEM_KIND, queryRelays, verifyEvent, type Filter, type NostrEvent } from "@nswp/core";

export function notesFirst(notes: readonly NostrEvent[], ask: typeof queryRelays = queryRelays): typeof queryRelays {
  const good = notes.filter((n) => n.kind === ITEM_KIND && verifyEvent(n)), makers = new Set(good.map((n) => n.pubkey));
  const named = (n: NostrEvent, f: Filter) => (!f.kinds || f.kinds.includes(n.kind)) && !!f.authors?.includes(n.pubkey) && (!f["#d"] || n.tags.some((t) => t[0] === "d" && f["#d"]!.includes(t[1]!)));
  return async (relays, filter, timeoutMs, o) => {
    const filters = Array.isArray(filter) ? filter : [filter];
    const others = filters.filter((f) => !f.authors?.length || !f.authors.every((a) => makers.has(a)));
    const mine = good.filter((n) => filters.some((f) => named(n, f)));
    for (const n of mine) o?.onEvent?.(n);
    if (!others.length) return { events: mine, relays: Object.fromEntries(relays.map((r) => [r, "eose"])) };
    const got = await ask(relays, others.length === 1 ? others[0]! : others, timeoutMs, o);
    return { ...got, events: [...mine, ...got.events] };
  };
}
