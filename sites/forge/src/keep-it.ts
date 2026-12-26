// Worlds that aren't in an account live in this browser alone, and a browser may clear a site's data when the disk runs
// full. So once something built here is kept, the Forge asks the browser to spare it (navigator.storage.persist), at a press.
//
// What browsers do with it differs. Firefox asks the person, and leaves the request open until they answer. Chrome asks
// nobody and answers at once: no to a site it hardly knows, and yes later to one that is used often or bookmarked. So a no
// that comes faster than anybody can read is the browser's own, and the next visit may ask it again. Any other answer, and
// a question left standing, is the person's: they are never asked twice.
//
// Nothing is promised from the answer. The line that this browser may forget a world stays, whatever it is.

/** Nobody reads a question and answers it in less, in ms. */
export const OWN_ANSWER_MS = 250;
const ASKED = "forge-keep-asked";

type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Asks = Pick<StorageManager, "persist" | "persisted">;

export class KeepIt {
  done = false;
  constructor(private readonly storage: Asks | undefined, private readonly shelf: Shelf, private readonly now = () => performance.now()) {}

  /** At a press: ask, if something is kept here and nobody was asked before. At most once a visit. */
  async press(kept: boolean): Promise<void> {
    if (this.done || !kept) return;
    this.done = true;
    // The press only counts for a moment, so the request goes out in it: nothing is waited for first.
    try {
      if (!this.storage?.persist || this.shelf.getItem(ASKED)) return;
      this.shelf.setItem(ASKED, "1");
      const from = this.now(), yes = await this.storage.persist();
      if (!yes && this.now() - from < OWN_ANSWER_MS) this.shelf.removeItem(ASKED);
    } catch { /* No such thing here, or a full shelf: everything stays as it is. */ }
  }
}

/** Listen for the press, on a page of its own and outside VR: a question there would stand behind the picture. */
export function keepWorlds(kept: () => boolean, inXR: () => boolean): void {
  if (window.top !== window) return;
  let shelf: Shelf;
  try { shelf = localStorage; } catch { return; }
  const keep = new KeepIt(navigator.storage, shelf);
  const press = (e: MouseEvent) => {
    if (!e.isTrusted || inXR()) return;
    void keep.press(kept());
    if (keep.done) removeEventListener("click", press, true);
  };
  addEventListener("click", press, true);
}
