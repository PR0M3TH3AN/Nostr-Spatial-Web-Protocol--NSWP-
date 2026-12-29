import { CapsuleGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { waterHeight } from "./landscape.js";
import { createDocent, DOCENT_STANDING_EYES, holdUntilWarm } from "nswp-sdk/three";
import { memoryStore } from "nswp-sdk/dialogue";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Sign } from "./signs.js";
import type { Ranger, RangerRadio } from "./ranger.js";
import type { radioFor } from "./ranger-radio.js";
import { stationHost, stationTalk, trailChoice } from "./ranger-talk.js";

// Resolve once on entering Play. Do not sample the field during animation.
function perch(f: Forge, p: Sign) {
  const b = f.blockout,
    r = f.recipe();
  const base = p.soil ? b.soil?.(p.x, p.z) : p.y;
  if (base == null) return;
  for (const [dx, dz] of [
    [0.53, 0.82],
    [0.53, 1.02],
    [-0.43, 0.82],
    [-0.38, 1.02],
    [0, 1.2],
    [-0.55, 1.3],
    [0.65, 1.3],
    [1, 0],
    [-1, 0],
    [0, -1.15],
    [0, 1.65],
  ] as const) {
    const x = p.x / 1000 + dx,
      z = p.z / 1000 + dz;
    const y = f.groundBelow(r, x, z, base / 1000 + 1.6);
    if (y === null || waterHeight(b.plan, x * 1000, z * 1000) > y * 1000) continue;
    if (
      b.planting.clear(x, y, z, 1.75) && f.volumes.clear(x, y, z, 1.75) &&
      b.bodyClear(x, y, z, 1.75) &&
      f.displays.clear(x, y, z, 1.75) &&
      f.eyeClear(r, x, y + 1.6, z)
    )
      return { x, y, z };
  }
}

export function spawnRanger(
  kit: WorldKit,
  f: Forge,
  profile: Ranger,
  station: Sign,
  radio: ReturnType<typeof radioFor>,
  ranger: RangerRadio,
  available: () => boolean,
  refilled: () => boolean,
) {
  const a = profile.actor!,
    at = perch(f, station);
  if (!at) return;
  const { x, y, z } = at;
  const conversation = stationTalk(a, profile.greeting);
  const guide = createDocent("forge-" + a.id, { designation: { emoji: "🌲", title: a.name } });
  const body = new Group();
  body.name = "forge-station-ranger";
  const reach = new Mesh(new CapsuleGeometry(0.3, 1.1, 2, 8), new MeshBasicMaterial({ visible: false }));
  reach.position.y = 0.85;
  body.add(reach);
  const facing = () => Math.atan2(x - kit.head.x, z - kit.head.z);
  // Turn the entire stationary rig. Moving just the eyes makes the
  // walking solver take a step around them and lower the pelvis.
  guide.group.rotation.y = facing();
  // Only the animation is throttled. Parent the rig and the hit capsule
  // together so the floor, eyes and target move in the very same frame.
  body.position.set(x, y, z);
  guide.head.position.set(0, DOCENT_STANDING_EYES, 0);
  guide.group.name = "forge-station-figure";
  body.add(guide.group);
  f.group.add(body);
  // One terrain-space floor for the animated skeleton, speech and hit area.
  // The visitor's elevation only affects room-space interactions.
  const eyeY = () => body.position.y + DOCENT_STANDING_EYES - f.groundOffset;
  const distance = () => (x-kit.head.x)**2 + (z-kit.head.z)**2 +
    (eyeY() - kit.head.y)**2;
  let posed = false, disposed = false,
    ready = false,
    elapsed = 0;
  void guide.ready.then((ok) => {
    if (disposed) return;
    if (ok) {
      for (const material of guide.materials) f.blockout.coatings.shade.loose(material);
      // The figure comes after the world is in use: its large program is made between pictures, not inside one.
      holdUntilWarm(guide.group);
    }
    ready = ok;
  });
  const closeBy = () => !disposed && available() && distance() <= 9;
  const trail = trailChoice(
    closeBy,
    refilled,
    () => { if (a.trail) f.displays.signals.revealTrail(a.trail); },
  );
  // The kit's listener already follows the camera in this context. Only the source moves.
  let output: PannerNode | undefined;
  function position() {
    if (!output) return;
    output.positionX.value = x;
    output.positionY.value = eyeY() - 0.1;
    output.positionZ.value = z;
  }
  function say(text: string, caption = false) {
    if (!closeBy()) return;
    ranger.greeted = true;
    if (!kit.audio.canSpeak() || kit.audio.context.state !== "running") {
      radio.say(profile, text, "actor", undefined, caption);
      return;
    }
    if (!output) {
      output = kit.audio.context.createPanner();
      output.panningModel = "equalpower";
      output.refDistance = 1.8;
      output.connect(kit.audio.voices);
    }
    position();
    radio.say(profile, text, "actor", { output, speaking: (seconds) => guide.speaking(seconds) }, caption);
  }
  const talk = kit.talk({
    who: body,
    frameReplies: true,
    name: a.name,
    conversation,
    store: memoryStore(),
    face: {
      speaking(seconds) {
        if (!seconds) radio.stopActor();
      },
      get isSpeaking() {
        return guide.isSpeaking;
      },
    },
    host: {
      ...stationHost(a, closeBy, () => ranger.greeted, trail,
        ch => f.displays.signals.active(ch), cue => f.displays.signals.rules?.reply(cue)),
      say,
    },
  });
  return {
    get open() {
      return talk.isOpen;
    },
    restore(marked:boolean) { if (talk.isOpen) talk.close(); trail.restore(marked); },
    get accepted() {
      return trail.accepted;
    },
    closeBy,
    greet() {
      say(profile.greeting, true);
    },
    start() {
      if (closeBy()) talk.open();
    },
    update(dt: number, covered: boolean) {
      if (output && output.positionY.value !== Math.fround(eyeY() - 0.1)) position();
      const dist = distance();
      if (covered || dist > 9 || !available()) {
        if (talk.isOpen) talk.close();
        radio.stopActor();
      }
      guide.group.visible = ready && dist < 32 * 32;
      if (!guide.group.visible) return;
      elapsed += dt;
      if (posed && elapsed < (dist < 25 ? 1 / 36 : dist < 144 ? 1 / 12 : 1 / 5)) return;
      posed = true;
      const step = Math.min(0.25, elapsed);
      elapsed = 0;
      if (dist < 25) {
        const delta = facing() - guide.group.rotation.y;
        guide.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-step * 5));
      }
      guide.step(step, dist < 25 ? 0 : dist < 144 ? 1 : 2, dist < 25 ? "full" : "glide");
    },
    dispose() {
      disposed = true;
      talk.dispose();
      radio.stopActor();
      output?.disconnect();
      body.removeFromParent();
      reach.material.dispose();
      reach.geometry.dispose();
      guide.group.removeFromParent();
      guide.dispose();
    },
  };
}
