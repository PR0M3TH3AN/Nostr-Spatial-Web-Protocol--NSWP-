/**
 * Whether Ctrl (or Cmd) is down now. A stop of the tour asks before the page is left only then: with W to walk and Ctrl to crouch,
 * the browser's Ctrl+W is a slip of the fingers, and nothing else a visitor does there is lost by leaving.
 *
 * It can't stick. A page isn't told when a key is let go while another window, or the browser's own question, has the keys: so it is
 * forgotten when the window loses them or the page is hidden, and at any key or press that comes without it.
 */
type Page = Pick<Window, "addEventListener"> & { document: Pick<Document, "addEventListener"> };

const CONTROL = /^(Control|Meta|OS)(Left|Right)$/;

export function controlHeld(page: Page = window): () => boolean {
  let held = false;
  const key = (e: KeyboardEvent) => { held = CONTROL.test(e.code) ? e.type === "keydown" || e.ctrlKey || e.metaKey : e.ctrlKey || e.metaKey; };
  const press = (e: MouseEvent) => { held &&= e.ctrlKey || e.metaKey; };
  const forget = () => { held = false; };
  // First of all, and before anyone stops it on its way.
  page.addEventListener("keydown", key, true);
  page.addEventListener("keyup", key, true);
  page.addEventListener("pointerdown", press, true);
  page.addEventListener("blur", forget);
  page.document.addEventListener("visibilitychange", forget);
  return () => held;
}
