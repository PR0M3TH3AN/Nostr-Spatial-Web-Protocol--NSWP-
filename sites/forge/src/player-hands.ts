/** Preferences live on this device. No change to recipes, inventory or public presence. */
import { createPlayerHands, type HandHelp, type HandLook } from "nswp-sdk/own-hands";
import type { WorldConfig, WorldKit } from "../../shared/world.js";

const looks: HandLook[] = ["work", "bulky", "bare"];
const modes: HandHelp[] = ["near", "distance", "always", "never"];
const labels = { work:"Leather", bulky:"Bulky", bare:"Bare", near:"Near my face", distance:"Distance only", always:"Always", never:"Off" };
function read(key: string) {
  try { return localStorage.getItem("forge.hands." + key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem("forge.hands." + key, value); } catch { /* This visit only. */ }
}
export const forgeHands: NonNullable<WorldConfig["playerHands"]> = (options) => {
  const look = read("look"), help = read("help");
  return createPlayerHands({
    ...options, at: new URL("./gloves/", location.href).href,
    look: looks.find(l => l === look), help: modes.find(m => m === help),
    enabled: read("enabled") !== "off", sleeves: read("sleeves") === "on",
  });
};

export function handControls(kit: WorldKit, section: string, testing?: () => boolean) {
  const h = kit.playerHands;
  if (!h) return;
  const hidden = () => !h.enabled || !!testing?.();
  kit.controls.add({
    section, id: "fg-own-hands", label: "First-person hands", hidden: testing, on: () => h.enabled,
    act() { h.enabled = !h.enabled; save("enabled", h.enabled ? "on" : "off"); kit.controls.add(); },
  }, {
    section, id: "fg-own-look", label: () => "Gloves · " + labels[h.look], hidden,
    act() {
      const next = looks[(looks.indexOf(h.look) + 1) % looks.length]!;
      void h.wear(next).then(() => {
        if (h.look === next && h.loaded) save("look", next);
        else kit.controls.say("Could not load those gloves.");
        kit.controls.add();
      });
    },
  }, {
    section, id: "fg-own-help", label: () => "Controller help · " + labels[h.help], hidden,
    act() { h.help = modes[(modes.indexOf(h.help) + 1) % modes.length]!; save("help", h.help); },
  }, {
    section, id: "fg-own-sleeves", label: "Sleeves on desktop", hidden, on: () => h.sleeves,
    act() { h.sleeves = !h.sleeves; save("sleeves", h.sleeves ? "on" : "off"); },
  });
}
