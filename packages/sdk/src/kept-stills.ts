/**
 * The Bag's pictures, kept on the device (docs/backlog/item-pictures-fast.md, B): a still drawn once is shown on the
 * next visit before anything is fetched or drawn.
 *
 * It wraps whatever draws the pictures (`ItemPreviews`: the kit's own in a world, or a client's, such as one drawn in
 * a frame), and loads no renderer itself, so a client's page that loads none can use it (`nswp-sdk/bag`).
 *
 * - **Kept by the model's hash and the tints** (item-keep.ts, `stills`). The hash is the one the item's current note
 *   names, so a kept still is shown only for that model: when a newer note names another, the old still is not
 *   shown again, and the tile shows the item's `thumb` or its first letters until the new one is drawn.
 * - **Read before anything is asked to draw,** where any still is kept on this device (`ItemKeep.mayHaveStills`, said
 *   at once): a kept one is shown, and whatever draws is never asked for it. In a world no model is fetched and
 *   nothing is set up to draw; in a client that draws in a frame, no frame is made. On a device that has kept none
 *   (a first visit), nothing waits for the keep.
 * - **Where none is kept,** whatever draws is asked, and what it draws is kept for next time. Meanwhile the item's
 *   own small picture (`thumb`, NSWP-17) is shown where its maker gave one: fetched and checked by its hash, never
 *   kept, and replaced by the drawn still as soon as there is one.
 * - **Nothing is read or kept while items are off** (the keep's own rule), and turning them off clears it.
 */
import type { Item } from "@nswp/core";
import type { ItemKeep } from "./item-keep.js";
import type { ItemPreviews } from "./item-preview.js";
import { pageItemKeep, showsItems } from "./item-store.js";

export interface KeptStillsOptions {
  /** What the device keeps. Left out, the page's own; null keeps nothing. */
  keep?: ItemKeep | null;
  /** An item's own small picture, fetched and checked by its hash (`ItemStore.thumb`). Left out, none is shown. */
  thumb?: (item: Item) => Promise<Uint8Array | null>;
  /** Whether an item's model was refused for where it is kept (`ItemStore.elsewhere`): then its thumb isn't shown. */
  refused?: (item: Item) => boolean;
  /** At most how long a thumb stands in for a model that hasn't been drawn, in ms. Left out, `KEPT_THUMB_MS`. */
  thumbMs?: number;
  /** Pixels along each side of a picture. Left out, 256. */
  size?: number;
  /** A kept or fetched picture made into one to show. For tests; left out, the browser decodes it. */
  decode?: (picture: Blob) => Promise<HTMLCanvasElement | null>;
  /** A drawn still made into what is kept. For tests; left out, the browser encodes it. */
  encode?: (still: HTMLCanvasElement) => Promise<Blob | null>;
  /** How long the keep may take to answer before whatever draws is asked anyway, in ms. Left out, `KEPT_STILL_GRACE_MS`. */
  graceMs?: number;
  /** Run something once the page is idle. For tests; left out, the browser's idle time. */
  idle?: (fn: () => void) => void;
}

/**
 * At most how long a picture waits for the keep's answer, where stills are kept here, before it is drawn anyway. On a
 * world's busy page a read can take over a second (bag-timing), and a kept still is still far sooner than drawing.
 */
export const KEPT_STILL_GRACE_MS = 1500;

/**
 * At most how long an item's `thumb` is shown while its model isn't drawn, in ms: it stands in for the model, so it
 * goes when drawing it has given up, the model was refused, or this long has passed. A model that never draws can't
 * keep a picture of its maker's choosing on show; the tile shows the item's letters.
 */
export const KEPT_THUMB_MS = 20_000;

/** At most how long a drawn still waits for an idle moment before it is kept, in ms. */
const KEPT_STILL_WRITE_MS = 300;

const keptStillIdle = (fn: () => void): void => {
  const g = globalThis as { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => number };
  // Soon, even on a page that is never idle (a world draws every frame), as a visitor may leave a moment later.
  if (g.requestIdleCallback) g.requestIdleCallback(fn, { timeout: KEPT_STILL_WRITE_MS });
  else setTimeout(fn, KEPT_STILL_WRITE_MS);
};

