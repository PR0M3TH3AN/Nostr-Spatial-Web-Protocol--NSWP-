import {skyStart} from "./open-sky.js";
import { room as channels, type RoomSession } from "nswp-sdk";
import { valueJson, valueWord, VALUE_EVERY_MS } from "../../../packages/sdk/src/room-values.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { editBytes, applyEdit, COATED, difference, newWords, plainWords, readShelved, rebase, soloEffect, undoStroke, unreadPieces, wholePieces, wordsIn, type Edit, type RecordOfEdit } from "./collaboration.js";
import { onto, whys, whyWords, type Why } from "./coop-join.js";
import { READS, stateRoot, wideModels, type Recipe } from "./voxel/recipe.js";
import { studio, type Studio } from "./voxel/studio.js";
import { SHELVED } from "./shelf-models.js";

const offer = "forge:host",
  request = "forge:join",
  proposal = "forge:edit";
const hex = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const epoch = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
const count = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
const nonce = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
type Ask = { host: string; session: string; token: string; start: string; seen: number; reads?: number[]; more?: number };
type Proposal = { session: string; token: string; base: number; root: string; request: number; edit: Edit };
/** `why`: of the last one that was refused (`whys`). `told`: how far its edits have been sent, and when. */
type Seat = { key: string; token: string; from: number; ack: number; rejected: number; why?: number; more?: boolean; told?: number; at?: number };
type Board = { session: string; start: string; head: string; revision: number; seats: Seat[]; reads?: number[]; behind?: string[] };
type Invitation = { session: string; host: string };
export function editInvite(text: string, origin: string): Invitation | undefined {
  // Fragments stay off the server. A link is never consent to start WebRTC.
  if (text.length > 512) return;
  const prefix = origin + "/#forge-invite=";
  if (!text.startsWith(prefix)) return;
  const parts = text.slice(prefix.length).split(".");
  if (parts.length === 2 && epoch(parts[0]) && hex(parts[1])) return { session: parts[0], host: parts[1] };
}
type Deletion = { before: Studio; after: Recipe; request: number };
type Live = {
  // Only local accepted actions. A number is a stroke, undone by the
  // existing host check. Deletions and sky changes reverse as ordinary patches.
  history: (number | Deletion)[];
  room: RoomSession;
  host: string;
  session: string;
  start: string;
  records: RecordOfEdit[];
  seats: Seat[];
  token: string;
  entry: string;
  offset: number;
  last: number;
  joined: boolean;
  sent: number;
  pending?: Proposal;
  /** The world that `pending` fits, and how often it came too late. */
  made?: { from: Recipe; late: number; restoring?: Deletion };
  /** The host's: the world as it was before each edit, for one that was made in it. */
  worlds: Recipe[];
};
/** What was pressed while something else was on its way: it goes out next, in order. */
type Waiting = { edit: Edit; from: Recipe; late: number; restoring?: Deletion } | { undo: true; deletion?: number };

// A model patch may replace one asset with the same one minus a copy.
function restorable(edit: Edit, from: Recipe) {
  // Keep a sky edit separate from queued work. Its inverse passes through
  // onto(), so Undo leaves a later change by another builder alone.
  if ("patch" in edit && edit.patch.length && edit.patch.every(p =>
    p.length === 2 && ["sky","azimuth","elevation","sun","fill","light","atmosphere","climate"].includes(p[0]))) return true;
  return "patch" in edit && edit.patch.some(p => {
    if (p.length !== 4) return false;
    const [field, at, gone, added] = p;
    if (field === "models") {
      const copies = (list: {poses: unknown[]}[]) => list.reduce((n, a) => n + a.poses.length, 0);
      return copies(from.studio?.models?.slice(at, at + gone) ?? []) > copies(added as {poses: unknown[]}[]);
    }
    // A line that is taken out of a scene is a piece of it, too.
    if (field === "scenes") {
      const lines = (list: unknown[]) => (list as {lines?: unknown[]}[]).reduce((n, s) => n + (s.lines?.length ?? 0), 0);
      return gone > added.length || lines(from.studio?.scenes?.slice(at, at + gone) ?? []) > lines(added);
    }
    return ["cast", "people", "entities", "blocks", "lights", "signs", "plants", "decals", "effects"].includes(field) && gone > added.length;
  });
}
const current = (s: Live) => s.offset + s.records.length;
const validBoard = (b: Board) =>
  b &&
  epoch(b.session) &&
  hex(b.start) &&
  hex(b.head) &&
  count(b.revision) &&
  b.revision <= 128 &&
  Array.isArray(b.seats) &&
  b.seats.length <= 3 &&
  b.seats.every(
    (p) =>
      p &&
      hex(p.key) &&
      epoch(p.token) &&
      count(p.from) &&
      count(p.ack) &&
      p.from <= p.ack &&
      p.ack <= b.revision &&
      count(p.rejected),
  );
