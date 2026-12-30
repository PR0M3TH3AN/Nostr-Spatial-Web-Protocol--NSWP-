import {
  chrFlat,
  chrPoint,
  type ChrGround,
  type ChrPoint,
  type ChrRoot,
} from "../../../packages/sdk/src/characters/index.js";
import { chrImport } from "./character-import.js";
import { ChrActor, chrStep } from "./character-course.js";
import { chrExample, chrNames, type ChrName } from "./character-examples.js";
import { chrDraft, ChrStudio, type ChrCommand, type ChrDraft } from "./character-commands.js";
import type { Model } from "./studio-model.js";

export type ChrVisitor = { session: string; head: ChrPoint };
export const chrModes = { stay: "Stays here", roam: "Walks around", follow: "Follows me" };
export type ChrMode = keyof typeof chrModes;
export type ChrOrder =
  | { do: "put"; name: ChrName; at: ChrRoot }
  | { do: "import"; glb: Uint8Array | number[]; at: ChrRoot | ChrRoot[] }
  | { do: "bring"; model: Model; at: ChrRoot }
  | { do: "edit"; id: number; steps: ChrCommand[] }
  | { do: "play"; id: number }
  | { do: "knee"; id: number; at: ChrPoint; mirror: boolean }
  | { do: "accept" | "keep" | "remove"; id: number }
  | { do: "mode"; id: number; mode: ChrMode };
