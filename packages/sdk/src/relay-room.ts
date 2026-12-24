/**
 * Room on BitRelay for a signed-in person's own records: their saves, and what a page sends for them.
 *
 * BitRelay gives an account that has claimed it more room than anyone else's records get, and counts a record towards
 * it only on a connection signed in as its author. A world never makes that sign-in. It hands the signed record to
 * the sign-in address, which sends it on as them (`relayPublish`, protocol/10-identity.md).
 *
 * - BitRelay is asked directly first. Once it has answered "auth-required:" in this visit, what follows is handed over
 *   at once.
 * - Only for BitRelay, only for records of whoever is signed in, and only where the sign-in address says it can.
 *   Anywhere else everything is as `publishEvent` does it.
 * - One record at a time. Nothing waits for it where another relay has the record: what comes later goes to `onLate`.
 */
import { BITRELAY, cleanRelayUrl, publishEvent, RELAY_PICK, WRAP_KIND, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "./signer.js";

/** How long one handed-over record holds up the next (and the answer, where nothing else took it). A later answer still counts. */
export const HAND_OVER_MS = 10_000;
/** What BitRelay is said to have answered where the record could not be handed over: its own first answer stands. */
const NOT_HANDED = "rejected: auth-required: sign in as the author";

interface HandedOver {
  /** Whose records BitRelay has asked a sign-in for, in this visit. */
  asked: string | null;
  /** Who has no larger room there: not asked again until they sign in afresh. */
  unclaimed: string | null;
  /** The record before this one, once it has been answered or given up on. */
  last: Promise<unknown>;
}
/** One row for each signer, whoever sends: saves and a page's own records take turns in it. */
const handing = new WeakMap<WorldSigner, HandedOver>();
const handedBy = (signer: WorldSigner): HandedOver => {
  let mine = handing.get(signer);
  if (!mine) {
    const made: HandedOver = { asked: null, unclaimed: null, last: Promise.resolve() };
    handing.set(signer, (mine = made));
    // Signed out, or someone else: what was learned was theirs.
    signer.onChange(() => {
      if (made.asked !== signer.pubkey) made.asked = null;
      if (made.unclaimed !== signer.pubkey) made.unclaimed = null;
    });
  }
  return mine;
};
const pause = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

/**
 * `publishEvent`, with BitRelay's room for the person signed in: called the same way and answering the same, so it can
 * be given wherever a `publish` is taken (`sendWell`, `createSaves`).
 */
export function publishWithRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent = publishEvent): typeof publishEvent {
  return async (relays, event, timeoutMs, o = {}) => {
    const url = relays.find((r) => cleanRelayUrl(r) === BITRELAY);
    const s = signer();
    if (!url || !s?.canRelayPublish || s.pubkey !== event.pubkey || event.kind === WRAP_KIND) return publish(relays, event, timeoutMs, o);
    const mine = handedBy(s);
    if (mine.unclaimed === event.pubkey) return publish(relays, event, timeoutMs, o);

    /** What BitRelay says once the sign-in address has sent it. `late` is told an answer that came after the wait. */
    const handOver = (late: (said: string) => void): Promise<string> => {
      const read = async (answer: Awaited<ReturnType<WorldSigner["relayPublish"]>>): Promise<string> => {
        if (!answer) return NOT_HANDED;
        if (answer.ok) return "ok";
        if (answer.said) return `rejected: ${answer.said}`;
        if (answer.why === "unclaimed" && s.pubkey === event.pubkey) mine.unclaimed = event.pubkey;
        // It couldn't reach BitRelay: this page may. One more try, and whatever that says is the answer.
        if (answer.why === "offline") return (await publish([url], event, timeoutMs)).relays[url] ?? "timeout";
        return NOT_HANDED;
      };
      const turn = mine.last.then(async () => {
        if (s.pubkey !== event.pubkey || mine.unclaimed === event.pubkey) return NOT_HANDED;
        const answer = s.relayPublish(event).then(read).catch(() => NOT_HANDED);
        const soon = await Promise.race([answer, pause(HAND_OVER_MS)]);
        if (soon !== null) return soon;
        void answer.then((said) => said === "ok" && late(said));
        return NOT_HANDED;
      });
      mine.last = turn;
      return turn;
    };
    const tellLate = (said: string) => o.onLate?.({ [url]: said });
    /** The others' answers, and BitRelay's where it comes in time: only half a second is given it once another has the record. */
    const together = async (others: Record<string, string>, handed: Promise<string>): Promise<{ relays: Record<string, string> }> => {
      const said = await (Object.values(others).includes("ok") ? Promise.race([handed, pause(RELAY_PICK.oneMoreMs)]) : handed);
      if (said !== null) return { relays: { ...others, [url]: said } };
      void handed.then(tellLate);
      return { relays: others };
    };

    if (mine.asked === event.pubkey) {
      const handed = handOver(tellLate);
      const rest = relays.filter((r) => r !== url);
      return together(rest.length ? (await publish(rest, event, timeoutMs, o)).relays : {}, handed);
    }
    const wants = (said: string | undefined): boolean => {
      if (!said?.startsWith("rejected: auth-required:")) return false;
      if (s.pubkey === event.pubkey) mine.asked = event.pubkey;
      return true;
    };
    const sent = await publish(relays, event, timeoutMs, {
      ...o,
      onLate: (late) => (wants(late[url]) ? void handOver(tellLate).then(tellLate) : o.onLate?.(late)),
    });
    if (!wants(sent.relays[url])) return sent;
    const { [url]: _refused, ...others } = sent.relays;
    return together(others, handOver(tellLate));
  };
}
