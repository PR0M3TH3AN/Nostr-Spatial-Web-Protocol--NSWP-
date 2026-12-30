// A comment straight to one of the visitor's own agent sessions, at their press, where their sign-in address offers it here.
// Who can get it, the sentences and the steps are the kit's (createCommentChoice). Here is only what this panel shows of it,
// and the note on this device of what was sent, so that nothing is offered twice after a reload.
//
// Nothing here sends by itself: `press` and `leave` run from a press alone.
import { COMMENT_NOT_GONE, isCommentSession, SESSION_KINDS, type CommentBuild, type CommentStanding } from "@nswp/core";
import { COMMENT_CHOICE_SAYS as SAYS, commentNotYes, commentWent, createCommentChoice, type CommentChoice, type CommentResult, type CommentWent } from "nswp-sdk/comments";
import { outOfVr, worldSigner } from "nswp-sdk/three";
import type { Controls, UiAction } from "nswp-sdk/ui";
import { COMMENT_CHOICE, commentStandingSaid } from "../../../packages/sdk/src/comment-choice.js";
import { COMMENT_TOOL, COMMENT_TOOL_WORDS as WORDS, type CommentToolWorld } from "../../../packages/sdk/src/comment-tool.js";
import { commentGoesUp } from "../../../packages/sdk/src/spatial-comment.js";
import { windowsShownInVr } from "../../../packages/sdk/src/ui/vr-aside.js";
import { NOT_COME } from "./agent-guest.js";
import { spatialComment, type About } from "./comment-send.js";
import type { Comment } from "./comments.js";
import { id, validId } from "./library.js";

const SITE = "the Forge";

/** The way to shut it again at once: then a comment is laid ready in BitAgents, as ever. */
export const straight = { agentCard: true };

/** What the kit's own card is told in a published world visited here: it is open and shut with this panel. */
export const visitedCard = (): CommentToolWorld => ({ siteName: SITE, ...(straight.agentCard ? {} : { toSession: false }) });

/** The sessions on one page of the list. */
export const PAGE = 6;
const MOST = 200;
/** "Let … build here" may be pressed while the comment is still on its way. It counts for so long (ms). */
const YES_MS = 30 * 60_000;
/** While it waits, the sign-in address is asked so often, or it stops listening; and after "too many" it tries again so late (ms). */
const ASK_MS = 60_000;
/** The person is in the middle of a change: a little later (ms). */
const BUSY_MS = 2000;
const KEY = "comment-went";

/** What is written down of one comment. `as`: the id it goes under, once the person chose to send it again. */
interface Went extends Partial<CommentWent> { as?: string; given?: true; /** The session's handle. */ to?: string }
/** Where one stands, and why: the kit's sentence needs both. */
type Stands = Pick<CommentStanding, "step" | "why" | "until" | "kept">;
const sentence = ({ step, ...about }: Stands, w: Went, quiet = false) =>
  commentStandingSaid(step, { name: w.name!, ...(w.kind ? { kind: w.kind } : {}), ...(w.computer ? { computer: w.computer } : {}), ...(w.off ? { off: true as const } : {}) }, quiet, about);
type Shelf = Pick<Storage, "getItem" | "setItem">;

export interface StraightHost {
  /** Whose comments are open: the account's place on this device. */
  prefix(): string;
  store: Shelf;
  inXR(): boolean;
  say(line: string): void;
  refresh(): void;
  /** Whether the session got the leave to build that went with this comment. */
  leave?(comment: string, step: CommentStanding["step"], build: boolean): void;
  /** A press that waited for its comment to arrive counts no more; `why`: what to say of it. */
  dropped?(why: string): void;
}
/** One press on "Let … build here", until its invitation has gone. `as`, `build`: once it is made, sent again as they are. */
interface Yes { c: Comment; about: About; to: string; name: string; make(name: string): Promise<CommentBuild | "busy" | undefined>; since: number; prefix: string; going?: true; as?: string; build?: CommentBuild }
type Line = Parameters<typeof createCommentChoice>[0];
/** The sign-in's half, as this page has it. A test gives its own. */
export interface StraightWay extends Line {
  onSigner(fn: () => void): () => void;
  /** In a headset whose browser shows no window there: their yes is given on the phone, or outside VR. */
  noWindow(inXR: boolean): boolean;
  /** From a press: BitLogin's own window, out of VR for a moment where it has to be. */
  allow(controls: Controls | undefined, ask: () => Promise<boolean>): Promise<boolean>;
}
const ours: StraightWay = {
  line: () => (commentGoesUp() ? null : worldSigner().commentLine),
  who: () => worldSigner().pubkey,
  onSigner: (fn) => worldSigner().onChange(fn),
  noWindow: (inXR) => inXR && !windowsShownInVr(),
  allow(controls, ask) {
    if (!controls) return ask();
    return new Promise((done) => {
      outOfVr(controls, () => {
        const asked = ask();
        void asked.then(done, () => done(false));
        return { shown: true, gone: asked.then(() => {}, () => {}) };
      }, "allow");
    });
  },
};

