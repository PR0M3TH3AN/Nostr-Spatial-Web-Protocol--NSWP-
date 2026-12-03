// A place inside a page saying which it is (`controls.setTitle`): the menu's title card and a client's description of
// the world both change, and whoever draws them is told. Nothing else in the controls moves.
import { describe, expect, it } from "vitest";
import { describeWorld } from "../src/menu-above.js";
import { createControls } from "../src/ui/model.js";

describe("controls.setTitle", () => {
  it("renames the place in the title card and in a client's description, telling whoever draws them", () => {
    const controls = createControls({ title: "BitPortal", address: "portal.example" });
    let told = 0;
    controls.subscribe(() => void told++);
    const before = controls.view();

    controls.setTitle("Cyberspace", "a scene of /walk/");
    const after = controls.view();
    expect(after.title).toBe("Cyberspace");
    expect(after.address).toBe("a scene of /walk/");
    expect(describeWorld(after).title).toBe("Cyberspace");
    expect(told).toBe(1);
    // Only the title card's words changed.
    expect({ ...after, title: before.title, address: before.address }).toEqual(before);

    // `sub` left out: the line under the name stays.
    controls.setTitle("The plaza");
    expect(controls.view()).toMatchObject({ title: "The plaza", address: "a scene of /walk/" });
    expect(told).toBe(2);

    // The same again tells nobody; something that isn't words is refused.
    controls.setTitle("The plaza");
    controls.setTitle(42 as unknown as string);
    controls.setTitle("The plaza", null as unknown as string);
    expect(told).toBe(2);
    expect(controls.view().title).toBe("The plaza");
  });
});