type ChrMember = {
  id: number;
  name: string;
  draft: ChrDraft;
  mode: ChrMode;
  owner: string | null;
  at: ChrRoot;
  home: ChrPoint;
  distance: number;
  age: number;
  near: boolean;
  cue: boolean;
  radius: number;
  preview: boolean;
  question: "knee" | "piece" | null;
};
const chrClearance = 0.78;
const chrSession = (id: string) => typeof id === "string" && id.length > 0 && id.length <= 128;
function chrFields(o: object, allowed: string) {
  if (!o || typeof o !== "object" || Array.isArray(o) || Object.keys(o).some((k) => !allowed.split(" ").includes(k)))
    throw Error("Give only " + allowed + ".");
}
export class ChrCompany {
  members: ChrMember[] = [];
  actors: ChrActor[] = [];
  version = 0;
  private next = 1;
  private history: ChrMember[][] = [];
  private support = { at: chrPoint(), normal: chrPoint() };
  constructor(readonly ground: ChrGround = chrFlat) {}
  private replace(members: ChrMember[]) {
    const actors = members.map((m) => {
      const prior = this.members.findIndex((v) => v.id === m.id && v.draft === m.draft);
      if (prior >= 0) return this.actors[prior];
      const actor = new ChrActor(m.draft);
      m.draft = actor.draft;
      actor.ground = this.ground;
      Object.assign(actor.root, m.at);
      return actor;
    });
    const changed = actors.length !== this.actors.length || actors.some((v, i) => this.actors[i] !== v);
    this.members = members;
    this.actors = actors;
    if (changed) this.version++;
  }
  clear() {
    this.replace([]);
    this.history.length = 0;
  }
  undo() {
    const past = this.history.pop();
    if (!past) return false;
    // Undo editing decisions without rewinding unrelated walkers.
    for (const m of past) {
      const now = this.members.find((v) => v.id === m.id);
      if (now) {
        m.at = { ...now.at };
        m.age = now.age;
        m.near = now.near;
        if (m.mode === now.mode) m.distance = now.distance;
      }
    }
    this.replace(past);
    return true;
  }
  // The session comes from the accepted press, never from a requested follow target.
  run(orders: readonly ChrOrder[], who: string, visitors: readonly ChrVisitor[], remember = true) {
    let step = 0,
      next = this.next;
    const created: number[] = [];
    try {
      if (!Array.isArray(orders) || !orders.length || orders.length > 64) throw Error("Give 1 to 64 changes.");
      if (!chrSession(who) || !visitors.some((v) => v.session === who)) throw Error("Choose a visitor still here.");
      const members = this.members.map((m) => ({ ...m, at: { ...m.at }, home: { ...m.home } }));
      for (const cmd of orders) {
        if (cmd?.do === "put" || cmd?.do === "bring" || cmd?.do === "import") {
          const preview = cmd.do !== "put";
          chrFields(cmd, cmd.do === "import" ? "do glb at" : preview ? "do model at" : "do name at");
          if (members.length >= 24) throw Error("Remove a character first. This preview fits 24.");
          // A file is decoded once, even if a crowded yard requires several
          // candidate locations. Check every requested position before placing.
          const places: ChrRoot[] = cmd.do === "import" && Array.isArray(cmd.at) ? cmd.at : [cmd.at];
          if (!places.length || places.length > 20) throw Error("Choose 1 to 20 possible places.");
          for (const p of places) {
            chrFields(p, "x y z yaw");
            if (![p.x, p.y, p.z, p.yaw].every((v) => Number.isFinite(v) && Math.abs(v) <= 1000))
              throw Error("Choose a position within the yard.");
          }
          if (!preview && !chrNames.includes(cmd.name)) throw Error("Choose " + chrNames.join(", ") + ".");
          const draft =
            cmd.do === "import"
              ? chrImport(cmd.glb, "import-" + next)
              : cmd.do === "bring"
                ? chrDraft(cmd.model)
                : chrExample(cmd.name);
          if (preview && draft.model.parts.some((p) => p.stamp || p.recipe))
            throw Error("Separate solids and remove particle stamps before trying this model.");
          const radius = Math.max(
            draft.figure ? Math.max(0.2, draft.figure.height * 0.19) : 0.2,
            ...draft.model.parts.map(
              (p) => (Math.max(Math.abs(p.x) + p.width / 2, Math.abs(p.z) + p.depth / 2) * draft.scale) / 1000,
            ),
          );
          let at: ChrRoot | undefined;
          for (const p of places) {
            if (
              visitors.some((v) => Math.hypot(v.head.x - p.x, v.head.z - p.z) < radius + chrClearance) ||
              members.some((m) => Math.hypot(m.at.x - p.x, m.at.z - p.z) < radius + m.radius)
            )
              continue;
            if (!this.ground(p.x, p.z, p.y, 0, this.support)) continue;
            const y = this.support.at.y;
            if (!this.ground(p.x, p.z, y, radius, this.support)) continue;
            at = { x: p.x, y, z: p.z, yaw: p.yaw };
            break;
          }
          if (!at) throw Error("Choose a clear space for the whole body.");
          const id = next++;
          created.push(id);
          members.push({
            id,
            name: cmd.do === "put" ? cmd.name : cmd.do === "import" ? "My character" : "My model",
            draft,
            mode: "stay",
            owner: null,
            at,
            home: chrPoint(at.x, at.y, at.z),
            distance: 0.65,
            age: 0,
            near: false,
            cue: false,
            radius,
            preview,
            question: !preview
              ? null
              : draft.model.parts.length === 1
                ? "piece"
                : draft.rig.legs.length && draft.rig.confidence < 90
                  ? "knee"
                  : null,
          });
        } else {
          const m = members.find((v) => v.id === cmd?.id);
          if (!m) throw Error("Choose a character still here.");
          chrFields(
            cmd,
            cmd.do === "edit"
              ? "do id steps"
              : cmd.do === "knee"
                ? "do id at mirror"
                : cmd.do === "mode"
                  ? "do id mode"
                  : "do id",
          );
          switch (cmd.do) {
            case "play":
              if (!m.draft.gesture) throw Error("Choose a movement before trying it.");
              m.cue = true;
              break;
            case "edit": {
              const studio = new ChrStudio(m.draft);
              const answer = studio.run(cmd.steps);
              if (!answer.ok) throw Error(answer.error);
              m.draft = studio.current;
              if (cmd.steps.some((s: ChrCommand) => s.do === "model")) {
                if (m.draft.model.parts.some((p) => p.stamp || p.recipe))
                  throw Error("Separate solids and remove particle stamps first.");
                m.radius = Math.max(
                  0.2,
                  ...m.draft.model.parts.map(
                    (p) => (Math.max(Math.abs(p.x) + p.width / 2, Math.abs(p.z) + p.depth / 2) * m.draft.scale) / 1000,
                  ),
                );
                m.question = m.draft.rig.legs.length && m.draft.rig.confidence < 90 && !m.draft.pins.knee0 ? "knee" : null;
              }
              if (cmd.steps.some((s: ChrCommand) => s.do === "when")) m.cue = false;
              else if (cmd.steps.some((s: ChrCommand) => s.do === "gesture")) m.cue = true;
              if (m.preview) m.distance = 0.65;
              break;
            }
            case "remove":
              members.splice(members.indexOf(m), 1);
              break;
            case "mode":
              if (m.preview) throw Error("Put this model in the world first.");
              if (typeof cmd.mode !== "string" || !Object.hasOwn(chrModes, cmd.mode))
                throw Error("Choose stay, roam or follow.");
              m.mode = cmd.mode;
              m.owner = m.mode === "follow" ? who : null;
              Object.assign(m.home, m.at);
              m.distance = 0;
              break;
            case "knee": {
              if (m.question !== "knee") throw Error("Choose a model with a knee to check.");
              const studio = new ChrStudio(m.draft);
              const result = studio.run([{ do: "move", bone: "knee0", at: cmd.at, mirror: cmd.mirror }]);
              if (!result.ok) throw Error(result.error);
              m.draft = studio.current;
              break;
            }
            case "accept":
              if (!m.question) throw Error("Choose the model that needs an answer.");
              m.question = null;
              break;
            case "keep":
              if (!m.preview || m.question) throw Error("Check the model first.");
              m.preview = false;
              break;
            default:
              throw Error("Choose put, bring, import, edit, play, mode, knee, accept, keep or remove.");
          }
        }
        step++;
      }
      const before = this.members;
      this.replace(members);
      this.next = next;
      if (remember) {
        if (this.history.length === 32) this.history.shift();
        this.history.push(before);
      }
      return { ok: true as const, created };
    } catch (e) {
      return {
        ok: false as const,
        step,
        error: e instanceof Error ? e.message : "Check this change.",
        nothingChanged: true,
      };
    }
  }
  private blocked(m: ChrMember, x: number, z: number, people: readonly ChrVisitor[]) {
    for (let k = 0; k < people.length; k++) {
      const p = people[k].head;
      if (Math.hypot(p.x - x, p.z - z) < chrClearance + m.radius) return true;
    }
    for (let k = 0; k < this.members.length; k++) {
      const p = this.members[k];
      if (p !== m && Math.hypot(p.at.x - x, p.at.z - z) < p.radius + m.radius) return true;
    }
    return false;
  }
  advance(people: readonly ChrVisitor[]) {
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i],
        a = this.actors[i],
        p = m.at;
      m.age += chrStep;
      let target: ChrPoint | undefined,
        nearest: ChrPoint | undefined,
        near = 4;
      for (let j = 0; j < people.length; j++) {
        const person = people[j],
          v = person.head,
          d = Math.hypot(v.x - p.x, v.z - p.z);
        if (person.session === m.owner) target = v;
        if (d < near) {
          nearest = v;
          near = d;
        }
      }
      if (m.mode === "follow" && !target) {
        m.mode = "stay";
        m.owner = null;
        m.distance = 0;
        Object.assign(m.home, p);
      }
      a.input.look = nearest;
      const wasNear = m.near;
      m.near = near < (m.near ? 3.5 : 2.8);
      // Latch the edge here. Reduced-distance poses can skip this frame.
      const pulse = m.draft.when === "press" ? false : m.draft.when === "often" ? m.age % 8 < chrStep : m.near && !wasNear;
      if (m.cue || pulse) {
        a.gesturePending = true;
        a.pose.play();
        m.cue = false;
      }
      let dx = 0,
        dz = 0,
        left = 0;
      if (target) {
        dx = target.x - p.x;
        dz = target.z - p.z;
        left = Math.hypot(dx, dz) - chrClearance - m.radius - 0.025;
      } else if (m.mode === "roam") {
        const angle = m.age * 0.49 + i * 2.4;
        dx = m.home.x + 1.38 * Math.sin(angle) - p.x;
        dz = m.home.z + 1.12 * Math.cos(angle) - p.z;
        left = Math.hypot(dx, dz);
      } else if (m.distance > 0) {
        dx = Math.sin(p.yaw);
        dz = Math.cos(p.yaw);
        left = m.distance;
      } else if (nearest) {
        dx = nearest.x - p.x;
        dz = nearest.z - p.z;
      }
      if (dx || dz) {
        const angle = Math.atan2(dx, dz) - p.yaw;
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
        p.yaw += Math.max(-0.052, Math.min(0.052, turn));
        const move = Math.min(left, a.speed * chrStep * (target && left > 2 ? 1.65 : 1));
        if (move > 0 && Math.abs(turn) < 0.7) {
          const x = p.x + Math.sin(p.yaw) * move,
            z = p.z + Math.cos(p.yaw) * move;
          if (
            !this.blocked(m, x, z, people) &&
            this.ground(x, z, p.y, m.radius, this.support) &&
            Math.abs(this.support.at.y - p.y) < 0.22
          ) {
            p.x = x;
            p.z = z;
            p.y = this.support.at.y;
            if (m.mode === "stay") m.distance = Math.max(0, m.distance - move);
          } else m.distance = 0;
        }
      }
      a.root.x = p.x;
      a.root.y = p.y;
      a.root.z = p.z;
      a.root.yaw = p.yaw;
    }
  }
}
