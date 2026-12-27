/**
 * Send a comment made in this world to the visitor's agents (protocol/19-spatial-comments.md), at their press on
 * "Send to an agent":
 *
 *   const { ok, said } = await sendCommentToAgents({ signer: worldSigner(), comment });
 *
 * It is only laid ready: it waits in BitAgents, whole and in view, until the visitor sends it from there. Two ways
 * across, tried in this order:
 *
 * 1. In a client's frame (BitPortal's shell), handed to the page above, if it is a client this world believes. The
 *    browser tells that page which site it came from. It needs no sign-in, so it works for a guest.
 * 2. Anywhere else, by the visitor's own private inbox, where they let this world send their messages: written to
 *    `COMMENTS_ADDRESS`, which nobody can read, and of the two seals the signer makes only the visitor's own copy
 *    leaves this page.
 *
 * `said` is one plain sentence to show as it is. A comment that didn't go stays with the world, to be sent again.
 */
import { commentParts, commentWord, commentWrapTags, COMMENTS_ADDRESS, DEFAULT_RELAYS, MESSAGE_RELAYS_KIND, publishEvent, queryRelays, readCommentAnswer, readMessageRelays, readSpatialComment, verifyEvent, wrapSeal, type NostrEvent, type SpatialComment } from "@nswp/core";
import { CLIENT_WORD_MS, clientMouse, framed } from "./client-frame.js";
import { clientBelieved } from "./index.js";
import { refusedForNow, refusedWords } from "./refused.js";
import { askOwn, learnFrom } from "./relay-book.js";
import type { WorldSigner } from "./signer.js";

export interface CommentSent {
  ok: boolean;
  /** One plain sentence for the visitor. */
  said: string;
  /** Their sign-in address is asking whether this world may send messages: nothing has failed, and nothing has gone. */
  asking?: true;
}

export interface CommentToSend {
  signer: Pick<WorldSigner, "state" | "pubkey" | "guest" | "more" | "offers" | "host" | "want" | "unlock" | "seal">;
  /** Its `site` is written here: this page's own origin, whatever it says. */
  comment: SpatialComment;
  /**
   * How this world asks its visitor for messages: the kit's own asking (signer-ask.ts, `askWorldSigner`), which
   * knows about headsets. Gives back the sentence to show, and calls `then` once they have said yes: the comment is
   * then sent, and `later` is told. Left out, the sign-in address is asked here, and the visitor presses Send again.
   */
  ask?: (then: () => void) => string;
  later?: (sent: CommentSent) => void;
  relays?: string[];
  query?: typeof queryRelays;
  publish?: typeof publishEvent;
  now?: () => number;
}

/** The sentences a visitor is told. */
export const COMMENT_SAID = {
  waiting: "Waiting in BitAgents. Open it to send.",
  signIn: "Sign in to send this to an agent.",
  slow: "Try again in a minute.",
  noInbox: "Open your messages in BitPortal once, then send it again.",
  full: "BitAgents holds as many comments as it can. Send or remove some there first.",
  off: "BitAgents isn't taking comments now.",
  unreached: "No relay could be reached. Try again in a moment.",
  notTaken: "No relay took it. Try again in a moment.",
  unreadable: "This comment can't be sent from here.",
  changed: "You signed in as someone else. Press Send again.",
  noWindow: "Your browser held the window back. Allow windows for this site, then press Send again.",
} as const;

const commentNo = (said: string): CommentSent => ({ ok: false, said });

/** The comments on their way now, by id: a second press on the same one waits with the first. */
const commentsGoing = new Map<string, Promise<CommentSent>>();

/**
 * Lay a comment ready in the visitor's BitAgents. Call it from their press on Send, and never otherwise. Never
 * throws.
 */
export function sendCommentToAgents(o: CommentToSend): Promise<CommentSent> {
  const comment = readSpatialComment({ ...o.comment, site: typeof location === "undefined" ? "" : location.origin });
  if (!comment) return Promise.resolve(commentNo(COMMENT_SAID.unreadable));
  const going = commentsGoing.get(comment.id);
  if (going) return going;
  const sending = commentAcross(o, comment)
    .catch(() => commentNo(COMMENT_SAID.notTaken))
    .finally(() => commentsGoing.delete(comment.id));
  commentsGoing.set(comment.id, sending);
  return sending;
}

async function commentAcross(o: CommentToSend, comment: SpatialComment): Promise<CommentSent> {
  // Nothing is waited for outside a frame: a window for the sign-in address opens only from the press itself.
  const above = commentClient();
  const answer = above ? await commentUp(comment, above) : null;
  if (answer?.t === "comment-kept") return { ok: true, said: COMMENT_SAID.waiting };
  if (answer) return commentNo(COMMENT_SAID[answer.why]);
  return commentByMessage(o, comment);
}

