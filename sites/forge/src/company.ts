import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from "three";
import { waterHeight } from "./landscape.js";
import { createDocent, DOCENT_STANDING_EYES, holdUntilWarm } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Door } from "./doors.js";
import type { Forge } from "./forge.js";

// Actors run on this device. The visitor explicitly calls a companion. Never
// give a scene, credentials, network or an external decider to a recipe.
export function company(kit: WorldKit, f: Forge, door: Pick<Door,"npc"|"companion"|"name"|"slug"|"root"|"summary">) {
  const c = kit.controls,
    section = "people";
  // An authored station ranger takes the place of the automatic tour guide.
  // The companion still loads its navigation data only on request.
  const autoGuide = door.npc && !(f.blockout.state.dive && f.blockout.state.ranger?.actor);
  const actors = new Map<string, ReturnType<typeof actor>>();
  let talking: "guide" | "companion" = "guide",
    reply = "";
  function speak(role: string, text: string) {
    if (!current() || (role === "companion" && !asked)) return;
    reply = (role === "guide" ? "Guide · " : "Companion · ") + text.slice(0, 240);
    c.say(reply);
    kit.note("forge-conversation", reply);
    c.add();
  }
  function talk(role: "guide" | "companion", text = "") {
    const actor = actors.get(role);
    if (!current() || !actor?.ready || !actor.agent || (role === "companion" && !asked)) return;
    talking = role;
    const line = text.trim().slice(0, 140);
    if (!line || /^(where|about|what is this|tell me about|help)/i.test(line)) {
      speak(role, role === "guide" ? door.summary : "I can follow, wait or wave. Try “follow me” or “stay”.");
    } else if (/^(hello|hi|hey|wave)\b/i.test(line)) {
      actor.agent.order("wave");
      speak(
        role,
        role === "guide"
          ? "Welcome to " + door.name + ". Ask me about this place."
          : "Hello! I can follow you or stay here.",
      );
    } else {
      reply = "";
      actor.agent.order(line);
    }
  }
  let time = 0,
    started = false,
    asked = false,
    said = false;
  const radius = 10,
    n = radius * 8;
  let map: Uint8Array | undefined;
  // Bake once in short slices. The playground asks about all 6,400 cells synchronously.
  async function prepareFloor() {
    if (map) return;
    const cells = new Uint8Array(n * n);
    for (let i = 0; i < cells.length;) {
      if (!current()) return;
      const end = performance.now() + 1.5;
      do {
        const x = ((i % n) + 0.5) / 4 - radius,
          z = (Math.floor(i / n) + 0.5) / 4 - radius;
        const h = floor(x, z);
        cells[i] = Number(
          h !== null &&
            h >= 3.8 &&
            h <= 4.49 &&
            dry(x, z, h) && f.blockout.planting.clear(x,h,z,1.6) &&
            f.volumes.clear(x, h, z, 1.6) &&
            f.blockout.bodyClear(x, h, z, 1.6),
        );
        i++;
      } while (i < cells.length && performance.now() < end);
      if (i < cells.length) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    map = cells;
  }
  const walkable = (x: number, z: number) => !!map?.[Math.floor((z + radius) * 4) * n + Math.floor((x + radius) * 4)];
  function actor(role: "guide" | "companion", x: number, z: number, base: number) {
    const figure = createDocent("forge-" + role, { designation: { emoji: role === "guide" ? "👋" : "⭐", title: role } });
    const body = new Group();
    figure.group.visible = false;
    // The controller navigates in XZ. Only this anchor owns terrain height,
    // even on frames skipped by the animation budget.
    const anchor = new Group();
    anchor.name = "forge-" + role + "-floor";
    anchor.position.y = base;
    if (role === "guide") figure.group.position.set(x, 0, z);
    figure.head.position.set(role === "guide" ? 0 : x, DOCENT_STANDING_EYES, role === "guide" ? 0 : z);
    anchor.add(figure.group);
    f.group.add(anchor);
    const target = new Mesh(new BoxGeometry(0.62, 1.8, 0.55), new MeshBasicMaterial());
    target.visible = false;
    target.position.set(x, .9, z);
    anchor.add(target);
    const v = {
      figure,
      body,
      target,
      interact: undefined as ReturnType<typeof c.means> | undefined,
      anchor,
      posed: false,
      agent: null as null | import("./rules.mjs").Agent,
      ready: false,
      elapsed: 0,
    };
    body.position.set(x, 0, z);
    return v;
  }
  const current = () => f.root === door.root;
  const floor = (x: number, z: number) => {
    const r=f.recipe();
    const from=r.boundsMm[4]>24000 ? r.boundsMm[4]/1000 : 4.5;
    return f.groundBelow(r,x,z,from,4.5);
  };
  const dry = (x: number, z: number, y: number) => Number.isFinite(y) && waterHeight(f.blockout.plan, x * 1000, z * 1000) <= y * 1000;
  async function summon(role: "guide" | "companion") {
    if (!current() || actors.has(role)) return;
    // The standard spot can lie below a pond. Try the bank beside the entrance.
    const x = role === "guide" ? -1.55 : 1.55;
    let z = role === "guide" ? 0 : 3;
    if (!dry(x, z, floor(x, z) ?? -Infinity)) z = 3.65;
    const base = floor(x, z);
    if (base === null || !dry(x, z, base) || !f.blockout.planting.clear(x,base,z,1.6) || !f.volumes.clear(x, base, z, 1.6) || !f.blockout.bodyClear(x, base, z, 1.6)) {
      c.say("No space for a guide here.");
      return;
    }
    const v = actor(role, x, z, base);
    actors.set(role, v);
    try {
      const [rules, ready] = await Promise.all([
        import("./rules.mjs"),
        v.figure.ready,
        role === "companion" ? prepareFloor() : undefined,
      ]);
      if (!ready || (role === "companion" && !map)) throw Error("Model unavailable");
      if (actors.get(role) !== v) return;
      for(const material of v.figure.materials)f.blockout.coatings.shade.loose(material);
      holdUntilWarm(v.figure.group);
      // Navigation covers the central walk and the kit's arrival area. Limit
      // work on a headset. No world edits can invalidate this floor mid-step.
      const room = {
        id: door.slug,
        name: door.name,
        size: 10,
        rules: { walkSpeed: 1.95, reach: 1.2 },
        walls: [],
        things: [],
        start: { agent: { x, z }, player: { x: 0, z: 4 } },
      };
      v.agent = rules.startAgent(
        {
          room,
          body: v.body,
          tier: role === "guide" ? "npc" : "companion",
          idle: false,
          canStand: role === "guide" ? () => false : walkable,
          say: (line) => {
            if (line === "Done." && reply && talking === role) return;
            speak(role, line);
          },
        },
        role,
      );
      if (role === "companion") v.agent.order("follow me");
      v.ready = true;
      kit.note("forge-" + role, true);
    } catch {
      if (role === "companion") asked = false;
      actors.delete(role);
      v.anchor.removeFromParent();
      v.target.removeFromParent();
      v.target.geometry.dispose();
      v.target.material.dispose();
      c.say("This agent is unavailable.");
      kit.note("forge-" + role, false);
    }
  }
  c.add(
    {
      id: "visit-guide",
      section,
      label: "Ask the guide",
      icon: "look",
      hidden: () => !current() || !autoGuide,
      act() {
        talk("guide");
      },
    },
    {
      id: "visit-companion",
      section,
      label: () => (asked ? "Dismiss local companion" : "Call local companion"),
      icon: "look",
      hidden: () => !current() || !door.companion,
      act() {
        asked = !asked;
        talking = asked ? "companion" : "guide";
        reply = "";
        if (asked) void summon("companion");
        c.add();
      },
    },
    {
      id: "visit-who",
      section,
      hidden: () => !current() || !autoGuide || !asked || !door.companion,
      label: () => "Speaking to · " + talking,
      act() {
        talking = talking === "guide" ? "companion" : "guide";
        talk(talking);
      },
    },
    { id: "visit-dialogue", section, kind: "line", hidden: () => !current() || !reply, label: () => reply, act() {} },
    {
      id: "visit-ask",
      section,
      kind: "field",
      hidden: () => !current() || !actors.get(talking)?.ready || (!asked && talking === "companion"),
      label: () => "Talk to " + talking + " · Local",
      does: "Send",
      act: (text) => talk(talking, text),
    },
    {
      id: "visit-wave",
      section,
      label: "Say hello",
      hidden: () => !current() || !actors.get(talking)?.ready,
      act: () => talk(talking, "hello"),
    },
    ...["follow me", "stay"].map((order, i) => ({
      id: "visit-order-" + i,
      section,
      label: i ? "Wait here" : "Follow me",
      hidden: () => !current() || !asked || talking !== "companion",
      act: () => talk("companion", order),
    })),
  );
  return (dt: number) => {
    time += dt;
    if (autoGuide && !started && current() && time > 1) {
      started = true;
      void summon("guide");
    }
    for (const [role, v] of actors) {
      const guide = role === "guide";
      const d = Math.hypot(kit.head.x - v.body.position.x, kit.head.z - v.body.position.z);
      v.figure.group.visible = current() && v.ready && (guide || asked) && d > 0.62 && d < 16;
      if(v.figure.group.visible)f.blockout.water.ripples?.body(v,v.body.position.x,v.anchor.position.y,v.body.position.z,.32,1.5,35);
      if (v.figure.group.visible && !v.interact) {
        v.interact = c.means([{ meaning: "use", says: "Talk to " + role, things: [v.target] }]);
        v.interact.on("use", (on, which) => {
          if (!on || which !== v.target || !v.figure.group.visible) return;
          talk(guide ? "guide" : "companion");
          kit.editMenu?.("people");
        });
        c.add();
      } else if (!v.figure.group.visible && v.interact) {
        v.interact.done();
        v.interact = undefined;
      }
      if (!current() || !v.agent || (!guide && !asked) || d > 19) continue;
      if (guide && !said && d < 2.8) {
        v.agent.order("wave");
        said = true;
      }
      v.elapsed += dt;
      if (!v.posed || v.elapsed >= 1 / 24) {
        v.posed = true;
        const seconds = Math.min(v.elapsed, 0.09);
        v.elapsed = 0;
        v.agent.update(seconds, { x: kit.head.x, z: kit.head.z, eyes: kit.head.y });
        const { x, z } = v.body.position;
        if (!guide) kit.note("forge-follower", [x, z]);
        if (!guide && (x !== v.target.position.x || z !== v.target.position.z)) {
          v.anchor.position.y = floor(x, z) ?? v.anchor.position.y;
        }
        v.target.position.set(x, .9, z);
        if (guide) {
          // Rotate in place without inducing steps in the walking solver.
          v.figure.group.rotation.y = Math.atan2(x - kit.head.x, z - kit.head.z);
        } else {
          v.figure.head.position.set(x, DOCENT_STANDING_EYES, z);
          v.figure.head.rotation.y = v.body.rotation.y + Math.PI;
        }
        v.figure.step(seconds, d > 7 ? 1 : 0);
        v.figure.tick(time);
      }
    }
  };
}
