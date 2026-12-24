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
 * - "Full" and "no more today" are told apart, in the words relays use, so that a page which makes room does it for the
 *   first only. Full counts for that record: one that replaces an older one may still go. No more today is not asked
 *   again before midnight UTC, BitRelay's own day.
 * - One record at a time. Nothing waits for it where another relay has the record: what comes later goes to `onLate`.
 */
import { BITRELAY, cleanRelayUrl, publishEvent, RELAY_PICK, WRAP_KIND, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "./signer.js";

/** How long one handed-over record holds up the next (and the answer, where nothing else took it). A later answer still counts. */
export const HAND_OVER_MS = 10_000;
/** BitRelay's ask for a sign-in, until it has been heard in its own words (`HandedOver.words`). */
const ASKED = "rejected: auth-required: sign in as the author";
const FULL = "rejected: restricted: your storage on BitRelay is full";
const NO_MORE_TODAY = "rejected: rate-limited: no more records today on BitRelay; more after 00:00 UTC";
/** One record is handed over this often at most. The sign-in address refuses a fourth, in the word it has for the day's end too. */
const SAME_MOST = 3;
/** How many records' answers are remembered. */
const REMEMBERED = 200;
const DAY_MS = 24 * 3600 * 1000;

interface HandedOver {
  /** Whose records BitRelay has asked a sign-in for, in this visit. */
  asked: string | null;
  /**
   * What it said then, whole. It is still its answer where a record couldn't be handed over: a page may read more in it
   * than "auth-required:" (the Forge reads "allowance").
   */
  words: string;
  /** Who has no larger room there: not asked again until they sign in afresh. */
  unclaimed: string | null;
  /** Whose records go no more today, and until when (ms). */
  spent: { who: string; until: number } | null;
  /** Records handed over: how often, and what was last heard of each. */
  records: Map<string, { times: number; said: string }>;
  /** The record before this one, once it has been answered or given up on. */
  last: Promise<unknown>;
}
/** One row for each signer, whoever sends: saves and a page's own records take turns in it. */
const handing = new WeakMap<WorldSigner, HandedOver>();
const handedBy = (signer: WorldSigner): HandedOver => {
  let mine = handing.get(signer);
  if (!mine) {
    const made: HandedOver = { asked: null, words: ASKED, unclaimed: null, spent: null, records: new Map(), last: Promise.resolve() };
    handing.set(signer, (mine = made));
    // Signed out, or someone else: what was learned was theirs.
    signer.onChange(() => {
      if (made.asked !== signer.pubkey) made.asked = null;
      if (made.unclaimed !== signer.pubkey) made.unclaimed = null;
      if (made.spent?.who !== signer.pubkey) made.spent = null;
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

    const spent = () => mine.spent?.who === event.pubkey && Date.now() < mine.spent.until;

    /** What BitRelay says once the sign-in address has sent it. `late` is told an answer that came after the wait. */
    const handOver = (late: (said: string) => void): Promise<string> => {
      const read = async (answer: Awaited<ReturnType<WorldSigner["relayPublish"]>>): Promise<string> => {
        if (!answer) return mine.words;
        if (answer.ok) return "ok";
        if (answer.why === "full") return /^restricted: .*\bfull\b/i.test(answer.said ?? "") ? `rejected: ${answer.said}` : FULL;
        if (answer.said) return `rejected: ${answer.said}`;
        if (answer.why === "limited") {
          if (s.pubkey === event.pubkey) mine.spent = { who: event.pubkey, until: (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS };
          return NO_MORE_TODAY;
        }
        if (answer.why === "unclaimed" && s.pubkey === event.pubkey) mine.unclaimed = event.pubkey;
        // It couldn't reach BitRelay: this page may. One more try, and whatever that says is the answer.
        if (answer.why === "offline") return (await publish([url], event, timeoutMs)).relays[url] ?? "timeout";
        return mine.words;
      };
      const turn = mine.last.then(async () => {
        if (s.pubkey !== event.pubkey || mine.unclaimed === event.pubkey) return mine.words;
        const before = mine.records.get(event.id) ?? { times: 0, said: mine.words };
        if (before.said === "ok" || before.times >= SAME_MOST) return before.said;
        if (spent()) return NO_MORE_TODAY;
        const now = { times: before.times + 1, said: before.said };
        mine.records.delete(event.id);
        mine.records.set(event.id, now);
        if (mine.records.size > REMEMBERED) mine.records.delete(mine.records.keys().next().value!);
        const answer = s.relayPublish(event).then(read).catch(() => mine.words).then((said) => (now.said = said));
        const soon = await Promise.race([answer, pause(HAND_OVER_MS)]);
        if (soon !== null) return soon;
        // A late no counts as well: a page makes room at "full". Not where nothing was learned.
        void answer.then((said) => said !== mine.words && said !== "timeout" && late(said));
        return mine.words;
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

    // With no more to go today, BitRelay is asked by the page again: it may still have the room anyone gets.
    if (mine.asked === event.pubkey && !spent()) {
      const handed = handOver(tellLate);
      const rest = relays.filter((r) => r !== url);
      return together(rest.length ? (await publish(rest, event, timeoutMs, o)).relays : {}, handed);
    }
    const wants = (said: string | undefined): boolean => {
      if (!said?.startsWith("rejected: auth-required:")) return false;
      mine.words = said;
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
