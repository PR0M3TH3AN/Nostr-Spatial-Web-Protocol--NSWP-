// The page of trials/comment-both-halves.mjs: the kit's signer and its choice of a session, and a button for each press.
import type { CommentBuild, SpatialComment } from "../packages/core/src/index.js";
import { createCommentChoice } from "../packages/sdk/src/comment-choice.js";
import { refusedForNow } from "../packages/sdk/src/refused.js";
import { createWorldSigner } from "../packages/sdk/src/signer.js";

const at = "https://bitlogin.network";
const signer = createWorldSigner({ at: { signer: `${at}/signer/`, window: `${at}/connect/` } });
const choice = createCommentChoice({ line: () => signer.commentLine, who: () => signer.pubkey });

/** What the next press sends: the comment, with leave to build or without. */
let ready: { comment: SpatialComment; build?: CommentBuild } | null = null;
let news = 0;
choice.onChange((fresh) => {
  if (!fresh) return;
  news++;
  void choice.look();
});

/** As a card does it: a new chat that is still to be asked for is asked for by the press that starts it, which then goes on. */
async function send(): Promise<unknown> {
  const { comment, build } = ready!;
  if (choice.chosen?.ask && !(await choice.allow({ start: true }))) return { went: false, asked: "no" };
  return choice.send(comment, build);
}
const trial = {
  signer,
  allowed: null as unknown,
  sent: null as unknown,
  lay: (comment: SpatialComment, build?: CommentBuild) => void (ready = build ? { comment, build } : { comment }),
  look: () => choice.look(true),
  choose: (id: string) => choice.choose(id),
  standing: (ids: string[]) => choice.standing(ids),
  /** Whether the last no was only "not so fast": nothing was put to them. */
  tooSoon: () => refusedForNow(),
  how: () => ({ state: signer.state, guest: signer.guest, offered: choice.offered, choice: choice.state, targets: choice.targets, starts: choice.starts, chosen: choice.chosen, news }),
};
Object.assign(window, { trial });
const button = (id: string, act: () => void) => {
  const b = document.createElement("button");
  b.id = b.textContent = id;
  b.onclick = act;
  document.body.append(b);
};
button("in", () => void signer.unlock());
button("allow", () => void (trial.allowed = choice.allow()));
button("send", () => void (trial.sent = send()));
