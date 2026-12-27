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
  const relative = {relative:true, target:()=>bench.editVersion()+":"+bench.axis()};
  const hidden = () => bench.inXR() || bench.painting();
  const add = ({ id, ...action }: UiAction) => row(id, action);
  add(studioChoice({ id: "direction", label: "Local axis", hidden },
    ["X", "Y", "Z"], bench.axis, bench.setAxis, true));
  add(studioNumber({
    id: "offset", label: "Move by", hidden: () => hidden() || (bench.pointMode() && !bench.vertexSelected()),
  }, -1000, 1000, " mm", () => 0, mm => bench.reshape(axes[bench.axis()], mm, 1), relative));
  add(studioNumber({
    id: "stretch", label: "Scale by", hidden: () => hidden() || bench.pointMode(),
  }, 10, 1000, "%", () => 100, size => bench.reshape(axes[bench.axis()], 0, size / 100), relative));
  add(studioNumber({ id: "orbit", label: "Turntable", hidden: bench.inXR },
    0, 359, "°", () => (bench.yaw() % 360 + 360) % 360, bench.turn, {reset:()=>0}));
  add(studioNumber({ id: "radius", label: "Brush", hidden: () => bench.inXR() || !bench.painting() },
    1, 12, " px", bench.radius, bench.brush, {reset:()=>3}));
}
