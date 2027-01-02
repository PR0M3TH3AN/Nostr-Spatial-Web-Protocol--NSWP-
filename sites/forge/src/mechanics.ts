import { couldBeTall, physicsHeights, physicsLimitMm } from "./physics-bounds.js";
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Workshop } from "./fx.js";
import type { Blockout } from "./blockout.js";
import type { Dynamics } from "./dynamics.js";
import { breakableGlass } from "./plate-options.js";

import type { Circuits } from "./circuits.js";
import { validPlay, type PlayState, type WorldPlay } from "./world-play.js";

const topic = "forge:physics";
type Frame = number[][];
type Packet = {
  joined?: number;
  play?: PlayState;
  spin?: Frame;
  pose?: ReturnType<Workshop["machinePose"]>;
  bits?: number;
  heldButtons?: number;
  change?: number;
  // Advisory only. A simulator must explicitly approve a reviewed set.
  goalOffer?: number;
  recipient?: string;
  root: string;
  seq: number;
  epoch: string;
  host: string;
  frames: Frame[];
  boards?: Frame[];
  push: Frame;
  grip?: number[];
  locks?: [number, string][];
};
type Peer = { packet: Packet; last: number; target?: T.Vector3 };
export function validPacket(v: any, count: number, halfExtent?: number): v is Packet {
  const limit = physicsLimitMm(halfExtent), wide = couldBeTall(halfExtent), [low, high] = physicsHeights(wide);
  const int = (x: number, n: number) => Number.isSafeInteger(x) && Math.abs(x) <= n;
  return (
    !!v &&
    (v.play === undefined || validPlay(v.play)) &&
    (v.joined === undefined || (int(v.joined, 1e10) && v.joined >= 0)) &&
    (v.heldButtons === undefined || (int(v.heldButtons, 65535) && v.heldButtons >= 0)) &&
    (v.bits === undefined || (int(v.bits, 65535) && v.bits >= 0)) &&
    (v.goalOffer === undefined || (int(v.goalOffer, 65535) && v.goalOffer > 0 && v.recipient !== undefined)) &&
    (v.change === undefined || (int(v.change, 65535) && v.change >= 0 && v.bits !== undefined)) &&
    (v.recipient === undefined || (typeof v.recipient === "string" && /^[a-f0-9]{24}$/.test(v.recipient))) &&
    (v.spin === undefined ||
      (Array.isArray(v.spin) &&
        v.spin.length === count &&
        v.spin.every((a: number[]) => Array.isArray(a) && a.length === 3 && a.every((x) => int(x, 100000))))) &&
    (v.pose === undefined ||
      (v.pose &&
        int(v.pose.ash, 16777215) &&
        v.pose.ash >= 0 &&
        (v.pose.studio === undefined ||
          (Array.isArray(v.pose.studio) &&
            v.pose.studio.length <= 64 &&
            v.pose.studio.every((t: number) => int(t, 90000) && t >= 0))) &&
        Array.isArray(v.pose.times) &&
        v.pose.times.length <= 24 &&
        v.pose.times.every((x: number) => int(x, 90000) && x >= 0) &&
        Array.isArray(v.pose.reels) &&
        v.pose.reels.length <= 24 &&
        v.pose.reels.every((x: number) => int(x, 16000) && x >= 0))) &&
    typeof v.epoch === "string" &&
    /^[a-f0-9]{24}$/.test(v.epoch) &&
    typeof v.root === "string" &&
    typeof v.host === "string" &&
    int(v.seq, 1e9) &&
    v.seq > 0 &&
    Array.isArray(v.frames) &&
    v.frames.length <= 4 &&
    v.frames.every(
      (f: Frame) =>
        Array.isArray(f) &&
        f.length === count &&
        f.every(
          (a) =>
            Array.isArray(a) &&
            (!a.length ||
              ((a.length === 10 || (a.length === 11 && a[10] >= 0 && a[10] <= 60000)) &&
                a.every((x, i) => int(x, i === 0 || i === 2 ? limit : i === 1 && wide ? high : 100000)) &&
                Math.abs(Math.hypot(...a.slice(3, 7)) - 1000) < 3)),
        ),
    ) &&
    (v.boards === undefined ||
      (Array.isArray(v.boards) &&
        v.boards.length === v.frames.length &&
        v.boards.every(
          (rows: Frame, i: number) =>
            Array.isArray(rows) &&
            rows.length <= 8 &&
            rows.every(
              (r, j) =>
                Array.isArray(r) &&
                r.length === 15 &&
                r.every((n, i) => int(n, i === 2 || i === 4 ? limit : i === 3 && wide ? high : 100000)) &&
                r[0] >= 0 &&
                r[0] < count * 4 &&
                v.frames[i][r[0] >> 2].length === 0 &&
                rows.findIndex((a) => a[0] === r[0]) === j &&
                Math.abs(r[1]) > 0 &&
                Math.abs(r[1]) <= 720 &&
                r[3] >= low &&
                r[3] <= high &&
                Math.abs(Math.hypot(...r.slice(5, 9)) - 1000) < 3,
            ),
        ))) &&
    (v.grip === undefined ||
      (Array.isArray(v.grip) &&
        v.grip.length === 4 &&
        v.grip[0] >= 0 &&
        v.grip[0] < 24 &&
        v.grip.every((v: number, i: number) => int(v, i === 1 || i === 3 ? limit + 4000 : wide ? high + 4000 : 40000)))) &&
    (v.locks === undefined ||
      (Array.isArray(v.locks) &&
        v.locks.length <= count &&
        v.locks.every(
          (v: unknown) =>
            Array.isArray(v) &&
            v.length === 2 &&
            int(v[0], 23) &&
            v[0] >= 0 &&
            typeof v[1] === "string" &&
            /^[a-f0-9]{24}$/.test(v[1]),
        ))) &&
    Array.isArray(v.push) &&
    v.push.length <= 5 &&
    v.push.every(
      (a: number[]) =>
        Array.isArray(a) &&
        a.length === 4 &&
        a.every((x) => int(x, 900)) &&
        a[0] >= 0 &&
        a[0] < 24 &&
        Math.hypot(...a.slice(1)) <= 900,
    )
  );
}
// Room values arrive at most once a second. Send a short strip of motion,
// never an executable event or Director signal. Only the elected peer steps.
export class PhysicsRoom {
  // Once a remote command could have started an animation, its later keys
  // are not local consent to travel, even if the last peer has since left.
  sharedPlayback = false;
  private joined = 0;
  private mask = 0;
  private readonly outputs: number;
  private offered = 0;
  private until = 0;
  private generation = 0;
  private simulatorEpoch = "";
  // Invalidate reviews (including pending account reads) on room or host changes.
  get run() { return this.epoch + "/" + this.generation; }
  get completedGoals() { return this.levels() & this.outputs; }
  get offering() { return this.time < this.until ? this.offered & ~this.completedGoals : 0; }
  private resetReview() {
    this.generation++;
    this.offered = this.until = 0;
  }
  offer(bits: number) {
    if (!this.following || !this.room || !this.simulatorEpoch ||
        this.peers.get(this.host)?.packet.epoch !== this.simulatorEpoch ||
        !this.validGoals(bits)) return false;
    this.offered = bits;
    this.until = this.time + 30;
    return true;
  }
  cancelOffer() { this.offered = this.until = 0; }
  private validGoals(bits: number) {
    return Number.isInteger(bits) && bits > 0 && bits <= 0xffff && !(bits & ~this.outputs);
  }
  // Show the first outstanding offer, without exporting any identity or save data.
  get suggestedGoals() {
    if (this.following || !this.outputs) return 0;
    for (const { packet } of this.peers.values()) {
      const bits = packet.goalOffer;
      if (bits && packet.host === this.me && packet.recipient === this.epoch && this.validGoals(bits)) {
        const added = bits & ~this.completedGoals;
        if (added) return added;
      }
    }
    return 0;
  }
  restoreGoals(bits: number, fromPeer: boolean) {
    if (this.following || !this.validGoals(bits) || !this.signals ||
        (fromPeer && this.suggestedGoals !== bits)) return false;
    // Keep existing completions, even if the saved run is older. No replay of
    // switch listeners, and no implicit travel via a later animation key.
    this.sharedPlayback = true;
    this.signals.reconcile(bits, bits);
    return true;
  }
  private dirty = 0;
  private awaiting = 0;
  private sentAt = 0;
  private latest?: Packet;
  private incoming?: Packet;
  private stop?: () => void;
  get following() {
    return this.host !== this.me;
  }
  get status() {
    return this.room && this.peers.size ? { peers: this.peers.size, simulating: !this.following } : undefined;
  }
  private levels() {
    return (this.signals?.levels ?? 0) & this.mask;
  }
  private adopt(packet: Packet, eye: T.Vector3) {
    if (packet.play) this.play?.adopt(packet.play);
    if (packet.bits === undefined) return;
    if (this.time - this.sentAt > 2.5) this.awaiting = 0;
    this.awaiting &= packet.bits ^ this.levels();
    const held = this.awaiting | this.dirty;
    this.signals?.reconcile(packet.bits, this.mask & ~held);
    if (!held && packet.pose) this.fx?.restorePose(packet.pose, eye);
  }
  private owners = new Map<number, string>();
  private target = new T.Vector3();
  held?: number;
  toggle(id: number) {
    if (!this.count) return;
    this.held = this.held === undefined ? id : undefined;
  }
  aim(eye: T.Vector3, target: T.Vector3) {
    if (this.held === undefined) return;
    if (eye.distanceToSquared(target) > 6.25) this.held = undefined;
    else this.target.copy(target);
  }
  private holders(local: boolean) {
    // Keep the first successful grab until release, disconnect or timeout.
    for (const [id, owner] of this.owners) {
      const p = this.peers.get(owner);
      if (
        !local ||
        (owner === this.me
          ? this.held !== id
          : !p ||
            this.time - p.last > 2.4 ||
            p.packet.grip?.[0] !== id ||
            p.packet.host !== this.me ||
            (p.packet.recipient && p.packet.recipient !== this.epoch))
      ) {
        this.owners.delete(id);
        this.sim?.release(id);
      }
    }
    if (!local) {
      const locks = this.peers.get(this.host)?.packet.locks;
      if (locks?.some(([i, k]) => i === this.held && k !== this.epoch)) this.held = undefined;
      return;
    }
    if (this.held !== undefined) {
      const id = this.held,
        owner = this.owners.get(id);
      if ((owner !== undefined && owner !== this.me) || !this.sim?.carry(id, this.target)) this.held = undefined;
      else this.owners.set(id, this.me);
    }
    for (const [who, p] of this.peers) {
      const g = p.packet.grip;
      if (
        !g ||
        this.time - p.last > 2.4 ||
        p.packet.host !== this.me ||
        (p.packet.recipient && p.packet.recipient !== this.epoch)
      )
        continue;
      const id = g[0],
        owner = this.owners.get(id);
      if (owner !== undefined && owner !== who) continue;
      if (p.target && this.sim?.carry(id, p.target)) this.owners.set(id, who);
      else this.owners.delete(id);
    }
  }
  private peers = new Map<string, Peer>();
  private pending: Frame = [];
  private frames: { pose: Frame; boards: Frame }[] = [];
  private buffer: { pose: Frame; boards: Frame }[] = [];
  private samplePose() {
    if (!this.sim) return;
    this.frames.push({ pose: this.sim.capture(), boards: this.sim.fragments?.capture() ?? [] });
    if (this.frames.length > 4) this.frames.shift();
  }
  get boardCount() {
    return this.sim?.fragments?.count ?? 0;
  }
  private epoch = crypto.randomUUID().replaceAll("-", "").slice(0, 24);
  private seq = 0;
  private sample = 0;
  private flush = 0;
  private time = 0;
  private host = "";
  private me = "";
  private resume(eye: T.Vector3, active: (ch: number) => boolean) {
    if (!this.latest) return;
    const last = this.latest.frames.at(-1);
    if (last) {
      this.sim?.restore(last, 1, this.latest.spin);
      this.sim?.fragments?.restore(this.latest.boards?.at(-1) ?? [], 1);
    }
    this.adopt(this.latest, eye);
    this.sim?.resume?.(active);
  }
  private room?: ReturnType<WorldKit["jukeboxChannel"]>;
  constructor(
    private kit: WorldKit,
    private root: string,
    private count: number,
    private sim?: Dynamics,
    private fx?: Workshop,
    private signals?: Circuits,
    readonly play?: WorldPlay,
  ) {
    const tracks = fx?.models?.tracks.flatMap((m) => (m ? [{ ...m.site, onHit: undefined }] : [])) ?? [];
    for (const s of [...(fx?.list ?? []), ...tracks]) {
      const include = (ch?: number) => {
        if (ch) this.mask |= 1 << (ch - 1);
      };
      include(s.channel);
      include(s.unlock);
      include(s.onHit);
      include(s.track?.signal);
      s.track?.keys?.forEach((k) => include(k.signal));
    }
    for (const c of play?.cues ?? []) if (c.channel) this.mask |= 1 << (c.channel - 1);
    this.outputs = signals?.rules?.roomOutputs ?? 0;
    this.mask |= this.outputs | (signals?.rules?.roomInputs ?? 0);
    this.stop = signals?.onSwitch((channel, source) => {
      if (this.following && source !== "timeline") this.dirty |= (1 << (channel - 1)) & this.mask & ~this.outputs;
    });
    // Also a button that is only held for a moment, between two packets.
    const deaf = play && signals?.onSignal((s) => { if (s.on && s.source !== "timeline") play.switched(s.channel); });
    if (deaf) {
      const stop = this.stop;
      this.stop = () => { stop?.(); deaf(); };
    }
  }
  /** The ground under it changed within these rectangles, and it goes on. */
  ground(boxes: readonly (readonly number[])[]) { this.sim?.ground(boxes); }
  receive(who: string, data: unknown) {
    if (!this.room || who === this.me || this.kit.jukeboxChannel() !== this.room) return;
    if (data === null) {
      this.peers.delete(who);
      this.play?.gone(who);
      return;
    }
    if (!validPacket(data, this.count, this.sim?.halfExtent) || data.root !== this.root || !this.room.members().some((x) => x.pubkey === who))
      return;
    const old = this.peers.get(who);
    if (old && ((old.packet.epoch === data.epoch && data.seq <= old.packet.seq) || this.time - old.last < 0.3)) return;
    this.sharedPlayback = true;
    this.peers.set(who, {
      packet: data,
      last: this.time,
      target: data.grip ? new T.Vector3().fromArray(data.grip, 1).multiplyScalar(0.001) : undefined,
    });
    if (data.host !== this.host || (data.recipient && data.recipient !== this.epoch)) return;
    if (this.host === this.me) {
      if (data.recipient === this.epoch && data.change && data.bits !== undefined)
        this.signals?.reconcile(data.bits, data.change & this.mask & ~this.outputs);
      if (data.recipient === this.epoch && data.play) this.play?.request(who, data.play);
      for (const [i, x, y, z] of data.push) this.sim?.impulse(i, new T.Vector3(x / 100, y / 100, z / 100));
    } else if (who === this.host) this.enqueue(data);
  }
  private enqueue(packet: Packet) {
    this.incoming = this.latest = packet;
    for (const [i, pose] of packet.frames.entries()) this.buffer.push({ pose, boards: packet.boards?.[i] ?? [] });
    this.buffer = this.buffer.slice(-5);
  }
  private push = (id: number, d: T.Vector3) => {
    if (!this.host || this.host === this.me) this.sim?.impulse(id, d);
    else if (this.pending.length < 5) this.pending.push([id, ...d.toArray().map((v) => Math.round(v * 100))]);
  };
  shot(id: number, d: T.Vector3) {
    if (this.count) this.push(id, d);
  }
  dispose() {
    if (this.room && this.room === this.kit.jukeboxChannel()) this.kit.say(topic, null);
    this.signals?.remoteHolds(0);
    this.stop?.();
    this.sim?.dispose();
  }
  tick(dt: number, eye: T.Vector3, active: (ch: number) => boolean, share: boolean) {
    this.time += dt;
    const room = share ? this.kit.jukeboxChannel() : undefined;
    if (this.room !== room) {
      if (this.following) this.resume(eye, active);
      if (this.room && this.room === this.kit.jukeboxChannel()) this.kit.say(topic, null);
      for (const id of this.owners.keys()) this.sim?.release(id);
      this.owners.clear();
      this.held = undefined;
      this.resetReview();
      this.simulatorEpoch = "";
      this.room = room;
      this.me = room?.me() ?? "";
      this.joined = room?.since ? Math.floor(Date.now() / 1000) : 0;
      this.dirty = this.awaiting = 0;
      this.incoming = this.latest = undefined;
      this.peers.clear();
      this.frames = [];
      this.pending = [];
      this.buffer = [];
      this.host = this.me;
      this.flush = 1;
      this.play?.meet(room?.members().length ? 1.5 : 0);
    }
    if (room) {
      for (const [k, p] of this.peers) if (this.time - p.last > 4) this.peers.delete(k);
      let leader = this.me;
      // Prefer the existing simulation to a new arrival with a lower room key.
      let firstSeen = this.joined;
      for (const [k, p] of this.peers) {
        const since = p.packet.joined ?? 0;
        if (since < firstSeen || (since === firstSeen && k < leader)) {
          leader = k;
          firstSeen = since;
        }
      }
      const remoteEpoch = this.peers.get(leader)?.packet.epoch ?? "";
      if (leader !== this.host || remoteEpoch !== this.simulatorEpoch) {
        this.resetReview();
        this.simulatorEpoch = remoteEpoch;
        if (leader === this.me) this.resume(eye, active);
        this.incoming = this.latest = undefined;
        this.dirty = this.awaiting = 0;
        this.host = leader;
        this.frames = [];
        this.pending = [];
        this.buffer = [];
        const first = this.peers.get(leader)?.packet;
        if (first?.host === leader) this.enqueue(first);
      }
    }
    const local = this.host === this.me;
    if (this.offered && this.time >= this.until) this.cancelOffer();
    if (this.incoming) {
      this.adopt(this.incoming, eye);
      this.incoming = undefined;
    }
    if (this.offered && !(this.offered & ~this.completedGoals)) this.cancelOffer();
    if (local) this.signals?.rules?.updateRoom();
    if (this.signals?.holdMask) {
      let held = 0;
      if (room) for (const p of this.peers.values()) held |= p.packet.heldButtons ?? 0;
      this.signals.remoteHolds(held & this.mask & ~this.outputs);
    }
    this.play?.role(!local);
    this.play?.step(dt, eye);
    this.holders(local);
    this.sim?.walk(dt, eye, this.push);
    this.sim?.glassAuthority?.(local);
    if (local) this.sim?.advance(dt, active);
    else if (this.buffer.length) {
      const { pose, boards } = this.buffer[0],
        alpha = 1 - Math.exp(-16 * dt);
      this.sim?.restore(pose, alpha);
      this.sim?.fragments?.restore(boards, alpha);
    }
    this.sim?.visuals(dt);
    if (!room) return;
    this.sample += dt;
    this.flush += dt;
    if (this.sample >= 0.25) {
      this.sample %= 0.25;
      if (local && this.sim) {
        this.samplePose();
      } else this.buffer.shift();
    }
    if (this.flush >= 1) {
      this.flush %= 1;
      if (local && this.sim && !this.frames.length) this.samplePose();
      const play = this.play?.snapshot();
      const packet: Packet = {
        joined: this.joined,
        ...(play ? { play } : {}),
        bits: this.levels(),
        ...(this.signals?.localHold ? { heldButtons: this.signals.localHold & this.mask } : {}),
        ...(local
          ? { pose: this.fx?.machinePose(), spin: this.sim?.spin?.() }
          : { recipient: this.peers.get(this.host)?.packet.epoch, change: this.dirty,
              ...(this.offering ? { goalOffer: this.offering } : {}) }),
        root: this.root,
        seq: ++this.seq,
        epoch: this.epoch,
        host: this.host,
        frames: this.frames.map((f) => f.pose),
        ...(this.frames.some((f) => f.boards.length) ? { boards: this.frames.map((f) => f.boards) } : {}),
        push: this.pending,
        ...(local
          ? {
              locks: [...this.owners].map(([id, who]): [number, string] => [
                id,
                who === this.me ? this.epoch : this.peers.get(who)!.packet.epoch,
              ]),
            }
          : this.held !== undefined
            ? { grip: [this.held, ...this.target.toArray().map((v) => Math.round(v * 1000))] }
            : {}),
      };
      // ASCII-only room values. Retain the newest complete pose at high load.
      while (packet.frames.length > 1 && JSON.stringify(packet).length > 4096) {
        packet.frames.shift();
        packet.boards?.shift();
      }
      // Intact crates and ownership take precedence under extreme pose sizes.
      if (packet.boards && JSON.stringify(packet).length > 4096) delete packet.boards;
      if (this.kit.say(topic, packet, { roomOnly: true }) === false) {
        this.flush = 0.85;
        return;
      }
      if (this.dirty) {
        this.awaiting |= this.dirty;
        this.sentAt = this.time;
        this.dirty = 0;
      }
      this.frames = [];
      this.pending = [];
    }
  }
}

