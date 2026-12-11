/**
 * A stand-in for BitLogin's signer frame, answering only the Sessions relay's three asks, by BitLogin's own names and
 * in its own shapes (its `docs/sessions-relay.md`, R3, R4 and R5a; `packages/widget/src/worker/sessionsRelay.ts` on
 * its PR 178): `sessionsAuth` → `signed`, `sessionsSeal` → `sessionsSealed`, `sessionsOpen` → `sessionsMessage`, or
 * `refused` with `why: "not-sessions"`. Everything else it refuses. It holds the one relay address it was given, and
 * knows a session only once it has opened that session's announcement. Test keys only: nothing real is signed.
 */
import { finalizeEvent, getConversationKey, getEventHash, getPublicKey, MESSAGE_KIND, nip44Decrypt, nip44Encrypt, readSeal, readSignerRequest, sealTemplate, verifyEvent, WRAP_KIND, wrapSeal, type NostrEvent, type SignerReply } from "@nswp/core";

/** One form for a relay's address, as BitLogin compares them: scheme and host in lower case, a default port dropped, no trailing slash. */
const oneForm = (url: string): string => {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return "";
  }
};

export function sessionsStandIn(o: { secretKey: Uint8Array; relay: string; now?: () => number }) {
  const me = getPublicKey(o.secretKey);
  const now = () => Math.floor((o.now?.() ?? Date.now()) / 1000);
  const known = new Set<string>();
  const asked: string[] = [];
  const isAnnouncement = (m: { tags: string[][] }) => m.tags.some((t) => t[0] === "nswp-session" && t[1] === "start");
  const answer = (data: unknown): SignerReply | null => {
    const ask = readSignerRequest(data);
    if (!ask) return null;
    asked.push(ask.t);
    const refuse = (): SignerReply => ({ t: "refused", id: ask.id });
    if (ask.t === "sessionsAuth") {
      if (oneForm(ask.relay) !== oneForm(o.relay)) return refuse();
      return { t: "signed", id: ask.id, event: finalizeEvent({ kind: 22242, created_at: now(), tags: [["relay", o.relay], ["challenge", ask.challenge]], content: "" }, o.secretKey) };
    }
    if (ask.t === "sessionsSeal") {
      if (!known.has(ask.to) || ask.to === me) return refuse();
      const tags = [["p", ask.to], ...(ask.replyTo ? [["e", ask.replyTo, "", "reply"]] : [])];
      const written = { kind: MESSAGE_KIND, pubkey: me, created_at: now(), tags, content: ask.text };
      const message = { ...written, id: getEventHash(written) };
      const seal = (reader: string) => finalizeEvent(sealTemplate(nip44Encrypt(JSON.stringify(message), getConversationKey(o.secretKey, reader)), now()), o.secretKey);
      return { t: "sessionsSealed", id: ask.id, message, seals: [seal(ask.to), seal(me)] };
    }
    if (ask.t === "sessionsOpen") {
      const wrap = ask.event;
      if (wrap.kind !== WRAP_KIND || !verifyEvent(wrap) || !wrap.tags.some((t) => t[0] === "p" && t[1] === me)) return refuse();
      try {
        const seal = readSeal(nip44Decrypt(wrap.content, getConversationKey(o.secretKey, wrap.pubkey)));
        if (!seal) return refuse();
        const m = JSON.parse(nip44Decrypt(seal.content, getConversationKey(o.secretKey, seal.pubkey))) as NostrEvent;
        if (m.kind !== MESSAGE_KIND || m.pubkey !== seal.pubkey || m.id !== getEventHash(m)) return refuse();
        if (isAnnouncement(m) && m.pubkey !== me) known.add(m.pubkey);
        const toKnown = m.tags.some((t) => t[0] === "p" && known.has(t[1]!));
        if (known.has(m.pubkey) || (m.pubkey === me && toKnown)) return { t: "sessionsMessage", id: ask.id, message: { id: m.id, kind: m.kind, pubkey: m.pubkey, created_at: m.created_at, tags: m.tags, content: m.content } };
        return { t: "refused", id: ask.id, why: "not-sessions" };
      } catch {
        return refuse();
      }
    }
    return refuse();
  };
  return { pubkey: me, known, asked, answer };
}

/** A message as a session (or anyone) writes one to `to`: a kind 14 rumor, sealed by its writer, wrapped (NIP-17). */
export function writeTo(from: Uint8Array, to: string, o: { text: string; tags?: string[][]; at: number }): { wrap: NostrEvent; id: string } {
  const pubkey = getPublicKey(from);
  const written = { kind: MESSAGE_KIND, pubkey, created_at: o.at, tags: [["p", to], ...(o.tags ?? [])], content: o.text };
  const rumor = { ...written, id: getEventHash(written) };
  const seal = finalizeEvent(sealTemplate(nip44Encrypt(JSON.stringify(rumor), getConversationKey(from, to)), o.at), from);
  return { wrap: wrapSeal(seal, to, { now: o.at })!, id: rumor.id };
}
