import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

// Keep the catalogue, walker, shaders and preview cameras out of Studio
// until the first press, even in character-enabled builds.
export function chrOpen(kit: WorldKit, forge: Forge) {
  let panel: ReturnType<typeof import("./character-panel.js").chrPanel> | undefined;
  const show = async (life: boolean) => {
    const world = forge.reviewWorld(),
      model = forge.bench?.draft.model;
    try {
      const { chrPanel } = await import("./character-panel.js");
      if (world !== forge.reviewWorld() || model !== forge.bench?.draft.model || !forge.bench?.active) return;
      panel ??= chrPanel(kit, forge);
      panel.show(life);
    } catch {
      kit.controls.say("Characters couldn’t open. Try again.");
    }
  };
  kit.controls.add(
    {
      id: "fg-studio-characters",
      section: "forge",
      label: "Characters",
      act: () => show(false),
      hidden: () => !forge.bench?.active,
    },
    {
      id: "fg-studio-life",
      section: "forge",
      label: "Bring it to life",
      tone: "primary",
      hidden: () => !forge.bench?.active,
      act: () => show(true),
    },
  );
  return (dt: number) => panel?.update(dt);
}