/** The new formats a page says it reads. One that says nothing is from before pages said so. */
const reading = (x: unknown) => Array.isArray(x) && x.length <= 64 ? x.filter(count) : [];
/** All this page says that it reads: world formats, and words of co-op itself. */
const editWords = [...READS, COATED, ...(SHELVED ? [SHELVED] : [])];
// Optional display capabilities in the existing co-op reads list. Unlike
// edit words they must never gate an edit, invite or reload.
const skyWord = skyStart === 2 ? 1003 : 1002;
export const SAYS = skyStart ? [...editWords,skyWord] : editWords;
/** Why an edit doesn't fit. A model everybody has is sent as its copies alone, so there it is their number. */
const tooLong = (edit: Edit) => {
  const models = "patch" in edit ? edit.patch.find((q) => q[0] === "models" && q.length === 4) : undefined;
  return !models ? "Try a shorter edit in co-op." : (models[3] as { parts?: unknown }[]).some((m) => m.parts) ?
    "This model is too large to place while you build together. End co-op to place it." :
    "There are too many of this model to change while you build together. End co-op first.";
};
const needReload = (who: string[]) => (who.length ? who.join(" and ") : "Everyone here") + (who.length === 1 ? " needs" : who.length ? " need" : " needs") + " to reload first.";
/** What an edit puts something else in place of, or undefined where it only adds. */
const touches = (e: Edit) => {
  if (!("patch" in e)) return;
  const what = e.patch.map((p) => p.length === 2 ? p[0] : p.length === 4 ? p[2] && p.slice(0, 3) : p[1] === "recipe" ? [p[1], p[2][0]] : p[2][1] && [p[1], ...p[2].slice(0, 2)]);
  return what.every(Boolean) ? JSON.stringify(what) : undefined;
};
/** What still waits when the page closes stays on this device, for the world as it was then. */
const WAITS = "forge-coop-waits";
type Saved = { root: string; edits: Edit[]; inTurn?: boolean };
// Keep the most recent entry readable by older pages. Replace the queue
// and its revision together in one write, retaining other unopened worlds.
function savedQueues(): Saved[] {
  const saved = JSON.parse(localStorage.getItem(WAITS) ?? "null") as (Saved & { others?: Saved[] }) | null;
  if (!saved) return [];
  const { others = [], ...first } = saved;
  return [first, ...others];
}
const offerKey = (i: number) => "forge:op-" + i;
class Refused extends Error { constructor(readonly why: Why) { super(whyWords[why]); } }
/** A seat as its builder is told of it. */
const toldOf = ({ key, token, from, ack, rejected, why }: Seat) => ({ key, token, from, ack, rejected, ...(why === undefined ? {} : { why }) });

// Latest-value transport, no assumption of reliable or ordered delivery. The host keeps the
// accepted log and repeats the first missing record for each participant until acknowledged.
export class Coop {
  private live?: Live;
  private board?: Board;
  private receivers = new Map<string, (who:string, value:unknown) => void>();
  private sent = new Map<string, number>();
  private connecting = false;
  private asks = new Map<string, Ask>();
  private queue = new Map<string, Proposal>();
  private inbox = new Map<number, RecordOfEdit>();
  private out: Waiting[] = [];
  /** What was to be said within a second of the last one of its name: at that second, as it is then. */
  private owed = new Map<string, { name: string; to: string; make: () => object | undefined }>();
  private later?: ReturnType<typeof setTimeout>;
  private retry?: ReturnType<typeof setTimeout>;
  private pale?: ReturnType<typeof setTimeout>;
  private working = false;
  /** How often a piece of furniture couldn't be read, one time after the other. */
  private unread = 0;
  /** Pieces for what waited are on their way. */
  private reading = false;
  /** How often the page couldn't put the next one in. */
  private tries = 0;
  /** The host's change that has to be in here before anything more is sent. */
  private behindUntil = 0;
  /** What goes in just now is one's own. */
  private ownGoesIn = false;
  private pulse = 0;
  /** What each builder's page reads, by key. */
  private reads = new Map<string, number[]>();
  /** What was drawn here and waits until every page can read it, with the world's things as they were then. */
  private kept: { edit: Edit; was?: Studio }[] = [];
  /** The world as it was when co-op ended: what still waits goes into that one only. */
  private left: string | null = null;
  /** One of those goes in just now. */
  private landing = false;
  private stored?: Saved;
  private checkpoint(next?: Saved) {
    if (!next && !this.stored) return;
    try {
      const previous = JSON.stringify(this.stored);
      const all = savedQueues().filter(q => JSON.stringify(q) !== previous);
      if (next) all.unshift(next);
      const [first, ...others] = all;
      if (first) localStorage.setItem(WAITS, JSON.stringify(others.length ? { ...first, others } : first));
      else localStorage.removeItem(WAITS);
      this.stored = next;
    } catch { this.show("This device couldn't save your waiting changes. Keep this page open."); }
  }
  private status = "Open the same revision and enter Overview.";

