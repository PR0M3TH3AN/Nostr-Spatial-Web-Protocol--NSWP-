/**
 * A file handed to the visitor: a picture, a clip.
 *
 * In a page of its own a world saves it itself, as a download. Where its client has the menu, the visitor's press
 * was on the client's page, so the file goes up to the client and the client's page saves it (protocol/02-doors.md,
 * "The client has the menu": a row of the kind `save`).
 */
import { handUp } from "./client-frame.js";

/** This page's own save: the device's, as a download. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Hand a file to the visitor: their device's own save. True where it went up to the client to be saved there,
 * under a name of the client's own; false where this page saved it as a download, under `name`.
 */
export function saveFile(blob: Blob, name: string): boolean {
  if (handUp(blob)) return true;
  download(blob, name);
  return false;
}

/**
 * Somewhere else a file may be kept from inside a headset, where no download can be: the visitor's BitLogin Files,
 * where they chose BitLogin inside VR (ui/vr-wallet.ts). `here` says whether it may be now; `keep` puts it there,
 * at their press, and says whether it went.
 */
export interface KeptElsewhere {
  here(): boolean;
  keep(blob: Blob, name: string): Promise<boolean>;
}
let keptAt: KeptElsewhere | null = null;

/** @internal Said by the VR way's Files (ui/vr-wallet.ts). */
export function setKeptElsewhere(to: KeptElsewhere | null): void {
  keptAt = to;
}

/** Whether a file can be kept somewhere else just now, from inside a headset. */
export function keepsElsewhere(): boolean {
  return keptAt?.here() === true;
}

/** Keep a file there, at the visitor's press. False where it can't be, or didn't go. */
export function keepElsewhere(blob: Blob, name: string): Promise<boolean> {
  return keepsElsewhere() ? keptAt!.keep(blob, name).catch(() => false) : Promise.resolve(false);
}
