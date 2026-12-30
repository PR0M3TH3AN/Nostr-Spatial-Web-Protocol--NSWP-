import { precision } from "./ux-precision.js";
// Bridge for PaintedBench.actions. Register through that bench's guarded row()
// so import ownership, saving, painting and review rules remain there.
import type { UiAction } from "nswp-sdk/ui";
import { studioChoice, studioNumber } from "./studio-controls.js";

export function paintedControls(
  row: (id: string, action: Omit<UiAction, "id">) => void,
  bench: {
    inXR(): boolean;
    painting(): boolean;
    pointMode(): boolean;
    vertexSelected(): boolean;
    axis(): number;
    editVersion(): number;
    setAxis(n: number): void;
    yaw(): number;
    turn(n: number): void;
    radius(): number;
    brush(n: number): void;
    reshape(axis: "x" | "y" | "z", mm: number, scale: number): void;
  },
) {
  const axes = ["x", "y", "z"] as const;
  // Tab can keep both relative fields mounted across a commit. A reshape
  // preserves the pick. Any other bench revision invalidates the old fields.
  let seen = bench.editVersion(), selectedAt = seen;
  function selectionVersion() {
    const version = bench.editVersion();
    if (version !== seen) selectedAt = seen = version;
    return selectedAt;
  }
  function reshape(mm:number, scale:number) {
    selectionVersion();
    bench.reshape(axes[bench.axis()], mm, scale);
    seen = bench.editVersion();
  }
  const relative = {relative:true, target:()=>selectionVersion()+":"+bench.axis()};
  const hidden = () => (!precision.enabled && bench.inXR()) || bench.painting();
  const add = ({ id, ...action }: UiAction) => row(id, action);
  add(studioChoice({ id: "direction", label: "Local axis", hidden:()=>bench.inXR() || bench.painting() },
    ["X", "Y", "Z"], bench.axis, bench.setAxis, true));
  add(studioNumber({
    id: "offset", label: "Move by", hidden: () => hidden() || (bench.pointMode() && !bench.vertexSelected()),
  }, -1000, 1000, " mm", () => 0, mm => reshape(mm, 1), relative));
  add(studioNumber({
    id: "stretch", label: "Scale by", hidden: () => hidden() || bench.pointMode(),
  }, 10, 1000, "%", () => 100, size => reshape(0, size / 100), relative));
  add(studioNumber({ id: "orbit", label: "Turntable", hidden: bench.inXR },
    0, 359, "°", () => (bench.yaw() % 360 + 360) % 360, bench.turn, {reset:()=>0}));
  add(studioNumber({ id: "radius", label: "Brush", hidden: () => bench.inXR() || !bench.painting() },
    1, 12, " px", bench.radius, bench.brush, {reset:()=>3}));
}