export class Straight {
  /** The menu, for the way out of VR and back. */
  controls?: Controls;
  /** The list of who can get it is open. */
  choosing = false;
  private page = 0;
  private made?: CommentChoice;
  private stop?: () => void;
  private sending = false;
  private phoneSaid = false;
  /** The last thing said of a comment that hasn't gone. */
  private note?: { of: string; line: string };
  private readonly stands = new Map<string, Stands>();
  /** Comments whose computer still has a moment to answer. */
  private readonly early = new Map<string, ReturnType<typeof setTimeout>>();
  private named?: string;
  private turned = -Infinity;
  /** Who B was last said to send to. */
  private told?: string;
  constructor(private readonly host: StraightHost, private readonly way: StraightWay = ours) {}

  private get choice(): CommentChoice {
    if (this.made) return this.made;
    const made = (this.made = createCommentChoice(this.way));
    const off = made.onChange((news) => {
      if (this.aside) return;
      // Another name on Send than they may have read: a press already on its way isn't for that one.
      const now = made.chosen?.id;
      if (now !== this.named) this.turn();
      this.named = now;
      if (made.state === "ready") {
        this.phoneSaid = false;
        const line = this.note?.line;
        if (line === SAYS.onPhone(SITE) || line === SAYS.unread || (line === SAYS.noComputer && !made.noComputer)) this.note = undefined;
      }
      if (news) void this.follow(), void made.look();
      this.host.refresh();
    });
    let offered = made.offered;
    const deaf = this.way.onSigner(() => {
      if (made.offered === offered) return;
      offered = made.offered;
      if (!offered) this.choosing = false;
      this.look();
      this.host.refresh();
    });
    this.stop = () => { off(); deaf(); made.dispose(); };
    return made;
  }
  dispose() {
    this.forget();
    this.stop?.();
    this.made = this.stop = undefined;
    for (const t of this.early.values()) clearTimeout(t);
    this.early.clear();
  }

  /** Whether it can be had here at all. Where not, everything is as it was. */
  get offered() { return straight.agentCard && this.choice.offered; }
  /** Read who can get one, and where those sent stand. What is known stays up meanwhile. */
  look() {
    if (!this.offered) return;
    void this.choice.look();
    void this.follow();
  }
  /** The rows have become others: for half a second a press that sends is meant for what stood there before. */
  turn() { this.turned = performance.now(); }
  private get soon() { return performance.now() - this.turned < COMMENT_TOOL.still; }