/** A picture drawn onto a canvas of its own, whole and centred. Null where this page can't. */
const keptStillDecode = (size: number) => async (picture: Blob): Promise<HTMLCanvasElement | null> => {
  if (typeof document === "undefined" || typeof createImageBitmap === "undefined") return null;
  try {
    const bitmap = await createImageBitmap(picture);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const scale = Math.min(size / bitmap.width, size / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    canvas.getContext("2d")?.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
};
const keptStillEncode = (still: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((done) => {
    try {
      // WebP where the browser can make it (a still is a few kilobytes), else PNG.
      still.toBlob((blob) => done(blob), "image/webp", 0.9);
    } catch {
      done(null);
    }
  });

/** The pictures `inner` draws, kept on the device and shown from there first. */
export function keptStills(inner: ItemPreviews, o: KeptStillsOptions = {}): ItemPreviews {
  const keep = o.keep === undefined ? pageItemKeep() : o.keep;
  const grace = o.graceMs ?? KEPT_STILL_GRACE_MS;
  const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());
  const idle = o.idle ?? keptStillIdle;
  const decode = o.decode ?? keptStillDecode(o.size ?? 256);
  const encode = o.encode ?? keptStillEncode;
  const watchers = new Set<() => void>();
  const tell = () => {
    for (const fn of [...watchers]) fn();
  };
  /** By the model's hash and the tints, as the keep keys them: what was found kept (null: none), once looked. */
  const kept = new Map<string, HTMLCanvasElement | null>();
  /** Looked for in the keep and not yet answered, and when it was asked. */
  const looking = new Map<string, number>();
  /** Drawn here and handed to the keep: never kept twice. */
  const keeping = new Set<string>();
  /** Items' own small pictures, by their hash: null while on their way or where there is none to show. */
  const thumbs = new Map<string, HTMLCanvasElement | null>();
  /** When each model's thumb was first wanted, by the model's hash and the tints. */
  const thumbSince = new Map<string, number>();
  const thumbMs = o.thumbMs ?? KEPT_THUMB_MS;

  const keyOf = (item: Item, tints?: Record<string, string>) =>
    `${item.model.sha256}|${Object.entries(tints ?? {})
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([slot, color]) => `${slot}=${color}`)
      .join(",")}`;
  /**
   * The item's own small picture, asked for once, while none is kept or drawn: and only while the model may yet be
   * drawn (not given up on, not refused, and for `thumbMs` at most).
   */
  const thumbOf = (item: Item, tints: Record<string, string> | undefined, key: string): HTMLCanvasElement | null => {
    const named = item.thumb;
    if (!named || !o.thumb) return null;
    if (o.refused?.(item) || inner.gaveUp?.(item, tints)) return null;
    let since = thumbSince.get(key);
    if (since === undefined) {
      thumbSince.set(key, (since = now()));
      // Told when its time is up, so the tile shows the letters.
      setTimeout(tell, thumbMs + 1);
    }
    if (now() - since > thumbMs) return null;
    if (thumbs.has(named.sha256)) return thumbs.get(named.sha256) ?? null;
    thumbs.set(named.sha256, null);
    void o
      .thumb(item)
      .then((bytes) => (bytes ? decode(new Blob([bytes as BlobPart])) : null))
      .then((canvas) => {
        if (!canvas) return;
        thumbs.set(named.sha256, canvas);
        tell();
      })
      .catch(() => {});
    return null;
  };
  /** A still drawn here, kept for next time: once. */
  const keepDrawn = (key: string, item: Item, tints: Record<string, string> | undefined, picture: HTMLCanvasElement) => {
    if (!keep || keeping.has(key)) return;
    keeping.add(key);
    kept.set(key, picture);
    // Kept at the page's first idle moment, or within `KEPT_STILL_WRITE_MS`: not while the Bag is still drawing.
    idle(() =>
      void encode(picture)
        .then((blob) => (blob ? keep.keepStill(item.model.sha256, tints ?? {}, blob) : undefined))
        .catch(() => {}),
    );
  };

  const still = (item: Item, tints?: Record<string, string>): HTMLCanvasElement | null => {
    if (!showsItems()) return null;
    const key = keyOf(item, tints);
    const had = kept.get(key);
    if (had) return had;
    // Not yet looked for: looked for first, where any still may be kept here. Nothing is asked to draw until the keep
    // has answered, or has been slow past all reason: on a device that has kept none, nothing waits at all.
    if (keep && had === undefined && keep.mayHaveStills() && !(looking.has(key) && now() - looking.get(key)! > grace)) {
      if (!looking.has(key)) {
        looking.set(key, now());
        if (grace > 0) setTimeout(() => looking.has(key) && tell(), grace + 1);
        void keep
          .still(item.model.sha256, tints ?? {})
          .then((blob) => (blob ? decode(blob) : null))
          .catch(() => null)
          .then((canvas) => {
            looking.delete(key);
            // Drawn meanwhile: that one stands.
            if (kept.get(key)) return;
            kept.set(key, canvas);
            if (canvas || !keeping.has(key)) tell();
          });
      }
      return thumbOf(item, tints, key);
    }
    // None kept: drawn, and kept once it is.
    const drawn = inner.still(item, tints);
    if (drawn) {
      keepDrawn(key, item, tints, drawn);
      return drawn;
    }
    return thumbOf(item, tints, key);
  };

  return {
    still,
    // The chosen thing turns, drawn from its model; until it can be, it is shown still, as kept.
    turning: (item, tints, moving) => (showsItems() ? (inner.turning(item, tints, moving) ?? still(item, tints)) : null),
    onChange(fn) {
      watchers.add(fn);
      inner.onChange(fn);
    },
  };
}
