/** What an editor holds of a visitor at a desk or a phone, each frame before anything walks. */
export interface Holds {
  /** The page has the view: a map seen from above, a model on a table. */
  editingCanvas?(): boolean;
  /** What they stand on is being changed. */
  holdsStep?(): boolean;
}
/**
 * True while no step is to be taken. Only a page that has the view is handed it, and `look` levels it then. While something is
 * put down or undone around them `look` isn't even asked: it would level the view, or do so as the mouse takes it again.
 */
export function stepHeld(page: Holds, stop: () => void, look: { update(dt: number, s: { walking: boolean; active: boolean }): void }, dt: number) {
  const canvas = !!page.editingCanvas?.();
  if (!canvas && !page.holdsStep?.()) return false;
  stop();
  if (canvas) look.update(dt, { walking: false, active: false });
  return true;
}