  constructor(
    private readonly kit: WorldKit,
    private readonly f: Forge,
  ) {
    const c = kit.controls;
    const hear = (key:string, fn:(who:string, value:unknown)=>void) => this.receivers.set(key,fn);
    hear(offer, (who, value) => {
      const b = value as Board;
      const s = this.live;
      if (!s || who !== s.host || this.hosting || !validBoard(b) || b.session !== s.session) return;
      if (s.start && s.start !== b.start) return this.stop("The host started a new session.");
      this.board = b;
      s.start = b.start;
      s.last = Date.now();
      const seat = b.seats.find((p) => p.key === s.room.self.pubkey && p.token === s.token);
      if (!seat) {
        if (s.joined) this.stop("Editing access ended. Kept your copy.");
        return;
      }
      this.matchSky();
      if (!s.joined) {
        s.offset = seat.from;
        s.joined = true;
        this.show("Joined · Only approved builders receive edits.");
        this.send();
      }
      if (s.pending && seat.rejected === s.pending.request) {
        const { edit, base } = s.pending, made = s.made!, why = whys[seat.why ?? -1];
        s.pending = s.made = undefined;
        const late = this.tooNew(this.said(edit));
        if (late) this.keep(edit, late);
        // A host from before this one takes nothing that was made a moment too early: again, once all it has is in here too.
        else if (!why && base < b.revision && made.late < 12) {
          this.out.unshift({ edit, from: made.from, late: made.late + 1, restoring: made.restoring });
          this.behindUntil = b.revision;
        }
        else this.show(why ? whyWords[why] : "Edit refused or overlapped another edit. Try again.");
      }
      if (current(s) === b.revision && b.head !== f.root && !this.working)
        return this.stop("Revision mismatch. Reopen the host’s save.");
      void this.drain();
      this.flush();
    });
    hear(request, (who, value) => {
      const s = this.live,
        a = value as Ask;
      if (!s || !this.hosting || !this.member(who)) return;
      const p = s.seats.find((p) => p.key === who);
      if (!a || a.host !== s.host || a.session !== s.session || !epoch(a.token) || !hex(a.start) || !count(a.seen)) {
        this.asks.delete(who);
        this.queue.delete(who);
        if (p) this.drop(who);
        return;
      }
      if (p && p.token !== a.token) this.drop(who);
      this.reads.set(who, reading(a.reads));
      if(p)this.matchSky();
      if (p && p.token === a.token) {
        p.more = a.more === 1;
        if (a.seen >= p.from && a.seen <= current(s) && a.seen > p.ack) {
          p.ack = a.seen;
          this.send();
        }
      } else if (!this.asks.has(who) || this.asks.get(who)?.token !== a.token) {
        this.asks.set(who, a);
        this.show("Co-op request · " + this.name(who));
      }
    });
    hear(proposal, (who, value) => {
      const s = this.live,
        p = value as Proposal;
      const seat = s?.seats.find((x) => x.key === who);
      if (
        !s ||
        !this.hosting ||
        !seat ||
        !p ||
        p.session !== s.session ||
        seat.token !== p.token ||
        !count(p.request) ||
        !count(p.base) ||
        !p.edit ||
        typeof p.edit !== "object"
      )
        return;
      if (p.base < seat.from || p.request <= seat.rejected || s.records.some((r) => r.by === who && r.request >= p.request))
        return;
      this.queue.set(who, p);
      void this.drain();
    });
    for (let i = 0; i < 3; i++)
      hear(offerKey(i), (who, v) => {
        const s = this.live,
          frame = v as { session: string; token: string; op: RecordOfEdit; more?: RecordOfEdit[] };
        if (
          !s ||
          who !== s.host ||
          !frame ||
          frame.session !== s.session ||
          frame.token !== s.token
        )
          return;
        for (const op of [frame.op, ...(Array.isArray(frame.more) ? frame.more.slice(0, 128) : [])])
          if (count(op?.seq) && op.seq <= 128 && op.seq > current(s) && count(op.request) && hex(op.by) && hex(op.root)) this.inbox.set(op.seq, op);
        void this.drain();
      });
    const section = "forge";
    const addTeam=(...rows:Parameters<typeof c.add>)=>c.add(...f.wrist.rows(...rows.map(row=>({...row,hidden:()=>f.panel!=="team"||!!row.hidden?.()}))));
    addTeam(

      {id:"team-status",section,kind:"line",label:()=>this.status,act(){}},
      {
        id: "team-info",
        section,
        kind: "line",
        label: () => (this.active ? this.summary : "Invite only · Peers can see your IP address"),
        act() {},
      },
      { id: "team-view", section, label: "Enter Overview", hidden: () => f.view.active, act: () => f.toggleView(true) },
      {
        id: "team-host",
        section,
        label: "Host invite-only editing",
        icon: "room",
        hidden: () => this.active || this.connecting || !f.view.active,
        act: () => this.start(),
      },
      {
        id: "team-copy", section, label:"Copy invite link",
        hidden:()=>!this.hosting,
        act:async()=>{
          if(!this.hosting) return;
          const s=this.live!;
          const link=location.origin+"/#forge-invite="+s.session+"."+s.host;
          try {
            await navigator.clipboard.writeText(link);
            if (s===this.live) this.show("Invite copied. Approve each builder here.");
          } catch {
            if (s===this.live) this.show("Copy this invite · "+link);
          }
        },
      },
      {
        id: "team-connect", section, kind:"field", fits:"plain", label:"Paste an invite link to request access",
        hidden:()=>this.active || this.connecting || !f.view.active,
        act:(text)=>this.join(text?.trim() ?? ""),
      },
      {
        id: "team-accept", section, label:"Request access with this invite",
        hidden:()=>this.active || this.connecting || !f.view.active || !editInvite(location.href,location.origin),
        act:()=>this.join(location.href),
      },
      {
        id: "team-leave",
        section,
        label: () => (this.hosting ? "End co-op" : "Leave co-op"),
        hidden: () => !this.active,
        act: () => this.stop("Co-op ended · Save to keep a named revision."),
      },
    );
    for (let i = 0; i < 3; i++) {
      const waiting = () => this.asking()[i],
        peer = () => this.live?.seats[i];
      addTeam(
        {
          id: "team-allow-" + i,
          section,
          label: () => "Allow " + this.name(waiting()),
          hidden: () => !this.hosting || !waiting() || this.live!.seats.length >= 3,
          act: () => this.allow(waiting()),
        },
        {
          id: "team-remove-" + i,
          section,
          label: () => "Remove " + this.name(peer()?.key),
          hidden: () => !this.hosting || !peer(),
          act: () => {
            const key = peer()?.key;
            if (key) this.drop(key);
          },
        },
      );
    }
    setInterval(() => this.tick(), 1500);
    addEventListener("pagehide", () => { this.remember(); this.stop("Co-op ended.", false); });
    // A phone may close a page in the background without another word.
    globalThis.document?.addEventListener?.("visibilitychange", () => { if (document.hidden) this.remember(); else if (this.live) this.checkpoint(); });

  }
  get active() {
    return !!this.live;
  }
  get hosting() {
    return !!this.live && this.live.host === this.live.room.self.pubkey;
  }
  get summary() {
    const s = this.live;
    return !s
      ? ""
      : !s.joined
        ? "Waiting for approval"
        : s.pending
          ? "Awaiting host"
          : (this.hosting ? "Hosting · " + (1 + s.seats.length) + " editors" : "Co-op") + " · Revision " + current(s);
  }
  /** Something is still on its way, one's own or theirs. Building goes on meanwhile. */
  get blocked() {
    const s = this.live;
    return !!s && (!s.joined || !!s.pending || this.working || !!this.out.length);
  }
  /** They aren't in yet: nothing can be built here with the others. */
  get outside() { return !!this.live && !this.live.joined; }
  /** What one has built and the others don't have yet, with the world each was made in. */
  get waiting(): { edit: Edit; from: Recipe }[] {
    const s = this.live;
    return [...(s?.pending && s.made ? [{ edit: s.pending.edit, from: s.made.from }] : []), ...this.out.flatMap((o) => ("edit" in o ? [o] : []))];
  }
  get removable() {
    const s = this.live;
    return s && !this.blocked ? undoStroke(s.records, s.room.self.pubkey) : undefined;
  }
  private name(key?: string) {
    return key
      ? (this.live?.room.members
          .find((m) => m.pubkey === key)
          ?.name.slice(0, 20) ?? "Visitor") +
          " · " +
          key.slice(0, 6)
      : "";
  }
  private asking() {
    return [...this.asks.keys()].filter((k) => this.member(k)).slice(0, 3);
  }
  private member(key: string) {
    return this.live?.room.members.some((m) => m.pubkey === key);
  }
  private show(text: string) {
    this.status = text;
    this.kit.controls.say(text);
    this.refresh();
  }
  /** Those who wait for what was sent to be in, refused or put aside. */
  private readonly after: (() => void)[] = [];
  /** Once the next change can go out. What was sent before is in the world by then, or isn't coming. */
  settled(): Promise<void> { return this.blocked ? new Promise((done) => { this.after.push(done); }) : Promise.resolve(); }
  private matchSky(){
    const common=!this.live || (this.hosting
      ? this.live.seats.every(p=>this.reads.get(p.key)?.includes(skyWord))
      : reading(this.board?.reads).includes(skyWord));
    this.f.blockout?.setSkyMode?.(common?skyStart:0);
  }
  private refresh() {
    this.matchSky();
    if (!this.blocked) for (const done of this.after.splice(0)) done();
    clearTimeout(this.pale);
    // On the host's page it is in at once, as a rule.
    if (this.hosting && this.waiting.length) this.pale = setTimeout(() => this.f.showWaiting?.(this.waiting), 60);
    else this.f.showWaiting?.(this.waiting);
    this.f.note();
    this.kit.controls.add();
  }
  private join(text:string) {
    const invitation = editInvite(text, location.origin);
    if (!invitation) return this.show("Paste a valid Forge invite link.");
    return this.start(invitation);
  }
  private async start(invite?: Invitation) {
    // Both begin with all there is, also what still waits near this person's feet.
    if (this.f.holds && !await this.f.allIn()) return this.show("Somebody changed the ground where you stand. Step aside and try again.");
    const root = this.f.root;
    if (this.live || this.connecting || this.f.stream || !root || !this.f.ready || !this.f.view.active)
      return this.show("Enter Overview and finish your current edit.");
    if (root !== this.left) this.kept.length = 0;
    const session = invite?.session ?? nonce();
    this.connecting = true;
    this.show("Connecting…");
    let room: RoomSession;
    try {
      // Ephemeral key and isolated signalling topic. No BitPortal presence,
      // traveller identity, pose, held items, microphone or public room values.
      room = await channels.join({name:"forge-"+session, world:location.origin+"/", maxMembers:4});
    } catch {
      this.connecting = false;
      return this.show("Could not connect. Check WebRTC access and try again.");
    }
    this.connecting = false;
    if (this.f.root !== root || !this.f.ready || !this.f.view.active || this.f.stream || document.hidden) {
      room.leave();
      return this.show("Return to Overview and retry.");
    }
    room.on("value", (member,key,value)=>{
      if(this.live?.room===room) this.receivers.get(key)?.(member.pubkey,value);
    });
    room.on("leave", ({pubkey})=>{
      const s=this.live;
      if(s?.room!==room) return;
      if (pubkey===s.host) this.stop("Host left. Kept your last verified revision.");
      else if(this.hosting && (this.asks.has(pubkey)||s.seats.some(p=>p.key===pubkey))) this.drop(pubkey);
    });
    this.live = {
      room,
      host: invite?.host ?? room.self.pubkey,
      session,
      start: invite ? "" : root,
      records: [], history: [],
      seats: [],
      token: nonce(),
      entry: root,
      offset: 0,
      last: Date.now(),
      joined: !invite,
      sent: 0,
      worlds: [],
    };
    this.f.setMode("off");
    this.show(invite ? "Waiting for host approval." : "Copy an invite and approve each builder here.");
    this.send();
  }
  private allow(who: string) {
    const s = this.live,
      a = this.asks.get(who);
    if (!s || !this.hosting || !a || !this.member(who) || s.seats.length >= 3) return;
    const from = a.start === s.start ? 0 : s.records.find((r) => r.root === a.start)?.seq;
    const format = a.start === this.f.root ? 0 : this.f.recipe().format ?? 0, reads = this.reads.get(who) ?? [];
    // A page that can't read this world can't have it open either. Opening it again wouldn't help them, a reload does.
    if (from === undefined)
      return this.show(format > 46 && !reads.includes(format) ? this.name(who) + " needs to reload first." : "Different world revision. Reopen the same save.");
    // The edits since then are sent as they were said.
    const said = s.records.some((r) => r.seq > from && wordsIn(r.edit).some((n) => !reads.includes(n)));
    const wide = a.start !== this.f.root && wideModels(this.f.recipe().studio);
    if (format > 46 && !reads.includes(format) || wide && !reads.includes(35) || said)
      return this.show(this.name(who) + " needs to reload first.");
    this.asks.delete(who);
    s.seats.push({ key: who, token: a.token, from, ack: from, rejected: 0, more: a.more === 1 });
    this.send();
    this.show("Approved " + this.name(who));
  }
  private drop(key: string) {
    const s = this.live;
    if (!s || !this.hosting) return;
    s.seats = s.seats.filter((p) => p.key !== key);
    this.queue.delete(key);
    this.asks.delete(key);
    s.room.block(key);
    this.send();
    this.refresh();
  }
  /** The drawing isn't to be seen any more, by the others either (alone.ts). */
  close() { this.stop("Co-op ended."); }
  private stop(message: string, land = true) {
    const s = this.live;
    if (!s) return;
    // What the others never got goes into one's own copy.
    this.kept.push(...this.ownWaiting());
    this.out.length = this.behindUntil = 0;
    this.owed.clear();
    clearTimeout(this.later);
    clearTimeout(this.retry);
    this.later = this.retry = undefined;
    this.live = undefined;
    this.board = undefined;
    this.sent.clear();
    s.room.leave();
    this.queue.clear();
    this.asks.clear();
    this.inbox.clear();
    this.f.cancel();
    this.show(message);
    this.left = this.f.root;
    if (land) void this.land();
  }
  /** Their own drawing went on, as with a stroke that waited until they stepped aside: what is kept belongs to that one now. */
  goesOn(from: string | null, to: string) {
    // Not for what goes in itself: a page closed at that moment would put it in a second time.
    if (from === this.left && !this.landing) this.left = to;
  }
  private ownWaiting() {
    // One's own that is on screen already only has to be written down.
    const there = this.ownGoesIn && this.f.onScreen !== this.f.recipe() ? this.live?.pending?.edit : undefined;
    return this.waiting.filter((w) => !("remove" in w.edit) && w.edit !== there).map(({ edit, from }) => ({ edit, was: from.studio }));
  }
  private remember() {
    const all = [...this.kept, ...this.ownWaiting()];
    if (!all.length) return this.checkpoint();
    // As they would go in now: the world this is for is told by its root.
    // One after the other: a later one may be about what an earlier one built.
    let at = this.f.recipe();
    const edits: Edit[] = [];
    for (const k of all) try {
      const e = onto(k.edit, { ...at, studio: k.was }, at, true), edit = typeof e === "string" ? rebase(k.edit, k.was, at.studio) : e;
      if (edit) { at = applyEdit(at, edit); edits.push(edit); }
    } catch { /* It wouldn't have gone in either. */ }
    const root = this.f.root === this.left && this.f.asideRoot || (this.live ? this.f.root : this.left);
    if (root) this.checkpoint({ inTurn: true, root, edits });
  }
  /** What waited when this page was closed, once its world is open again. */
  private recall() {
    if (this.kept.length || !this.f.ready || this.reading) return;
    try {
      const saved = savedQueues().find(q => q.root === this.f.root);
      if (!saved) return;
      // What they place has to be here first. Without a connection it is told when its turn comes.
      if (this.unread < 5 && saved.edits.some(unreadPieces)) {
        this.reading = true;
        void Promise.all(saved.edits.map(readShelved)).then(() => { this.unread = 0; }, () => { this.unread++; }).finally(() => { this.reading = false; });
        return;
      }
      let at = this.f.recipe();
      this.kept = saved.edits.map((edit) => {
        const was = at.studio;
        if (saved.inTurn) try { at = applyEdit(at, edit); } catch { /* Told when its turn comes. */ }
        return { edit, was };
      });
      this.stored = saved;
      this.left = saved.root;
    } catch { /* What can't be read is not theirs. */ }
  }
  /** The new formats that every page here reads. */
  private everyone() {
    return this.hosting ? SAYS.filter((n) => this.live!.seats.every((p) => this.reads.get(p.key)?.includes(n))) : reading(this.board?.reads);
  }
  /** Whose page here doesn't read all of these yet. */
  private behind(needs: readonly number[]) {
    return this.live!.seats.map((p) => p.key).filter((k) => k !== this.live!.host && needs.some((n) => !this.reads.get(k)?.includes(n)));
  }
  /** The same by name, for a line that says who has to reload. */
  private late(needs: readonly number[]): string[] {
    const s = this.live;
    if (!s) return [];
    // A host that says nothing about it is on an older page itself.
    // One that says so and names nobody lacks it itself: everybody reads all that it knows of.
    const told = this.board?.behind, who = this.hosting ? this.behind(needs) : Array.isArray(told) && told.length ? told.filter(hex).slice(0, 3) : [s.host];
    return who.filter((k) => k !== s.room.self.pubkey).map((k) => this.name(k));
  }
  /** What this change needs that somebody's page here can't read, or would make the world need. */
  private tooNew(edit: Edit): number[] | undefined {
    const all = this.everyone(), now = this.f.recipe(), missing = (needs: number[]) => { const n = needs.filter((x) => !all.includes(x)); return n.length ? n : undefined; };
    if (editWords.every((n) => all.includes(n))) return;
    const words = missing(wordsIn(edit));
    if (words) return words;
    try {
      const next = applyEdit(now, edit), format = next.format ?? 0;
      return missing([...(format > 46 && format !== now.format ? [format] : []), ...(wideModels(next.studio) && !wideModels(now.studio) ? [35] : [])]);
    } catch { return; } // Refused where it is applied, in its own words.
  }
  /** An edit as every page here knows it. */
  private said(edit: Edit) {
    if (SHELVED && !this.everyone().includes(SHELVED)) edit = wholePieces(edit);
    if (!newWords(edit) || this.everyone().includes(48)) return edit;
    try { return plainWords(edit, this.f.recipe().studio); } catch { return edit; } // Refused where it is applied, in its own words.
  }
  private keep(edit: Edit, needs: number[]) {
    // A slider moved again changes the same thing: the last one counts.
    const what = touches(edit);
    if (what) this.kept = this.kept.filter((k) => touches(k.edit) !== what);
    this.kept.push({ edit, was: this.f.recipe().studio });
    this.show(needReload(this.late(needs)) + " Your change is kept, and goes in after that.");
  }
  get canRestore() { return typeof this.live?.history.at(-1) === "object"; }
  /** Undo, while something of theirs still waits. */
  takeBack() {
    const last = this.out.at(-1);
    if (this.live?.joined && this.blocked && (!last || "undo" in last)) {
      // It is with the others already: a stroke goes once it is in. Of the rest, an older stroke isn't taken instead.
      const going = this.live.pending?.edit;
      if (going && restorable(going, this.live.made!.from)) {
        if (!last) this.out.push({ undo: true, deletion: this.live.pending!.request });
      } else if (going && "patch" in going) this.show("The others have that already. Take it away with Select and Delete.");
      else this.out.push({ undo: true });
      return true;
    }
    if (!this.out.pop() && !this.kept.pop()) {
      if (!this.canRestore) return false;
      this.out.push({ undo: true });
      this.flush();
      return true;
    }
    this.show("Taken back.");
    return true;
  }
  get waits() { return this.kept.length + this.out.length > 0 || !!this.live?.pending; }
  /** What waits goes in once every page here reads it. */
  private release() {
    const next = this.kept[0];
    if (!next || this.blocked || !this.f.ready) return;
    const edit = rebase(next.edit, next.was, this.f.recipe().studio);
    if (edit && this.tooNew(this.said(edit))) return;
    this.kept.shift();
    if (edit) this.propose(edit);
    else this.show("Somebody changed what you had changed. Draw it again.");
  }
  /** Co-op is over: what still waits goes into their own copy. */
  private async land() {
    const next = this.kept[0];
    if (!next || this.live || this.working || !this.f.ready || this.f.playing || !this.f.view.active && !("patch" in next.edit)) return;
    this.working = this.landing = true;
    try {
      const now = this.f.recipe(), edit = this.f.root === this.left ? rebase(next.edit, next.was, now.studio) : undefined;
      if (!edit) throw Error("What you drew last couldn't go in. Draw it again.");
      if ("patch" in edit && !edit.patch.length) { this.kept.shift(); this.left = this.f.root; return; }
      // Without a connection for a moment it waits on, like anything else here.
      try { await readShelved(edit); } catch (e) { if (++this.unread > 5) throw e; return; }
      this.unread = 0;
      if (this.live || this.f.recipe() !== now) return;
      const result = applyEdit(now, edit);
      if ("patch" in edit) {
        await this.f.change(result.studio!);
        // A refusal can resolve normally, including a busy Overview.
        if (this.f.recipe() === now) return;
      }
      else if (!(await this.f.accept(result, () => !this.live, true))) return;
      this.kept.shift();
      this.left = this.f.root;
    } catch (e) {
      this.kept.shift();
      this.show((e as Error).message);
    } finally {
      this.working = this.landing = false;
      if (this.stored && this.kept[0] !== next) this.remember();
    }
  }
  private send() {
    const s = this.live;
    if (!s) return;
    // Direct only, including acknowledgements. Pending and revoked peers
    // must never receive a board, another seat's token or an edit.
    if (this.hosting) {
      for (const seat of s.seats) {
        this.say(offer, seat.key, () => ({ session: s.session, start: s.start, head: s.records.at(-1)?.root ?? s.start, revision: current(s), seats: [toldOf(seat)], reads: this.everyone(), behind: this.behind(editWords) }));
        this.tell(seat);
      }
    } else {
      this.say(request, s.host, () => ({
        host: s.host,
        session: s.session,
        token: s.token,
        start: s.entry,
        seen: current(s),
        reads: SAYS,
        more: 1,
      }));
      if (s.pending) this.say(proposal, s.host, () => s.pending);
    }
  }
  /** One value of each name in a second is all the room lets through. A later one goes at that second, and never none. */
  private say(name: string, to: string, make: () => object | undefined) {
    const key = name + to, now = Date.now(), wait = (this.sent.get(key) ?? 0) + VALUE_EVERY_MS - now;
    if (wait > 0) {
      this.owed.set(key, { name, to, make });
      this.plan();
      return;
    }
    this.owed.delete(key);
    const data = make(), json = data && valueJson(data);
    if (json && this.member(to)) {
      this.sent.set(key, now);
      this.live!.room.tellValue(valueWord(++this.pulse, name, json), to);
    }
  }
  private plan() {
    clearTimeout(this.later);
    this.later = undefined;
    if (!this.owed.size) return;
    const next = Math.min(...[...this.owed.keys()].map((key) => (this.sent.get(key) ?? 0) + VALUE_EVERY_MS));
    this.later = setTimeout(() => {
      const now = Date.now();
      for (const [key, { name, to, make }] of [...this.owed]) if ((this.sent.get(key) ?? 0) + VALUE_EVERY_MS <= now) this.say(name, to, make);
      this.plan();
    }, Math.max(1, next - Date.now()));
  }
  /** The first edits this builder doesn't have yet, as many as go into one word, on whichever of the three names is free. */
  private tell(seat: Seat) {
    const s = this.live!, now = Date.now();
    // On its way, and not long enough to be lost.
    const under = () => (seat.told ?? 0) > seat.ack && ((seat.told ?? 0) >= current(s) || !seat.more) && Date.now() - (seat.at ?? 0) < VALUE_EVERY_MS;
    if (!s.records[seat.ack] || under()) return;
    const to = seat.key, names = [0, 1, 2].map(offerKey), due = (n: string) => (this.sent.get(n + to) ?? 0) + VALUE_EVERY_MS;
    const name = names.reduce((a, b) => (due(b) < due(a) ? b : a));
    // Owed on a name already: it takes along what came since.
    if (due(name) > now && names.some((n) => this.owed.has(n + to))) return;
    this.say(name, to, () => {
      const op = s.records[seat.ack], more: RecordOfEdit[] = [];
      if (!op || !s.seats.includes(seat) || under()) return;
      const frame = { session: s.session, token: seat.token, op, ...(seat.more ? { more } : {}) };
      if (seat.more) for (const next of s.records.slice(seat.ack + 1)) { more.push(next); if (!valueJson(frame)) { more.pop(); break; } }
      seat.told = op.seq + more.length;
      seat.at = Date.now();
      return frame;
    });
  }
  private tick() {
    const s = this.live;
    if (!s) { this.recall(); return void this.land(); }
    // The SDK expires channels after eight seconds without a pose packet.
    // Send a constant heartbeat, never the user's actual head or hands.
    s.room.sendPose({ head: {position:[0,0,0], quaternion:[0,0,0,1]} });
    if (!this.hosting && ((s.joined && !this.member(s.host)) || Date.now() - s.last > (s.joined ? 18000 : 120000)))
      return this.stop("Host unavailable. Kept your verified copy.");
    if (this.hosting) for (const p of [...s.seats]) if (!this.member(p.key)) this.drop(p.key);
    this.send();
    this.release();
    void this.drain();
    this.flush();
    if (this.after.length) this.refresh();
  }
  /** Again in a moment: a hand is still drawing here, or something is just going in. */
  private soon(ms = 40) {
    this.retry ??= setTimeout(() => { this.retry = undefined; void this.drain(); this.flush(); }, ms);
  }
  /** `from`: the world it was made in. Whether it is on its way, or waits until it can go. */
  propose(edit: Edit, from: Recipe = this.f.recipe()): boolean {
    const s = this.live;
    if (!s) return false;
    if (!s.joined) { this.show("The host hasn't let you in yet."); return false; }
    this.wait(edit, from);
    this.flush();
    this.refresh();
    return true;
  }
  /** It counts from where one's earlier ones leave the world, though they aren't in yet: what is moved twice ends where it was put last. */
  private wait(edit: Edit, from: Recipe) {
    if ("patch" in edit && !edit.patch.length) return;
    // The one that is just going in is part of what is on screen by then.
    const pending = from !== this.f.recipe() && this.ownGoesIn ? this.live!.pending?.edit : undefined;
    let left = from;
    for (const w of this.waiting) if (w.edit !== pending) {
      const e = onto(w.edit, w.from, left, true);
      if (typeof e !== "string") try { left = applyEdit(left, e); } catch { /* Told when its turn comes. */ }
    }
    if (left !== from) {
      const e = onto(edit, from, left, true);
      // Taken away twice, or pressed twice for the same: once is enough.
      if (e === "gone" || typeof e !== "string" && "patch" in e && !e.patch.length) return;
      if (typeof e !== "string") { edit = e; from = left; }
    }
    this.out.push({ edit, from, late: 0 });
  }
  /** Sends what waits, several at once where they fit. */
  private flush() {
    const s = this.live;
    if (!s || !this.out.length) return;
    if (!s.joined || s.pending || this.working || current(s) < this.behindUntil) return;
    let sum: Edit | undefined, world = this.f.recipe(), late = 0, restoring: Deletion | undefined;
    const now = world, small = (e: Edit) => new TextEncoder().encode(JSON.stringify(e)).length <= editBytes;
    while (this.out.length) {
      const w = this.out[0]!;
      if ("undo" in w) {
        if (sum) break;
        this.out.shift();
        const last = s.history.at(-1);
        // A refused deletion must never turn Undo into a different edit.
        if (w.deletion !== undefined && (typeof last !== "object" || last.request !== w.deletion)) continue;
        if (typeof last === "object") {
          try {
            const inverse = difference(last.after.studio ?? studio(), last.before);
            const edit = onto(inverse, last.after, now);
            if (typeof edit === "string") { this.show(whyWords[edit]); continue; }
            if ("patch" in edit && !edit.patch.length) { this.show("That piece is already back."); s.history.pop(); continue; }
            sum = edit;
            restoring = last;
            break;
          } catch (e) { this.show((e as Error).message); continue; }
        }
        const remove = undoStroke(s.records, s.room.self.pubkey);
        if (remove === undefined) { this.show("Co-op undo needs an independent stroke of yours."); continue; }
        sum = { remove };
        break;
      }
      // A delete must not take an adjacent press with it on Undo.
      if (sum && (!("patch" in w.edit) || restorable(w.edit, w.from) || w.restoring)) break;
      let edit: Edit | Why;
      try { edit = onto(w.edit, w.from, world); }
      catch (e) {
        if (sum) break;
        // Never in the way of what was pressed after it.
        this.out.shift();
        this.show((e as Error).message);
        continue;
      }
      if (typeof edit === "string") {
        // Too large together with the ones before it: alone.
        if (sum) break;
        this.out.shift();
        this.show(whyWords[edit]);
        continue;
      }
      if ("patch" in edit && !edit.patch.length) { this.out.shift(); continue; }
      if (!sum) {
        this.out.shift();
        sum = edit;
        late = w.late;
        restoring = w.restoring;
        if (restoring || restorable(edit, now)) break;
        if (!("patch" in edit) || !small(edit) || this.tooNew(this.said(edit))) break;
      } else {
        try {
          const all = difference(now.studio ?? studio(), applyEdit(world, edit).studio ?? studio());
          if (!small(all) || this.tooNew(this.said(all))) break;
          this.out.shift();
          sum = all;
        } catch { break; }
      }
      try { world = applyEdit(now, sum); } catch { break; }
    }
    if (sum) this.dispatch(sum, late, restoring);
    this.refresh();
  }
  private dispatch(edit: Edit, late: number, restoring?: Deletion) {
    const s = this.live!;
    if (current(s) >= 128) return this.show("Save and start another session after 128 edits.");
    const fits = (e: Edit) => new TextEncoder().encode(JSON.stringify(e)).length <= editBytes, words = this.said(edit);
    if (!fits(edit)) return this.show(tooLong(edit));
    const needs = this.tooNew(words);
    if (needs) return this.keep(edit, needs);
    if (!fits(words)) return this.show(soloEffect);
    const req = Math.max(s.sent, current(s)) + 1;
    s.sent = req;
    s.pending = { session: s.session, token: s.token, base: current(s), root: this.f.root!, request: req, edit: words };
    s.made = { from: this.f.recipe(), late, restoring };
    if (this.hosting) {
      this.queue.set(s.host, s.pending);
      void this.drain();
    } else this.send();
  }
  private async drain() {
    const s = this.live;
    if (!s || this.working || !s.joined) return;
    const host = this.hosting;
    const first = this.queue.entries().next().value;
    const received = this.inbox.get(current(s) + 1);
    if (host ? !first : !received) return;
    if (!this.f.ready) return this.soon();
    this.working = true;
    let waits = 0;
    const who = host ? first![0] : received!.by;
    const p = host ? first![1] : undefined;
    const seat = s.seats.find((x) => x.key === who);
    const valid = () =>
      s === this.live &&
      (!host || who === s.host || (!!seat && s.seats.includes(seat) && this.member(who) === true));
    try {
      if (host) {
        this.queue.delete(who);
        if (
          who !== s.host &&
          (!seat || seat.token !== p!.token || s.records.some((r) => r.by === who && r.request >= p!.request))
        )
          return;
        if (p!.base > current(s) || p!.root !== (p!.base ? s.records[p!.base - 1]?.root : s.start))
          throw Error("Stale revision.");
        if (s.records.length >= 128) throw Error("Save and start another session after 128 edits.");
      } else this.inbox.delete(received!.seq);
      let edit = p?.edit ?? received!.edit;
      if ("remove" in edit && (host || !s.offset) && undoStroke(s.records, who) !== edit.remove)
        throw Error("Only your independent strokes can be undone.");
      if (JSON.stringify(edit).length > editBytes) throw Error("Edit too large.");
      try { await readShelved(edit); } catch (e) {
        if (host || ++this.unread > 5) throw e;
        // The change is in the level already, and only this page hasn't got the piece yet: it is asked for again.
        this.inbox.set(received!.seq, received!);
        waits = 700;
        return;
      }
      this.unread = 0;
      if (!valid()) return;
      const was = this.f.recipe();
      // Made while somebody else's came in: the same change in the world as it is now.
      if (p && p.base < current(s)) {
        const now = onto(edit, s.worlds[p.base]!, was);
        if (typeof now === "string") throw new Refused(now);
        // Put together anew it names pieces of the shelf again, also for a page that hasn't got them.
        edit = this.said(now);
      }
      const result = applyEdit(was, edit);
      const late = p && this.tooNew(edit);
      if (late) throw Error(needReload(this.late(late)));
      const root = await stateRoot(result);
      if (!host && received!.root !== root) throw Error("Different result.");
      if (!valid()) return;
      const accepted: RecordOfEdit = {
        seq: current(s) + 1,
        by: who,
        request: p?.request ?? received!.request,
        root,
        edit: "stroke" in edit ? { stroke: result.edits.at(-1)! } : edit,
      };
      // One that no line can carry would leave the others waiting for good.
      if (host && !valueJson({ session: s.session, token: s.token, op: accepted })) throw Error("Edit too large.");
      this.ownGoesIn = who === s.room.self.pubkey;
      if (!(await this.f.accept(result, valid, who === s.room.self.pubkey))) {
        if (!valid()) return;
        // They began to draw in that very moment, or there is no room just now: nothing has changed, and it goes in a little later.
        const drawing = !this.f.ready;
        this.tries = drawing ? this.tries : this.tries + 1;
        if (!drawing && this.tries > 4) throw Error("Could not apply this edit.");
        if (host) this.queue = new Map([[who, p!], ...this.queue]);
        else this.inbox.set(received!.seq, received!);
        waits = drawing ? 40 : 700;
        return;
      }
      this.tries = 0;
      if (!valid()) return;
      s.records.push(accepted);
      if (host) s.worlds.push(was);
      if (who === s.room.self.pubkey && s.pending?.request === accepted.request) {
        if (s.made?.restoring && s.history.at(-1) === s.made.restoring) s.history.pop();
        else if ("stroke" in accepted.edit) s.history.push(accepted.edit.stroke.id);
        else if ("remove" in edit) s.history = s.history.filter(h => h !== edit.remove);
        else if (restorable(edit, was)) s.history.push({ before: was.studio ?? studio(), after: result, request: accepted.request });
        s.pending = s.made = undefined;
      }
      // A hidden phone can die before pagehide. Its saved tail must
      // start at the new root, without the stroke that just arrived.
      if (this.stored) this.remember();
      this.status = "Revision " + current(s) + " · " + (who === s.room.self.pubkey ? "You" : this.name(who));
    } catch (e) {
      if (!valid()) return;
      this.tries = 0;
      if (!host) return this.stop("Update rejected. Reopen the host’s save.");
      const why = e instanceof Refused ? e.why : undefined;
      if (seat) {
        seat.rejected = p!.request;
        seat.why = whys.indexOf(why ?? "other");
      } else {
        s.pending = s.made = undefined;
        this.show(why ? whyWords[why] : (e as Error).message);
      }
    } finally {
      this.working = this.ownGoesIn = false;
      if (this.live === s) {
        this.send();
        this.flush();
        this.refresh();
        if (waits) this.soon(waits); else void this.drain();
      }
    }
  }
}
