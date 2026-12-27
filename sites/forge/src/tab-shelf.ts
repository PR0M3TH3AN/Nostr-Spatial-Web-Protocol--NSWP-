/**
 * A drawing that has no room anywhere: this device is full, and the account didn't take it. When the account goes, the page
 * begins anew so that nothing of it stays on screen. The tab has a little room of its own, which a full device doesn't
 * touch: the drawing waits there, until its own account is back or the tab is closed.
 */
import { fromPrivate, privateFile, type Document } from "./library.js";

const KEY = "forge:no-room:";
const names = (prefix: string) => Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i) ?? "").filter((k) => k.startsWith(KEY + prefix));

/** `prefix`: whose it is on this device. Only that account gets it back. Whether the tab has it. */
export function holdInTab(prefix: string, doc: Document): boolean {
  try {
    const name = KEY + prefix + doc.info.root, text = new TextDecoder().decode(privateFile(doc));
    sessionStorage.setItem(name, text);
    if (sessionStorage.getItem(name) === text) return true;
    sessionStorage.removeItem(name);
  } catch {
    /* No room in the tab either, or this page may not use it. */
  }
  return false;
}
/** The newest first. */
export async function heldInTab(prefix: string): Promise<Document[]> {
  const found: Document[] = [];
  try {
    for (const name of names(prefix)) {
      const doc = await fromPrivate(new TextEncoder().encode(sessionStorage.getItem(name) ?? "")).catch(() => undefined);
      if (doc) found.push(doc);
    }
  } catch {
    /* This page may not look. */
  }
  return found.sort((a, b) => b.info.date - a.info.date);
}
export function letGoInTab(prefix: string, root: string): void {
  try {
    sessionStorage.removeItem(KEY + prefix + root);
  } catch {
    /* It goes with the tab. */
  }
}
/** Whether this tab holds one of any account but this one. Nothing is said of whose, or what: somebody else may be looking. */
export function anyInTab(but?: string): boolean {
  try {
    return names("").some((k) => !but || !k.startsWith(KEY + but));
  } catch {
    return false;
  }
}
