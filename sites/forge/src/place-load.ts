// Gets a place's finished light from the site. A mood is about three megabytes on its way and thirty on the graphics chip.
import { readPlace, type PlaceFile } from "./place-file.js";

export async function loadPlace(place: string, mood: string): Promise<PlaceFile> {
  const answer = await fetch(`/places/${place}-${mood}.light`, { mode: "same-origin", credentials: "omit", redirect: "error" });
  if (!answer.ok || !answer.body) throw Error("The room's light could not be opened.");
  return readPlace(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()));
}
