import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Workshop } from "./fx.js";
import type { Blockout } from "./blockout.js";
import type { Dynamics } from "./dynamics.js";

const topic = "forge:physics";
type Frame = number[][];
type Packet = {
  root: string;
  seq: number;
  epoch: string;
  host: string;
  frames: Frame[];
  push: Frame;
  grip?: number[];
  locks?: [number, string][];
};
type Peer = { packet: Packet; last: number; target?: T.Vector3 };
export function validPacket(v: any, count: number): v is Packet {
  const int = (x: number, n: number) => Number.isSafeInteger(x) && Math.abs(x) <= n;
  return (
    !!v &&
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
                a.every((x) => int(x, 100000)) &&
                Math.abs(Math.hypot(...a.slice(3, 7)) - 1000) < 3)),
        ),
    ) &&
    (v.grip === undefined ||
      (Array.isArray(v.grip) &&
        v.grip.length === 4 &&
        v.grip[0] >= 0 &&
        v.grip[0] < 24 &&
        v.grip.every((v: number) => int(v, 40000)))) &&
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
  private owners = new Map<number, string>();
  private target = new T.Vector3();
  held?: number;
  toggle(id: number) {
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
          : !p || this.time - p.last > 2.4 || p.packet.grip?.[0] !== id || p.packet.host !== this.me)
      ) {
        this.owners.delete(id);
        this.sim.release(id);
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
      if ((owner !== undefined && owner !== this.me) || !this.sim.carry(id, this.target)) this.held = undefined;
      else this.owners.set(id, this.me);
    }
    for (const [who, p] of this.peers) {
      const g = p.packet.grip;
      if (!g || this.time - p.last > 2.4 || p.packet.host !== this.me) continue;
      const id = g[0],
        owner = this.owners.get(id);
      if (owner !== undefined && owner !== who) continue;
      if (p.target && this.sim.carry(id, p.target)) this.owners.set(id, who);
      else this.owners.delete(id);
    }
  }
  private peers = new Map<string, Peer>();
  private pending: Frame = [];
  private frames: Frame[] = [];
  private buffer: Frame[] = [];
  private epoch = crypto.randomUUID().replaceAll("-", "").slice(0, 24);
  private seq = 0;
  private sample = 0;
  private flush = 0;
  private time = 0;
  private host = "";
  private me = "";
  private room?: ReturnType<WorldKit["jukeboxChannel"]>;
  constructor(
    private kit: WorldKit,
    private root: string,
    private count: number,
    private sim: Dynamics,
  ) {}
  receive(who: string, data: unknown) {
    if (!this.room || who === this.me || this.kit.jukeboxChannel() !== this.room) return;
    if (data === null) {
      this.peers.delete(who);
      return;
    }
    if (!validPacket(data, this.count) || data.root !== this.root || !this.room.members().some((x) => x.pubkey === who))
      return;
    const old = this.peers.get(who);
    if (old && ((old.packet.epoch === data.epoch && data.seq <= old.packet.seq) || this.time - old.last < 0.3)) return;
    this.peers.set(who, {
      packet: data,
      last: this.time,
      target: data.grip ? new T.Vector3().fromArray(data.grip, 1).multiplyScalar(0.001) : undefined,
    });
    if (data.host !== this.host) return;
    if (this.host === this.me) {
      for (const [i, x, y, z] of data.push) this.sim.impulse(i, new T.Vector3(x / 100, y / 100, z / 100));
    } else if (who === this.host) this.enqueue(data.frames);
  }
  private enqueue(frames: Frame[]) {
    this.buffer.push(...frames);
    this.buffer = this.buffer.slice(-5);
  }
  private push = (id: number, d: T.Vector3) => {
    if (!this.host || this.host === this.me) this.sim.impulse(id, d);
    else if (this.pending.length < 5) this.pending.push([id, ...d.toArray().map((v) => Math.round(v * 100))]);
  };
  shot(id: number, d: T.Vector3) {
    this.push(id, d);
  }
  dispose() {
    if (this.room && this.room === this.kit.jukeboxChannel()) this.kit.say(topic, null);
    this.sim.dispose();
  }
  tick(dt: number, eye: T.Vector3, active: (ch: number) => boolean, share: boolean) {
    this.time += dt;
    const room = share ? this.kit.jukeboxChannel() : undefined;
    if (this.room !== room) {
      if (this.room && this.room === this.kit.jukeboxChannel()) this.kit.say(topic, null);
      for (const id of this.owners.keys()) this.sim.release(id);
      this.owners.clear();
      this.held = undefined;
      this.room = room;
      this.me = room?.me() ?? "";
      this.peers.clear();
      this.frames = [];
      this.pending = [];
      this.buffer = [];
      this.host = this.me;
      this.flush = 1;
    }
    if (room) {
      for (const [k, p] of this.peers) if (this.time - p.last > 4) this.peers.delete(k);
      let leader = this.me;
      for (const k of this.peers.keys()) if (k < leader) leader = k;
      if (leader !== this.host) {
        this.host = leader;
        this.frames = [];
        this.pending = [];
        this.buffer = [];
        const first = this.peers.get(leader)?.packet;
        if (first?.host === leader) this.enqueue(first.frames);
      }
    }
    const local = this.host === this.me;
    this.holders(local);
    this.sim.walk(dt, eye, this.push);
    if (local) this.sim.advance(dt, active);
    else if (this.buffer.length) this.sim.restore(this.buffer[0], 1 - Math.exp(-16 * dt));
    this.sim.visuals(dt);
    if (!room) return;
    this.sample += dt;
    this.flush += dt;
    if (this.sample >= 0.25) {
      this.sample %= 0.25;
      if (local) {
        this.frames.push(this.sim.capture());
        this.frames = this.frames.slice(-4);
      } else this.buffer.shift();
    }
    if (this.flush >= 1) {
      this.flush %= 1;
      this.kit.say(
        topic,
        {
          root: this.root,
          seq: ++this.seq,
          epoch: this.epoch,
          host: this.host,
          frames: this.frames,
          push: this.pending,
          ...(local
            ? {
                locks: [...this.owners].map(([id, who]) => [
                  id,
                  who === this.me ? this.epoch : this.peers.get(who)!.packet.epoch,
                ]),
              }
            : this.held !== undefined
              ? { grip: [this.held, ...this.target.toArray().map((v) => Math.round(v * 1000))] }
              : {}),
        },
        { roomOnly: true },
      );
      this.frames = [];
      this.pending = [];
    }
  }
}

export class Mechanics {
  share = false;
  private epoch = 0;
  private room?: PhysicsRoom;
  private key: string | null = null;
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
  impact(m: T.Object3D, d: T.Vector3) {
    const id = m.userData.crate ?? m.parent?.userData.crate;
    if (id !== undefined && this.fx.fixtures.get(id)?.visible) this.room?.shot(id, d.normalize().multiplyScalar(6));
  }
  tick(dt: number, eye: T.Vector3, root: string | null, active: (ch: number) => boolean, published: boolean) {
    if (this.key !== root) {
      this.room?.dispose();
      this.room = undefined;
      this.key = root;
      const epoch = ++this.epoch;
      const count = this.fx.list.filter((x) => x.kind === "Crate").length;
      if (root && count)
        void import("./dynamics.js")
          .then(async ({ ready, Dynamics }) => {
            await ready;
            if (epoch === this.epoch) this.room = new PhysicsRoom(this.kit, root, count, new Dynamics(this.fx, this.b));
          })
          .catch(() => {
            if (epoch === this.epoch) this.kit.controls.say("Physics unavailable. Re-enter Explore to retry.");
          });
    }
    this.room?.tick(dt, eye, active, published || this.share);
  }
}
