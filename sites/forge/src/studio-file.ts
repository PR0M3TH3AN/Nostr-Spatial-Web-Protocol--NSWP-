// A model in a file of its own. It holds exactly what the private draft on the
// account holds (cloud.ts, studioSave), so there is one saved form of a model
// and not two. The name stands beside the model, never in it.
import { assetId } from "./studio-assets.js";
import { decodeDraft, readDraft, type Model } from "./studio-model.js";
import { cleanName, fileName } from "./studio-names.js";
import { maxDraft, playback } from "./studio-limits.js";

export const modelFormat = "forge-studio/1";
export const modelEnding = ".forge-model.json";
export const modelFileName = (name: string) => fileName(name).replace(/\.glb$/, "") + modelEnding;

export function writeModel(model: Model, name = "") {
  const copy = decodeDraft(JSON.stringify(model));
  return JSON.stringify({ format: modelFormat, hash: assetId(copy), model: copy, ...(name ? { name } : {}) });
}

/** `ours`: a file this build brings along, as large as a world may show it. */
export function readModel(text: string, ours = false): { model: Model; name: string } {
  // The words around a model are short. Anything much longer isn't one.
  if (text.length > (ours ? playback.maxDraft : maxDraft) + 1000) throw Error("That file is too large for a Studio model.");
  let data: { format?: unknown; hash?: unknown; model?: unknown; name?: unknown };
  try { data = JSON.parse(text); } catch { throw Error("That isn't a Studio model file."); }
  if (!data || typeof data !== "object" || data.format !== modelFormat) throw Error("That isn't a Studio model file.");
  const model = readDraft(JSON.stringify(data.model), ours).model;
  if (data.hash !== assetId(model)) throw Error("That model file was changed outside the Studio, or is damaged.");
  return { model, name: cleanName(data.name) };
}
