/**
 * A door's light in its own picture's colour, for an engine's doors (docs/plans/door-glow-from-its-picture.md, "Other
 * engines"; docs/backlog/game-worlds-kit-gaps.md, item 8). The kit's own doors take the colour of the far room in their
 * picture; an engine's doors do the same through here, so every engine's doors read alike.
 *
 * The engine names a door and the picture of where it leads, served by its own world; the script fetches it, checks it
 * against its hash, takes the far room's average and lifts it to a light colour (core `doorGlowOf`), and tells the
 * engine only that colour: `{"type":"glow","id":…,"glow":"#rrggbb","fade":0.6}`. A picture never goes to the engine,
 * and nothing is worked out again each frame. The engine eases its door's light to it over `fade` seconds (0 where the
 * visitor turned Motion off), with the kit's own strength (`kit().doorGlowStrength`).
 */
import { checkPreviewBytes, doorGlowOf, PREVIEW_LIMITS } from "@nswp/core";
import { engineParts, tellEngine } from "./engine-menu.js";
import { DOOR_GLOW_FADE_S } from "./gate-size.js";
import { pictureAverage } from "./picture-average.js";
import { mayFetchUnasked } from "./unasked.js";

/** The most doors a page asks a light for. Each is asked once; more than this is an engine asking in a loop. */
export const DOOR_GLOWS_MOST = 256;
/** Doors asked for, by the engine's own id. */
const glowsAsked = new Set<string>();

/**
 * A response's bytes, read as they come and given up the moment they pass `most`: null where there are more, so a
 * public name serving a huge file never has the page take it all. A length said beforehand that is already more is
 * not read at all.
 */
async function glowBytesUpTo(res: Response, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const body = res.body;
  if (Number(res.headers.get("content-length")) > most || !body) {
    void body?.cancel().catch(() => {});
    return null;
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > most) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) (bytes.set(c, at), (at += c.byteLength));
  return bytes;
}

const glowEntry = (text: unknown): Record<string, unknown> => {
  try {
    const v: unknown = typeof text === "string" && text ? JSON.parse(text) : text;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/**
 * Ask for a door's light in its picture's colour. `entry` is JSON: the door's `id` (the engine's own, up to 60
 * characters) and its `picture`, `{ "url", "sha256" }`: the soft 360° picture of where it leads (`pano-soft`,
 * protocol/04-previews.md), or its full one, as this world serves it. Fetched by the rule for what a page fetches
 * unasked (its own site, or a public name), with no credentials, no referrer and no redirect. The answer is a `glow`
 * event, once; a door whose picture can't be had, or doesn't match its hash, is told nothing and keeps the world's
 * colour. A file larger than a full picture's limit is not read past it. Each door is asked for once, and a second
 * ask for the same `id` is never answered: the engine keeps each door's colour itself.
 */
export function doorGlow(entry: string): void {
  const d = glowEntry(entry);
  const id = typeof d.id === "string" ? d.id.slice(0, 60) : "";
  const picture = glowEntry(d.picture);
  const url = typeof picture.url === "string" ? picture.url : "";
  const sha256 = typeof picture.sha256 === "string" && /^[0-9a-f]{64}$/.test(picture.sha256) ? picture.sha256 : "";
  if (!id || !url || !sha256 || glowsAsked.has(id) || glowsAsked.size >= DOOR_GLOWS_MOST || !mayFetchUnasked(url)) return;
  glowsAsked.add(id);
  void (async () => {
    try {
      const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
      if (!res.ok) return;
      // Read no further than the largest picture it could be, a full one's limit.
      const bytes = await glowBytesUpTo(res, PREVIEW_LIMITS.pano.bytes);
      if (!bytes) return;
      // A soft picture's limit, then a full one's: either, if it is the picture its hash says.
      if (!checkPreviewBytes({ url, type: "pano-soft", sha256 }, bytes).ok && !checkPreviewBytes({ url, type: "pano", sha256 }, bytes).ok) return;
      if (typeof createImageBitmap !== "function") return;
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const average = pictureAverage(bitmap);
      bitmap.close();
      const glow = average ? doorGlowOf(average) : null;
      if (!glow) return;
      const motion = engineParts()?.controls.theme.motion !== false;
      tellEngine({ type: "glow", id, glow, fade: motion ? DOOR_GLOW_FADE_S : 0 });
    } catch {
      /* the door keeps the world's colour */
    }
  })();
}
