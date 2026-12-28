/**
 * Whether this page is being looked at in a headset now, for parts that hold no renderer (the signer, for one). Said by the
 * page's own controls (`hostVrAside`); a page that says nothing is taken to be flat.
 */
let vrNow: () => boolean = () => false;
export const sayWhetherInVr = (fn: () => boolean): void => void (vrNow = fn);
export const pageInVr = (): boolean => vrNow();

/**
 * Whether the browser shows a window this page opens where the visitor is, a headset included (browser/spec.md,
 * section 4, `nswp.can("windows")`: BitBrowser draws it as a panel over the world). Found by asking, never by which
 * browser it is; a browser that doesn't say so is taken not to.
 */
export function windowsShownInVr(): boolean {
  try {
    return (globalThis as { nswp?: { can?: (name: string) => unknown } }).nswp?.can?.("windows") === true;
  } catch {
    return false;
  }
}
