import type { Answer, Step } from "./workshop.js";
export function campDrawing(): unknown;
export function campPlan(run: (command: string, input: object) => Promise<Answer>,
  x: number, z: number): Promise<{ job: string; steps: Step[] }>;