/** The page above this one, by its origin, where it is a client this world believes; "" otherwise. */
function commentClient(): string {
  if (!framed()) return "";
  const { origin } = clientMouse();
  return clientBelieved(origin) ? origin : "";
}

/** Whether a comment made here goes up to the client this world is shown in, which has the say on who gets it. */
export const commentGoesUp = (): boolean => !!commentClient();

/** Hand it to the page above, and to no other site that might stand there by now. Null where it said nothing in time. */
function commentUp(comment: SpatialComment, origin: string): Promise<ReturnType<typeof readCommentAnswer>> {
  return new Promise((ok) => {
    const done = (answer: ReturnType<typeof readCommentAnswer>) => {
      clearTimeout(late);
      removeEventListener("message", hear);
      ok(answer);
    };
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== origin) return;
      const answer = readCommentAnswer(e.data);
      if (answer?.id === comment.id) done(answer);
    };
    const late = setTimeout(() => done(null), CLIENT_WORD_MS);
    addEventListener("message", hear);
    try {
      window.parent.postMessage(commentWord(comment), origin);
    } catch {
      done(null);
    }
  });
}

/** What was heard of the visitor's say, where this world has to ask for messages first. */
function commentAsk(o: CommentToSend): CommentSent {
  const { signer } = o;
  if (o.ask) {
    const said = o.ask(() => {
      void sendCommentToAgents(o).then((sent) => o.later?.(sent));
    });
    return { ok: false, said, asking: true };
  }
  const where = signer.host ?? "your sign-in address";
  if (signer.offers && !signer.offers.includes("messages")) return commentNo(`${where} doesn't let a world send messages yet.`);
  // Everything they have let it do already is asked for again beside it: an answer is for the whole of it.
  signer.want([...signer.more, "messages"]);
  return signer.unlock() ? { ok: false, said: `Allow messages at ${where}, then press Send again.`, asking: true } : commentNo(COMMENT_SAID.noWindow);
}

async function commentByMessage(o: CommentToSend, comment: SpatialComment): Promise<CommentSent> {
  const { signer } = o;
  const query = o.query ?? queryRelays;
  const publish = o.publish ?? publishEvent;
  const now = o.now ?? (() => Date.now());
  const me = signer.state === "unlocked" && signer.guest !== true ? signer.pubkey : null;
  if (!me) return commentNo(COMMENT_SAID.signIn);
  if (!signer.more.includes("messages")) return commentAsk(o);
  const same = () => signer.state === "unlocked" && signer.pubkey === me;

  const [parts, list] = await Promise.all([
    commentParts(comment).catch(() => null),
    askOwn({ kinds: [MESSAGE_RELAYS_KIND], authors: [me], limit: 4 }, me, { usual: o.relays ?? DEFAULT_RELAYS, mine: { kept: null }, query, publish, now }).catch(() => null),
  ]);
  if (!same()) return commentNo(COMMENT_SAID.changed);
  if (!parts) return commentNo(COMMENT_SAID.unreadable);
  const inbox = readMessageRelays((list?.events ?? []).filter((e) => verifyEvent(e)), me);
  if (!inbox.length) return commentNo(list && list.state !== "unreached" ? COMMENT_SAID.noInbox : COMMENT_SAID.unreached);

  // Every part is sealed before any is sent, so that a no halfway leaves nothing behind.
  const wraps: NostrEvent[] = [];
  for (const part of parts) {
    const sealed = await signer.seal(COMMENTS_ADDRESS, part).catch(() => null);
    if (!same()) return commentNo(COMMENT_SAID.changed);
    // Let this world send messages, the signer says no to one that is well made only where there have been too many.
    if (!sealed) return commentNo(refusedForNow() ? COMMENT_SAID.slow : refusedWords(COMMENT_SAID.slow));
    const t = now() / 1000;
    // Only the visitor's own copy. The other, to an address nobody can read at, goes nowhere.
    const mine = wrapSeal(sealed.seals[1], me, { now: t, tags: commentWrapTags(t) });
    if (!mine) return commentNo(COMMENT_SAID.notTaken);
    wraps.push(mine);
  }
  const sent = await Promise.all(wraps.map((wrap) => publish(inbox, wrap).catch(() => null)));
  for (const s of sent) if (s) learnFrom(s.relays, now());
  const answers = sent.map((s) => Object.values(s?.relays ?? {}));
  if (answers.every((said) => said.includes("ok"))) return { ok: true, said: COMMENT_SAID.waiting };
  // A relay that takes messages only for people who have an inbox open there (BitRelay) says so.
  return commentNo(answers.some((said) => !said.includes("ok") && said.some((s) => /no open inbox/i.test(s))) ? COMMENT_SAID.noInbox : COMMENT_SAID.notTaken);
}
