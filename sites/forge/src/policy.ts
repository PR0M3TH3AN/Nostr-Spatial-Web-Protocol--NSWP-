export type Policy = { items: "none" | "allowed"; skins: boolean; npc: boolean; companion: boolean };
export function policyTag(p: Policy) {
  if (!p || !["allowed", "none"].includes(p.items) || [p.skins, p.npc, p.companion].some((v) => typeof v !== "boolean"))
    throw Error("Choose items, skins, NPC and companion access before listing.");
  return ["forge-door", p.items, p.skins ? "models" : "simple", p.npc ? "guide" : "none", p.companion ? "follow" : "none"];
}

export const defaults: Readonly<Policy> = { items: "allowed", skins: true, npc: true, companion: true };
export function visitorPolicy(p: Policy): Policy {
  policyTag(p);
  return { items: p.items, skins: p.skins, npc: p.npc, companion: p.companion };
}