  // ---- What was sent, on this device.
  private read(): Map<string, Went> {
    try {
      const all: unknown = JSON.parse(this.host.store.getItem(this.host.prefix() + KEY) ?? "{}");
      return new Map(Object.entries(all && typeof all === "object" ? (all as Record<string, Went | null>) : {}).flatMap(([of, w]) => {
        if (!validId(of) || !w || typeof w !== "object") return [];
        const name = typeof w.name === "string" ? w.name.slice(0, 40) : undefined, kind = SESSION_KINDS.find((k) => k === w.kind);
        const computer = typeof w.computer === "string" ? w.computer.slice(0, 80) : undefined;
        return [[of, { ...(name ? { name } : {}), ...(name && kind ? { kind } : {}), ...(name && computer ? { computer } : {}), ...(w.off === true ? { off: true as const } : {}), ...(typeof w.as === "string" && validId(w.as) ? { as: w.as } : {}), ...(name && w.given === true ? { given: true as const } : {}), ...(name && isCommentSession(w.to) ? { to: w.to } : {}) }]];
      }));
    } catch { return new Map(); }
  }
  private kept?: { prefix: string; raw: string | null; all: Map<string, Went> };
  private get went(): Map<string, Went> {
    // Rows ask many times a second: read again only where another tab, or another account, changed it.
    const prefix = this.host.prefix(), raw = this.host.store.getItem(prefix + KEY);
    if (this.kept?.prefix !== prefix || this.kept.raw !== raw) this.kept = { prefix, raw, all: this.read() };
    return this.kept.all;
  }
  private write(of: string, w: Went) {
    const all = new Map(this.went), key = this.host.prefix() + KEY;
    all.delete(of);
    if (w.name || w.as) all.set(of, w);
    for (const old of all.keys()) if (all.size > MOST) all.delete(old); else break;
    try { this.host.store.setItem(key, JSON.stringify(Object.fromEntries(all))); } catch { /* For this visit then. Sent again it has the same id, and never arrives twice. */ }
    this.kept = { prefix: this.host.prefix(), raw: this.host.store.getItem(key), all };
  }
  /** It went to somebody, or may have: another press on Send isn't offered. */
  has(c?: Comment) { return !!c && !!this.went.get(c.id)?.name; }
  busy() { return this.sending; }
  /** An agent that builds here has heard it, straight from this page. */
  arrived(of: string, name: string) {
    const { as, to } = this.went.get(of) ?? {};
    this.write(of, { ...(as ? { as } : {}), ...(to ? { to } : {}), name, given: true });
    this.stands.set(of, { step: "given" });
  }
  /** Nobody can say whether it arrived: the person looks at the chat, and may then send it anew. */
  unsure(c?: Comment) { return this.has(c) && this.stands.get(c!.id)?.step === "unsure"; }
  /** What became of it, or why it hasn't gone. */
  said(c?: Comment): string {
    if (!c) return "";
    const w = this.went.get(c.id);
    if (w?.name) return sentence(w.given ? { step: "given" } : this.stands.get(c.id) ?? { step: "sent" }, w, !this.early.has(c.id));
    return this.note?.of === c.id ? this.note.line : "";
  }
  private tell(of: string, line: string) {
    this.note = line ? { of, line } : undefined;
    this.host.refresh();
  }
  private async follow() {
    const open = new Map([...this.went].flatMap(([of, w]) => (w.name && !w.given ? [[w.as ?? of, { of, w }] as const] : [])));
    // The one that lets an agent in goes under an id of its own.
    const { invited } = this;
    if ((!open.size && !invited) || !this.offered) return;
    const prefix = this.host.prefix();
    for (const one of (await this.choice.standing([...open.keys(), ...(invited ? [invited.as] : [])].slice(-20))) ?? []) {
      if (this.host.prefix() !== prefix) return;
      const asked = open.get(one.id);
      if (asked) this.stood(asked.of, one, false, asked.w);
      // Left out, it is a no: another BitLogin, or its computer couldn't use it.
      if (invited && invited === this.invited && one.id === invited.as) this.host.leave?.(invited.of, one.step, one.build === true);
    }
  }
  /** `was`: what it stood as when it was asked about. Another tab may have heard, and noted, the same already. */
  private stood(of: string, { step, why, until, kept }: Stands, pressed = false, was?: Went) {
    const now = this.went.get(of), w = now?.name ? now : was;
    if (!w?.name) return;
    // It can wait on for another reason, and that is news as well.
    const stands: Stands = { step, ...(why ? { why } : {}), ...(until ? { until } : {}), ...(kept ? { kept } : {}) };
    const before = this.stands.get(of), line = sentence(stands, w);
    const news = before?.step !== step || before.why !== why || before.until !== until || before.kept !== kept;
    this.stands.set(of, stands);
    if (step !== "sent") this.settled(of);
    if (step === "given") this.write(of, { ...w, given: true });
    else if (COMMENT_NOT_GONE.includes(step)) {
      // Nothing went: it is a comment to be sent again, to anybody.
      this.write(of, w.as ? { as: w.as } : {});
      this.stands.delete(of);
      this.note = { of, line };
      this.turn();
      void this.choice.look();
    }
    // Found so after a reload, only what is new to them is said: that it arrived, or that it didn't.
    if (pressed || (news && step !== "sent" && (before !== undefined || step === "given" || COMMENT_NOT_GONE.includes(step)))) this.host.say(line);
    this.host.refresh();
    if (this.yes?.c.id === of) void this.tend();
  }
  private settled(of: string) {
    clearTimeout(this.early.get(of));
    this.early.delete(of);
  }

