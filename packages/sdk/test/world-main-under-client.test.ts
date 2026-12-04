import { describe, expect, it } from "vitest";
import { describeWorld } from "../src/menu-above.js";
import { createControls } from "../src/ui/model.js";

// A world under a client that has the menu leaves out its own main place, as it does its Home: the client's own main
// place stands first in Travel, once (BitPortal at 0.124.0: Home, then "Go to Cyberspace" under the world's name).
describe("a world's own main place, under a client and by itself", () => {
  const world = () => {
    const c = createControls({ title: "The Grove" });
    c.add({ id: "main", section: "travel", icon: "door", hotbar: true, label: "Go to Cyberspace", short: "Cyberspace", act: () => {} });
    c.add({ id: "home", section: "travel", icon: "home", hotbar: true, label: "Go home", short: "Home", act: () => {} });
    c.add({ id: "door-gallery", section: "travel", label: "To the Gallery", act: () => {} });
    return c;
  };
  const travelRows = (d: Record<string, unknown>) => ((d.sections as { id: string; rows: { id: string }[] }[]).find((s) => s.id === "travel")?.rows ?? []).map((r) => r.id);

  it("is not said to a client that has the menu: neither in Travel nor on the bar, as Home isn't", () => {
    const said = describeWorld(world().view());
    expect(travelRows(said)).toEqual(["door-gallery"]);
    expect(JSON.stringify(said)).not.toContain("Go to Cyberspace");
  });

  it("is said by a page of the client's own origin, which says its own Travel rows", () => {
    expect(travelRows(describeWorld(world().view(), {}, "", true))).toEqual(["main", "home", "door-gallery"]);
  });

  it("opened by itself, the world's own menu has it first, then Home", () => {
    const rows = world().view().sections.find((s) => s.id === "travel")!.items.map((i) => i.id);
    expect(rows.slice(0, 2)).toEqual(["main", "home"]);
  });
});
