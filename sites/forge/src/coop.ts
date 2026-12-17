import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { applyEdit, compatible, undoStroke, type Edit, type RecordOfEdit } from "./collaboration.js";
import { stateRoot } from "./voxel/recipe.js";

const offer = "forge:host",
  request = "forge:join",
  proposal = "forge:edit";
const hex = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const epoch = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
const count = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
const nonce = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
type Ask = { host: string; session: string; token: string; start: string; seen: number };
type Proposal = { session: string; token: string; base: number; root: string; request: number; edit: Edit };
type Seat = { key: string; token: string; from: number; ack: number; rejected: number };
type Board = { session: string; start: string; head: string; revision: number; seats: Seat[] };
type Room = NonNullable<ReturnType<WorldKit["jukeboxChannel"]>>;
type Live = {
  room: Room;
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
};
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
const offerKey = (i: number) => "forge:op-" + i;

// Latest-value transport, no assumption of reliable or ordered delivery. The host keeps the
// accepted log and repeats the first missing record for each participant until acknowledged.
export class Coop {
  private live?: Live;
  private boards = new Map<string, Board>();
  private asks = new Map<string, Ask>();
  private queue = new Map<string, Proposal>();
  private inbox = new Map<string, RecordOfEdit>();
  private working = false;
  private pulse = 0;
  private status = "Open the same revision and enter Overview.";
  private room: Room | null = null;
  constructor(
    private readonly kit: WorldKit,
    private readonly f: Forge,
  ) {
    const c = kit.controls;
    this.room = kit.jukeboxChannel();
    kit.heard(offer, (who, value) => {
      const b = value as Board;
      if (!validBoard(b)) {
        if (this.boards.delete(who)) c.add();
        if (this.live?.host === who) this.stop("Host left. Kept your last verified revision.");
        return;
      }
      const s = this.live;
      const fresh = !this.boards.has(who);
      this.boards.set(who, b);
      if (s && who === s.host) {
        if (s.session !== b.session || s.start !== b.start) return this.stop("The host started a new session.");
        s.last = Date.now();
        const seat = b.seats.find((p) => p.key === s.room.me() && p.token === s.token);
        if (!seat) {
          if (s.joined) this.stop("Editing access ended. Kept your copy.");
          return;
        }
        if (!s.joined) {
          s.offset = seat.from;
          s.joined = true;
          this.show("Joined · Changes are visible to this room.");
          this.send();
        }
        if (s.pending && seat.rejected === s.pending.request) {
          s.pending = undefined;
          this.kit.say(proposal, null);
          this.show("Edit refused or overlapped another edit. Try again.");
        }
        if (current(s) === b.revision && b.head !== f.root && !this.working)
          return this.stop("Revision mismatch. Reopen the host’s save.");
        void this.drain();
      } else if (!s && fresh) c.add();
    });
    kit.heard(request, (who, value) => {
      const s = this.live,
        a = value as Ask;
      if (!s || !this.hosting || s.room !== this.kit.jukeboxChannel()) return;
      const p = s.seats.find((p) => p.key === who);
      if (!a || a.host !== s.host || a.session !== s.session || !epoch(a.token) || !hex(a.start) || !count(a.seen)) {
        this.asks.delete(who);
        this.queue.delete(who);
        if (p) this.drop(who);
        return;
      }
      if (p && p.token !== a.token) this.drop(who);
      if (p && p.token === a.token) {
        if (a.seen >= p.from && a.seen <= current(s) && a.seen > p.ack) {
          p.ack = a.seen;
          this.send();
        }
      } else if (!this.asks.has(who) || this.asks.get(who)?.token !== a.token) {
        this.asks.set(who, a);
        this.show("Co-op request · " + this.name(who));
      }
    });
    kit.heard(proposal, (who, value) => {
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
      kit.heard(offerKey(i), (who, v) => {
        const s = this.live,
          frame = v as { session: string; token: string; op: RecordOfEdit };
        if (
          !s ||
          who !== s.host ||
          !frame ||
          frame.session !== s.session ||
          frame.token !== s.token ||
          !count(frame.op?.seq) ||
          frame.op.seq > 128 ||
          !count(frame.op.request) ||
          !hex(frame.op?.by) ||
          !hex(frame.op?.root)
        )
          return;
        this.inbox.set(who, frame.op);
        void this.drain();
      });
    const section = "forge";
    const addTeam=(...rows:Parameters<typeof c.add>)=>c.add(...f.wrist.rows(...rows.map(row=>({...row,hidden:()=>f.panel!=="team"||!!row.hidden?.()}))));
    addTeam(
      {id:"team-physics",section,label:"Share physics & goals in Explore",hidden:()=>this.active,on:()=>f.mechanics.share,act:()=>{f.mechanics.share=!f.mechanics.share;c.add()}},
      {id:"team-status",section,kind:"line",label:()=>this.status,act(){}},
      {
        id: "team-info",
        section,
        kind: "line",
        label: () => (this.active ? this.summary : "Room sees edits · Save and publish separately"),
        act() {},
      },
      { id: "team-view", section, label: "Enter Overview", hidden: () => f.view.active, act: () => f.toggleView(true) },
      {
        id: "team-host",
        section,
        label: "Host shared editing",
        icon: "room",
        hidden: () => this.active || !f.view.active,
        act: () => this.start(),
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
      const offered = () => this.offers()[i],
        waiting = () => this.waiting()[i],
        peer = () => this.live?.seats[i];
      addTeam(
        {
          id: "team-join-" + i,
          section,
          label: () => "Ask to join " + this.name(offered()),
          hidden: () => this.active || !f.view.active || !offered(),
          act: () => {
            const h = offered();
            if (h) this.start(h);
          },
        },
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
  }
  get active() {
    return !!this.live;
  }
  get hosting() {
    return !!this.live && this.live.host === this.live.room.me();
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
  get blocked() {
    const s = this.live;
    return (
      !!s && (!s.joined || !!s.pending || this.working || (!this.hosting && this.boards.get(s.host)?.revision !== current(s)))
    );
  }
  get removable() {
    const s = this.live;
    return s && !this.blocked ? undoStroke(s.records, s.room.me()) : undefined;
  }
  private name(key?: string) {
    return key
      ? (this.room
          ?.members()
          .find((m) => m.pubkey === key)
          ?.name.slice(0, 20) ?? "Visitor") +
          " · " +
          key.slice(0, 6)
      : "";
  }
  private offers() {
    return [...this.boards.keys()].filter((k) => this.member(k)).slice(0, 3);
  }
  private waiting() {
    return [...this.asks.keys()].filter((k) => this.member(k)).slice(0, 3);
  }
  private member(key: string) {
    return this.room?.members().some((m) => m.pubkey === key);
  }
  private show(text: string) {
    this.status = text;
    this.kit.controls.say(text);
    this.refresh();
  }
  private refresh() {
    this.f.note();
    this.kit.controls.add();
  }
  private start(host?: string) {
    const room = this.kit.jukeboxChannel(),
      root = this.f.root;
    if (!room || room !== this.room) return this.show("Join a BitPortal room first.");
    if (this.live || this.f.stream || !root || !this.f.ready || !this.f.view.active)
      return this.show("Enter Overview and finish your current edit.");
    const b = host ? this.boards.get(host) : undefined;
    if (host && (!b || !this.member(host) || ![b.start, b.head].includes(root)))
      return this.show("Open the host’s starting or current revision first.");
    this.live = {
      room,
      host: host ?? room.me(),
      session: b?.session ?? nonce(),
      start: b?.start ?? root,
      records: [],
      seats: [],
      token: nonce(),
      entry: root,
      offset: 0,
      last: Date.now(),
      joined: !host,
      sent: 0,
    };
    this.f.setMode("off");
    this.show(host ? "Request sent. Edits will be visible to the room." : "Hosting · Approve editors in Co-op.");
    this.send();
  }
  private allow(who: string) {
    const s = this.live,
      a = this.asks.get(who);
    if (!s || !this.hosting || !a || !this.member(who) || s.seats.length >= 3) return;
    const from = a.start === s.start ? 0 : s.records.find((r) => r.root === a.start)?.seq;
    if (from === undefined) return this.show("Different world revision. Reopen the same save.");
    this.asks.delete(who);
    s.seats.push({ key: who, token: a.token, from, ack: from, rejected: 0 });
    this.send();
    this.show("Approved " + this.name(who));
  }
  private drop(key: string) {
    const s = this.live;
    if (!s || !this.hosting) return;
    s.seats = s.seats.filter((p) => p.key !== key);
    this.queue.delete(key);
    this.asks.delete(key);
    this.send();
    this.refresh();
  }
  private stop(message: string) {
    const s = this.live;
    if (!s) return;
    if (this.kit.jukeboxChannel() === s.room) {
      for (const name of this.hosting ? [offer, ...[0, 1, 2].map(offerKey)] : [proposal, request]) this.kit.say(name, null);
    }
    this.live = undefined;
    this.queue.clear();
    this.asks.clear();
    this.inbox.clear();
    this.f.cancel();
    this.show(message);
  }
  private send() {
    const s = this.live;
    if (!s || this.kit.jukeboxChannel() !== s.room) return;
    const say = (name: string, data: object) => this.kit.say(name, { ...data, pulse: ++this.pulse }, { roomOnly: true });
    if (this.hosting) {
      say(offer, { session: s.session, start: s.start, head: this.f.root, revision: current(s), seats: s.seats });
      for (let i = 0; i < 3; i++) {
        const seat = s.seats[i],
          op = seat && s.records[seat.ack];
        if (op) say(offerKey(i), { session: s.session, token: seat.token, op });
        else this.kit.say(offerKey(i), null);
      }
    } else {
      say(request, {
        host: s.host,
        session: s.session,
        token: s.token,
        start: s.entry,
        seen: current(s),
      });
      if (s.pending) say(proposal, s.pending);
    }
  }
  private tick() {
    const r = this.kit.jukeboxChannel();
    if (r !== this.room) {
      this.stop("Room changed. Kept your own copy.");
      this.room = r;
      this.boards.clear();
      this.refresh();
    }
    const s = this.live;
    if (!s) return;
    if (!this.hosting && (!this.member(s.host) || Date.now() - s.last > 18000))
      return this.stop("Host unavailable. Kept your verified copy.");
    if (this.hosting) for (const p of [...s.seats]) if (!this.member(p.key)) this.drop(p.key);
    this.send();
    void this.drain();
  }
  propose(edit: Edit) {
    const s = this.live;
    if (!s || this.blocked) return this.show("Wait for the host to confirm the current edit.");
    if (current(s) >= 128) return this.show("Save and start another session after 128 edits.");
    if (new TextEncoder().encode(JSON.stringify(edit)).length > 3200) return this.show("Try a shorter edit in co-op.");
    const req = Math.max(s.sent, current(s)) + 1;
    const p = { session: s.session, token: s.token, base: current(s), root: this.f.root!, request: req, edit };
    s.sent = req;
    s.pending = p;
    if (this.hosting) {
      this.queue.set(s.host, p);
      void this.drain();
    } else this.send();
    this.refresh();
  }
  private async drain() {
    const s = this.live;
    if (!s || this.working || !s.joined || !this.f.ready || this.kit.jukeboxChannel() !== s.room) return;
    const host = this.hosting;
    const first = this.queue.entries().next().value;
    const received = this.inbox.get(s.host);
    if (host ? !first : received?.seq !== current(s) + 1) return;
    this.working = true;
    const who = host ? first![0] : received!.by;
    const p = host ? first![1] : undefined;
    const seat = s.seats.find((x) => x.key === who);
    const valid = () =>
      s === this.live &&
      s.room === this.kit.jukeboxChannel() &&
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
      } else this.inbox.clear();
      const edit = p?.edit ?? received!.edit;
      if ("remove" in edit && (host || !s.offset) && undoStroke(s.records, who) !== edit.remove)
        throw Error("Only your independent strokes can be undone.");
      if (JSON.stringify(edit).length > 3200) throw Error("Edit too large.");
      const result = applyEdit(this.f.recipe(), edit);
      if (p && !compatible(edit, s.records.slice(p.base))) throw Error("Overlapping edits. Try again.");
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
      if (!(await this.f.accept(result, valid))) throw Error("Could not apply this edit.");
      if (!valid()) return;
      s.records.push(accepted);
      if (who === s.room.me() && s.pending?.request === accepted.request) {
        s.pending = undefined;
        if (!host) this.kit.say(proposal, null);
      }
      this.status = "Revision " + current(s) + " · " + (who === s.room.me() ? "You" : this.name(who));
    } catch (e) {
      if (!valid()) return;
      if (!host) return this.stop("Update rejected. Reopen the host’s save.");
      if (seat) seat.rejected = p!.request;
      else {
        s.pending = undefined;
        this.show((e as Error).message);
      }
    } finally {
      this.working = false;
      if (this.live === s) {
        this.send();
        this.refresh();
        if (host && this.queue.size) void this.drain();
      }
    }
  }
}
