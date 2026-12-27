import { chrGestures, ChrStudio, type ChrCommand, type ChrDraft, type ChrGesture } from "./character-commands.js";
export const chrWalks = ["Relaxed", "Heavier", "Sneaking"] as const;
export function chrStyle(d: ChrDraft, style: number): ChrCommand[] {
  const dog = d.rig.legs.length === 4;
  const commands: ChrCommand[] = [{ do: "manner", name: style === 2 ? "sneaking" : "plain" }];
  if (dog) commands.push({ do: "dial", name: "ground", value: -0.09 });
  commands.push({ do: "dial", name: "rate", value: (dog ? 1.29 : 0.8) * (style === 2 ? 1.24 : 1) });
  if (style)
    commands.push(
      { do: "dial", name: "weight", value: style === 1 ? 0.85 : 0.5 },
      { do: "dial", name: "pace", value: style === 1 ? 0.77 : 0.54 },
    );
  return commands;
}
export function chrChoices(d: ChrDraft) {
  const list: ChrDraft[] = [d],
    icons: Partial<Record<ChrGesture, number>> = {};
  for (let i = 0; i < chrWalks.length; i++) {
    const copy = new ChrStudio(d);
    copy.run(chrStyle(d, i));
    list.push(copy.current);
  }
  for (const name of Object.keys(chrGestures) as ChrGesture[]) {
    const copy = new ChrStudio(d);
    if (copy.run([{ do: "gesture", name }]).ok) {
      icons[name] = list.length;
      list.push(copy.current);
    }
  }
  return { list, icons };
}
export function chrJointLabel(name: string, count: number) {
  const parts = /^(hip|knee|foot|shoulder|elbow|hand)(\d+)$/.exec(name);
  if (!parts) return name[0].toUpperCase() + name.slice(1);
  const n = Number(parts[2]),
    arm = ["hand", "shoulder", "elbow"].includes(parts[1]);
  const row = count <= 2 || arm ? "" : count === 4 ? (n < 2 ? "front " : "back ") : "pair " + (1 + Math.floor(n / 2)) + " ";
  return (n % 2 ? "Left " : "Right ") + row + (parts[1] === "foot" ? "ankle" : parts[1]);
}
