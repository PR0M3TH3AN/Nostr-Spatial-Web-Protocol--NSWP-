import { maxLayers, maxOwn } from "./effect-fields.js";
import { controls, parts, spoken, type Control } from "./effect-editor.js";
import type { Schema } from "./workshop.js";

// The agent's commands for particle effects, as they are sent to its program. What they do: effect-commands.ts. They change
// what the particle editor changes, through the same EffectEditor, and are there only in a build that opens the editor.

const text = (description: string): Schema => ({ type: "string", maxLength: 64, description });
const metres = (description: string): Schema => ({ type: "number", description });
const which = "\"Fire\" and the other names that `effects` gives, or the own-<number> returned by effects during this visit. List them again when opening a drawing.";

/** What one setting takes, in the unit the panel shows. */
function setting(c: Control): Schema {
  const where = parts.find((p) => p.controls.includes(c))!, hint = c.hint ? " " + c.hint + "." : "", title = (where.of === "effect" ? "[whole effect] " : "") + where.title + ": " + c.label;
  if (c.kind === "number") return { type: "number", minimum: c.min / c.per, maximum: c.max / c.per, description: `${title}${c.unit ? ", " + c.unit : ""}. ${spoken(c, c.min)} to ${spoken(c, c.max)}.${hint}` };
  if (c.kind === "choice") return { type: "string", enum: c.options, description: title + "." + hint };
  if (c.kind === "switch") return { type: "boolean", description: title + "." + hint };
  return { type: "string", maxLength: 7, description: title + ", as #rrggbb." + (c.id === "mid" ? " \"none\" takes it away." : "") };
}
const object = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: "object", properties, required, additionalProperties: false });
export const effectSteps = ["make", "copy", "set", "rename", "reset", "delete", "add_layer", "copy_layer", "rename_layer", "delete_layer", "place", "paint", "move", "copy_placed", "change_placed", "delete_placed"] as const;
export type EffectStep = {
  do: (typeof effectSteps)[number]; effect?: string; name?: string; layer?: number; set?: Record<string, number | string | boolean>;
  placed?: string; x?: number; y?: number; z?: number; turn?: number; path?: [number, number][]; wide?: number;
};

export const effectCommands: { name: string; description: string; inputSchema: Schema }[] = [
  { name: "effects", description: "Particle effects: fire, smoke, snow and whatever else is made of particles. Without an effect: which there are, and where they are placed. With one: its layers with every setting, and what it costs a headset.",
    inputSchema: object({ effect: text(which) }) },
  { name: "effect", description: `Makes, changes, places and deletes particle effects: all the steps or none, and one step of Undo for the person. Send one step for each thing they should be able to undo by itself. A ready-made effect becomes one of the world's own with its first change or use, under a name of its own (Candle 2). Later steps of the same command may still say Candle; after that the answer's name counts. Changing an effect changes it everywhere it is placed in this world. take_back doesn't reach these.`,
    inputSchema: object({
      id: text("A new name you choose for this command. Sent again with the same id, it isn't carried out twice: the first answer comes back."),
      try: { type: "boolean", description: "Only say what would happen. Nothing changes, and no id is needed." },
      steps: { type: "array", minItems: 1, maxItems: 64, items: object({
        do: { type: "string", enum: effectSteps, description: "make: a new effect that starts as a small glowing cloud, needs name. copy: a new one like effect. set needs effect and set. rename needs effect and name. reset: a built-in effect as it came. delete: one of the world's own; what plays it goes on with the built-in one most like it. add_layer, copy_layer, rename_layer, delete_layer need effect. place needs effect, x and z. paint needs effect and path. move, copy_placed, change_placed and delete_placed need placed." },
        effect: text(which + " One made by an earlier step goes by its name."),
        name: text(`A name of up to 32 characters. A world holds ${maxOwn} effects of its own.`),
        layer: { type: "integer", minimum: 1, maximum: maxLayers, description: "Which layer, from 1. Left out: the first." },
        set: object(Object.fromEntries(controls.map((c) => [c.id, setting(c)]))),
        placed: text("Which placed effect, by the name `effects` gives."),
        x: metres("Metres. +X is right on the map."), z: metres("Metres. +Z is down on the map."),
        y: metres("Metres. Left out: on the bare ground there, or as high above it as it was."),
        turn: metres("Degrees. Only an effect of the world's own has a direction."),
        path: { type: "array", minItems: 1, maxItems: 81, items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, description: "[x, z] of each corner of the stroke, metres. It burns or spreads from the first." },
        wide: { type: "number", minimum: 0.1, maximum: 32, description: "Width of the stroke, metres. Left out: 1.8." },
      }, ["do"]) },
    }, ["steps"]) },
];