  // ---- The presses.
  /** The press that lets an agent in, while its comment is on its way; and the invitation that went last. */
  private yes?: Yes;
  private invited?: { of: string; as: string };
  private clock?: ReturnType<typeof setTimeout>;
  /** The agent that has this comment, or will, if it could be let in for it. `can`: whether its chat can build, where that is known. */
  mayLetIn(c?: Comment): { name: string; can?: boolean } | undefined {
    const w = c && this.went.get(c.id), { state, targets } = this.choice;
    const to = w?.name && w.to && this.offered && state === "ready" ? targets.find((t) => t.id === w.to) as ((typeof targets)[number] & { builds?: unknown }) | undefined : undefined;
    return to && { name: to.name, ...(to.builds === "yes" ? { can: true } : to.builds === "no" ? { can: false } : {}) };
  }
  /**
   * "Let … build here". Only ever from a press on that very row. It counts at once, and the invitation goes by itself as soon
   * as the agent has the comment, unless the person takes it back, leaves or half an hour goes by. True: it counts.
   */
  letIn(c: Comment | undefined, about: About, make: Yes["make"]): boolean {
    const to = this.mayLetIn(c);
    if (!c || !to || to.can === false || this.yes || this.soon) return false;
    this.yes = { c, about, to: this.went.get(c.id)!.to!, name: to.name, make, since: Date.now(), prefix: this.host.prefix() };
    this.invited = undefined;
    // After the row's own answer to the press.
    this.wait(0);
    return true;
  }
  /** A press still waits for this comment to arrive. */
  waits(c?: Comment) { return !!c && this.yes?.c.id === c.id; }
  /** Whether the agent has it for certain. */
  given(c?: Comment) { return !!c && !!this.went.get(c.id)?.given; }
  /** That press counts no more. */
  forget() {
    clearTimeout(this.clock);
    this.yes = this.invited = undefined;
  }
  private wait(ms: number) {
    clearTimeout(this.clock);
    this.clock = setTimeout(() => void this.tend(true), ms);
  }
  private drop(why = "") {
    this.forget();
    this.host.dropped?.(why);
  }
  /** What the press waits for: looked at when there is news of its comment, and once a minute. */
  private async tend(ask = false): Promise<void> {
    const { yes } = this;
    if (!yes || yes.going) return;
    if (this.host.prefix() !== yes.prefix || !this.offered) return this.drop();
    if (Date.now() - yes.since > YES_MS) return this.drop(NOT_COME(yes.name));
    const w = this.went.get(yes.c.id), { state } = this.choice;
    // The comment itself didn't arrive, and its card says why; or they aren't allowed any more.
    if (!w?.name || w.to !== yes.to) return this.drop();
    if (state === "ask") return this.drop(SAYS.notAllowed);
    if ((!w.given && this.stands.get(yes.c.id)?.step !== "unsure") || state !== "ready") {
      this.wait(ASK_MS);
      return ask ? this.follow() : undefined;
    }
    clearTimeout(this.clock);
    yes.going = true;
    const build = yes.build ?? await yes.make(yes.name).catch(() => undefined);
    // Taken back while this version was kept.
    if (this.yes !== yes) return;
    delete yes.going;
    if (build === "busy") return this.wait(BUSY_MS);
    if (!build) return this.drop();
    // The agent has the comment already: it goes again under a new id, and says which one it was.
    yes.build = { ...build, of: w.as ?? yes.c.id };
    yes.as ??= id();
    yes.going = true;
    const sent = await this.sendTo(yes.to, { ...spatialComment(yes.c, { ...yes.about, name: yes.build.world }, location.origin), id: yes.as }, yes.build);
    if (this.yes !== yes) return;
    delete yes.going;
    if (sent.went && sent.step) {
      this.yes = undefined;
      this.invited = { of: yes.c.id, as: yes.as };
      this.host.leave?.(yes.c.id, sent.step, sent.build === true);
      return this.host.refresh();
    }
    // Nothing went, or nobody knows: the same again a minute later, which never arrives twice.
    const { refused, step } = sent;
    if (refused === "slow" || refused === "unread" || refused === "unanswered" || step === "limited" || step === "unreached") return this.wait(ASK_MS);
    this.drop(sent.said);
  }
  /** To this session, whoever else is chosen for the next comment. */
  private async sendTo(to: string, comment: Parameters<CommentChoice["send"]>[0], build: CommentBuild): Promise<CommentResult> {
    const { choice } = this, other = choice.chosen?.id;
    this.aside = true;
    try {
      if (other !== to) choice.choose(to);
      if (choice.chosen?.id !== to) return { went: false, step: "gone", said: SAYS.gone };
      const sent = choice.send(comment, build);
      if (other && other !== to) choice.choose(other);
      this.aside = false;
      return await sent.catch((): CommentResult => ({ went: false, step: null, said: WORDS.failed, refused: "unanswered" }));
    } finally {
      // A session that is gone takes the choice with it: theirs was another one.
      if (other && other !== to && !choice.chosen) { this.aside = true; choice.choose(other); }
      this.aside = false;
    }
  }
  private aside = false;
  /** Send, or what has to come before it: their yes, or whom. Only ever from a press on it. */
  async press(c: Comment | undefined, about: About, site?: string): Promise<void> {
    if (!c || this.sending || this.has(c) || this.soon) return;
    const { state, chosen, targets } = this.choice;
    if (state === "ask") return this.way.noWindow(this.host.inXR()) ? this.askHere(c) : this.askThem(c);
    if (chosen) return this.go(c, about, site);
    if (targets.length) return this.open();
    return this.lookNow(c);
  }
  private async go(c: Comment, about: About, site = location.origin): Promise<void> {
    const to = this.choice.chosen!, prefix = this.host.prefix(), as = this.went.get(c.id)?.as;
    this.sending = true;
    this.tell(c.id, WORDS.sendingTo);
    const sent = await this.choice.send({ ...spatialComment(c, about, site), ...(as ? { id: as } : {}) })
      .catch((): CommentResult => ({ went: false, step: null, said: WORDS.failed }));
    this.sending = false;
    // Signed in as somebody else meanwhile: it isn't theirs to know.
    if (this.host.prefix() !== prefix) return this.tell(c.id, "");
    if (!sent.went || !sent.step) {
      this.turn();
      this.tell(c.id, sent.said);
      this.host.say(sent.said);
      return;
    }
    // Another row stands where Send stood.
    this.turn();
    this.note = undefined;
    this.stands.delete(c.id);
    this.write(c.id, { ...(as ? { as } : {}), ...commentWent(to), to: to.id });
    if (sent.step === "sent" && !to.off) {
      this.settled(c.id);
      this.early.set(c.id, setTimeout(() => {
        this.early.delete(c.id);
        if (this.stands.get(c.id)?.step === "sent" && this.host.prefix() === prefix) this.host.say(SAYS.quiet);
        this.host.refresh();
      }, COMMENT_CHOICE.quietMs));
    }
    this.stood(c.id, { ...sent, step: sent.step }, true);
  }
  /** They looked at the chat and it isn't there: a new id, and they still press Send. */
  again(c?: Comment) {
    if (!this.unsure(c)) return;
    this.write(c!.id, { as: id() });
    this.stands.delete(c!.id);
    this.note = undefined;
    this.turn();
    this.look();
    this.host.refresh();
  }
  /** Whether they have allowed it meanwhile, on their phone say. BitLogin is never asked for it where it could show no window. */
  private async askHere(c: Comment) {
    this.sending = true;
    this.tell(c.id, SAYS.asking);
    const found = await this.choice.look(true);
    this.sending = false;
    if (found !== "unread") this.phoneSaid = found === "ask";
    this.tell(c.id, found === "ask" ? SAYS.onPhone(SITE) : found === "unread" ? SAYS.unread : this.bare());
  }
  private async askThem(c: Comment) {
    const yes = await this.way.allow(this.controls, () => this.choice.allow());
    this.turn();
    this.tell(c.id, yes ? this.bare() : commentNotYes());
  }
  private bare() { return this.choice.noComputer ? this.choice.nobody : ""; }
  private async lookNow(c?: Comment) {
    if (c) this.tell(c.id, "");
    await this.choice.look(true);
    if (c) this.tell(c.id, this.bare());
    else this.host.refresh();
  }
  /** The list of who can get it. */
  open() {
    this.choosing = true;
    this.page = 0;
    this.turn();
    this.host.refresh();
    void this.lookNow();
  }
  shut() {
    if (!this.choosing) return;
    this.choosing = false;
    this.turn();
  }
  /** What B does with the comment just made: it sends only to the one they were told, and otherwise says who, or opens the wrist. */
  byButton(c: Comment | undefined, about: About): "sent" | "said" | "open" {
    const to = this.choice.state === "ready" ? this.choice.chosen : null;
    if (!to) return "open";
    if (this.told !== to.id) return this.host.say(this.forButton()), "said";
    void this.press(c, about);
    return "sent";
  }
  /** The words about B, which name who would get it. */
  forButton(): string {
    const to = this.choice.state === "ready" ? this.choice.chosen : null;
    this.told = to?.id;
    return to ? "B sends it to " + to.name + "." : "B shows who can get it.";
  }