export class Mechanics {
  private epoch = 0;
  private room?: PhysicsRoom;
  private glassOnly = false;
  private glassWanted = false;
  private glassEpoch = 0;
  private glassSim?: Dynamics;
  // No crates: start play and signals as usual, independently of this
  // optional local simulation. A late load must not revive an old level.
  private glass(enabled: boolean) {
    if (enabled === this.glassWanted) return;
    this.glassWanted = enabled;
    const epoch = ++this.glassEpoch;
    this.glassSim?.dispose();
    this.glassSim = undefined;
    if (!enabled) return;
    void import("./dynamics.js").then(async ({ ready, Dynamics }) => {
      await ready;
      if (epoch === this.glassEpoch) this.glassSim = new Dynamics(this.fx, this.b);
    }).catch(() => { /* Shards still fall using PlateDebris.tick without Rapier. */ });
  }
  private key: string | null = null;
  get objectives() { return this.room; }
  get status() {
    return this.room?.status;
  }
  get following() {
    return !!this.room?.following;
  }
  get sharedPlayback() {
    return !!this.room?.sharedPlayback;
  }
  get held() {
    return this.room?.held;
  }
  toggle(id: number) {
    if (this.room) this.room.toggle(id);
    else this.kit.controls.say("Waiting for crate physics");
  }
  drop() {
    if (this.room) this.room.held = undefined;
  }
  /** What is placed here and begins by itself or when it is asked to, for one time of playing. */
  placed?: () => WorldPlay | undefined;
  get play() { return this.room?.play; }
  /** Edit may be followed by Play again before the next tick, even while physics loads. */
  endPlay() {
    this.epoch++;
    this.glassOnly = false;
    this.glass(false);
    this.key = null;
    this.room?.dispose();
    this.room = undefined;
  }
  private goal = new T.Vector3();
  aim(eye: T.Vector3, origin: T.Vector3, forward: T.Vector3, vr: boolean) {
    const id = this.held;
    if (id === undefined) return;
    const m = this.fx.fixtures.get(id);
    if (!m?.visible || m.position.distanceToSquared(eye) > 10 || this.b.obstructed(eye, m.position)) return this.drop();
    const goal = this.goal.copy(origin).addScaledVector(forward, vr ? 0.68 : 1.38);
    if (!vr) goal.y -= 0.2;
    if (this.b.obstructed(eye, goal)) return this.drop();
    this.room?.aim(eye, goal);
  }
  ground(boxes: readonly (readonly number[])[]) { this.room?.ground(boxes); this.glassSim?.ground(boxes); }
  get boardCount() {
    return this.room?.boardCount ?? 0;
  }
  get running() {
    return !!this.room;
  }
  constructor(
    private kit: WorldKit,
    private fx: Workshop,
    private b: Blockout,
  ) {
    kit.heard?.(topic, (who, v) => this.room?.receive(who, v));
  }
  impact(id: number, direction: T.Vector3) {
    const power = this.fx.list[id].shot ?? 6;
    if (power) this.room?.shot(id, direction.clone().normalize().multiplyScalar(power));
  }
  tick(
    dt: number,
    eye: T.Vector3,
    root: string | null,
    active: (ch: number) => boolean,
    published: boolean,
    signals?: Circuits,
  ) {
    if (this.key !== root) {
      this.endPlay();
      this.key = root;
      const epoch = this.epoch;
      const count = this.fx.list.filter((x) => x.kind === "Crate").length;
      this.glassOnly = !!root && !count && this.fx.list.some(s => s.kind === "Glass");
      const play = root ? this.placed?.() : undefined;
      if (root && !count && (play || signals?.rules?.roomOutputs || this.fx.models?.tracks.length || this.fx.list.some((s) => s.channel || s.track)))
        this.room = new PhysicsRoom(this.kit, root, 0, undefined, this.fx, signals, play);
      if (root && count)
        void import("./dynamics.js")
          .then(async ({ ready, Dynamics }) => {
            await ready;
            if (epoch === this.epoch)
              this.room = new PhysicsRoom(this.kit, root, count, new Dynamics(this.fx, this.b), this.fx, signals, play);
          })
          .catch((error: unknown) => {
            if (epoch !== this.epoch) return;
            const overBudget = error instanceof Error && error.message.startsWith("Rigid surface budget");
            // A room objective is evaluated by the host, even when its crates
            // can't move. Use the existing zero-body room and its normal election.
            if (overBudget && signals?.rules?.roomOutputs) {
              this.room = new PhysicsRoom(this.kit, root, 0, undefined, this.fx, signals, play);
              this.kit.controls.say("Crates stay in place here. You can still play.");
              return;
            }
            this.kit.controls.say(overBudget ? error.message : "Physics unavailable. Re-enter Explore to retry.");
          });
    }
    if (this.glassOnly) this.glass(breakableGlass());
    this.room?.tick(dt, eye, active, published);
    if (this.glassSim && this.fx.glassDebris?.rigidCount) this.glassSim.advance(dt, active);
  }
}
