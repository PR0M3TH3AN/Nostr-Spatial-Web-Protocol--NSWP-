/**
 * The look of a piece of the kit that stands in a shadow root of its own. A constructed stylesheet, not a <style>
 * element: a page with a strict content security policy (BitPortal's `style-src 'self'`) refuses inline styles, and
 * the piece then stands there with no look at all, unseen or behind the world. A browser too old for constructed
 * stylesheets gets the element.
 */
export function shadowCss(root: ShadowRoot, css: string): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = document.createElement("style");
    style.textContent = css;
    root.append(style);
  }
}