  // ---- The rows. Each family stands at the same place from the start, whatever is known.
  send(): { label: string; detail: string } {
    const { state, chosen, targets, noComputer, nobody } = this.choice;
    if (state === "ask") return { label: WORDS.toAgent, detail: SAYS.notAllowed };
    if (state === "looking") return { label: WORDS.toAgent, detail: SAYS.looking };
    if (chosen) return { label: WORDS.sendTo(chosen.name), detail: chosen.detail };
    if (targets.length) return { label: WORDS.chooseOne, detail: WORDS.known(targets.length) };
    if (noComputer) return { label: WORDS.toAgent, detail: WORDS.lookFirst };
    return { label: WORDS.lookAgain, detail: state === "unread" ? SAYS.unread : nobody };
  }
  /** Beside it: another one, or the way out of VR where only that is left to do. */
  other(c?: Comment): { label: string; detail: string } {
    const { state, targets, chosen } = this.choice;
    if (c && this.leaves) return { label: WORDS.allowOut, detail: WORDS.outNote };
    return { label: WORDS.others, detail: state === "ready" && chosen && targets.length > 1 ? WORDS.more(targets.length - 1) : WORDS.orLeave };
  }
  private get leaves() { return this.choice.state === "ask" && this.phoneSaid && this.way.noWindow(this.host.inXR()); }
  pressOther(c?: Comment) {
    if (this.sending) return;
    if (this.leaves && c) { if (!this.soon) void this.askThem(c); }
    else this.open();
  }
  /** The rows of the list. `leave` lays it ready in BitAgents, as before. */
  rows(add: (id: string, row: Omit<UiAction, "id">) => void, leave: () => void) {
    const pages = () => Math.max(1, Math.ceil(this.choice.targets.length / PAGE));
    const shown = () => { const at = (this.page % pages()) * PAGE; return this.choice.targets.slice(at, at + PAGE); };
    const back = () => { this.shut(); this.host.refresh(); };
    add("who", { label: WORDS.who, kind: "line", act() {} });
    const why = () => {
      const { targets, state, nobody } = this.choice;
      return targets.length ? "" : state === "ready" ? nobody || WORDS.lookFirst : state === "ask" ? SAYS.notAllowed : state === "unread" ? SAYS.unread : SAYS.looking;
    };
    add("who-why", { label: why, kind: "line", hidden: () => !why(), act() {} });
    for (let i = 0; i < PAGE; i++) add("who-" + (i + 1), {
      label: () => shown()[i]?.name ?? "",
      detail: () => shown()[i]?.detail ?? "",
      on: () => !!shown()[i] && shown()[i].id === this.choice.chosen?.id,
      hidden: () => !shown()[i],
      act: () => {
        const to = shown()[i];
        // The list may just have come up under a press meant for the row before it. Choosing sends nothing, so it is only put right.
        if (!to || this.soon) return;
        this.choice.choose(to.id);
        back();
      },
    });
    add("who-next", { label: () => `More (${this.page % pages() + 1} of ${pages()})`, hidden: () => pages() < 2, careful: false,
      act: () => { this.page = (this.page + 1) % pages(); this.host.refresh(); } });
    add("who-leave", { label: WORDS.leave, careful: true, act: () => { if (this.soon) return; this.shut(); leave(); } });
    add("who-back", { label: "Back", careful: false, act: back });
  }
}
