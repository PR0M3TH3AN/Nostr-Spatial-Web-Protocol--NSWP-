import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from "three";
import { createDocent } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Door } from "./doors.js";
import type { Forge } from "./forge.js";

// Actors run on this device. The visitor explicitly calls a companion. Never
// give a scene, credentials, network or an external decider to a recipe.
export function company(kit: WorldKit, f: Forge, door: Door) {
  const c = kit.controls,
    section = "forge";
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
            dry(x, z, h) &&
            f.volumes.clear(x, h, z, 1.6) &&
            f.blockout.clear(x, h, z, 1.6),
        );
        i++;
      } while (i < cells.length && performance.now() < end);
      if (i < cells.length) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    map = cells;
  }
  const walkable = (x: number, z: number) => !!map?.[Math.floor((z + radius) * 4) * n + Math.floor((x + radius) * 4)];
  function actor(role: "guide" | "companion", x: number, z: number) {
    const figure = createDocent("forge-" + role, { designation: { emoji: role === "guide" ? "👋" : "⭐", title: role } });
    const body = new Group();
    figure.group.visible = false;
    kit.scene.add(figure.group);
    const target = new Mesh(new BoxGeometry(0.62, 1.8, 0.55), new MeshBasicMaterial());
    target.visible = false;
    kit.scene.add(target);
    const v = {
      figure,
      body,
      target,
      interact: undefined as ReturnType<typeof c.means> | undefined,
      feet: 4,
      agent: null as null | import("./rules.mjs").Agent,
      ready: false,
      elapsed: 0,
    };
    body.position.set(x, 0, z);
    return v;
  }
  const current = () => f.root === door.root && f.exploring && !f.view.active && !f.team?.active;
  const floor = (x: number, z: number) => f.groundBelow(f.recipe(), x, z, 4.5, 4.5);
  const dry = (x: number, z: number, y: number) => (f.blockout.plan?.level(x * 1000, z * 1000) ?? -32768) <= y * 1000;
  async function summon(role: "guide" | "companion") {
    if (!current() || actors.has(role)) return;
    // The standard spot can lie below a pond. Try the bank beside the entrance.
    const x = role === "guide" ? -1.55 : 1.55;
    let z = role === "guide" ? 0 : 3;
    if (!dry(x, z, floor(x, z) ?? -Infinity)) z = 3.65;
    const base = floor(x, z);
    if (base === null || !dry(x, z, base) || !f.volumes.clear(x, base, z, 1.6) || !f.blockout.clear(x, base, z, 1.6)) {
      c.say("No space for a guide here.");
      return;
    }
    const v = actor(role, x, z);
    actors.set(role, v);
    try {
      const [rules, ready] = await Promise.all([
        import("./rules.mjs"),
        v.figure.ready,
        role === "companion" ? prepareFloor() : undefined,
      ]);
      if (!ready || (role === "companion" && !map)) throw Error("Model unavailable");
      if (actors.get(role) !== v) return;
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
      v.figure.group.removeFromParent();
      v.target.removeFromParent();
      v.target.geometry.dispose();
      v.target.material.dispose();
      c.say("This agent is unavailable.");
      kit.note("forge-" + role, false);
    }
  }
  f.panel = "visit";
  c.add({
    id: "fg-tab-visit",
    section,
    label: "Visit · " + door.name,
    icon: "look",
    on: () => f.panel === "visit",
    act() {
      f.setMode("off");
      f.panel = "visit";
    },
  });
  const addVisit = (...rows: Parameters<typeof c.add>) =>
    c.add(...rows.map((row) => ({ ...row, hidden: () => f.panel !== "visit" || !!row.hidden?.() })));
  addVisit(
    { id: "visit-about", section, kind: "line", label: () => door.summary, act() {} },
    {
      id: "visit-guide",
      section,
      label: "Ask the guide",
      icon: "look",
      hidden: () => !current() || !door.npc,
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
      hidden: () => !current() || !door.npc || !asked || !door.companion,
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
    {
      id: "visit-scope",
      section,
      kind: "line",
      label: "Local agents stay near the entrance. Choose Edit to make your own copy.",
      act() {},
    },
    {
      id: "visit-link",
      section,
      kind: "copy",
      label: "Copy door link",
      copy: () => location.origin + "/" + door.slug,
      act() {},
    },
  );
  return (dt: number) => {
    time += dt;
    if (door.npc && !started && current() && time > 1) {
      started = true;
      void summon("guide");
    }
    for (const [role, v] of actors) {
      const guide = role === "guide";
      const d = Math.hypot(kit.head.x - v.body.position.x, kit.head.z - v.body.position.z);
      v.figure.group.visible = current() && v.ready && (guide || asked) && d > 0.62 && d < 16;
      if (v.figure.group.visible && !v.interact) {
        v.interact = c.means([{ meaning: "use", says: "Talk to " + role, things: [v.target] }]);
        v.interact.on("use", (on, which) => {
          if (!on || which !== v.target || !v.figure.group.visible) return;
          talk(guide ? "guide" : "companion");
          f.panel = "visit";
          c.add();
          f.openInspector?.();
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
      if (v.elapsed >= 1 / 24) {
        const seconds = Math.min(v.elapsed, 0.09);
        v.elapsed = 0;
        v.agent.update(seconds, { x: kit.head.x, z: kit.head.z, eyes: kit.head.y });
        const { x, z } = v.body.position;
        if (!guide) kit.note("forge-follower", [x, z]);
        v.feet = floor(x, z) ?? v.feet;
        v.target.position.set(x, v.feet + 0.9 - f.groundOffset, z);
        v.figure.head.position.set(x, v.feet + 1.6 - f.groundOffset, z);
        v.figure.head.rotation.y = guide ? Math.atan2(x - kit.head.x, z - kit.head.z) : v.body.rotation.y + Math.PI;
        v.figure.step(seconds, d > 7 ? 1 : 0);
        v.figure.tick(time);
      }
    }
  };
}
