import {
  FILE_LIMITS,
  MEDIA_ALT_MOST,
  PREVIEW_LIMITS,
  WORLD_FILE_LIMITS,
  WORLD_MEDIA_MOST,
  type Preview,
  type WorldMedia,
} from "@nswp/core";
import type { UiAction } from "nswp-sdk/ui";
import { type DoorDetails, detailTags } from "./door-details.js";
import type { WorldSigner } from "nswp-sdk/three";
import type { Upload } from "./publish-run.js";
import { confirmPublic, publicFileName } from "./release.js";
import { sha256Hex } from "./voxel/canonical.js";

type Asset<T> = T & { local?: Blob; thumb?: HTMLCanvasElement };
function scale(image: CanvasImageSource, width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  return c;
}
async function webp(canvas: HTMLCanvasElement, limit: number) {
  for (const quality of [0.84, 0.7, 0.52]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (blob?.type === "image/webp" && blob.size <= limit) return blob;
  }
  throw Error("Cannot fit this image. Try a smaller picture.");
}
async function asset(local: Blob, width: number, height: number, thumb?: HTMLCanvasElement) {
  return { local, width, height, thumb, url: "", sha256: await sha256Hex(new Uint8Array(await local.arrayBuffer())) };
}
async function galleryItem(file: Blob): Promise<Asset<WorldMedia>> {
  if (file.size > FILE_LIMITS.bytes || !file.size) throw Error("Choose a file up to 25 MiB.");
  if (file.type === "video/mp4" || file.type === "video/webm") {
    const video = document.createElement("video"),
      url = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve, reject) => {
        const fail = () => reject(Error("Cannot read the video."));
        const timer = setTimeout(fail, 8000);
        video.onloadeddata = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          fail();
        };
        video.muted = true;
        video.src = url;
      });
      const w = video.videoWidth,
        h = video.videoHeight;
      if (!w || !h || Math.max(w, h) > 1920 || Math.min(w, h) > 1080) throw Error("Choose a video up to 1080p.");
      return {
        ...(await asset(file, w, h, scale(video, 240, Math.min(320, Math.round((240 * h) / w))))),
        type: file.type === "video/mp4" ? "mp4" : "webm",
        alt: "",
      };
    } finally {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw Error("Choose PNG, JPEG, WebP, MP4 or WebM.");
  const pic = await createImageBitmap(file);
  try {
    const w = pic.width,
      h = pic.height,
      k = Math.min(1, 1920 / Math.max(w, h), 1080 / Math.min(w, h));
    const c = scale(pic, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const blob = await webp(c, WORLD_FILE_LIMITS.picture.bytes);
    return {
      ...(await asset(blob, c.width, c.height, scale(c, 240, Math.min(320, Math.round((240 * h) / w))))),
      type: "webp",
      alt: "",
    };
  } finally {
    pic.close();
  }
}

export class DoorDraft {
  summary = "";
  description = "";
  previews: Asset<Preview>[] = [];
  media: Asset<WorldMedia>[] = [];
  index = 0;
  constructor(prior?: DoorDetails, sameRevision = false) {
    if (prior) {
      this.summary = prior.summary;
      this.description = prior.description;
      this.media = prior.media.map((p) => ({ ...p }));
      if (sameRevision) this.previews = prior.previews.map((p) => ({ ...p }));
    }
  }
  get pending() {
    return [...this.previews, ...this.media].filter((item) => item.local);
  }
  get ready() {
    return this.drafted && this.pending.length === 0;
  }
  // Ready for the publish press, which uploads any pending files first.
  get drafted() {
    return !!this.summary.trim() && this.previews.length === 2;
  }
  details(): DoorDetails {
    if (!this.ready) throw Error("Add a summary, capture the entrance and upload the public files first.");
    const d = {
      summary: this.summary,
      description: this.description,
      previews: this.previews.map(({ local, thumb, ...file }) => file),
      media: this.media.map(({ local, thumb, ...file }) => file),
    };
    detailTags(d);
    return d;
  }
  async capture(full: Blob) {
    if (full.type !== "image/webp" || full.size > PREVIEW_LIMITS.pano.bytes) throw Error("Cannot encode the panorama.");
    const pic = await createImageBitmap(full);
    try {
      const soft = await webp(scale(scale(pic, 96, 48), 256, 128), PREVIEW_LIMITS["pano-soft"].bytes);
      this.previews = [
        { ...(await asset(full, 2048, 1024, scale(pic, 512, 256))), type: "pano" },
        { ...(await asset(soft, 256, 128)), type: "pano-soft" },
      ];
    } finally {
      pic.close();
    }
  }
  async append(file: Blob) {
    if (this.media.length >= WORLD_MEDIA_MOST) throw Error("A door can have up to 12 gallery items.");
    if (this.pending.reduce((n, p) => n + p.local!.size, 0) + file.size > 48 * 1024 * 1024)
      throw Error("Upload pending files before adding another clip.");
    const item = await galleryItem(file);
    if (this.media.some((p) => p.sha256 === item.sha256)) throw Error("Already in this gallery.");
    this.index = this.media.push(item) - 1;
  }
  // Every preview and gallery file not yet public, in order, for the one-press publish (publish-run.ts).
  uploads(signer: Pick<WorldSigner, "pubkey" | "vr">, check: () => void): Upload[] {
    return this.pending.map((item) => {
      const file = item.local!;
      const slot = item.type === "webm" || item.type === "mp4" ? item.type : "webp";
      const pin = { slot, hash: item.sha256, bytes: file.size } as const;
      return {
        ...publicFileName(pin),
        size: file.size,
        hash: item.sha256,
        label: item.type,
        read: async () => new Uint8Array(await file.arrayBuffer()),
        accept: async (saved) => {
          const url = await confirmPublic(pin, saved, signer, check);
          check();
          if (url.length > 400) throw Error("The public address is too long for a Nostr post.");
          item.url = url;
          delete item.local;
        },
      };
    });
  }
}

export function doorRows(
  add: (a: UiAction) => void,
  current: () => DoorDraft | undefined,
  refresh: () => void,
  capture: () => Promise<void>,
  append: (file?: Blob) => Promise<void>,
  xr: () => boolean,
  signed: () => boolean,
) {
  const draft = () => current()!;
  const row = (a: UiAction) => add({ ...a, hidden: () => !current() || !!a.hidden?.() });
  const selected = () => draft().media[draft().index];
  row({
    id: "fg-door-capture",
    kind: "tile",
    picture: () => draft().previews[0]?.thumb ?? null,
    label: () => (draft().previews.length ? "Retake 360° at spawn" : "Capture 360° at spawn"),
    act: capture,
  });
  for (const [key, label, max] of [
    ["summary", "Summary", 150],
    ["description", "About this world", 400],
  ] as const)
    row({
      id: "fg-door-" + key,
      kind: "field",
      label: () => label + " · " + (draft()[key] || max + " characters"),
      act(v) {
        draft()[key] = (v ?? "").trim().slice(0, max);
        refresh();
      },
    });
  row({
    id: "fg-door-file",
    kind: "file",
    accept: ["image", "video"],
    label: "Add screenshot or clip · PNG, JPEG, WebP, MP4 or WebM",
    hidden: () => xr() || draft().media.length >= WORLD_MEDIA_MOST,
    act: (_, file) => append(file),
  });
  row({
    id: "fg-door-gallery",
    kind: "tile",
    hidden: () => !selected(),
    picture: () => selected()?.thumb ?? null,
    label: () =>
      "Gallery " +
      (draft().index + 1) +
      "/" +
      draft().media.length +
      " · " +
      selected().type +
      " · " +
      (selected().alt || selected().sha256.slice(0, 10)) +
      " · Next",
    act() {
      const d = draft();
      d.index = (d.index + 1) % d.media.length;
      refresh();
    },
  });
  row({
    id: "fg-door-alt",
    kind: "field",
    hidden: () => !selected(),
    label: () => "Picture or clip description · " + (selected()?.alt || ""),
    act(v) {
      selected().alt = (v ?? "").trim().replace(/\s+/g, " ").slice(0, MEDIA_ALT_MOST);
      refresh();
    },
  });
  row({
    id: "fg-door-first",
    hidden: () => !draft().index,
    label: "Move to front",
    act() {
      const d = draft();
      d.media.unshift(...d.media.splice(d.index, 1));
      d.index = 0;
      refresh();
    },
  });
  row({
    id: "fg-door-remove",
    hidden: () => !selected(),
    label: "Remove from gallery",
    act() {
      const d = draft();
      d.media.splice(d.index, 1);
      d.index = Math.max(0, d.index - 1);
      refresh();
    },
  });
  row({
    id: "fg-door-disclosure",
    kind: "line",
    label: () =>
      !signed()
        ? "Sign in before uploading. Local previews reset on sign-in."
        : "Blossom files are public even if you cancel. Clips include original audio and metadata. " +
          (!draft().summary
            ? "Enter a summary. "
            : !draft().previews.length
              ? "Capture the entrance. "
              : draft().ready
                ? "Media verified for review."
                : "Publish uploads these files with the world."),
    act() {},
  });
}
