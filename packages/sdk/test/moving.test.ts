// How the visitor is playing, for a world's own code (`controls.moving()`; docs/plans/intent-in-every-mode.md, step 1).
import { describe, expect, it } from "vitest";
import { createControls } from "../src/ui/model.js";

describe("how the visitor plays, read by a world", () => {
  it("is casual until told, then what it is told, and each change heard once", () => {
    const controls = createControls({ title: "The Grove" });
    const heard: string[] = [];
    const stop = controls.onMoving((m) => void heard.push(m));
    expect(controls.moving()).toBe("casual");
    // Told each frame by the world's page: only a change is heard.
    for (const m of ["casual", "intense", "intense", "headset", "touch", "touch"] as const) controls.setMoving(m);
    expect(controls.moving()).toBe("touch");
    expect(heard).toEqual(["intense", "headset", "touch"]);
    // Nothing that isn't a way of playing.
    controls.setMoving("flying" as never);
    expect(controls.moving()).toBe("touch");
    stop();
    controls.setMoving("casual");
    expect(heard).toEqual(["intense", "headset", "touch"]);
  });
});
